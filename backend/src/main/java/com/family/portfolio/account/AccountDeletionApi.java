package com.family.portfolio.account;

import static com.family.portfolio.shared.ApiErrors.*;
import com.family.portfolio.workbooks.WorkbookApi;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.*;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.transaction.annotation.Transactional;

@RestController
@RequestMapping("/api/account-deletion")
@Tag(name="Account deletion")
public class AccountDeletionApi {
    private final Accounts accounts;
    private final JdbcTemplate db;
    private final AccountDeletionService deletion;
    private final RegistrationApi registration;
    private final PasswordResetApi reset;
    private final WorkbookApi workbooks;
    private final Map<String,Challenge> challenges=new ConcurrentHashMap<>();
    private record Challenge(long id,String session,String verifier,Instant expires){}
    record Confirm(String confirmation,String password){}
    record GoogleComplete(String state,String code){}

    public AccountDeletionApi(Accounts accounts,JdbcTemplate db,AccountDeletionService deletion,
        RegistrationApi registration,PasswordResetApi reset,WorkbookApi workbooks){
        this.accounts=accounts;this.db=db;this.deletion=deletion;this.registration=registration;
        this.reset=reset;this.workbooks=workbooks;
    }
    private long owner(String auth){return accounts.auth(auth).id();}
    private boolean google(long id){return Boolean.TRUE.equals(db.queryForObject(
        "SELECT google_subject IS NOT NULL FROM members WHERE id=?",Boolean.class,id));}
    private void limit(long id,HttpServletRequest http){
        accounts.limit("delete-ip:"+http.getRemoteAddr());
        accounts.limit("delete-owner:"+id,5,Duration.ofMinutes(10));
    }
    private void confirm(Confirm input){
        if(!"DELETE".equals(input.confirmation()))throw bad("Type DELETE to confirm");
    }
    @GetMapping
    @Operation(summary="Get the authenticated member's required deletion verification method")
    public Map<String,Object> options(@RequestHeader(value="Authorization",required=false) String auth){
        boolean google=google(owner(auth));
        return Map.of("google",google,"available",!google||!registration.options().get("client").equals(""));
    }

    @PostMapping
    @Operation(summary="Permanently delete my personal account using the current password")
    public Map<String,Boolean> delete(@RequestHeader(value="Authorization",required=false) String auth,
        @RequestBody Confirm input,HttpServletRequest http){
        long id=owner(auth);limit(id,http);confirm(input);
        if(google(id))throw fail(HttpStatus.FORBIDDEN,"Google verification required");
        return finish(auth,input.password(),null);
    }
    @PostMapping("/google/start")
    @Operation(summary="Start one-time, session-bound Google reauthentication for my account deletion")
    public synchronized Map<String,Object> start(@RequestHeader(value="Authorization",required=false) String auth,
        @RequestBody Confirm input,HttpServletRequest http){
        long id=owner(auth);limit(id,http);confirm(input);
        if(!google(id))throw fail(HttpStatus.FORBIDDEN,"Password verification required");
        var options=registration.options();
        if(options.get("client").equals(""))throw fail(HttpStatus.SERVICE_UNAVAILABLE,"Google unavailable");
        Instant now=Instant.now();
        challenges.entrySet().removeIf(e->!e.getValue().expires().isAfter(now)||e.getValue().session().equals(auth));
        if(challenges.size()>=2000)throw fail(HttpStatus.TOO_MANY_REQUESTS,"Retry later");
        String state=accounts.newToken(),verifier=accounts.newToken();
        try{
            String challenge=Base64.getUrlEncoder().withoutPadding().encodeToString(
                MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII)));
            challenges.put(state,new Challenge(id,auth,verifier,now.plus(Duration.ofMinutes(5))));
            return Map.of("state",state,"challenge",challenge,"client",options.get("client"),"redirect",options.get("redirect"));
        }catch(java.security.NoSuchAlgorithmException e){throw new IllegalStateException(e);}
    }
    @PostMapping("/google/complete")
    @Operation(summary="Complete same-account Google verification and permanently delete my account")
    public Map<String,Boolean> complete(@RequestHeader(value="Authorization",required=false) String auth,
        @RequestBody GoogleComplete input,HttpServletRequest http){
        long id=owner(auth);limit(id,http);
        if(input.state()==null||input.state().length()>128)throw bad("Invalid or expired deletion verification");
        Challenge c=challenges.get(input.state());
        if(c==null||c.id()!=id||!c.session().equals(auth)||!c.expires().isAfter(Instant.now())||
            !challenges.remove(input.state(),c))throw bad("Invalid or expired deletion verification");
        // Exchange with Google, but never call resolve(), which may create users.
        tools.jackson.databind.JsonNode info;
        try{info=registration.exchangeGoogle(new RegistrationApi.Google(input.code(),c.verifier()));}
        catch(org.springframework.web.server.ResponseStatusException e){
            if(e.getStatusCode().value()==401)throw fail(HttpStatus.FORBIDDEN,"Google identity does not match");
            throw e;
        }
        String subject=info.path("sub").asString("");
        if(subject.isBlank()||!c.expires().isAfter(Instant.now()))
            throw bad("Invalid or expired deletion verification");
        return finish(auth,null,subject);
    }
    private Map<String,Boolean> finish(String auth,String password,String googleSubject){
        AccountDeletionService.Deleted deleted;
        try{deleted=deletion.delete(auth,password,googleSubject);}
        catch(DataAccessException e){throw fail(HttpStatus.CONFLICT,"Account deletion failed. No changes were saved.");}
        // This code is reached only after the transactional service commits.
        // Persistent sessions were removed atomically with the member row.
        reset.forgetOwner(deleted.id());
        registration.forgetAddress(deleted.loginEmail());
        workbooks.forgetOwner(deleted.id());
        challenges.entrySet().removeIf(e->e.getValue().id()==deleted.id());
        return Map.of("ok",true);
    }

    @GetMapping("/export")
    // The export still only reads business records, but authenticating updates
    // session last-used metadata. Keep a repeatable-read ownership snapshot.
    @Transactional(isolation=org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    @Operation(summary="Download my own non-secret records before deleting my account")
    public Map<String,Object> export(@RequestHeader(value="Authorization",required=false) String auth){
        long id=owner(auth);
        var data=new LinkedHashMap<String,Object>();
        data.put("profile",db.queryForMap("SELECT username,display_name,email,phone,country,currency,login_email FROM members WHERE id=?",id));
        for(String table:AccountDeletionService.OWNER_TABLES){
            if(Set.of("vault_envelopes","api_connections").contains(table))continue;
            // JSONB is returned as text in this portable export; never include provider envelopes.
            String projection=table.equals("planner_state")?"owner_id,data::text AS data,version,updated_at":
                table.equals("financial_items")?"id,owner_id,module,currency,label,provider,data::text AS data,updated_at,source,external_id":"*";
            data.put(table,db.queryForList("SELECT "+projection+" FROM "+table+" WHERE owner_id=?",id));
        }
        data.put("api_connections",db.queryForList("SELECT provider,label,enabled,expires_at,last_sync,status,updated_at FROM api_connections WHERE owner_id=?",id));
        return data;
    }
}
