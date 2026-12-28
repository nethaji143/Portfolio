package com.family.portfolio.vault;
import com.family.portfolio.account.Accounts;
import com.family.portfolio.shared.ApiErrors;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@RestController
@RequestMapping("/api/vault")
public class VaultApi {
 private final JdbcTemplate db;private final Accounts accounts;private final ObjectMapper json;private final boolean enabled;
 public VaultApi(JdbcTemplate db,Accounts accounts,ObjectMapper json,@Value("${PORTFOLIO_VAULT_ENABLED:false}") boolean enabled){this.db=db;this.accounts=accounts;this.json=json;this.enabled=enabled;}
 public record Envelope(long revision,String envelope){}
 private long owner(String a){long id=accounts.auth(a).id();if(!enabled)throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Experimental vault disabled");return id;}
 @GetMapping("/status") public Map<String,Boolean> status(@RequestHeader(value="Authorization",required=false)String a){accounts.auth(a);return Map.of("enabled",enabled);}
 @GetMapping public Envelope read(@RequestHeader(value="Authorization",required=false)String a){var rows=db.query("SELECT revision,envelope FROM vault_envelopes WHERE owner_id=?",(r,n)->new Envelope(r.getLong(1),r.getString(2)),owner(a));return rows.isEmpty()?new Envelope(0,""):rows.get(0);}
 @PutMapping public Envelope save(@RequestHeader(value="Authorization",required=false)String a,@RequestBody Envelope e){
  long id=owner(a);if(e.envelope()==null||e.envelope().length()>2_000_000||e.revision()<0)throw ApiErrors.bad("Invalid vault envelope");
  try{var x=json.readTree(e.envelope());if(x.get("v").asInt()!=1||x.size()!=4||Base64.getDecoder().decode(x.get("salt").asText()).length!=16||Base64.getDecoder().decode(x.get("iv").asText()).length!=12||Base64.getDecoder().decode(x.get("ciphertext").asText()).length<16)throw new IllegalArgumentException();}catch(Exception bad){throw ApiErrors.bad("Encrypted envelope required");}
  int n=e.revision()==0?db.update("INSERT INTO vault_envelopes(owner_id,revision,envelope) VALUES(?,1,?) ON CONFLICT DO NOTHING",id,e.envelope()):db.update("UPDATE vault_envelopes SET revision=revision+1,envelope=?,updated_at=now() WHERE owner_id=? AND revision=?",e.envelope(),id,e.revision());
  if(n!=1)throw new ResponseStatusException(HttpStatus.CONFLICT,"Vault changed; lock and reopen");return new Envelope(e.revision()+1,e.envelope());
 }
}
