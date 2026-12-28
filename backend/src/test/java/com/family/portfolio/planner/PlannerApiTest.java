package com.family.portfolio.planner;

import com.family.portfolio.account.Accounts;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;

class PlannerApiTest {
    private JdbcTemplate db;
    private Accounts accounts;
    private PlannerApi api;
    @BeforeEach void setUp() {
        db=mock(JdbcTemplate.class); accounts=mock(Accounts.class);
        when(accounts.auth("Bearer test-token")).thenReturn(new Accounts.Member(7,"member","Member",false));
        api=new PlannerApi(db,accounts);
    }
    @Test void rejectsBlankTaskTitleBeforeDatabaseWrite() {
        var input=new PlannerApi.Task(" ","","PERSONAL","NORMAL","OPEN",null,null,null,"",null,null,null);
        assertThrows(ResponseStatusException.class,()->api.addTask("Bearer test-token",input));
        verifyNoInteractions(db);
    }
    @Test void rejectsUnknownTaskPriorityBeforeDatabaseWrite() {
        var input=new PlannerApi.Task("Plan","","PERSONAL","CRITICAL","OPEN",null,null,null,"",null,null,null);
        assertThrows(ResponseStatusException.class,()->api.addTask("Bearer test-token",input));
        verifyNoInteractions(db);
    }
    @Test void rejectsUnknownTaskStatusBeforeDatabaseWrite() {
        var input=new PlannerApi.Task("Plan","","PERSONAL","NORMAL","WAITING",null,null,null,"",null,null,null);
        assertThrows(ResponseStatusException.class,()->api.addTask("Bearer test-token",input));
        verifyNoInteractions(db);
    }
    @Test void rejectsInvalidDateInTodayQuery() {
        assertThrows(ResponseStatusException.class,()->api.today("Bearer test-token","tomorrow"));
        verifyNoInteractions(db);
    }
}
