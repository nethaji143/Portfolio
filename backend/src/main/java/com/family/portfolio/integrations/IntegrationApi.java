package com.family.portfolio.integrations;

import com.family.portfolio.account.Accounts;
import com.family.portfolio.finance.FinanceService;
import com.family.portfolio.shared.ApiErrors;
import tools.jackson.databind.*;
import java.net.*;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;
import java.math.BigDecimal;
import javax.crypto.*;
import javax.crypto.spec.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/connections")
public class IntegrationApi {
 private final JdbcTemplate db;private final Accounts accounts;private final FinanceService finance;private final ObjectMapper json;private final byte[] key;
 private final HttpClient http=HttpClient.newBuilder().connectTimeout(java.time.Duration.ofSeconds(8)).followRedirects(HttpClient.Redirect.NEVER).build();
 private final SecureRandom random=new SecureRandom();
 private final Map<Long,Instant> lastRequest=new java.util.concurrent.ConcurrentHashMap<>();
 public IntegrationApi(JdbcTemplate db,Accounts accounts,FinanceService finance,ObjectMapper json,@Value("${PORTFOLIO_INTEGRATION_KEY:}")String secret){
  this.db=db;this.accounts=accounts;this.finance=finance;this.json=json;
  if(secret.isBlank())key=null;else{key=Base64.getDecoder().decode(secret);if(key.length!=32)throw new IllegalStateException("Integration key must decode to 32 bytes");}
 }
 record Config(String provider,String label,String apiKey,String apiSecret,boolean enabled){}
 record Token(String requestToken){}
 record Lookup(String instrument,String currency){}
 record Confirm(List<FinanceService.Input> rows){}
 private void keyReady(){if(key==null)throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Configure integration encryption key");}
 private String encrypt(long owner,String provider,Map<String,String> fields){keyReady();try{byte[] iv=new byte[12];random.nextBytes(iv);Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,iv));c.updateAAD((owner+":"+provider).getBytes(StandardCharsets.UTF_8));return Base64.getEncoder().encodeToString(iv)+":"+Base64.getEncoder().encodeToString(c.doFinal(json.writeValueAsBytes(fields)));}catch(Exception e){throw new IllegalStateException("Encryption failed");}}
 private JsonNode decrypt(long owner,String provider,String envelope){keyReady();try{String[] parts=envelope.split(":");Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,Base64.getDecoder().decode(parts[0])));c.updateAAD((owner+":"+provider).getBytes(StandardCharsets.UTF_8));return json.readTree(c.doFinal(Base64.getDecoder().decode(parts[1])));}catch(Exception e){throw new ResponseStatusException(HttpStatus.CONFLICT,"Unable to decrypt connection");}}
 private String clean(String s,int max,boolean required){s=s==null?"":s.strip();if(s.length()>max||required&&s.isBlank()||s.chars().anyMatch(Character::isISOControl))throw ApiErrors.bad("Invalid connection field");return s;}
 private Map<String,Object> get(long owner,long id){return db.queryForList("SELECT * FROM api_connections WHERE owner_id=? AND id=?",owner,id).stream().findFirst().orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND));}
 private String provider(Map<String,Object> r){return r.get("provider").toString();}
 private JsonNode credentials(long owner,Map<String,Object> r){return decrypt(owner,provider(r),r.get("secret_envelope").toString());}
 private Map<String,String> config(Config c){
  if(!Set.of("ZERODHA","BINANCE","COINGECKO").contains(c.provider()))throw ApiErrors.bad("Unsupported provider");
  String apiKey=clean(c.apiKey(),500,true),secret=clean(c.apiSecret(),500,!c.provider().equals("COINGECKO"));
  return Map.of("apiKey",apiKey,"apiSecret",secret,"accessToken","");
 }
 @GetMapping public List<Map<String,Object>> list(@RequestHeader(value="Authorization",required=false)String a){return db.queryForList("SELECT id,provider,label,enabled,expires_at,last_sync,status,last_error,updated_at FROM api_connections WHERE owner_id=? ORDER BY id",accounts.auth(a).id());}
 @PostMapping public Map<String,Long> add(@RequestHeader(value="Authorization",required=false)String a,@RequestBody Config c){
  long owner=accounts.auth(a).id();var fields=config(c);
  long id=db.queryForObject("INSERT INTO api_connections(owner_id,provider,label,secret_envelope,enabled) VALUES(?,?,?,?,?) RETURNING id",Long.class,owner,c.provider(),clean(c.label(),120,true),encrypt(owner,c.provider(),fields),c.enabled());
  accounts.audit(owner,"CONNECTION_ADD",c.provider());return Map.of("id",id);
 }
 @PutMapping("/{id}") public Map<String,Boolean> edit(@RequestHeader(value="Authorization",required=false)String a,@PathVariable long id,@RequestBody Config c){
  long owner=accounts.auth(a).id();var old=get(owner,id);if(!provider(old).equals(c.provider()))throw ApiErrors.bad("Provider cannot change");
  if(c.apiKey()==null||c.apiKey().isBlank()){db.update("UPDATE api_connections SET label=?,enabled=?,updated_at=now() WHERE id=? AND owner_id=?",clean(c.label(),120,true),c.enabled(),id,owner);}
  else{db.update("UPDATE api_connections SET label=?,enabled=?,secret_envelope=?,expires_at=NULL,status='NEW',last_error='',updated_at=now() WHERE id=? AND owner_id=?",clean(c.label(),120,true),c.enabled(),encrypt(owner,c.provider(),config(c)),id,owner);}
  return Map.of("ok",true);
 }
 @DeleteMapping("/{id}") public Map<String,Boolean> delete(@RequestHeader(value="Authorization",required=false)String a,@PathVariable long id){long owner=accounts.auth(a).id();get(owner,id);db.update("DELETE FROM api_connections WHERE id=? AND owner_id=?",id,owner);accounts.audit(owner,"CONNECTION_DELETE",Long.toString(id));return Map.of("ok",true);}
 private synchronized void throttle(long id){Instant now=Instant.now();lastRequest.entrySet().removeIf(e->e.getValue().isBefore(now.minusSeconds(60)));Instant last=lastRequest.get(id);if(last!=null&&last.isAfter(now.minusSeconds(5)))throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,"Wait before retry");lastRequest.put(id,now);}
 private String enc(String s){return URLEncoder.encode(s,StandardCharsets.UTF_8);}
 private JsonNode send(HttpRequest r)throws Exception{var response=http.send(r,HttpResponse.BodyHandlers.ofInputStream());try(var input=response.body()){if(response.statusCode()!=200)throw new ProviderFailure(response.statusCode());byte[] b=input.readNBytes(4_000_001);if(b.length>4_000_000)throw new IllegalArgumentException();return json.readTree(b);}}
 private static class ProviderFailure extends Exception {final int status;ProviderFailure(int status){this.status=status;}}
 private HttpRequest.Builder request(String url){return HttpRequest.newBuilder(URI.create(url)).timeout(java.time.Duration.ofSeconds(15));}
 private void requireEnabled(Map<String,Object> row){if(!Boolean.TRUE.equals(row.get("enabled")))throw new ResponseStatusException(HttpStatus.CONFLICT,"Connection disabled");}
 private void failure(long owner,long id,Exception e){String status=e instanceof ProviderFailure p&&(p.status==401||p.status==403)?"RECONNECT_REQUIRED":"ERROR";String detail=e instanceof ProviderFailure p?"Provider HTTP "+p.status:"Provider unavailable or data invalid";db.update("UPDATE api_connections SET status=?,last_error=?,updated_at=now() WHERE owner_id=? AND id=?",status,detail,owner,id);}
 private void ok(long owner,long id){db.update("UPDATE api_connections SET status='CONNECTED',last_sync=now(),last_error='',updated_at=now() WHERE owner_id=? AND id=?",owner,id);}
 @GetMapping("/{id}/login-url") public Map<String,String> loginUrl(@RequestHeader(value="Authorization",required=false)String a,@PathVariable long id){
  long owner=accounts.auth(a).id();var row=get(owner,id);requireEnabled(row);if(!provider(row).equals("ZERODHA"))throw ApiErrors.bad("Only Zerodha uses browser authorization");return Map.of("url","https://kite.zerodha.com/connect/login?v=3&api_key="+enc(credentials(owner,row).get("apiKey").asText()));
 }
 @PostMapping("/{id}/authorize") public Map<String,Boolean> authorize(@RequestHeader(value="Authorization",required=false)String a,@PathVariable long id,@RequestBody Token t){
  long owner=accounts.auth(a).id();var row=get(owner,id);requireEnabled(row);if(!provider(row).equals("ZERODHA"))throw ApiErrors.bad("Unsupported auth");
  throttle(id);var c=credentials(owner,row);String apiKey=c.get("apiKey").asText(),secret=c.get("apiSecret").asText(),token=clean(t.requestToken(),500,true);
  try{String checksum=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest((apiKey+token+secret).getBytes(StandardCharsets.UTF_8)));
   var out=send(request("https://api.kite.trade/session/token").header("X-Kite-Version","3").header("Content-Type","application/x-www-form-urlencoded").POST(HttpRequest.BodyPublishers.ofString("api_key="+enc(apiKey)+"&request_token="+enc(token)+"&checksum="+checksum)).build());
   String access=out.path("data").path("access_token").asText();if(access.isBlank())throw new IllegalArgumentException();
   ZoneId india=ZoneId.of("Asia/Kolkata");ZonedDateTime now=ZonedDateTime.now(india);ZonedDateTime expiry=now.toLocalDate().atTime(6,0).atZone(india);if(!expiry.isAfter(now))expiry=expiry.plusDays(1);
   db.update("UPDATE api_connections SET secret_envelope=?,expires_at=?,status='CONNECTED',last_error='' WHERE owner_id=? AND id=?",encrypt(owner,"ZERODHA",Map.of("apiKey",apiKey,"apiSecret",secret,"accessToken",access)),java.sql.Timestamp.from(expiry.toInstant()),owner,id);
   return Map.of("ok",true);
  }catch(Exception e){failure(owner,id,e);throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,"Provider authorization failed");}
 }
 @PostMapping("/{id}/sync") public Map<String,Object> sync(@RequestHeader(value="Authorization",required=false)String a,@PathVariable long id){
  long owner=accounts.auth(a).id();var row=get(owner,id);requireEnabled(row);throttle(id);var c=credentials(owner,row);String p=provider(row);
  try{List<FinanceService.Input> items=new ArrayList<>();
   if(p.equals("ZERODHA")){
    if(!accounts.currency(owner).equals("INR"))throw ApiErrors.bad("Zerodha holdings are INR; set profile currency INR before importing");
    var data=send(request("https://api.kite.trade/portfolio/holdings").header("X-Kite-Version","3").header("Authorization","token "+c.get("apiKey").asText()+":"+c.get("accessToken").asText()).GET().build()).path("data");if(!data.isArray())throw new IllegalArgumentException();
    for(var h:data){if(h.path("discrepancy").asBoolean())continue;BigDecimal quantity=h.path("quantity").decimalValue().add(h.path("t1_quantity").decimalValue()).subtract(h.path("used_quantity").decimalValue());if(quantity.signum()<=0)continue;Map<String,Object> d=new LinkedHashMap<>();d.put("quantity",quantity);d.put("average",h.path("average_price").decimalValue());d.put("symbol",h.path("exchange").asText()+":"+h.path("tradingsymbol").asText());if(h.path("last_price").isNumber()&&h.path("last_price").decimalValue().signum()>0)d.put("price",h.path("last_price").decimalValue());items.add(FinanceService.validate(new FinanceService.Input("STOCK",h.path("tradingsymbol").asText(),"Zerodha",d)));}
   }else if(p.equals("BINANCE")){
    String query="timestamp="+System.currentTimeMillis()+"&recvWindow=5000";Mac mac=Mac.getInstance("HmacSHA256");mac.init(new SecretKeySpec(c.get("apiSecret").asText().getBytes(StandardCharsets.UTF_8),"HmacSHA256"));
    var data=send(request("https://api.binance.com/api/v3/account?"+query+"&signature="+HexFormat.of().formatHex(mac.doFinal(query.getBytes(StandardCharsets.UTF_8)))).header("X-MBX-APIKEY",c.get("apiKey").asText()).GET().build()).path("balances");if(!data.isArray())throw new IllegalArgumentException();
    for(var h:data){BigDecimal quantity=new BigDecimal(h.path("free").asText()).add(new BigDecimal(h.path("locked").asText()));if(quantity.signum()>0)items.add(FinanceService.validate(new FinanceService.Input("CRYPTO",h.path("asset").asText(),"Binance spot",Map.of("quantity",quantity,"symbol",h.path("asset").asText()))));}
   }else{send(request("https://api.coingecko.com/api/v3/ping").header("x-cg-demo-api-key",c.get("apiKey").asText()).GET().build());}
   ok(owner,id);return Map.of("rows",items,"currency",accounts.currency(owner),"notice","Provider snapshot only. Review quantities, settlement, costs and existing rows; no data saved automatically. Prices can be stale.");
  }catch(ResponseStatusException e){throw e;}catch(Exception e){failure(owner,id,e);throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,"Provider sync failed; check connection status");}
 }
 @PostMapping("/{id}/price") public Map<String,Object> price(@RequestHeader(value="Authorization",required=false)String a,@PathVariable long id,@RequestBody Lookup l){
  long owner=accounts.auth(a).id();var row=get(owner,id);requireEnabled(row);throttle(id);if(!provider(row).equals("COINGECKO"))throw ApiErrors.bad("Use CoinGecko connection");String coin=clean(l.instrument(),100,true),currency=clean(l.currency(),3,true).toLowerCase(Locale.ROOT);
  if(!coin.matches("[a-z0-9-]+")||!currency.matches("[a-z]{3}"))throw ApiErrors.bad("Use CoinGecko coin ID and fiat code");
  try{var out=send(request("https://api.coingecko.com/api/v3/simple/price?ids="+enc(coin)+"&vs_currencies="+enc(currency)+"&include_last_updated_at=true").header("x-cg-demo-api-key",credentials(owner,row).get("apiKey").asText()).GET().build()).path(coin);
   if(!out.path(currency).isNumber())throw new IllegalArgumentException();ok(owner,id);return Map.of("price",out.path(currency).decimalValue(),"currency",currency.toUpperCase(Locale.ROOT),"providerUpdatedAt",out.path("last_updated_at").asLong());
  }catch(Exception e){failure(owner,id,e);throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,"Price unavailable");}
 }
}
