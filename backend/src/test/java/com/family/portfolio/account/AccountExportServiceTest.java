package com.family.portfolio.account;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;

class AccountExportServiceTest {
    @Test void revokedBetweenAuthenticationAndSnapshotDoesNotReadAnyBusinessRows(){
        var db=mock(JdbcTemplate.class);
        var accounts=mock(Accounts.class);
        when(accounts.authSnapshot("Bearer test")).thenThrow(new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        var export=new AccountExportService(accounts,db);
        assertEquals(401,assertThrows(ResponseStatusException.class,()->export.snapshot("Bearer test")).getStatusCode().value());
        verifyNoInteractions(db);
    }
}
