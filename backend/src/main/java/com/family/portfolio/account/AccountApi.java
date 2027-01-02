package com.family.portfolio.account;

import com.family.portfolio.shared.ApiErrors;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
@Tag(name="Authentication")
public class AccountApi {
 private final JdbcTemplate db;
 private final Accounts accounts;

 public AccountApi(JdbcTemplate db,Accounts accounts){this.db=db;this.accounts=accounts;}

 public record Login(String username,String password){}


 @PostMapping("/login") @Operation(summary="Sign in and issue an eight-hour bearer session") public Map<String,Object> login(@RequestBody Login req,jakarta.servlet.http.HttpServletRequest request){
  String user=accounts.clean(req.username(),254).toLowerCase(Locale.ROOT);accounts.limit("ip:"+request.getRemoteAddr());accounts.limit("user:"+user);var rows=db.queryForList("SELECT id,pass_hash,session_epoch FROM members WHERE (username=? OR login_email=?) AND NOT blocked",user,user);
  if(rows.isEmpty()||!accounts.verify(req.password(),(String)rows.get(0).get("pass_hash")))throw ApiErrors.fail(HttpStatus.UNAUTHORIZED,"Invalid credentials");
  return start(rows.get(0));
 }
 Map<String,Object> start(Map<String,Object> row){
  long id=((Number)row.get("id")).longValue();String token=accounts.newToken();
  long epoch=((Number)row.get("session_epoch")).longValue();
  Accounts.Member current=accounts.startSession(id,epoch,token);
  accounts.audit(id,"LOGIN","");return Map.of("token",token,"member",current);
 }
 @PostMapping("/logout") @Operation(summary="Revoke the current bearer session") public Map<String,Boolean> logout(@RequestHeader(value="Authorization",required=false) String a){Accounts.Member m=accounts.identity(a);accounts.revokeSession(a);accounts.audit(m.id(),"LOGOUT","");return Map.of("ok",true);}
 @GetMapping("/me") @Operation(summary="Resolve an active bearer session") public Accounts.Member me(@RequestHeader(value="Authorization",required=false) String a){return accounts.identity(a);}
}
