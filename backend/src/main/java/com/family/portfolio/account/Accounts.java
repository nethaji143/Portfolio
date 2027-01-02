package com.family.portfolio.account;

import com.family.portfolio.shared.ApiErrors;
import java.security.*;
import java.time.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
import org.springframework.scheduling.annotation.Scheduled;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class Accounts {
 private final JdbcTemplate db;
 private final SecureRandom random=new SecureRandom();
 private final Map<String,Attempt> attempts=new HashMap<>();
 private record Attempt(int count,Instant until){}
 public record Member(long id,String username,String name,boolean admin){}

 public Accounts(JdbcTemplate db){this.db=db;}

 synchronized void limit(String key){limit(key,10,Duration.ofMinutes(5));}
 synchronized void limit(String key,int maximum,Duration window){
  Instant now=Instant.now();attempts.entrySet().removeIf(e->e.getValue().until().isBefore(now));
  Attempt a=attempts.get(key);
  if(a!=null && a.count()>=maximum)throw ApiErrors.fail(HttpStatus.TOO_MANY_REQUESTS,"Retry later");
  if(a==null && attempts.size()>=10000)throw ApiErrors.fail(HttpStatus.TOO_MANY_REQUESTS,"Retry later");
  attempts.put(key,new Attempt(a==null?1:a.count()+1,a==null?now.plus(window):a.until()));
 }
 public void audit(long owner,String action,String target){
  // Lock the existing actor while recording an event. A request racing account
  // deletion cannot recreate an audit reference after that member is gone.
  db.update("INSERT INTO audit_events(actor_id,action,target) SELECT id,?,? FROM members WHERE id=? FOR KEY SHARE",action,target,owner);
 }
 // The database trigger revokes sessions atomically on block/reset; account
 // deletion explicitly deletes its session rows in the ownership transaction.
 static String tokenHash(String token){
  try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));}
  catch(NoSuchAlgorithmException e){throw new IllegalStateException(e);}
 }
 static final String ISSUE_SESSION="""
     WITH eligible AS (
       SELECT id,username,display_name,admin FROM members
       WHERE id=? AND session_epoch=? AND NOT blocked FOR SHARE
     ), inserted AS (
       INSERT INTO auth_sessions(token_hash,member_id,created_at,last_used_at,expires_at)
       SELECT ?,id,statement_timestamp(),statement_timestamp(),statement_timestamp()+interval '8 hours' FROM eligible
       RETURNING member_id
     )
     SELECT e.id,e.username,e.display_name,e.admin FROM eligible e JOIN inserted i ON e.id=i.member_id
     """;
 // Both the normal timestamp-writing check and the export snapshot use
 // the same eligibility predicate. No session can be extended by either.
 private static final String SESSION_MATCH="s.token_hash=? AND s.member_id=m.id AND NOT m.blocked AND s.expires_at>statement_timestamp()";
 static final String AUTHENTICATE_SESSION="""
     UPDATE auth_sessions s SET last_used_at=GREATEST(s.last_used_at,statement_timestamp())
     FROM members m WHERE %s
     RETURNING m.id,m.username,m.display_name,m.admin
     """.formatted(SESSION_MATCH);
 static final String READ_SESSION="""
     SELECT m.id,m.username,m.display_name,m.admin
     FROM auth_sessions s, members m WHERE %s
     """.formatted(SESSION_MATCH);
 Member startSession(long id,long epoch,String token){
  return db.query(ISSUE_SESSION,(r,i)->new Member(r.getLong("id"),r.getString("username"),r.getString("display_name"),r.getBoolean("admin")),id,epoch,tokenHash(token))
      .stream().findFirst().orElseThrow(()->ApiErrors.fail(HttpStatus.UNAUTHORIZED,"Sign in"));
 }
 void revokeSession(String authorization){
  db.update("DELETE FROM auth_sessions WHERE token_hash=?",tokenHash(authorization.substring(7)));
 }
 @Scheduled(fixedDelay=300000, initialDelay=300000)
 public void cleanExpiredSessions(){
  db.update("DELETE FROM auth_sessions WHERE expires_at<=statement_timestamp()");
 }
 public String currency(long owner){return db.queryForObject("SELECT currency FROM members WHERE id=?",String.class,owner).trim();}
 String clean(String v,int max){v=v==null?"":v.strip(); if(v.length()>max)throw ApiErrors.bad("Text too long");return v;}
 String email(String raw){
  String value=clean(raw,254).toLowerCase(Locale.ROOT);
  if(!value.matches("[a-z0-9._+%-]+@[a-z0-9.-]+[.][a-z]{2,63}"))throw ApiErrors.bad("Invalid email");
  return value;
 }
 String username(String v){v=clean(v,64).toLowerCase(Locale.ROOT);if(!v.matches("[a-z0-9_.-]{3,64}"))throw ApiErrors.bad("Invalid username");return v;}
 String password(String v){if(v==null||v.length()<12||v.length()>128)throw ApiErrors.bad("Password must be 12–128 characters");return v;}
 private String hash(String secret,byte[] salt){
  try{byte[] key=SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(new PBEKeySpec(secret.toCharArray(),salt,600000,256)).getEncoded();return Base64.getEncoder().encodeToString(key);}
  catch(Exception e){throw new IllegalStateException(e);}
 }
 String createHash(String secret){byte[] salt=new byte[16];random.nextBytes(salt);return Base64.getEncoder().encodeToString(salt)+":"+hash(secret,salt);}
 String newToken(){byte[] buf=new byte[32];random.nextBytes(buf);return Base64.getUrlEncoder().withoutPadding().encodeToString(buf);}
 boolean verify(String secret,String saved){if(secret==null||secret.length()>128)return false;String[] p=saved.split(":");return MessageDigest.isEqual(hash(secret,Base64.getDecoder().decode(p[0])).getBytes(java.nio.charset.StandardCharsets.US_ASCII),p[1].getBytes(java.nio.charset.StandardCharsets.US_ASCII));}
 public Member auth(String header){return personal(identity(header));}
 // Only used to revalidate an already authenticated export within its
 // consistent read-only snapshot. Normal authentication still records last use.
 Member authSnapshot(String header){return personal(resolveSession(header,READ_SESSION));}
 private Member personal(Member m){
  if(m.admin())throw ApiErrors.fail(HttpStatus.FORBIDDEN,"Administrator session");
  return m;
 }
 public Member identity(String header){return resolveSession(header,AUTHENTICATE_SESSION);}
 private Member resolveSession(String header,String query){
  if(header==null||header.length()>100||!header.startsWith("Bearer "))throw ApiErrors.fail(HttpStatus.UNAUTHORIZED,"Sign in");
  return db.query(query,(r,i)->new Member(r.getLong("id"),r.getString("username"),r.getString("display_name"),r.getBoolean("admin")),tokenHash(header.substring(7)))
      .stream().findFirst().orElseThrow(()->ApiErrors.fail(HttpStatus.UNAUTHORIZED,"Session expired"));
 }
 public List<Map<String,Object>> entries(String header,String scope){
  Member m=auth(header);long id=m.id();String where=switch(scope){case "mine"->"e.owner_id=?";case "family"->"e.owner_id=?";default->throw ApiErrors.fail(HttpStatus.BAD_REQUEST,"Invalid scope");};
  return db.queryForList("SELECT e.*,m.display_name AS owner_name FROM entries e JOIN members m ON m.id=e.owner_id WHERE "+where+" ORDER BY updated_at DESC",id);
 }
 public void ensureAdmin(){
  if(db.queryForObject("SELECT count(*) FROM members",Long.class)==0){
   String pw=System.getenv("PORTFOLIO_ADMIN_PASSWORD");String user=username(System.getenv().getOrDefault("PORTFOLIO_ADMIN_USER","admin"));
   db.update("INSERT INTO members(username,display_name,pass_hash,admin) VALUES (?,?,?,true)",user,"Family administrator",createHash(password(pw)));
  }
 }
}
