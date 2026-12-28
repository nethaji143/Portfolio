package com.family.portfolio.finance;

import com.family.portfolio.account.Accounts;
import com.family.portfolio.shared.ApiErrors;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import java.math.*;
import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class FinanceService {
 public record Field(String key,String label,String type,boolean required,List<String> choices){}
 public record Module(String key,String title,String label,String provider,List<Field> fields){}
 public record Input(String module,String label,String provider,Map<String,Object> data){}
 private static Field f(String k,String l,String t,boolean r,String... options){return new Field(k,l,t,r,List.of(options));}
 public static final List<Module> MODULES=List.of(
  new Module("BANK","Bank accounts","Bank / account name","Account type",List.of(f("balance","Current balance","money",true),f("last4","Account last four digits","text",false))),
  new Module("STOCK","Stocks","Stock / symbol","Broker",List.of(f("quantity","Quantity","decimal",true),f("average","Average buy price","decimal",true),f("price","Current market price","decimal",false),f("symbol","Exchange ticker (optional)","text",false))),
  new Module("CRYPTO","Crypto","Coin / token","Exchange",List.of(f("quantity","Quantity (exclude separately counted staking)","decimal",true),f("invested","Total invested","money",false),f("price","Current unit price","decimal",false),f("symbol","Coin symbol","text",false))),
  new Module("STAKING","Crypto staking","Coin / token","Platform",List.of(f("quantity","Staked quantity","decimal",true),f("invested","Original cost","money",false),f("price","Current unit price","decimal",false),f("start","Start date","date",true),f("maturity","Maturity date","date",true),f("rate","Annual reward rate (%)","decimal",false),f("earned","Confirmed rewards (quantity)","decimal",false),f("withdrawn","Withdrawn rewards (quantity)","decimal",false),f("status","Status","select",true,"ACTIVE","MATURED","WITHDRAWN"),f("separate","Count principal separately from spot holdings","boolean",false))),
  new Module("FUND","Mutual funds","Scheme name","Fund house / broker",List.of(f("invested","Total invested","money",true),f("units","Units","decimal",false),f("nav","Current NAV","decimal",false),f("schemeCode","AMFI scheme code","text",false))),
  new Module("LOAN","Loans","Loan name","Bank / lender",List.of(f("type","Loan type","select",true,"GOLD","PERSONAL","SHG","HOME","OTHER"),f("principal","Original principal","money",true),f("rate","Interest rate (%)","decimal",true),f("period","Rate period","select",true,"ANNUAL","MONTHLY"),f("method","Calculation method","select",true,"REDUCING","SIMPLE"),f("start","Start date","date",true),f("maturity","Maturity date","date",true),f("months","Tenure (months)","integer",false),f("paid","Total paid so far","money",false),f("outstanding","Confirmed outstanding balance","money",false),f("emi","Actual monthly payment","money",false),f("due","Next payment due","date",false),f("status","Status","select",true,"ACTIVE","CLOSED")))
 );
 private final JdbcTemplate db; private final Accounts accounts; private final ObjectMapper json;
 public FinanceService(JdbcTemplate db,Accounts accounts,ObjectMapper json){this.db=db;this.accounts=accounts;this.json=json;}
 public static Module spec(String key){return MODULES.stream().filter(m->m.key().equals(key)).findFirst().orElseThrow(()->ApiErrors.bad("Unknown module"));}
 public static String str(Object o){return o==null?"":o.toString().strip();}
 private static String limited(Object o,int max,boolean required){String s=str(o);if(s.length()>max||required&&s.isEmpty())throw ApiErrors.bad("Required / invalid text field");return s;}
 static BigDecimal number(Map<String,Object>d,String k){Object o=d.get(k);return o==null||str(o).isEmpty()?null:new BigDecimal(str(o));}
 static BigDecimal zero(Map<String,Object>d,String k){BigDecimal b=number(d,k);return b==null?BigDecimal.ZERO:b;}
 public static Input validate(Input i){
  if(i==null)throw ApiErrors.bad("Missing item");
  Module spec=spec(i.module());Map<String,Object> raw=i.data()==null?Map.of():i.data(), data=new LinkedHashMap<>();
  if(!spec.fields().stream().map(Field::key).collect(java.util.stream.Collectors.toSet()).containsAll(raw.keySet()))throw ApiErrors.bad("Unexpected field");
  for(Field f:spec.fields()){
   String s=str(raw.get(f.key()));if(s.isEmpty()){if(f.required())throw ApiErrors.bad(f.label()+" required");continue;}
   try{
    Object v=switch(f.type()){
     case "money","decimal","integer" -> {BigDecimal b=new BigDecimal(s);int scale=f.type().equals("money")?2:f.type().equals("integer")?0:12;if(b.signum()<0||b.precision()>30||b.scale()>scale||b.compareTo(new BigDecimal("1000000000000000"))>0)throw new IllegalArgumentException();yield b;}
     case "date" -> {LocalDate date=LocalDate.parse(s);if(date.getYear()<1900||date.getYear()>2200)throw new IllegalArgumentException();yield date.toString();}
     case "select" -> {if(!f.choices().contains(s))throw new IllegalArgumentException();yield s;}
     case "boolean" -> {if(!s.equals("true")&&!s.equals("false"))throw new IllegalArgumentException();yield Boolean.valueOf(s);}
     default -> limited(s,120,false);
    };data.put(f.key(),v);
   }catch(RuntimeException ex){throw ApiErrors.bad("Invalid "+f.label());}
  }
  if(data.containsKey("start")&&data.containsKey("maturity")&&LocalDate.parse(str(data.get("maturity"))).isBefore(LocalDate.parse(str(data.get("start")))))throw ApiErrors.bad("Maturity precedes start");
  if(data.containsKey("rate")&&number(data,"rate").compareTo(BigDecimal.valueOf(1000))>0)throw ApiErrors.bad("Rate exceeds limit");
  if(data.containsKey("months")&&(number(data,"months").compareTo(BigDecimal.ONE)<0||number(data,"months").compareTo(BigDecimal.valueOf(600))>0))throw ApiErrors.bad("Tenure must be 1–600 months");
  if(data.containsKey("last4")&&!str(data.get("last4")).matches("[0-9]{4}"))throw ApiErrors.bad("Use last four digits only");
  if(i.module().equals("STAKING")&&zero(data,"withdrawn").compareTo(zero(data,"earned"))>0)throw ApiErrors.bad("Withdrawn reward exceeds confirmed rewards");
  if(i.module().equals("LOAN")&&"CLOSED".equals(data.get("status"))&&zero(data,"outstanding").signum()!=0)throw ApiErrors.bad("Closed loan cannot have outstanding balance");
  return new Input(i.module(),limited(i.label(),160,true),limited(i.provider(),120,false),data);
 }
 public static Map<String,Object> calculate(String module,Map<String,Object>d,LocalDate today){
  Map<String,Object> r=new LinkedHashMap<>();BigDecimal current=null,invested=null;
  switch(module){
   case "BANK" -> current=number(d,"balance");
   case "STOCK" -> {invested=FinanceMath.value(number(d,"quantity"),number(d,"average"));if(number(d,"price")!=null)current=FinanceMath.value(number(d,"quantity"),number(d,"price"));}
   case "CRYPTO" -> {invested=number(d,"invested");if(number(d,"price")!=null)current=FinanceMath.value(number(d,"quantity"),number(d,"price"));}
   case "FUND" -> {invested=number(d,"invested");if(number(d,"units")!=null&&number(d,"nav")!=null)current=FinanceMath.value(number(d,"units"),number(d,"nav"));}
   case "STAKING" -> {
    invested=number(d,"invested");long days=java.time.temporal.ChronoUnit.DAYS.between(LocalDate.parse(str(d.get("start"))),LocalDate.parse(str(d.get("maturity"))));
    r.put("daysRemaining",Math.max(0,java.time.temporal.ChronoUnit.DAYS.between(today,LocalDate.parse(str(d.get("maturity"))))));
    BigDecimal confirmed=zero(d,"earned").subtract(zero(d,"withdrawn"));
    r.put("confirmedRewardQuantity",confirmed);boolean withdrawn="WITHDRAWN".equals(d.get("status"));
    if(!withdrawn&&number(d,"price")!=null)current=FinanceMath.value(number(d,"quantity").add(confirmed),number(d,"price"));
    if(!withdrawn&&number(d,"rate")!=null){BigDecimal expected=number(d,"quantity").multiply(number(d,"rate")).multiply(BigDecimal.valueOf(days)).divide(BigDecimal.valueOf(36500),12,RoundingMode.HALF_UP);r.put("projectedRewardQuantity",expected);if(number(d,"price")!=null)r.put("projectedMaturityValue",FinanceMath.value(number(d,"quantity").add(expected),number(d,"price")));}
    r.put("includedInAssets",!withdrawn&&Boolean.TRUE.equals(d.get("separate")));
   }
   case "LOAN" -> {
    current="CLOSED".equals(d.get("status"))?BigDecimal.ZERO:number(d,"outstanding");
    BigDecimal principal=number(d,"principal"),monthly=FinanceMath.monthlyRate(number(d,"rate"),str(d.get("period")));
    r.put("monthlyRatePercent",monthly.multiply(BigDecimal.valueOf(100)).setScale(6,RoundingMode.HALF_UP));
    if(number(d,"months")!=null){int months=number(d,"months").intValueExact();BigDecimal interest,emi;
      if("REDUCING".equals(d.get("method"))){emi=FinanceMath.emi(principal,monthly,months);interest=emi.multiply(BigDecimal.valueOf(months)).subtract(principal).max(BigDecimal.ZERO);}
      else{interest=FinanceMath.money(principal.multiply(monthly).multiply(BigDecimal.valueOf(months)));emi=FinanceMath.money(principal.add(interest).divide(BigDecimal.valueOf(months),MathContext.DECIMAL128));}
      r.put("estimatedMonthlyPayment",emi);r.put("estimatedTotalInterest",interest);r.put("estimatedTotalRepayment",FinanceMath.money(principal.add(interest)));
    }
    r.put("daysToMaturity",java.time.temporal.ChronoUnit.DAYS.between(today,LocalDate.parse(str(d.get("maturity")))));
    if(d.get("due")!=null)r.put("daysToPayment",java.time.temporal.ChronoUnit.DAYS.between(today,LocalDate.parse(str(d.get("due")))));
   }
   default -> throw ApiErrors.bad("Unknown module");
  }
  r.put("currentValue",current);if(invested!=null){r.put("invested",invested);if(current!=null){BigDecimal p=FinanceMath.profit(current,invested);r.put("profitLoss",p);r.put("profitLossPercent",FinanceMath.percent(p,invested));}}return r;
 }
 public String encode(Object d){try{return json.writeValueAsString(d);}catch(Exception e){throw new IllegalStateException(e);}}
 Map<String,Object> decode(Object d){try{return json.readValue(d.toString(),new TypeReference<Map<String,Object>>(){});}catch(Exception e){throw new IllegalStateException(e);}}
 public List<Map<String,Object>> list(Accounts.Member m,String scope,String module){
  if(!Set.of("mine","family").contains(scope))throw ApiErrors.bad("Invalid scope");boolean family=scope.equals("family")&&accounts.canFamily(m);
  if(module!=null)spec(module);
  return db.query("SELECT f.id,f.owner_id,f.module,f.currency,f.label,f.provider,f.data::text AS payload,f.source,f.updated_at,m.display_name AS owner_name FROM financial_items f JOIN members m ON m.id=f.owner_id WHERE (? OR f.owner_id=?) AND (CAST(? AS varchar) IS NULL OR f.module=?) ORDER BY f.updated_at DESC,f.id DESC",
   (rs,n)->{Map<String,Object> row=new LinkedHashMap<>();for(String key:List.of("id","owner_id","module","currency","label","provider","source","updated_at","owner_name"))row.put(key,rs.getObject(key));Map<String,Object> d=decode(rs.getString("payload"));row.put("data",d);row.put("calculated",calculate(rs.getString("module"),d,LocalDate.now(ZoneOffset.UTC)));return row;},family,m.id(),module,module);
 }
 public long add(long owner,Input raw){Input i=validate(raw);return db.queryForObject("INSERT INTO financial_items(owner_id,module,currency,label,provider,data) VALUES(?,?,?,?,?,?::jsonb) RETURNING id",Long.class,owner,i.module(),accounts.currency(owner),i.label(),i.provider(),encode(i.data()));}
 public void update(long owner,long id,Input raw){Input i=validate(raw);if(db.update("UPDATE financial_items SET label=?,provider=?,data=?::jsonb,updated_at=now() WHERE id=? AND owner_id=? AND module=?",i.label(),i.provider(),encode(i.data()),id,owner,i.module())==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND);}
 public void delete(long owner,long id){if(db.update("DELETE FROM financial_items WHERE id=? AND owner_id=?",id,owner)==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND);}
 @Transactional public int importItems(long owner,List<Input> items){for(Input i:items)add(owner,i);return items.size();}
}
