package com.family.portfolio.account;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.web.server.ResponseStatusException;

class AccountsSessionTest {
    private static final String TOKEN="abc";
    private static final String HASH="ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    private static final Accounts.Member MEMBER=new Accounts.Member(7L,"qa","QA",false);

    @Test void hashesAreDeterministicAndOnlyHashIsPassedToJdbc(){
        var db=mock(JdbcTemplate.class);
        var accounts=new Accounts(db);
        assertEquals(HASH,Accounts.tokenHash(TOKEN));
        when(db.query(eq(Accounts.ISSUE_SESSION),org.mockito.ArgumentMatchers.<RowMapper<Accounts.Member>>any(),
            eq(7L),eq(2L),eq(HASH))).thenReturn(List.of(MEMBER));
        when(db.query(eq(Accounts.AUTHENTICATE_SESSION),org.mockito.ArgumentMatchers.<RowMapper<Accounts.Member>>any(),
            eq(HASH))).thenReturn(List.of(MEMBER));
        assertEquals(MEMBER,accounts.startSession(7L,2L,TOKEN));
        // A fresh service instance uses the same database, not an in-memory map.
        assertEquals(MEMBER,new Accounts(db).identity("Bearer "+TOKEN));
        accounts.revokeSession("Bearer "+TOKEN);
        verify(db).update("DELETE FROM auth_sessions WHERE token_hash=?",HASH);
    }

    @Test void missingExpiredOrRevokedSessionAndStaleLoginAreUnauthorized(){
        var db=mock(JdbcTemplate.class);
        var accounts=new Accounts(db);
        when(db.query(eq(Accounts.AUTHENTICATE_SESSION),org.mockito.ArgumentMatchers.<RowMapper<Accounts.Member>>any(),
            eq(HASH))).thenReturn(List.of());
        when(db.query(eq(Accounts.ISSUE_SESSION),org.mockito.ArgumentMatchers.<RowMapper<Accounts.Member>>any(),
            eq(7L),eq(2L),eq(HASH))).thenReturn(List.of());
        assertEquals(401,assertThrows(ResponseStatusException.class,()->accounts.identity("Bearer "+TOKEN)).getStatusCode().value());
        assertEquals(401,assertThrows(ResponseStatusException.class,()->accounts.startSession(7L,2L,TOKEN)).getStatusCode().value());
        assertEquals(401,assertThrows(ResponseStatusException.class,()->accounts.identity(null)).getStatusCode().value());
    }

    @Test void exportSnapshotRevalidatesHashedSessionWithoutWriting(){
        var db=mock(JdbcTemplate.class);
        var accounts=new Accounts(db);
        when(db.query(eq(Accounts.READ_SESSION),org.mockito.ArgumentMatchers.<RowMapper<Accounts.Member>>any(),
            eq(HASH))).thenReturn(List.of(MEMBER),List.of(),List.of(new Accounts.Member(9L,"qa-admin","QA",true)));
        assertEquals(MEMBER,accounts.authSnapshot("Bearer "+TOKEN));
        assertEquals(401,assertThrows(ResponseStatusException.class,()->accounts.authSnapshot("Bearer "+TOKEN)).getStatusCode().value());
        assertEquals(403,assertThrows(ResponseStatusException.class,()->accounts.authSnapshot("Bearer "+TOKEN)).getStatusCode().value());
        assertEquals(401,assertThrows(ResponseStatusException.class,()->accounts.authSnapshot(null)).getStatusCode().value());
        verify(db,times(3)).query(eq(Accounts.READ_SESSION),org.mockito.ArgumentMatchers.<RowMapper<Accounts.Member>>any(),eq(HASH));
        verifyNoMoreInteractions(db);
    }

    @Test void cleanupOnlyRemovesExpiredSessions(){
        var db=mock(JdbcTemplate.class);
        new Accounts(db).cleanExpiredSessions();
        verify(db).update("DELETE FROM auth_sessions WHERE expires_at<=statement_timestamp()");
    }
}
