package com.family.portfolio.account;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.family.portfolio.workbooks.WorkbookApi;
import jakarta.servlet.http.HttpServletRequest;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

class AccountDeletionTest {
    private static final String AUTH="Bearer dummy-session";
    private static final String SECOND="Bearer other-session";
    private static final Accounts.Member MEMBER=new Accounts.Member(7L,"qa","QA",false);
    @Test void wrongGoogleSubjectCannotDeleteAnyRows(){
        var accounts=mock(Accounts.class);var db=mock(JdbcTemplate.class);
        when(accounts.auth(AUTH)).thenReturn(MEMBER);
        when(db.queryForList(AccountDeletionService.FK_INVENTORY,String.class))
            .thenReturn(new ArrayList<>(AccountDeletionService.MEMBER_REFERENCES));
        when(db.queryForMap("SELECT pass_hash, google_subject, login_email, account_uuid FROM members WHERE id=? AND NOT admin AND NOT blocked",7L))
            .thenReturn(Map.of("pass_hash","dummy","google_subject","expected-subject","login_email","qa@example.test","account_uuid",UUID.randomUUID()));
        var service=new AccountDeletionService(db,accounts);
        assertEquals(403,assertThrows(ResponseStatusException.class,()->service.delete(AUTH,null,"different-subject")).getStatusCode().value());
        verify(db,never()).update(anyString(),any(Object[].class));
    }

    @Test void purgeRemovesSessionRowsBeforeMemberAndInventoryIncludesThem(){
        var db=mock(JdbcTemplate.class);
        when(db.update("DELETE FROM members WHERE id=? AND NOT admin",7L)).thenReturn(1);
        AccountDeletionService.purge(db,7L);
        var order=inOrder(db);
        order.verify(db).update("DELETE FROM auth_sessions WHERE member_id=?",7L);
        order.verify(db).update("DELETE FROM members WHERE id=? AND NOT admin",7L);
        assertTrue(AccountDeletionService.MEMBER_REFERENCES.contains("auth_sessions:member_id"));
    }

    @Test void googleChallengeIsSessionBoundAndSingleUse(){
        var accounts=mock(Accounts.class);var db=mock(JdbcTemplate.class);
        var deletion=mock(AccountDeletionService.class);var registration=mock(RegistrationApi.class);
        var reset=mock(PasswordResetApi.class);var workbooks=mock(WorkbookApi.class);
        var request=mock(HttpServletRequest.class);
        when(request.getRemoteAddr()).thenReturn("127.0.0.1");
        when(accounts.auth(AUTH)).thenReturn(MEMBER);
        when(accounts.auth(SECOND)).thenReturn(MEMBER);
        when(accounts.newToken()).thenReturn("test-state","test-verifier");
        when(db.queryForObject("SELECT google_subject IS NOT NULL FROM members WHERE id=?",Boolean.class,7L)).thenReturn(true);
        when(registration.options()).thenReturn(Map.of("client","test-client","redirect","https://example.invalid/"));
        when(registration.exchangeGoogle(any())).thenReturn(new ObjectMapper().readTree("{\"sub\":\"subject\"}"));
        when(deletion.delete(AUTH,null,"subject")).thenReturn(new AccountDeletionService.Deleted(7L,"qa@example.test"));
        var api=new AccountDeletionApi(accounts,db,deletion,registration,reset,workbooks,mock(AccountExportService.class));
        assertEquals("test-state",api.start(AUTH,new AccountDeletionApi.Confirm("DELETE",null),request).get("state"));
        var response=new AccountDeletionApi.GoogleComplete("test-state","test-code");
        assertEquals(400,assertThrows(ResponseStatusException.class,()->api.complete(SECOND,response,request)).getStatusCode().value());
        verifyNoInteractions(deletion);
        assertEquals(Map.of("ok",true),api.complete(AUTH,response,request));
        verify(deletion).delete(AUTH,null,"subject");

        verify(reset).forgetOwner(7L);verify(workbooks).forgetOwner(7L);
        assertEquals(400,assertThrows(ResponseStatusException.class,()->api.complete(AUTH,response,request)).getStatusCode().value());
        verify(registration,times(1)).exchangeGoogle(any());
    }
}
