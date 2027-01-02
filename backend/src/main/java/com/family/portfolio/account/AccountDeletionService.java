package com.family.portfolio.account;

import static com.family.portfolio.shared.ApiErrors.*;
import java.util.*;
import java.io.IOException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AccountDeletionService {
    // Explicit inventory. The live PostgreSQL FK guard fails closed if a
    // migration introduces a new relationship to members.
    static final Set<String> MEMBER_REFERENCES=Set.of(
        "entries:owner_id","personal_notes:owner_id","financial_items:owner_id",
        "api_connections:owner_id","vault_envelopes:owner_id","audit_events:actor_id",
        "planner_topics:owner_id","planner_goals:owner_id","planner_tasks:owner_id",
        "planner_habits:owner_id","planner_habit_logs:owner_id","planner_sessions:owner_id",
        "planner_goal_milestones:owner_id","planner_state:owner_id",
        "family_access:owner_id","family_access:recipient_id","auth_sessions:member_id");
    static final String FK_INVENTORY="""
        SELECT c.relname || ':' || a.attname
        FROM pg_constraint f JOIN pg_class c ON c.oid=f.conrelid
        JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=ANY(f.conkey)
        WHERE f.contype='f' AND f.confrelid='members'::regclass
        """;
    // Dependents first, including tables without ON DELETE CASCADE.
    static final List<String> OWNER_TABLES=List.of("personal_notes","entries","financial_items",
        "api_connections","vault_envelopes","planner_habit_logs","planner_goal_milestones",
        "planner_sessions","planner_tasks","planner_habits","planner_goals","planner_topics","planner_state");

    private final JdbcTemplate db;
    private final Accounts accounts;
    public AccountDeletionService(JdbcTemplate db,Accounts accounts){this.db=db;this.accounts=accounts;}

    record Deleted(long id,String loginEmail) {}

    @Transactional
    public Deleted delete(String auth,String password,String verifiedGoogleSubject){
        // Validate the session before taking any table locks.
        long id=accounts.auth(auth).id();
        // Short, infrequent maintenance transaction. Block concurrent writes to
        // the ownership graph; never hold these locks across external OAuth.
        lockGraph(db);
        if(accounts.auth(auth).id()!=id)throw fail(HttpStatus.FORBIDDEN,"Account deletion is unavailable");
        var row=db.queryForMap("SELECT pass_hash, google_subject, login_email, account_uuid FROM members WHERE id=? AND NOT admin AND NOT blocked",id);
        String subject=(String)row.get("google_subject");
        if(subject==null){
            if(verifiedGoogleSubject!=null || !accounts.verify(password,(String)row.get("pass_hash")))
                throw fail(HttpStatus.FORBIDDEN,"Incorrect password");
        }else if(!subject.equals(verifiedGoogleSubject))
            throw fail(HttpStatus.FORBIDDEN,"Google identity does not match");

        validateGraph(db,id);
        var entry=new DeletionJournal.Entry((UUID)row.get("account_uuid"),Instant.now().truncatedTo(ChronoUnit.MICROS));
        // Keep the remote lock until the database transaction has completed.
        // A durable intent must exist before any user data can be deleted.
        DeletionJournal journal=null;
        try{
            journal=DeletionJournal.open(false);
            journal.verifyLive(db);
            journal.append("P",entry);
            DeletionJournal held=journal;
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization(){
                @Override public void afterCompletion(int status){
                    try{
                        if(status==STATUS_COMMITTED)held.append("C",entry);
                        else if(status==STATUS_ROLLED_BACK)held.append("A",entry);
                        // Unknown outcome deliberately leaves an unresolved intent.
                    }catch(IOException|RuntimeException e){
                        // Never report an already committed deletion as rolled back.
                        // The intent/checkpoint blocks restore until reconciled.
                        System.getLogger(AccountDeletionService.class.getName()).log(System.Logger.Level.ERROR,
                            "Deletion journal completion failed; operator reconciliation required");
                    }finally{
                        try{held.close();}catch(IOException e){
                            System.getLogger(AccountDeletionService.class.getName()).log(System.Logger.Level.ERROR,
                                "Deletion journal lock release failed");
                        }
                    }
                }
            });
            journal=null; // synchronization owns the lock
        }catch(IOException|RuntimeException e){
            if(journal!=null)try{journal.close();}catch(IOException ignored){}
            throw fail(HttpStatus.SERVICE_UNAVAILABLE,"Account deletion requires available backup protection");
        }
        db.update("INSERT INTO deleted_accounts(account_uuid,deleted_at) VALUES(?,?)",entry.id(),java.sql.Timestamp.from(entry.time()));
        purge(db,id);
        db.update("INSERT INTO audit_events(actor_id,action,target) VALUES(NULL,'ACCOUNT_DELETE','')");
        return new Deleted(id,(String)row.get("login_email"));
    }
    static void lockGraph(JdbcTemplate db){lockGraph(db,true);}
    // Only the offline restore CLI may omit a table that did not exist at
    // the snapshot's schema release. Live deletion/verification is strict.
    static void lockGraph(JdbcTemplate db,boolean sessionsPresent){
        db.execute("SET LOCAL lock_timeout = '5s'");
        db.execute("SET LOCAL search_path = public, pg_catalog");
        db.execute("LOCK TABLE members, family_access, audit_events, deleted_accounts, backup_safety, "+
            String.join(", ",OWNER_TABLES)+(sessionsPresent?", auth_sessions":"")+" IN SHARE ROW EXCLUSIVE MODE");
        var expected=new HashSet<>(MEMBER_REFERENCES);
        if(!sessionsPresent)expected.remove("auth_sessions:member_id");
        if(!new HashSet<>(db.queryForList(FK_INVENTORY,String.class)).equals(expected))
            throw fail(HttpStatus.CONFLICT,"Account deletion is temporarily unavailable");
    }
    static void validateGraph(JdbcTemplate db,long id){
        // Existing single-column foreign keys can SET NULL or CASCADE across
        // malformed legacy ownership links. Refuse rather than touch another owner.
        guard(db,"personal_notes","task_id","planner_tasks",id);
        guard(db,"personal_notes","topic_id","planner_topics",id);
        guard(db,"personal_notes","goal_id","planner_goals",id);
        guard(db,"planner_topics","parent_id","planner_topics",id);
        guard(db,"planner_tasks","topic_id","planner_topics",id);
        guard(db,"planner_tasks","goal_id","planner_goals",id);
        guard(db,"planner_tasks","recurrence_parent_id","planner_tasks",id);
        guard(db,"planner_habit_logs","habit_id","planner_habits",id);
        guard(db,"planner_goal_milestones","goal_id","planner_goals",id);
        guard(db,"planner_sessions","topic_id","planner_topics",id);
    }
    static void purge(JdbcTemplate db,long id){purge(db,id,true);}
    static void purge(JdbcTemplate db,long id,boolean sessionsPresent){
        if(sessionsPresent)db.update("DELETE FROM auth_sessions WHERE member_id=?",id);
        db.update("DELETE FROM family_access WHERE owner_id=? OR recipient_id=?",id,id);
        for(String table:OWNER_TABLES)db.update("DELETE FROM "+table+" WHERE owner_id=?",id);
        db.update("DELETE FROM audit_events WHERE actor_id=?",id);
        if(db.update("DELETE FROM members WHERE id=? AND NOT admin",id)!=1)
            throw fail(HttpStatus.CONFLICT,"Account deletion is temporarily unavailable");
    }
    private static void guard(JdbcTemplate db,String child,String column,String parent,long id){
        if(Boolean.TRUE.equals(db.queryForObject("SELECT EXISTS (SELECT 1 FROM "+child+" c JOIN "+parent+
            " p ON c."+column+"=p.id WHERE c.owner_id<>p.owner_id AND (c.owner_id=? OR p.owner_id=?))",Boolean.class,id,id)))
            throw fail(HttpStatus.CONFLICT,"Account deletion is temporarily unavailable");
    }
}
