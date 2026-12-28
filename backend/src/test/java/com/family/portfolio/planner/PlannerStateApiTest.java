package com.family.portfolio.planner;

import com.family.portfolio.account.Accounts;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.JsonNodeFactory;

class PlannerStateApiTest {
    private JdbcTemplate db;
    private Accounts accounts;
    private PlannerStateApi api;
    private final JsonNode data = JsonNodeFactory.instance.objectNode().put("name", "Probe planner");

    @BeforeEach void setUp() {
        db = mock(JdbcTemplate.class);
        accounts = mock(Accounts.class);
        when(accounts.auth("Bearer test-token")).thenReturn(new Accounts.Member(7L, "member", "Member", false));
        api = new PlannerStateApi(db, accounts);
    }

    @Test void readReturnsEmptyStateWhenNothingSaved() {
        when(db.queryForList(anyString(), any(Object[].class))).thenReturn(List.of());
        Map<String, Object> result = api.read("Bearer test-token");
        assertNull(result.get("data"));
        assertEquals(0L, result.get("version"));
        verify(accounts).auth("Bearer test-token");
    }

    @Test void readReturnsSavedDocumentAndVersion() {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("data", "{\"name\":\"Probe planner\"}");
        row.put("version", 3L);
        when(db.queryForList(anyString(), any(Object[].class))).thenReturn(List.of(row));
        Map<String, Object> result = api.read("Bearer test-token");
        assertEquals("{\"name\":\"Probe planner\"}", result.get("data"));
        assertEquals(3L, result.get("version"));
    }

    @Test void rejectsMissingOrNonObjectDataBeforeDatabaseWrite() {
        assertThrows(ResponseStatusException.class, () -> api.save("Bearer test-token", new PlannerStateApi.Save(null, 0)));
        assertThrows(ResponseStatusException.class, () -> api.save("Bearer test-token", new PlannerStateApi.Save(JsonNodeFactory.instance.arrayNode(), 0)));
        verifyNoInteractions(db);
    }

    @Test void rejectsNegativeVersionBeforeDatabaseWrite() {
        ResponseStatusException error = assertThrows(ResponseStatusException.class,
            () -> api.save("Bearer test-token", new PlannerStateApi.Save(data, -1)));
        assertEquals(HttpStatus.BAD_REQUEST.value(), error.getStatusCode().value());
        verifyNoInteractions(db);
    }

    @Test void rejectsOversizedDocumentBeforeDatabaseWrite() {
        JsonNode huge = JsonNodeFactory.instance.objectNode().put("document", "x".repeat(PlannerStateApi.MAX_BYTES + 1));
        ResponseStatusException error = assertThrows(ResponseStatusException.class,
            () -> api.save("Bearer test-token", new PlannerStateApi.Save(huge, 0)));
        assertEquals(HttpStatus.CONTENT_TOO_LARGE.value(), error.getStatusCode().value());
        verifyNoInteractions(db);
    }

    @Test void firstSaveCreatesVersionOne() {
        when(db.update(anyString(), any(Object[].class))).thenReturn(1);
        assertEquals(Map.of("version", 1L), api.save("Bearer test-token", new PlannerStateApi.Save(data, 0)));
        verify(db).update(contains("INSERT INTO planner_state"), any(Object[].class));
    }

    @Test void updateIncrementsVersionWhenCurrentVersionMatches() {
        when(db.update(anyString(), any(Object[].class))).thenReturn(1);
        assertEquals(Map.of("version", 4L), api.save("Bearer test-token", new PlannerStateApi.Save(data, 3)));
        verify(db).update(contains("UPDATE planner_state SET data=?"), any(Object[].class));
    }

    @Test void staleVersionReturnsConflict() {
        when(db.update(anyString(), any(Object[].class))).thenReturn(0);
        ResponseStatusException error = assertThrows(ResponseStatusException.class,
            () -> api.save("Bearer test-token", new PlannerStateApi.Save(data, 2)));
        assertEquals(HttpStatus.CONFLICT.value(), error.getStatusCode().value());
    }

    @Test void concurrentFirstSaveConflictIsReported() {
        when(db.update(anyString(), any(Object[].class))).thenReturn(0);
        ResponseStatusException error = assertThrows(ResponseStatusException.class,
            () -> api.save("Bearer test-token", new PlannerStateApi.Save(data, 0)));
        assertEquals(HttpStatus.CONFLICT.value(), error.getStatusCode().value());
    }
}
