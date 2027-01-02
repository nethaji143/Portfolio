package com.family.portfolio.account;

import java.io.IOException;
import java.sql.Timestamp;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** Offline operator CLI in the existing app image; never starts a web server. */
public final class BackupSafetyCli {
    private BackupSafetyCli(){}
    private interface Operation {void run(JdbcTemplate db) throws IOException;}
    private static void transaction(String name,Operation op){
        if(!name.equals("portfolio")&&!name.matches("portfolio_restore_[0-9]+_[0-9]+"))
            throw new IllegalArgumentException("Invalid database name");
        var ds=new DriverManagerDataSource("jdbc:postgresql://db:5432/"+name,"portfolio",System.getenv("POSTGRES_PASSWORD"));
        var db=new JdbcTemplate(ds);
        new TransactionTemplate(new DataSourceTransactionManager(ds)).executeWithoutResult(status->{
            try{op.run(db);}catch(IOException e){throw new IllegalStateException("Backup safety verification failed",e);}
        });
    }
    private static void init() {
        transaction("portfolio",db->{
            AccountDeletionService.lockGraph(db);
            var identity=db.queryForObject("SELECT journal_id FROM backup_safety WHERE singleton AND NOT initialized",UUID.class);
            if(identity==null||!DeletionJournal.tombstones(db).isEmpty())throw new IOException("Journal initialization refused");
            try(var journal=DeletionJournal.open(true)){
                if(journal.identity()==null)journal.initialize(identity);
                else if(!identity.equals(journal.identity())||!journal.committed().isEmpty())
                    throw new IOException("Existing journal must not be replaced");
                db.update("UPDATE backup_safety SET initialized=true WHERE singleton");
            }
        });
        System.out.println("Deletion journal initialized");
    }
    private static String verifyLive(){
        String[] result={null};
        transaction("portfolio",db->{
            AccountDeletionService.lockGraph(db);
            try(var journal=DeletionJournal.open(false)){
                journal.verifyLive(db);result[0]=journal.digest();
            }
        });
        return result[0];
    }
    private static void repair(String oldHead,String candidate){
        transaction("portfolio",db->{
            AccountDeletionService.lockGraph(db);
            try(var journal=DeletionJournal.openRepair(oldHead,candidate)){
                journal.repairLive(db,oldHead,candidate);
            }
        });
        System.out.println("Approved journal checkpoint repair completed; run verify before resuming");
    }
    private static void approved(DeletionJournal journal,String digest) throws IOException{
        if(digest==null||!digest.matches("[0-9a-f]{64}")||!digest.equals(journal.digest()))
            throw new IOException("Approved independent journal checkpoint does not match");
        journal.committed(); // unresolved intents always refuse disaster recovery
    }
    private static void restore(String target,String expected){
        // The operator shell script requires the app to be stopped. This CLI
        // never promotes a database and only accepts the isolated restore name.
        if(!target.matches("portfolio_restore_[0-9]+_[0-9]+"))throw new IllegalArgumentException("Not an isolated restore target");
        transaction(target,db->{
            boolean sessionsPresent=Boolean.TRUE.equals(db.queryForObject(
                "SELECT to_regclass('public.auth_sessions') IS NOT NULL",Boolean.class));
            if(!sessionsPresent&&Boolean.TRUE.equals(db.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM schema_releases WHERE version='0.9.0')",Boolean.class)))
                throw new IOException("Restored session schema is inconsistent");
            AccountDeletionService.lockGraph(db,sessionsPresent);
            try(var journal=DeletionJournal.open(false)){
                approved(journal,expected);
                journal.checkIdentity(db);
                var deleted=journal.committed();
                // A snapshot with a tombstone absent from the journal is unsafe.
                for(var e:DeletionJournal.tombstones(db).values())
                    if(!e.equals(deleted.get(e.id())))throw new IOException("Restored deletion history is not a journal subset");
                for(var e:deleted.values()){
                    var ids=db.queryForList("SELECT id FROM members WHERE account_uuid=?",Long.class,e.id());
                    for(long id:ids){
                        AccountDeletionService.validateGraph(db,id);
                        AccountDeletionService.purge(db,id,sessionsPresent);
                    }
                    db.update("INSERT INTO deleted_accounts(account_uuid,deleted_at) VALUES(?,?) ON CONFLICT DO NOTHING",
                        e.id(),Timestamp.from(e.time()));
                }
                // Never resurrect bearer credentials from a snapshot, even
                // for users whose records are otherwise retained.
                if(sessionsPresent){
                    db.update("DELETE FROM auth_sessions");
                    if(Boolean.TRUE.equals(db.queryForObject("SELECT EXISTS (SELECT 1 FROM auth_sessions)",Boolean.class)))
                        throw new IOException("Restored sessions were not cleared");
                }
                if(!DeletionJournal.tombstones(db).equals(deleted)||
                    Boolean.TRUE.equals(db.queryForObject("SELECT EXISTS (SELECT 1 FROM members m JOIN deleted_accounts d USING(account_uuid))",Boolean.class)))
                    throw new IOException("Restore verification failed");
            }
        });
        System.out.println("Deletion-safe validation completed; database remains isolated");
    }
    public static void run(String[] args){
        try{
            if(args.length==2&&args[1].equals("init"))init();
            else if(args.length==2&&args[1].equals("verify"))System.out.println(verifyLive());
            else if(args.length==5&&args[1].equals("repair-checkpoint")&&args[2].equals("--owner-approved"))
                repair(args[3],args[4]);
            else if(args.length==3&&args[1].equals("disaster-check")){
                try(var journal=DeletionJournal.open(false)){approved(journal,args[2]);}
                System.out.println(args[2]);
            }
            else if(args.length==4&&args[1].equals("restore"))restore(args[2],args[3]);
            else throw new IllegalArgumentException("Invalid backup safety command");
        }catch(Exception e){
            // No UUIDs, SQL values, credentials or member records in operator logs.
            System.err.println("Backup safety command refused; check journal, schema, checkpoint and database availability.");
            System.exit(1);
        }
    }
}
