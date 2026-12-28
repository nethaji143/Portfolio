package com.family.portfolio.finance;
import com.family.portfolio.account.Accounts;
import java.util.*;
import java.math.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/finance")
public class FinanceApi {
 private final FinanceService finance;private final Accounts accounts;
 public FinanceApi(FinanceService finance,Accounts accounts){this.finance=finance;this.accounts=accounts;}
 @GetMapping("/modules") public List<FinanceService.Module> modules(@RequestHeader(value="Authorization",required=false) String a){accounts.auth(a);return FinanceService.MODULES;}
 @GetMapping("/items") public List<Map<String,Object>> list(@RequestHeader(value="Authorization",required=false) String a,@RequestParam(defaultValue="mine") String scope,@RequestParam(required=false) String module){return finance.list(accounts.auth(a),scope,module);}
 @PostMapping("/items") public Map<String,Long> add(@RequestHeader(value="Authorization",required=false) String a,@RequestBody FinanceService.Input i){return Map.of("id",finance.add(accounts.auth(a).id(),i));}
 @PutMapping("/items/{id}") public Map<String,Boolean> update(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long id,@RequestBody FinanceService.Input i){finance.update(accounts.auth(a).id(),id,i);return Map.of("ok",true);}
 @DeleteMapping("/items/{id}") public Map<String,Boolean> delete(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long id){finance.delete(accounts.auth(a).id(),id);return Map.of("ok",true);}
 @PostMapping("/calculate") public Map<String,Object> calculate(@RequestHeader(value="Authorization",required=false) String a,@RequestBody FinanceService.Input raw){accounts.auth(a);var i=FinanceService.validate(raw);return FinanceService.calculate(i.module(),i.data(),java.time.LocalDate.now(java.time.ZoneOffset.UTC));}
 @GetMapping("/dashboard") public Map<String,Object> dashboard(@RequestHeader(value="Authorization",required=false) String a,@RequestParam(defaultValue="mine") String scope){
  var m=accounts.auth(a);var rows=finance.list(m,scope,null);var totals=new TreeMap<String,Map<String,BigDecimal>>();int unknown=0;var reminders=new ArrayList<Map<String,Object>>();
  for(var entry:accounts.entries(a,scope)){String c=entry.get("currency").toString().trim();var t=totals.computeIfAbsent(c,k->new TreeMap<>());String key=entry.get("kind").toString().equals("PAYABLE")?"liabilities":"assets";t.merge(key,new BigDecimal(entry.get("amount").toString()),BigDecimal::add);}
  for(var row:rows){String module=row.get("module").toString(),c=row.get("currency").toString().trim();Map<?,?> calc=(Map<?,?>)row.get("calculated");var t=totals.computeIfAbsent(c,k->new TreeMap<>());Object value=calc.get("currentValue");
   Map<?,?> data=(Map<?,?>)row.get("data");
   if(module.equals("LOAN")&&!"CLOSED".equals(data.get("status"))){
    for(String k:List.of("daysToPayment","daysToMaturity"))if(calc.get(k) instanceof Number n&&n.longValue()<=30)reminders.add(Map.of("label",row.get("label"),"kind",k,"days",n,"owner",row.get("owner_name")));
   }else if(module.equals("STAKING")&&!"WITHDRAWN".equals(data.get("status"))&&calc.get("daysRemaining") instanceof Number n&&n.longValue()<=30)reminders.add(Map.of("label",row.get("label"),"kind","stakingMaturity","days",n,"owner",row.get("owner_name")));
if(module.equals("STAKING")&&!Boolean.TRUE.equals(calc.get("includedInAssets")))continue;if(value==null){unknown++;continue;}BigDecimal v=new BigDecimal(value.toString());t.merge(module.equals("LOAN")?"liabilities":"assets",v,BigDecimal::add);t.merge(module,v,BigDecimal::add);}
  for(var t:totals.values()){t.putIfAbsent("assets",BigDecimal.ZERO);t.putIfAbsent("liabilities",BigDecimal.ZERO);t.put("netWorth",t.get("assets").subtract(t.get("liabilities")));}
  return Map.of("currencies",totals,"unvaluedItems",unknown,"reminders",reminders,"notice","Recorded totals only; reconcile legacy entries and overlapping holdings before relying on net worth.");
 }
}
