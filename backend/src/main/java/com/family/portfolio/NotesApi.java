package com.family.portfolio;

import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/notes")
public class NotesApi {
    private final JdbcTemplate db;
    private final PortfolioApi accounts;

    public NotesApi(JdbcTemplate db, PortfolioApi accounts) {
        this.db = db;
        this.accounts = accounts;
    }

    public record Note(String title, String body, boolean pinned) {}

    @GetMapping
    public List<Map<String, Object>> list(
            @RequestHeader(value = "Authorization", required = false) String authorization) {
        long owner = accounts.auth(authorization).id();
        return db.queryForList("""
            SELECT id, title, body, pinned, updated_at
            FROM personal_notes
            WHERE owner_id = ?
            ORDER BY pinned DESC, updated_at DESC, id DESC
            """, owner);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Long> create(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody Note input) {
        long owner = accounts.auth(authorization).id();
        Note note = validate(input);
        Long id = db.queryForObject("""
            INSERT INTO personal_notes(owner_id, title, body, pinned)
            VALUES (?, ?, ?, ?) RETURNING id
            """, Long.class, owner, note.title(), note.body(), note.pinned());
        return Map.of("id", id);
    }

    @PutMapping("/{id}")
    public Map<String, Boolean> update(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @PathVariable long id, @RequestBody Note input) {
        long owner = accounts.auth(authorization).id();
        Note note = validate(input);
        return changed(db.update("""
            UPDATE personal_notes SET title = ?, body = ?, pinned = ?, updated_at = now()
            WHERE id = ? AND owner_id = ?
            """, note.title(), note.body(), note.pinned(), id, owner));
    }

    @DeleteMapping("/{id}")
    public Map<String, Boolean> delete(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @PathVariable long id) {
        long owner = accounts.auth(authorization).id();
        return changed(db.update("DELETE FROM personal_notes WHERE id = ? AND owner_id = ?", id, owner));
    }

    private Note validate(Note input) {
        String title = input.title() == null ? "" : input.title().strip();
        String body = input.body() == null ? "" : input.body();
        if (title.length() > 120 || body.length() > 20000 || (title.isBlank() && body.isBlank())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a note within the length limits");
        }
        return new Note(title, body, input.pinned());
    }

    private Map<String, Boolean> changed(int rows) {
        if (rows == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Note not found");
        }
        return Map.of("ok", true);
    }
}
