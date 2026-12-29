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

 private static String clean(String s,int max){s=s==null?"":s.strip();if(s.length()>max)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid profile field");return s;}
 @GetMapping("/profile") public Map<String,Object> profile(@RequestHeader(value="Authorization",required=false) String a){
  return db.queryForMap("SELECT id,username,display_name AS name,email,phone,country,currency,admin,false AS family_view FROM members WHERE id=?",accounts.auth(a).id());
 }
 @PutMapping("/profile") public Map<String,Object> update(@RequestHeader(value="Authorization",required=false) String a,@RequestBody Profile p){
  long id=accounts.auth(a).id();String name=clean(p.name(),100),email=clean(p.email(),254),phone=clean(p.phone(),40),country=clean(p.country(),2).toUpperCase(Locale.ROOT),currency=clean(p.currency(),3).toUpperCase(Locale.ROOT);
  if(name.isBlank()||!Set.of(Locale.getISOCountries()).contains(country)||Currency.getAvailableCurrencies().stream().noneMatch(c->c.getCurrencyCode().equals(currency)))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Name, ISO country and currency required");
  db.update("UPDATE members SET display_name=?,email=?,phone=?,country=?,currency=? WHERE id=?",name,email,phone,country,currency,id);
  accounts.audit(id,"PROFILE_UPDATE","");return profile(a);
 }
 @GetMapping("/version") public Map<String,String> version(){return Map.of("version","0.5.0");}
}
