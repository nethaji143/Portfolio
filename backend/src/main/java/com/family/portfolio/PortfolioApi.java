package com.family.portfolio;

import java.math.BigDecimal;
import java.time.*;
import java.security.*;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class PortfolioApi {
 private final JdbcTemplate db;
 private final SecureRandom random=new SecureRandom();
 private final Map<String,Session> sessions=new ConcurrentHashMap<>();
 private final Map<String,Attempt> attempts=new HashMap<>();
 private record Attempt(int count, Instant until){}
 private synchronized void limit(String key){
  Instant now=Instant.now();attempts.entrySet().removeIf(e->e.getValue().until().isBefore(now));
  Attempt a=attempts.get(key);
  if(a!=null && a.count()>=10)throw fail(HttpStatus.TOO_MANY_REQUESTS,"Retry later");
  if(a==null && attempts.size()>=10000)throw fail(HttpStatus.TOO_MANY_REQUESTS,"Retry later");
  attempts.put(key,new Attempt(a==null?1:a.count()+1,a==null?now.plusSeconds(300):a.until()));
 }
 void audit(long owner,String action,String target){db.update("INSERT INTO audit_events(actor_id,action,target) VALUES(?,?,?)",owner,action,target);}
 String currency(long owner){return db.queryForObject("SELECT currency FROM members WHERE id=?",String.class,owner).trim();}
 boolean canFamily(Member m){return m.admin() || Boolean.TRUE.equals(db.queryForObject("SELECT family_view FROM members WHERE id=?",Boolean.class,m.id()));}

 private record Session(long id,long epoch,Instant expires){}
 public record Member(long id,String username,String name,boolean admin){}
 public record Login(String username,String password){}
 public record NewMember(String username,String name,String password){}
 public record Entry(String kind,String title,String platform,BigDecimal amount,BigDecimal invested,LocalDate dueDate,String notes,boolean shared){}
 public PortfolioApi(JdbcTemplate db){this.db=db;}
 private ResponseStatusException fail(HttpStatus s,String m){return new ResponseStatusException(s,m);}
 private String clean(String v,int max){v=v==null?"":v.strip(); if(v.length()>max)throw fail(HttpStatus.BAD_REQUEST,"Text too long");return v;}
 private String username(String v){v=clean(v,64).toLowerCase(Locale.ROOT);if(!v.matches("[a-z0-9_.-]{3,64}"))throw fail(HttpStatus.BAD_REQUEST,"Invalid username");return v;}
 private String password(String v){if(v==null||v.length()<12||v.length()>128)throw fail(HttpStatus.BAD_REQUEST,"Password must be 12–128 characters");return v;}
 private String hash(String secret,byte[] salt){
  try{byte[] key=SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(new PBEKeySpec(secret.toCharArray(),salt,600000,256)).getEncoded();return Base64.getEncoder().encodeToString(key);}
  catch(Exception e){throw new IllegalStateException(e);}
 }
 private String createHash(String secret){byte[] salt=new byte[16];random.nextBytes(salt);return Base64.getEncoder().encodeToString(salt)+":"+hash(secret,salt);}
 private boolean verify(String secret,String saved){if(secret==null||secret.length()>128)return false;String[] p=saved.split(":");return MessageDigest.isEqual(hash(secret,Base64.getDecoder().decode(p[0])).getBytes(java.nio.charset.StandardCharsets.US_ASCII),p[1].getBytes(java.nio.charset.StandardCharsets.US_ASCII));}
 @Bean ApplicationRunner bootstrap(){return args->{
  if(db.queryForObject("SELECT count(*) FROM members",Long.class)==0){
   String pw=System.getenv("PORTFOLIO_ADMIN_PASSWORD");String user=username(System.getenv().getOrDefault("PORTFOLIO_ADMIN_USER","admin"));
   db.update("INSERT INTO members(username,display_name,pass_hash,admin) VALUES (?,?,?,true)",user,"Family administrator",createHash(password(pw)));
  }
 };}
 private Member member(long id,long epoch){return db.query("SELECT id,username,display_name,admin FROM members WHERE id=? AND session_epoch=? AND NOT blocked", (r,i)->new Member(r.getLong("id"),r.getString("username"),r.getString("display_name"),r.getBoolean("admin")),id,epoch).stream().findFirst().orElseThrow(()->fail(HttpStatus.UNAUTHORIZED,"Sign in"));}
 Member auth(String header){
  if(header==null||header.length()>100||!header.startsWith("Bearer "))throw fail(HttpStatus.UNAUTHORIZED,"Sign in");
  Session s=sessions.get(header.substring(7));if(s==null||s.expires().isBefore(Instant.now()))throw fail(HttpStatus.UNAUTHORIZED,"Session expired");return member(s.id(),s.epoch());
 }
 @PostMapping("/login") public Map<String,Object> login(@RequestBody Login req,jakarta.servlet.http.HttpServletRequest request){
  sessions.entrySet().removeIf(e->e.getValue().expires().isBefore(Instant.now()));
  String user=username(req.username());limit("ip:"+request.getRemoteAddr());limit("user:"+user);var rows=db.queryForList("SELECT id,pass_hash,session_epoch FROM members WHERE username=? AND NOT blocked",user);
  if(rows.isEmpty()||!verify(req.password(),(String)rows.get(0).get("pass_hash")))throw fail(HttpStatus.UNAUTHORIZED,"Invalid credentials");
  long id=((Number)rows.get(0).get("id")).longValue();byte[] buf=new byte[32];random.nextBytes(buf);String token=Base64.getUrlEncoder().withoutPadding().encodeToString(buf);
  long epoch=((Number)rows.get(0).get("session_epoch")).longValue();
  Member current=member(id,epoch);
  sessions.put(token,new Session(id,epoch,Instant.now().plus(Duration.ofHours(8))));audit(id,"LOGIN","");return Map.of("token",token,"member",current);
 }
 @PostMapping("/logout") public Map<String,Boolean> logout(@RequestHeader(value="Authorization",required=false) String a){Member m=auth(a);sessions.remove(a.substring(7));audit(m.id(),"LOGOUT","");return Map.of("ok",true);}
 @GetMapping("/me") public Member me(@RequestHeader(value="Authorization",required=false) String a){return auth(a);}
 @GetMapping("/members") public List<Map<String,Object>> members(@RequestHeader(value="Authorization",required=false) String a){Member m=auth(a);return m.admin()?db.queryForList("SELECT id,username,display_name,admin,family_view,blocked,country,currency FROM members ORDER BY display_name"):db.queryForList("SELECT id,username,display_name,admin FROM members WHERE id=?",m.id());}
 @PostMapping("/members") public Map<String,Boolean> addMember(@RequestHeader(value="Authorization",required=false) String a,@RequestBody NewMember req){
  if(!auth(a).admin())throw fail(HttpStatus.FORBIDDEN,"Admin required");
  String name=clean(req.name(),100);if(name.isEmpty())throw fail(HttpStatus.BAD_REQUEST,"Name required");
  try{db.update("INSERT INTO members(username,display_name,pass_hash) VALUES (?,?,?)",username(req.username()),name,createHash(password(req.password())));}
  catch(org.springframework.dao.DuplicateKeyException e){throw fail(HttpStatus.CONFLICT,"Username already exists");}return Map.of("ok",true);
 }
 @GetMapping("/entries") public List<Map<String,Object>> entries(@RequestHeader(value="Authorization",required=false) String a,@RequestParam(defaultValue="mine") String scope){
  Member m=auth(a);long id=m.id();String where=switch(scope){case "mine"->"e.owner_id=?";case "family"->canFamily(m)?"(e.owner_id=? OR true)":"e.owner_id=?";default->throw fail(HttpStatus.BAD_REQUEST,"Invalid scope");};
  return db.queryForList("SELECT e.*,m.display_name AS owner_name FROM entries e JOIN members m ON m.id=e.owner_id WHERE "+where+" ORDER BY updated_at DESC",id);
 }
 private Entry validate(Entry e){
  if(e.kind()==null||!Set.of("INVESTMENT","RECEIVABLE","PAYABLE","ASSET").contains(e.kind()))throw fail(HttpStatus.BAD_REQUEST,"Invalid category");
  String title=clean(e.title(),120);if(title.isEmpty())throw fail(HttpStatus.BAD_REQUEST,"Title required");
  checkAmount(e.amount());if(e.invested()!=null)checkAmount(e.invested());
  return new Entry(e.kind(),title,clean(e.platform(),100),e.amount(),e.invested(),e.dueDate(),clean(e.notes(),2000),e.shared());
 }
 private void checkAmount(BigDecimal x){if(x==null||x.signum()<0||x.scale()>2||x.compareTo(new BigDecimal("9999999999999999.99"))>0)throw fail(HttpStatus.BAD_REQUEST,"Invalid amount");}
 @PostMapping("/entries") public Map<String,Boolean> add(@RequestHeader(value="Authorization",required=false) String a,@RequestBody Entry raw){
  long id=auth(a).id();Entry e=validate(raw);db.update("INSERT INTO entries(owner_id,kind,title,platform,amount,invested,due_date,notes,shared,currency) VALUES(?,?,?,?,?,?,?,?,?,?)",id,e.kind(),e.title(),e.platform(),e.amount(),e.invested(),e.dueDate(),e.notes(),e.shared(),currency(id));return Map.of("ok",true);
 }
 @PutMapping("/entries/{id}") public Map<String,Boolean> edit(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long id,@RequestBody Entry raw){
  long owner=auth(a).id();Entry e=validate(raw);int n=db.update("UPDATE entries SET kind=?,title=?,platform=?,amount=?,invested=?,due_date=?,notes=?,shared=?,updated_at=now() WHERE id=? AND owner_id=?",e.kind(),e.title(),e.platform(),e.amount(),e.invested(),e.dueDate(),e.notes(),e.shared(),id,owner);if(n==0)throw fail(HttpStatus.NOT_FOUND,"Entry not found");return Map.of("ok",true);
 }
 @DeleteMapping("/entries/{id}") public Map<String,Boolean> delete(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long id){long owner=auth(a).id();if(db.update("DELETE FROM entries WHERE id=? AND owner_id=?",id,owner)==0)throw fail(HttpStatus.NOT_FOUND,"Entry not found");return Map.of("ok",true);}
}
