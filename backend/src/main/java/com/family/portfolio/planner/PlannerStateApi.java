package com.family.portfolio.planner;

import com.family.portfolio.account.Accounts;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

/** Owner-private document store behind the Life Planner web screens. */
@RestController
@Tag(name = "Life Planner", description = "Owner-private planner document with optimistic version checks")
@RequestMapping("/api/planner/state")
public class PlannerStateApi {
    static final int MAX_BYTES = 4 * 1024 * 1024;
    private final JdbcTemplate db;
    private final Accounts accounts;

    public PlannerStateApi(JdbcTemplate db, Accounts accounts) {
        this.db = db;
        this.accounts = accounts;
    }

    public record Save(JsonNode data, long version) {}

    @Operation(summary = "Read the member's planner; version 0 means nothing saved yet")
    @GetMapping
    public Map<String, Object> read(@RequestHeader(value = "Authorization", required = false) String authorization) {
        long owner = accounts.auth(authorization).id();
        List<Map<String, Object>> rows = db.queryForList(
            "SELECT data::text AS data, version FROM planner_state WHERE owner_id=?", owner);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("data", rows.isEmpty() ? null : rows.get(0).get("data"));
        result.put("version", rows.isEmpty() ? 0L : rows.get(0).get("version"));
        return result;
    }

    @Operation(summary = "Save the member's planner", description = "Returns 409 if another device saved since the given version.")
    @PutMapping
    public Map<String, Long> save(@RequestHeader(value = "Authorization", required = false) String authorization,
                                  @RequestBody Save input) {
        long owner = accounts.auth(authorization).id();
        if (input.data() == null || !input.data().isObject() || input.version() < 0)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid planner data");
        String json = input.data().toString();
        if (json.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES)
            throw new ResponseStatusException(HttpStatus.CONTENT_TOO_LARGE, "Planner data is too large");
        int rows = input.version() == 0
            ? db.update("INSERT INTO planner_state(owner_id,data) VALUES (?,?::jsonb) ON CONFLICT DO NOTHING", owner, json)
            : db.update("UPDATE planner_state SET data=?::jsonb, version=version+1, updated_at=now() WHERE owner_id=? AND version=?",
                json, owner, input.version());
        if (rows != 1) throw new ResponseStatusException(HttpStatus.CONFLICT, "Planner changed on another device");
        return Map.of("version", input.version() + 1);
    }
}
