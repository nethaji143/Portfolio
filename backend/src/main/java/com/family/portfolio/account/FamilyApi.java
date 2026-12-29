package com.family.portfolio.account;

import static com.family.portfolio.shared.ApiErrors.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.security.SecureRandom;
import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@RestController
@RequestMapping("/api")
@Tag(name="Private workspaces")
public class FamilyApi {
    private final Accounts accounts;
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final SecureRandom random = new SecureRandom();
    enum Section { TODAY, PLAN, PORTFOLIO, LOANS, NOTES, WELLBEING }
    record Invitation(String username, Set<Section> sections) {}
    record Claim(String code) {}

    public FamilyApi(Accounts accounts, JdbcTemplate db, ObjectMapper json) {
        this.accounts=accounts;
        this.db=db;
        this.json=json;
    }

    @GetMapping("/admin/summary")
    @Operation(summary="Aggregate database health and feature usage")
    public Map<String,Object> summary(@RequestHeader("Authorization") String auth) {
        if (!accounts.identity(auth).admin()) throw fail(HttpStatus.FORBIDDEN,"Admin required");
        return db.queryForMap("""
            SELECT pg_database_size(current_database()) AS bytes,
            (SELECT count(*) FROM pg_index i JOIN pg_class c ON c.oid=i.indrelid
              WHERE c.relnamespace=current_schema()::regnamespace AND NOT i.indisvalid) AS invalid_indexes,
            (SELECT count(*) FROM pg_constraint WHERE connamespace=current_schema()::regnamespace AND NOT convalidated) AS unchecked_constraints,
            (SELECT count(*) FROM members WHERE NOT admin) AS users,
            (SELECT count(*) FROM financial_items)+(SELECT count(*) FROM entries) AS finance,
            (SELECT count(*) FROM personal_notes) AS notes,
            (SELECT count(*) FROM planner_state) AS planners,
            (SELECT count(*) FROM planner_tasks) AS tasks,
            (SELECT count(*) FROM family_access WHERE digest IS NULL) AS shares,
            NOT pg_is_in_recovery() AS primary_server
            """);
    }

    @GetMapping("/sharing")
    @Operation(summary="List my invitations and grants")
    public List<Map<String,Object>> list(@RequestHeader("Authorization") String auth) {
        long id=accounts.auth(auth).id();
        return db.queryForList("""
            SELECT m.username,m.id, f.sections, f.owner_id=? AS outgoing, f.expires_at
            FROM family_access f JOIN members m ON m.id=CASE WHEN f.owner_id=? THEN f.recipient_id ELSE f.owner_id END
            WHERE NOT m.admin AND NOT m.blocked AND
                ((f.owner_id=? AND (f.expires_at IS NULL OR f.expires_at>now()))
                OR (f.recipient_id=? AND f.digest IS NULL))
            ORDER BY m.username
            """,id,id,id,id);
    }

    @PostMapping("/sharing")
    @Operation(summary="Replace my permission for one recipient with a ten-minute invitation")
    public Map<String,String> invite(@RequestHeader("Authorization") String auth,@RequestBody Invitation request) {
        long id=accounts.auth(auth).id();
        accounts.limit("invite:"+id);
        if(request.sections()==null || request.sections().isEmpty() || request.sections().stream().anyMatch(Objects::isNull))
            throw bad("Choose sections");
        String code=String.valueOf(10000000+random.nextInt(90000000));
        String sections=String.join(",",request.sections().stream().map(Enum::name).sorted().toList());
        if(db.update("""
            INSERT INTO family_access(owner_id,recipient_id,sections,digest,expires_at)
            SELECT ?,id,?,?,now()+interval '10 minutes' FROM members
            WHERE username=? AND id<>? AND NOT admin AND NOT blocked
            ON CONFLICT(owner_id,recipient_id) DO UPDATE SET sections=excluded.sections,
            digest=excluded.digest,expires_at=excluded.expires_at
            """,id,sections,accounts.createHash(code),accounts.username(request.username()),id)!=1)
            throw bad("Recipient unavailable");
        return Map.of("code",code);
    }

    @PostMapping("/sharing/claim")
    @Transactional
    @Operation(summary="Redeem a one-time code addressed to my account")
    public Map<String,Boolean> claim(@RequestHeader("Authorization") String auth,@RequestBody Claim request) {
        long id=accounts.auth(auth).id();
        accounts.limit("claim:"+id);
        String code=accounts.clean(request.code(),8);
        if(!code.matches("[0-9]{8}"))throw bad("Invalid code");
        for(String digest:db.queryForList("""
            SELECT f.digest FROM family_access f JOIN members m ON f.owner_id=m.id
            WHERE f.recipient_id=? AND f.expires_at>now() AND NOT m.blocked AND NOT m.admin
            """,String.class,id)){
            if(accounts.verify(code,digest) && db.update("""
                UPDATE family_access SET digest=NULL,expires_at=NULL
                WHERE recipient_id=? AND digest=? AND expires_at>clock_timestamp()
                """,id,digest)==1)return Map.of("ok",true);
        }
        throw bad("Invalid or expired invitation");
    }

