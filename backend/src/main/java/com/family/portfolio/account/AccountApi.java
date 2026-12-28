package com.family.portfolio.account;

import com.family.portfolio.shared.ApiErrors;
import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class AccountApi {
 private final JdbcTemplate db;
 private final Accounts accounts;

 public AccountApi(JdbcTemplate db,Accounts accounts){this.db=db;this.accounts=accounts;}

 public record Login(String username,String password){}
 public record NewMember(String username,String name,String password){}

 @PostMapping("/login") public Map<String,Object> login(@RequestBody Login req,jakarta.servlet.http.HttpServletRequest request){
  accounts.sessions.entrySet().removeIf(e->e.getValue().expires().isBefore(Instant.now()));
  String user=accounts.username(req.username());accounts.limit("ip:"+request.getRemoteAddr());accounts.limit("user:"+user);var rows=db.queryForList("SELECT id,pass_hash,session_epoch FROM members WHERE username=? AND NOT blocked",user);
  if(rows.isEmpty()||!accounts.verify(req.password(),(String)rows.get(0).get("pass_hash")))throw ApiErrors.fail(HttpStatus.UNAUTHORIZED,"Invalid credentials");
  long id=((Number)rows.get(0).get("id")).longValue();String token=accounts.newToken();
  long epoch=((Number)rows.get(0).get("session_epoch")).longValue();
  Accounts.Member current=accounts.member(id,epoch);
  accounts.sessions.put(token,new Accounts.Session(id,epoch,Instant.now().plus(Duration.ofHours(8))));accounts.audit(id,"LOGIN","");return Map.of("token",token,"member",current);
 }
 @PostMapping("/logout") public Map<String,Boolean> logout(@RequestHeader(value="Authorization",required=false) String a){Accounts.Member m=accounts.auth(a);accounts.sessions.remove(a.substring(7));accounts.audit(m.id(),"LOGOUT","");return Map.of("ok",true);}
 @GetMapping("/me") public Accounts.Member me(@RequestHeader(value="Authorization",required=false) String a){return accounts.auth(a);}
 @GetMapping("/members") public List<Map<String,Object>> members(@RequestHeader(value="Authorization",required=false) String a){Accounts.Member m=accounts.auth(a);return m.admin()?db.queryForList("SELECT id,username,display_name,admin,family_view,blocked,country,currency FROM members ORDER BY display_name"):db.queryForList("SELECT id,username,display_name,admin FROM members WHERE id=?",m.id());}
 @PostMapping("/members") public Map<String,Boolean> addMember(@RequestHeader(value="Authorization",required=false) String a,@RequestBody NewMember req){
  if(!accounts.auth(a).admin())throw ApiErrors.fail(HttpStatus.FORBIDDEN,"Admin required");
  String name=accounts.clean(req.name(),100);if(name.isEmpty())throw ApiErrors.fail(HttpStatus.BAD_REQUEST,"Name required");
  try{db.update("INSERT INTO members(username,display_name,pass_hash) VALUES (?,?,?)",accounts.username(req.username()),name,accounts.createHash(accounts.password(req.password())));}
  catch(org.springframework.dao.DuplicateKeyException e){throw ApiErrors.fail(HttpStatus.CONFLICT,"Username already exists");}return Map.of("ok",true);
 }
}
