package com.family.portfolio.finance;

import com.family.portfolio.account.Accounts;
import com.family.portfolio.shared.ApiErrors;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class LegacyEntriesApi {
 private final JdbcTemplate db;
 private final Accounts accounts;

 public LegacyEntriesApi(JdbcTemplate db,Accounts accounts){this.db=db;this.accounts=accounts;}

 public record Entry(String kind,String title,String platform,BigDecimal amount,BigDecimal invested,LocalDate dueDate,String notes,boolean shared){}

 @GetMapping("/entries") public List<Map<String,Object>> entries(@RequestHeader(value="Authorization",required=false) String a,@RequestParam(defaultValue="mine") String scope){
  return accounts.entries(a,scope);
 }
 private Entry validate(Entry e){
  if(e.kind()==null||!Set.of("INVESTMENT","RECEIVABLE","PAYABLE","ASSET").contains(e.kind()))throw ApiErrors.fail(HttpStatus.BAD_REQUEST,"Invalid category");
  String title=clean(e.title(),120);if(title.isEmpty())throw ApiErrors.fail(HttpStatus.BAD_REQUEST,"Title required");
  checkAmount(e.amount());if(e.invested()!=null)checkAmount(e.invested());
  return new Entry(e.kind(),title,clean(e.platform(),100),e.amount(),e.invested(),e.dueDate(),clean(e.notes(),2000),e.shared());
 }
 private String clean(String v,int max){v=v==null?"":v.strip(); if(v.length()>max)throw ApiErrors.fail(HttpStatus.BAD_REQUEST,"Text too long");return v;}
 private void checkAmount(BigDecimal x){if(x==null||x.signum()<0||x.scale()>2||x.compareTo(new BigDecimal("9999999999999999.99"))>0)throw ApiErrors.fail(HttpStatus.BAD_REQUEST,"Invalid amount");}
 @PostMapping("/entries") public Map<String,Boolean> add(@RequestHeader(value="Authorization",required=false) String a,@RequestBody Entry raw){
  long id=accounts.auth(a).id();Entry e=validate(raw);db.update("INSERT INTO entries(owner_id,kind,title,platform,amount,invested,due_date,notes,shared,currency) VALUES(?,?,?,?,?,?,?,?,?,?)",id,e.kind(),e.title(),e.platform(),e.amount(),e.invested(),e.dueDate(),e.notes(),e.shared(),accounts.currency(id));return Map.of("ok",true);
 }
 @PutMapping("/entries/{id}") public Map<String,Boolean> edit(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long id,@RequestBody Entry raw){
  long owner=accounts.auth(a).id();Entry e=validate(raw);int n=db.update("UPDATE entries SET kind=?,title=?,platform=?,amount=?,invested=?,due_date=?,notes=?,shared=?,updated_at=now() WHERE id=? AND owner_id=?",e.kind(),e.title(),e.platform(),e.amount(),e.invested(),e.dueDate(),e.notes(),e.shared(),id,owner);if(n==0)throw ApiErrors.fail(HttpStatus.NOT_FOUND,"Entry not found");return Map.of("ok",true);
 }
 @DeleteMapping("/entries/{id}") public Map<String,Boolean> delete(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long id){long owner=accounts.auth(a).id();if(db.update("DELETE FROM entries WHERE id=? AND owner_id=?",id,owner)==0)throw ApiErrors.fail(HttpStatus.NOT_FOUND,"Entry not found");return Map.of("ok",true);}
}