    @DeleteMapping("/sharing/{recipient}")
    @Operation(summary="Cancel my invitation or revoke future access")
    public Map<String,Boolean> revoke(@RequestHeader("Authorization") String auth,@PathVariable long recipient){
        db.update("DELETE FROM family_access WHERE owner_id=? AND recipient_id=?",accounts.auth(auth).id(),recipient);
        return Map.of("ok",true);
    }

    @GetMapping("/sharing/{owner}/{section}")
    @Transactional
    @Operation(summary="Read a single granted section without copying it into my records")
    public Map<String,Object> read(@RequestHeader("Authorization") String auth,@PathVariable long owner,@PathVariable Section section){
        long id=accounts.auth(auth).id();
        if(db.queryForList("""
            SELECT 1 FROM family_access f JOIN members m ON m.id=f.owner_id
            WHERE f.owner_id=? AND f.recipient_id=? AND f.digest IS NULL
            AND NOT m.blocked AND NOT m.admin AND ?=ANY(string_to_array(f.sections,',')) FOR SHARE OF f
            """,owner,id,section.name()).isEmpty())throw fail(HttpStatus.FORBIDDEN,"Access unavailable");
        Map<String,Object> result=new LinkedHashMap<>();
        if(section==Section.NOTES){
            result.put("Notes",db.queryForList("SELECT title,body,pinned FROM personal_notes WHERE owner_id=? ORDER BY updated_at DESC",owner));
            return result;
        }
        if(section==Section.PORTFOLIO || section==Section.LOANS){
            result.put("Accounts",db.queryForList("SELECT module,label,currency,provider,data::text AS details FROM financial_items WHERE owner_id=? AND (module='LOAN')=?",
                    owner,section==Section.LOANS));
            result.put("Records",db.queryForList("SELECT kind,title,platform,amount,currency,invested,due_date,notes FROM entries WHERE owner_id=? AND (kind IN ('RECEIVABLE','PAYABLE'))=?",owner,section==Section.LOANS));
            if(section==Section.LOANS)return result;
        }
        LocalDate date=LocalDate.now(ZoneId.of("Asia/Kolkata"));
        if(section==Section.TODAY)
            result.put("Study tasks",db.queryForList("SELECT title,status,priority FROM planner_tasks WHERE owner_id=? AND due_date=?",owner,date));
        if(section==Section.PLAN){
            result.put("Study tasks",db.queryForList("SELECT title,description,status,due_date,priority,start_at,end_at FROM planner_tasks WHERE owner_id=?",owner));
            result.put("Study goals",db.queryForList("SELECT title,description,status,target_date,progress FROM planner_goals WHERE owner_id=?",owner));
        }
        for(String data:db.queryForList("SELECT data::text FROM planner_state WHERE owner_id=?",String.class,owner))
            result.putAll(project(json.readTree(data),section,date.toString()));
        return result;
    }

    static Map<String,Object> project(JsonNode doc,Section section,String today){
        Map<String,Object> result=new LinkedHashMap<>();
        List<String> fields=switch(section){
            case PLAN -> List.of("tasks","projects","events","template","goals","vision");
            case WELLBEING -> List.of("habits","groceries","meals","routines","supplements","workouts","waterGoal");
            case PORTFOLIO -> List.of("budget","income","expenses","bills","currency");
            default -> List.of();
        };
        for(String key:fields)if(doc.has(key))result.put(key,doc.get(key));
        if(section==Section.TODAY || section==Section.PLAN || section==Section.WELLBEING){
            for(var day:doc.path("days").properties()){
                if(section==Section.TODAY && !day.getKey().equals(today))continue;
                Map<String,Object> values=new LinkedHashMap<>();
                for(String key:section==Section.WELLBEING ? List.of("water","mood","energy","routine","supp") : List.of("label","blocks","top3"))
                    if(day.getValue().has(key))values.put(key,day.getValue().get(key));
                if(!values.isEmpty())result.put(day.getKey(),values);
            }
            if(section==Section.TODAY && !doc.path("days").has(today) && doc.has("template"))
                result.put(today,Map.of("blocks",doc.get("template")));
            if(section==Section.TODAY)for(String key:List.of("tasks","events")){
                List<JsonNode> items=new ArrayList<>();
                for(JsonNode item:doc.path(key))if(today.equals(item.path("date").asString("")))items.add(item);
                result.put(key,items);
            }
        }
        return result;
    }
}
