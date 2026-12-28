package com.family.portfolio.profile;

import com.family.portfolio.account.Accounts;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class ProfileApi {
 private final JdbcTemplate db; private final Accounts accounts;
 public ProfileApi(JdbcTemplate db, Accounts accounts){this.db=db;this.accounts=accounts;}
 record Profile(String name,String email,String phone,String country,String currency){}
 record Permissions(boolean familyView,boolean blocked){}
 private static String clean(String s,int max){s=s==null?"":s.strip();if(s.length()>max)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid profile field");return s;}
 @GetMapping("/profile") public Map<String,Object> profile(@RequestHeader(value="Authorization",required=false) String a){
  return db.queryForMap("SELECT id,username,display_name AS name,email,phone,country,currency,admin,family_view FROM members WHERE id=?",accounts.auth(a).id());
 }
 @PutMapping("/profile") public Map<String,Object> update(@RequestHeader(value="Authorization",required=false) String a,@RequestBody Profile p){
  long id=accounts.auth(a).id();String name=clean(p.name(),100),email=clean(p.email(),254),phone=clean(p.phone(),40),country=clean(p.country(),2).toUpperCase(Locale.ROOT),currency=clean(p.currency(),3).toUpperCase(Locale.ROOT);
  if(name.isBlank()||!Set.of(Locale.getISOCountries()).contains(country)||Currency.getAvailableCurrencies().stream().noneMatch(c->c.getCurrencyCode().equals(currency)))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Name, ISO country and currency required");
  db.update("UPDATE members SET display_name=?,email=?,phone=?,country=?,currency=? WHERE id=?",name,email,phone,country,currency,id);
  accounts.audit(id,"PROFILE_UPDATE","");return profile(a);
 }
 @PutMapping("/members/{id}/permissions") public Map<String,Boolean> permissions(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long id,@RequestBody Permissions p){
  var admin=accounts.auth(a);if(!admin.admin()||admin.id()==id)throw new ResponseStatusException(HttpStatus.FORBIDDEN);
  if(db.update("UPDATE members SET family_view=?,blocked=?,session_epoch=session_epoch+CASE WHEN ? THEN 1 ELSE 0 END WHERE id=? AND NOT admin",p.familyView(),p.blocked(),p.blocked(),id)!=1)throw new ResponseStatusException(HttpStatus.NOT_FOUND);
  accounts.audit(admin.id(),"MEMBER_PERMISSION",Long.toString(id));return Map.of("ok",true);
 }
 @GetMapping("/version") public Map<String,String> version(){return Map.of("version","0.5.0");}
 @GetMapping("/audit") public List<Map<String,Object>> audit(@RequestHeader(value="Authorization",required=false) String a){
  var m=accounts.auth(a);if(!m.admin())throw new ResponseStatusException(HttpStatus.FORBIDDEN);
  return db.queryForList("SELECT actor_id,action,target,created_at FROM audit_events ORDER BY id DESC LIMIT 200");
 }
}
