package com.family.portfolio.account;

import static com.family.portfolio.shared.ApiErrors.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.annotation.PreDestroy;
import jakarta.servlet.http.HttpServletRequest;
import java.security.SecureRandom;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/password-reset")
@Tag(name="Password recovery")
public class PasswordResetApi {
    static final String FIND="SELECT id,session_epoch FROM members WHERE login_email=? AND NOT admin AND NOT blocked AND google_subject IS NULL";
    static final String CHANGE="UPDATE members SET pass_hash=?,session_epoch=session_epoch+1 WHERE id=? AND login_email=? AND session_epoch=? AND NOT admin AND NOT blocked AND google_subject IS NULL";
    private final Accounts accounts;
    private final JdbcTemplate db;
    private final JavaMailSender mail;
    private final String from;
    private final Clock clock;
    private final Executor delivery;
    private final SecureRandom random=new SecureRandom();
    private final Map<String,Challenge> challenges=new ConcurrentHashMap<>();
    private record Challenge(long id,long epoch,String digest,Instant expires,AtomicInteger attempts){}
    record Request(String email,String code,String password){}

    @Autowired
    public PasswordResetApi(Accounts accounts,JdbcTemplate db,ObjectProvider<JavaMailSender> sender,
                            @Value("${PORTFOLIO_FROM:}") String from){
        this(accounts,db,sender.getIfAvailable(),from,Clock.systemUTC(),
            new ThreadPoolExecutor(1,1,0,TimeUnit.SECONDS,new ArrayBlockingQueue<>(64),r->{
                Thread t=new Thread(r,"password-reset-mail");t.setDaemon(true);return t;
            }));
    }
    PasswordResetApi(Accounts accounts,JdbcTemplate db,JavaMailSender mail,String from,Clock clock,Executor delivery){
        this.accounts=accounts;this.db=db;this.mail=mail;this.from=from.strip();this.clock=clock;this.delivery=delivery;
    }
    void forgetOwner(long id){challenges.entrySet().removeIf(e->e.getValue().id()==id);}

    @PreDestroy
    void close(){if(delivery instanceof ExecutorService service)service.shutdownNow();}

    @PostMapping("/send")
    @Operation(summary="Request an email password-reset code without revealing account existence")
    public Map<String,Boolean> send(@RequestBody Request input,HttpServletRequest http){
        if(mail==null||from.isEmpty())throw fail(HttpStatus.SERVICE_UNAVAILABLE,"Email unavailable");
        String address=accounts.email(input.email());
        accounts.limit("reset-send-ip:"+http.getRemoteAddr());
        accounts.limit("reset-send-address:"+address,3,Duration.ofHours(1));
        // All syntactically valid addresses get the same response before any account lookup or mail delivery.
        try{delivery.execute(()->issue(address));}catch(RejectedExecutionException ignored){}
        return Map.of("ok",true);
    }
    private void issue(String address){
        Challenge challenge=null;
        try{
            var rows=db.queryForList(FIND,address);
            if(rows.isEmpty())return;
            Instant now=clock.instant();
            challenges.values().removeIf(c->!c.expires().isAfter(now));
            if(challenges.size()>=2000&&!challenges.containsKey(address))return;
            var row=rows.get(0);
            String code=String.valueOf(10000000+random.nextInt(90000000));
            challenge=new Challenge(((Number)row.get("id")).longValue(),((Number)row.get("session_epoch")).longValue(),
                accounts.createHash(code),now.plus(Duration.ofMinutes(10)),new AtomicInteger());
            challenges.put(address,challenge);
            var message=new SimpleMailMessage();
            message.setFrom(from);message.setTo(address);
            message.setSubject("Reset your Portfolio password");
            message.setText("Your password reset code is "+code+". It expires in ten minutes. If you did not request this, ignore this email. Never share this code.");
            mail.send(message);
        }catch(RuntimeException ignored){
            // A failed delivery never leaves an active code; do not expose SMTP errors or recipient data.
            if(challenge!=null)challenges.remove(address,challenge);
        }
    }

    @PostMapping("/confirm")
    @Operation(summary="Consume a password-reset code and revoke every old session")
    public Map<String,Boolean> confirm(@RequestBody Request input,HttpServletRequest http){
        String address=accounts.email(input.email());
        accounts.limit("reset-confirm-ip:"+http.getRemoteAddr());
        accounts.limit("reset-confirm-address:"+address);
        String password=accounts.password(input.password());
        Challenge challenge=challenges.get(address);
        if(challenge==null)throw bad("Invalid or expired reset code");
        if(!challenge.expires().isAfter(clock.instant())){
            challenges.remove(address,challenge);throw bad("Invalid or expired reset code");
        }
        int attempt=challenge.attempts().incrementAndGet();
        if(attempt>5)throw bad("Invalid or expired reset code");
        if(input.code()==null||!input.code().matches("[0-9]{8}")||!accounts.verify(input.code(),challenge.digest())){
            if(attempt==5)challenges.remove(address,challenge);
            throw bad("Invalid or expired reset code");
        }
        if(!challenge.expires().isAfter(clock.instant())||!challenges.remove(address,challenge))
            throw bad("Invalid or expired reset code");
        int changed=db.update(CHANGE,accounts.createHash(password),challenge.id(),address,challenge.epoch());
        if(changed!=1)throw bad("Invalid or expired reset code");
        accounts.sessions.entrySet().removeIf(e->e.getValue().id()==challenge.id()&&e.getValue().epoch()<=challenge.epoch());
        return Map.of("ok",true);
    }
}
