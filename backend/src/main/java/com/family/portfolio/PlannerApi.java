package com.family.portfolio;

import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Private, owner-scoped life planner API. All dates use ISO-8601. */
@RestController
@RequestMapping("/api/planner")
public class PlannerApi {
    private final JdbcTemplate db;
    private final PortfolioApi accounts;
    public PlannerApi(JdbcTemplate db, PortfolioApi accounts) { this.db=db; this.accounts=accounts; }
    private long owner(String auth) { return accounts.auth(auth).id(); }
    private ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST,message); }
    private String text(String value,int max,String field,boolean required) {
        String v=value==null?"":value.strip();
        if ((required && v.isBlank()) || v.length()>max) throw bad("Invalid "+field);
        return v;
    }
    private String date(String value,String field) {
        if(value==null||value.isBlank()) return null;
        try { return LocalDate.parse(value).toString(); } catch(Exception e) { throw bad("Invalid "+field+"; use YYYY-MM-DD"); }
    }
    private void validateLinks(long owner,Long topicId,Long goalId) {
        if(topicId!=null && db.queryForObject("SELECT count(*) FROM planner_topics WHERE id=? AND owner_id=?",Long.class,topicId,owner)==0) throw bad("Topic not found");
        if(goalId!=null && db.queryForObject("SELECT count(*) FROM planner_goals WHERE id=? AND owner_id=?",Long.class,goalId,owner)==0) throw bad("Goal not found");
    }
    private String priority(String value) { String v=value==null?"NORMAL":value.toUpperCase(Locale.ROOT); if(!Set.of("LOW","NORMAL","HIGH","URGENT").contains(v))throw bad("Invalid priority");return v; }

    public record Task(String title,String description,String category,String priority,String status,String dueDate,String startAt,String endAt,String recurrence,Long topicId,Long goalId) {}
    @GetMapping("/today") public Map<String,Object> today(@RequestHeader(value="Authorization",required=false) String a,@RequestParam(required=false) String date) {
        long id=owner(a); String day=date(date==null?LocalDate.now().toString():date,"date");
        List<Map<String,Object>> tasks=db.queryForList("SELECT * FROM planner_tasks WHERE owner_id=? AND (due_date=? OR (start_at IS NOT NULL AND start_at::date=?)) ORDER BY CASE priority WHEN 'URGENT' THEN 0 WHEN 'HIGH' THEN 1 WHEN 'NORMAL' THEN 2 ELSE 3 END,start_at NULLS LAST,id",id,day,day);
        long completed=tasks.stream().filter(t->"DONE".equals(t.get("status"))).count();
        return Map.of("date",day,"tasks",tasks,"total",tasks.size(),"completed",completed,"progress",tasks.isEmpty()?0:(int)Math.round(completed*100.0/tasks.size()));
    }
    @GetMapping("/tasks") public List<Map<String,Object>> tasks(@RequestHeader(value="Authorization",required=false) String a,@RequestParam(required=false) String from,@RequestParam(required=false) String to,@RequestParam(required=false) String status) {
        long id=owner(a); String f=date(from,"from"),t=date(to,"to");
        return db.queryForList("SELECT * FROM planner_tasks WHERE owner_id=? AND (?::date IS NULL OR due_date>=?::date) AND (?::date IS NULL OR due_date<=?::date) AND (?::varchar IS NULL OR status=?) ORDER BY due_date NULLS LAST,start_at NULLS LAST,id DESC",id,f,f,t,t,status,status);
    }
    @PostMapping("/tasks") @ResponseStatus(HttpStatus.CREATED) public Map<String,Object> addTask(@RequestHeader(value="Authorization",required=false) String a,@RequestBody Task x) {
        long id=owner(a); validateLinks(id,x.topicId(),x.goalId()); String title=text(x.title(),160,"title",true),desc=text(x.description(),4000,"description",false),cat=text(x.category(),40,"category",false),rec=text(x.recurrence(),30,"recurrence",false);
        String p=priority(x.priority()),s=x.status()==null?"OPEN":x.status().toUpperCase(Locale.ROOT);if(!Set.of("OPEN","IN_PROGRESS","DONE","CANCELLED").contains(s))throw bad("Invalid task status");
        Long task=db.queryForObject("INSERT INTO planner_tasks(owner_id,title,description,category,priority,status,due_date,start_at,end_at,recurrence,topic_id,goal_id) VALUES(?,?,?,?,?,?,?::date,?::timestamptz,?::timestamptz,?,?,?) RETURNING id",Long.class,id,title,desc,cat,p,s,date(x.dueDate(),"dueDate"),x.startAt(),x.endAt(),rec,x.topicId(),x.goalId());
        accounts.audit(id,"PLANNER_TASK_CREATE",String.valueOf(task));return Map.of("id",task,"ok",true);
    }
    @PutMapping("/tasks/{taskId}") public Map<String,Boolean> updateTask(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long taskId,@RequestBody Task x) {
        long id=owner(a);validateLinks(id,x.topicId(),x.goalId());String s=x.status()==null?"OPEN":x.status().toUpperCase(Locale.ROOT);if(!Set.of("OPEN","IN_PROGRESS","DONE","CANCELLED").contains(s))throw bad("Invalid task status");
        int n=db.update("UPDATE planner_tasks SET title=?,description=?,category=?,priority=?,status=?,due_date=?::date,start_at=?::timestamptz,end_at=?::timestamptz,recurrence=?,topic_id=?,goal_id=?,updated_at=now(),completed_at=CASE WHEN ?='DONE' THEN COALESCE(completed_at,now()) ELSE NULL END WHERE id=? AND owner_id=?",text(x.title(),160,"title",true),text(x.description(),4000,"description",false),text(x.category(),40,"category",false),priority(x.priority()),s,date(x.dueDate(),"dueDate"),x.startAt(),x.endAt(),text(x.recurrence(),30,"recurrence",false),x.topicId(),x.goalId(),s,taskId,id);
        if(n==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Task not found");return Map.of("ok",true);
    }
    @DeleteMapping("/tasks/{taskId}") public Map<String,Boolean> deleteTask(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long taskId){long id=owner(a);if(db.update("DELETE FROM planner_tasks WHERE id=? AND owner_id=?",taskId,id)==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Task not found");return Map.of("ok",true);}

    public record Topic(String name,String description,String category,String status,Long parentId,String targetDate) {}
    private String topicStatus(String value) { String v=value==null?"NOT_STARTED":value.toUpperCase(Locale.ROOT); if(!Set.of("NOT_STARTED","IN_PROGRESS","COMPLETED","ON_HOLD").contains(v)) throw bad("Invalid topic status"); return v; }
    private String goalStatus(String value) { String v=value==null?"ACTIVE":value.toUpperCase(Locale.ROOT); if(!Set.of("ACTIVE","COMPLETED","PAUSED","CANCELLED").contains(v)) throw bad("Invalid goal status"); return v; }
    private void validateParent(long owner,Long parentId) { if(parentId!=null && db.queryForObject("SELECT count(*) FROM planner_topics WHERE id=? AND owner_id=?",Long.class,parentId,owner)==0) throw bad("Parent topic not found"); }
    @GetMapping("/topics") public List<Map<String,Object>> topics(@RequestHeader(value="Authorization",required=false) String a){return db.queryForList("SELECT t.*,p.name AS parent_name,(SELECT count(*) FROM planner_topics c WHERE c.parent_id=t.id) AS child_count FROM planner_topics t LEFT JOIN planner_topics p ON p.id=t.parent_id WHERE t.owner_id=? ORDER BY t.parent_id NULLS FIRST,t.name",owner(a));}
    @PostMapping("/topics") @ResponseStatus(HttpStatus.CREATED) public Map<String,Object> addTopic(@RequestHeader(value="Authorization",required=false) String a,@RequestBody Topic x){long id=owner(a);validateParent(id,x.parentId());Long key=db.queryForObject("INSERT INTO planner_topics(owner_id,name,description,category,status,parent_id,target_date) VALUES(?,?,?,?,?,?,?::date) RETURNING id",Long.class,id,text(x.name(),120,"topic name",true),text(x.description(),3000,"description",false),text(x.category(),40,"category",false),topicStatus(x.status()),x.parentId(),date(x.targetDate(),"targetDate"));return Map.of("id",key,"ok",true);}
    @PutMapping("/topics/{id}") public Map<String,Boolean> updateTopic(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long id,@RequestBody Topic x){long owner=owner(a);validateParent(owner,x.parentId());int n=db.update("UPDATE planner_topics SET name=?,description=?,category=?,status=?,parent_id=?,target_date=?::date,updated_at=now() WHERE id=? AND owner_id=?",text(x.name(),120,"topic name",true),text(x.description(),3000,"description",false),text(x.category(),40,"category",false),topicStatus(x.status()),x.parentId(),date(x.targetDate(),"targetDate"),id,owner);if(n==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Topic not found");return Map.of("ok",true);}
    @DeleteMapping("/topics/{id}") public Map<String,Boolean> deleteTopic(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long id){long owner=owner(a);if(db.update("DELETE FROM planner_topics WHERE id=? AND owner_id=?",id,owner)==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Topic not found");return Map.of("ok",true);}

    public record Goal(String title,String description,String category,String status,String targetDate,Integer progress) {}
    @GetMapping("/goals") public List<Map<String,Object>> goals(@RequestHeader(value="Authorization",required=false) String a){return db.queryForList("SELECT * FROM planner_goals WHERE owner_id=? ORDER BY target_date NULLS LAST,id DESC",owner(a));}
    @PostMapping("/goals") @ResponseStatus(HttpStatus.CREATED) public Map<String,Object> addGoal(@RequestHeader(value="Authorization",required=false) String a,@RequestBody Goal x){long id=owner(a);int progress=x.progress()==null?0:x.progress();if(progress<0||progress>100)throw bad("Progress must be 0–100");Long key=db.queryForObject("INSERT INTO planner_goals(owner_id,title,description,category,status,target_date,progress) VALUES(?,?,?,?,?,?::date,?) RETURNING id",Long.class,id,text(x.title(),160,"goal title",true),text(x.description(),3000,"description",false),text(x.category(),40,"category",false),goalStatus(x.status()),date(x.targetDate(),"targetDate"),progress);return Map.of("id",key,"ok",true);}
    @PutMapping("/goals/{id}") public Map<String,Boolean> updateGoal(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long id,@RequestBody Goal x){long owner=owner(a);int p=x.progress()==null?0:x.progress();if(p<0||p>100)throw bad("Progress must be 0–100");int n=db.update("UPDATE planner_goals SET title=?,description=?,category=?,status=?,target_date=?::date,progress=?,updated_at=now() WHERE id=? AND owner_id=?",text(x.title(),160,"goal title",true),text(x.description(),3000,"description",false),text(x.category(),40,"category",false),goalStatus(x.status()),date(x.targetDate(),"targetDate"),p,id,owner);if(n==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Goal not found");return Map.of("ok",true);}
    @DeleteMapping("/goals/{id}") public Map<String,Boolean> deleteGoal(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long id){long owner=owner(a);if(db.update("DELETE FROM planner_goals WHERE id=? AND owner_id=?",id,owner)==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Goal not found");return Map.of("ok",true);}

    public record Habit(String name,String description,String frequency,String category) {}
    @GetMapping("/habits") public List<Map<String,Object>> habits(@RequestHeader(value="Authorization",required=false) String a,@RequestParam(required=false) String date){long id=owner(a);String d=date(date==null?LocalDate.now().toString():date,"date");return db.queryForList("SELECT h.*, (SELECT count(*) FROM planner_habit_logs l WHERE l.habit_id=h.id AND l.owner_id=h.owner_id AND l.completed=true) AS completions, EXISTS(SELECT 1 FROM planner_habit_logs l WHERE l.habit_id=h.id AND l.owner_id=h.owner_id AND l.log_date=?::date AND l.completed=true) AS done_today FROM planner_habits h WHERE h.owner_id=? AND h.active=true ORDER BY h.name",d,id);}
    @PostMapping("/habits") @ResponseStatus(HttpStatus.CREATED) public Map<String,Object> addHabit(@RequestHeader(value="Authorization",required=false) String a,@RequestBody Habit x){long id=owner(a);String frequency=x.frequency()==null?"DAILY":x.frequency().toUpperCase(Locale.ROOT);if(!Set.of("DAILY","WEEKDAYS","WEEKLY","CUSTOM").contains(frequency))throw bad("Invalid habit frequency");Long key=db.queryForObject("INSERT INTO planner_habits(owner_id,name,description,frequency,category) VALUES(?,?,?,?,?) RETURNING id",Long.class,id,text(x.name(),120,"habit name",true),text(x.description(),1000,"description",false),frequency,text(x.category(),40,"category",false));return Map.of("id",key,"ok",true);}
    @PostMapping("/habits/{id}/check-ins") public Map<String,Boolean> checkin(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long id,@RequestParam(required=false) String date,@RequestParam(defaultValue="true") boolean completed){long owner=owner(a);String d=date(date==null?LocalDate.now().toString():date,"date");int n=db.update("INSERT INTO planner_habit_logs(owner_id,habit_id,log_date,completed) SELECT ?,id,?::date,? FROM planner_habits WHERE id=? AND owner_id=? ON CONFLICT(habit_id,log_date) DO UPDATE SET completed=EXCLUDED.completed",owner,d,completed,id,owner);if(n==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Habit not found");return Map.of("ok",true);}
    @DeleteMapping("/habits/{id}") public Map<String,Boolean> deleteHabit(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long id){long owner=owner(a);if(db.update("UPDATE planner_habits SET active=false,updated_at=now() WHERE id=? AND owner_id=?",id,owner)==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Habit not found");return Map.of("ok",true);}

    public record SessionInput(Long topicId,String title,String startedAt,String endedAt,String notes) {}
    @GetMapping("/sessions") public List<Map<String,Object>> sessions(@RequestHeader(value="Authorization",required=false) String a){return db.queryForList("SELECT * FROM planner_sessions WHERE owner_id=? ORDER BY started_at DESC LIMIT 200",owner(a));}
    @PostMapping("/sessions") @ResponseStatus(HttpStatus.CREATED) public Map<String,Object> addSession(@RequestHeader(value="Authorization",required=false) String a,@RequestBody SessionInput x){long id=owner(a);if(x.topicId()!=null && db.queryForObject("SELECT count(*) FROM planner_topics WHERE id=? AND owner_id=?",Long.class,x.topicId(),id)==0)throw bad("Topic not found");if(x.startedAt()==null||x.endedAt()==null)throw bad("Session start and end are required");Long key=db.queryForObject("INSERT INTO planner_sessions(owner_id,topic_id,title,started_at,ended_at,notes) VALUES(?,?,?,?::timestamptz,?::timestamptz,?) RETURNING id",Long.class,id,x.topicId(),text(x.title(),160,"session title",true),x.startedAt(),x.endedAt(),text(x.notes(),2000,"notes",false));return Map.of("id",key,"ok",true);}
    @GetMapping("/reports/summary") public Map<String,Object> summary(@RequestHeader(value="Authorization",required=false) String a,@RequestParam(defaultValue="30") int days){long id=owner(a);int span=Math.max(1,Math.min(days,365));Map<String,Object> task=db.queryForMap("SELECT count(*) FILTER(WHERE created_at>=now()-(?::text || ' days')::interval) AS created,count(*) FILTER(WHERE completed_at>=now()-(?::text || ' days')::interval) AS completed FROM planner_tasks WHERE owner_id=?",span,span,id);Map<String,Object> sessions=db.queryForMap("SELECT count(*) AS sessions,COALESCE(sum(extract(epoch FROM (ended_at-started_at))/60),0)::bigint AS minutes FROM planner_sessions WHERE owner_id=? AND started_at>=now()-(?::text || ' days')::interval",id,span);return Map.of("days",span,"tasks",task,"learning",sessions);}
}
