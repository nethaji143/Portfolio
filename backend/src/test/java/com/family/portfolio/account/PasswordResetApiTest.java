package com.family.portfolio.account;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import java.time.*;
import java.util.*;
import java.util.regex.Pattern;
import org.junit.jupiter.api.*;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.server.ResponseStatusException;

class PasswordResetApiTest {
    private static final String EMAIL="reset@example.test", PASSWORD="new dummy password only";
    private JdbcTemplate db;
    private JavaMailSender mail;
    private Accounts accounts;
    private PasswordResetApi api;
    private MockHttpServletRequest request;
    private MutableClock clock;
    static class MutableClock extends Clock {
        Instant now=Instant.parse("2026-01-01T00:00:00Z");
        public Instant instant(){return now;}
        public ZoneId getZone(){return ZoneOffset.UTC;}
        public Clock withZone(ZoneId zone){return Clock.fixed(now,zone);}
    }
    @BeforeEach void setup(){
        db=mock(JdbcTemplate.class);mail=mock(JavaMailSender.class);accounts=new Accounts(db);
        clock=new MutableClock();request=new MockHttpServletRequest();request.setRemoteAddr("192.0.2.10");
        api=new PasswordResetApi(accounts,db,mail,"portfolio@example.test",clock,Runnable::run);
        when(db.queryForList(PasswordResetApi.FIND,EMAIL)).thenReturn(List.of(Map.of("id",7L,"session_epoch",2L)));
        when(db.update(eq(PasswordResetApi.CHANGE),anyString(),eq(7L),eq(EMAIL),eq(2L))).thenReturn(1);
    }
    private PasswordResetApi.Request req(String code){return new PasswordResetApi.Request(EMAIL,code,PASSWORD);}
    private String code(){
        var captor=ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mail,atLeastOnce()).send(captor.capture());
        var latest=captor.getValue();
        assertEquals(EMAIL,latest.getTo()[0]);
        var m=Pattern.compile("[0-9]{8}").matcher(latest.getText());assertTrue(m.find());return m.group();
    }
    private String issue(){assertEquals(Map.of("ok",true),api.send(req(null),request));return code();}
    private void invalid(String code){assertThrows(ResponseStatusException.class,()->api.confirm(req(code),request));}
    @Test void validCodeOnlyOnceAndChangesEpochForAtomicDatabaseRevocation(){
        String code=issue();
        assertEquals(Map.of("ok",true),api.confirm(req(code),request));
        // Revocation now happens inside the same PostgreSQL statement, through
        // the epoch trigger. The isolated PostgreSQL QA checks that existing
        // tokens are revoked and other/newly issued tokens are unaffected.
        assertTrue(PasswordResetApi.CHANGE.contains("session_epoch=session_epoch+1"));
        invalid(code);
        var hash=ArgumentCaptor.forClass(String.class);
        verify(db,times(1)).update(eq(PasswordResetApi.CHANGE),hash.capture(),eq(7L),eq(EMAIL),eq(2L));
        assertTrue(accounts.verify(PASSWORD,hash.getValue()));
    }
    @Test void expiredCodeCannotChangePassword(){
        String code=issue();clock.now=clock.now.plusSeconds(600);invalid(code);
        verify(db,never()).update(eq(PasswordResetApi.CHANGE),anyString(),anyLong(),anyString(),anyLong());
    }
    @Test void fiveIncorrectAttemptsInvalidateCode(){
        String code=issue();String wrong=code.equals("12345678")?"87654321":"12345678";
        for(int i=0;i<5;i++)invalid(wrong);
        invalid(code);
        verify(db,never()).update(eq(PasswordResetApi.CHANGE),anyString(),anyLong(),anyString(),anyLong());
    }
    @Test void unknownAddressHasSameResponseAndNoDelivery(){
        assertEquals(Map.of("ok",true),api.send(new PasswordResetApi.Request("unknown@example.test",null,null),request));
        verifyNoInteractions(mail);
    }
    @Test void requestsAreRateLimitedPerAddressEvenFromAnotherIp(){
        for(int i=0;i<3;i++)api.send(req(null),request);
        request.setRemoteAddr("192.0.2.11");
        var ex=assertThrows(ResponseStatusException.class,()->api.send(req(null),request));
        assertEquals(429,ex.getStatusCode().value());verify(mail,times(3)).send(any(SimpleMailMessage.class));
    }
    @Test void newerCodeSupersedesOldCode(){
        String old=issue(),latest=issue();
        if(!old.equals(latest))invalid(old);
        assertEquals(Map.of("ok",true),api.confirm(req(latest),request));
    }
    @Test void changedEpochRejectsCode(){
        String code=issue();
        when(db.update(eq(PasswordResetApi.CHANGE),anyString(),eq(7L),eq(EMAIL),eq(2L))).thenReturn(0);
        invalid(code);invalid(code);
    }
    @Test void failedDeliveryDoesNotLeaveValidCode(){
        doThrow(new org.springframework.mail.MailSendException("test")).when(mail).send(any(SimpleMailMessage.class));
        api.send(req(null),request);invalid(code());
    }
}
