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


 @PostMapping("/login") public Map<String,Object> login(@RequestBody Login req,jakarta.servlet.http.HttpServletRequest request){
  accounts.sessions.entrySet().removeIf(e->e.getValue().expires().isBefore(Instant.now()));
  String user=accounts.clean(req.username(),254).toLowerCase(Locale.ROOT);accounts.limit("ip:"+request.getRemoteAddr());accounts.limit("user:"+user);var rows=db.queryForList("SELECT id,pass_hash,session_epoch FROM members WHERE (username=? OR login_email=?) AND NOT blocked",user,user);
  if(rows.isEmpty()||!accounts.verify(req.password(),(String)rows.get(0).get("pass_hash")))throw ApiErrors.fail(HttpStatus.UNAUTHORIZED,"Invalid credentials");
  return start(rows.get(0));
 }
 Map<String,Object> start(Map<String,Object> row){
  long id=((Number)row.get("id")).longValue();String token=accounts.newToken();
  long epoch=((Number)row.get("session_epoch")).longValue();
  Accounts.Member current=accounts.member(id,epoch);
  accounts.sessions.put(token,new Accounts.Session(id,epoch,Instant.now().plus(Duration.ofHours(8))));accounts.audit(id,"LOGIN","");return Map.of("token",token,"member",current);
 }
 @PostMapping("/logout") public Map<String,Boolean> logout(@RequestHeader(value="Authorization",required=false) String a){Accounts.Member m=accounts.identity(a);accounts.sessions.remove(a.substring(7));accounts.audit(m.id(),"LOGOUT","");return Map.of("ok",true);}
 @GetMapping("/me") public Accounts.Member me(@RequestHeader(value="Authorization",required=false) String a){return accounts.identity(a);}
}
