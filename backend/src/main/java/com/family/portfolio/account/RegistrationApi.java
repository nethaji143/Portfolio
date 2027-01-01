package com.family.portfolio.account;

import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import static com.family.portfolio.shared.ApiErrors.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.security.SecureRandom;
import java.time.*;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api/signup")
@Tag(name="Verified sign-in")
public class RegistrationApi {
    private final Accounts accounts;
    private final AccountApi sessions;
    private final JdbcTemplate db;
    private final JavaMailSender mail;
    private final String from=env("PORTFOLIO_FROM"),client=env("GOOGLE_CLIENT_ID"),
        secret=env("GOOGLE_CLIENT_SECRET"),redirect=env("GOOGLE_REDIRECT_URI");
    private final SecureRandom random=new SecureRandom();
    private final Map<String,Challenge> challenges=new ConcurrentHashMap<>();
    private record Challenge(String hash,Instant expires){}
    record Signup(String email,String code,String name,String username,String password){}
    record Google(String code,String verifier){}
    private static String env(String key){return System.getenv().getOrDefault(key,"").strip();}

    public RegistrationApi(Accounts accounts,AccountApi sessions,JdbcTemplate db,ObjectProvider<JavaMailSender> sender){
        this.accounts=accounts;
        this.sessions=sessions;
        this.db=db;
        this.mail=sender.getIfAvailable();
    }
    void forgetAddress(String address){if(address!=null)challenges.remove(address);}
    private boolean google(){return !client.isEmpty() && !secret.isEmpty() && redirect.startsWith("https://");}
    @GetMapping
    @Operation(summary="Available registration providers")
    public Map<String,Object> options(){
        return Map.of("email",mail!=null&&!from.isEmpty(),"client",google()?client:"","redirect",google()?redirect:"");
    }
    private String email(String raw){return accounts.email(raw);}
    @PostMapping("/send")
    @Operation(summary="Send a short-lived email verification code")
    public Map<String,Boolean> send(@RequestBody Signup input,HttpServletRequest http){
        if(mail==null||from.isEmpty())throw fail(HttpStatus.SERVICE_UNAVAILABLE,"Email unavailable");
        String address=email(input.email());
        accounts.limit("send:"+http.getRemoteAddr());
        accounts.limit("mail:"+address);
        challenges.values().removeIf(c->c.expires().isBefore(Instant.now()));
        if(challenges.size()>=2000)throw fail(HttpStatus.TOO_MANY_REQUESTS,"Retry later");
        String code=String.valueOf(10000000+random.nextInt(90000000));
        var message=new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(address);
        message.setSubject("Verify your Portfolio account");
        message.setText("Your registration code is "+code+". It expires in ten minutes. Never share this code.");
        mail.send(message);
        challenges.put(address,new Challenge(accounts.createHash(code),Instant.now().plusSeconds(600)));
        return Map.of("ok",true);
    }
    @PostMapping("/verify")
    @Operation(summary="Create an ordinary member after email verification")
    public Map<String,Object> verify(@RequestBody Signup input,HttpServletRequest http){
        String address=email(input.email());
        accounts.limit("verify:"+http.getRemoteAddr());
        accounts.limit("verify-email:"+address);
        String username=accounts.username(input.username()),name=accounts.clean(input.name(),100);
        String password=accounts.password(input.password());
        Challenge challenge=challenges.get(address);
        if(name.isBlank()||challenge==null||!challenge.expires().isAfter(Instant.now())||
            !accounts.verify(input.code(),challenge.hash())||!challenges.remove(address,challenge))
            throw bad("Invalid or expired verification");
        return create(address,username,name,password,null);
    }
    private Map<String,Object> create(String address,String username,String name,String password,String sub){
        try{
            return sessions.start(db.queryForMap("""
                INSERT INTO members(username,display_name,pass_hash,email,login_email,google_subject,admin)
                VALUES (?,?,?,?,?,?,false) RETURNING id,session_epoch
                """,username,name,accounts.createHash(password),address,address,sub));
        }catch(DuplicateKeyException e){throw fail(HttpStatus.CONFLICT,"Account exists. Use your original sign-in method.");}
    }

    private final GoogleIdTokenVerifier verifier=new GoogleIdTokenVerifier.Builder(
        new NetHttpTransport(),GsonFactory.getDefaultInstance()).setAudience(List.of(client)).build();
    record NativeLogin(String idToken){}
    @PostMapping("/native")
    @Operation(summary="Verify the Google ID token supplied by the mobile SDK")
    public Map<String,Object> nativeLogin(@RequestBody NativeLogin input,HttpServletRequest request){
        if(client.isBlank())throw fail(HttpStatus.SERVICE_UNAVAILABLE,"Google unavailable");
        accounts.limit("google:"+request.getRemoteAddr());
        try{
            var token=verifier.verify(accounts.clean(input.idToken(),8192));
            if(token!=null && Boolean.TRUE.equals(token.getPayload().getEmailVerified())){
                var payload=token.getPayload();
                return resolve(payload.getSubject(),payload.getEmail(),Objects.toString(payload.get("name"),"Member"));
            }
        }catch(java.io.IOException|java.security.GeneralSecurityException|IllegalArgumentException ignored){}
        throw fail(HttpStatus.UNAUTHORIZED,"Google sign-in failed");
    }

    @PostMapping("/google")
    @Operation(summary="Exchange Google authorization code with PKCE and resolve verified provider identity")
    public Map<String,Object> google(@RequestBody Google input,HttpServletRequest http){
        if(!google())throw fail(HttpStatus.SERVICE_UNAVAILABLE,"Google unavailable");
        accounts.limit("google:"+http.getRemoteAddr());
        var info=exchangeGoogle(input);
        return resolve(info.path("sub").asString(""),info.path("email").asString(""),info.path("name").asString("Member"));
    }
    // Provider exchange only: callers must explicitly choose login or reauthentication.
    JsonNode exchangeGoogle(Google input){
        if(!google())throw fail(HttpStatus.SERVICE_UNAVAILABLE,"Google unavailable");
        var body=new LinkedMultiValueMap<String,String>();
        body.add("grant_type","authorization_code");
        body.add("code",accounts.clean(input.code(),2048));
        body.add("code_verifier",accounts.clean(input.verifier(),128));
        body.add("redirect_uri",redirect);
        body.add("client_id",client);
        body.add("client_secret",secret);
        JsonNode info;
        try{
            RestClient rest=RestClient.create();
            String token=rest.post().uri("https://oauth2.googleapis.com/token")
                .contentType(MediaType.APPLICATION_FORM_URLENCODED).body(body).retrieve().body(JsonNode.class)
                .get("access_token").asString();
            info=rest.get().uri("https://openidconnect.googleapis.com/v1/userinfo")
                .headers(h->h.setBearerAuth(token)).retrieve().body(JsonNode.class);
        }catch(RuntimeException e){throw fail(HttpStatus.UNAUTHORIZED,"Google sign-in failed");}
        if(info==null||!info.path("email_verified").asBoolean(false))throw bad("Unverified email");
        return info;
    }
    private Map<String,Object> resolve(String subject,String rawEmail,String name){
        String sub=accounts.clean(subject,255);
        if(sub.isBlank())throw bad("Missing identity");
        var rows=db.queryForList("SELECT id,session_epoch FROM members WHERE google_subject=? AND NOT blocked AND NOT admin",sub);
        if(!rows.isEmpty())return sessions.start(rows.get(0));
        String address=email(rawEmail);
        return create(address,"member-"+UUID.randomUUID().toString().substring(0,12),
            accounts.clean(name,100),accounts.newToken(),sub);
    }
}
