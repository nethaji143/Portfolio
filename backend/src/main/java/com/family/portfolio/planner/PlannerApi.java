package com.family.portfolio.planner;

import com.family.portfolio.account.Accounts;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import io.swagger.v3.oas.annotations.tags.Tag;
import io.swagger.v3.oas.annotations.Operation;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Private, owner-scoped life planner API. All dates use ISO-8601. */
@RestController
@Tag(name = "Life Planner", description = "Owner-private daily planning, tasks, calendar, topics, goals, habits, learning sessions and reports")
@RequestMapping("/api/planner")
public class PlannerApi {
    private final JdbcTemplate db;
    private final Accounts accounts;
    public PlannerApi(JdbcTemplate db, Accounts accounts) { this.db=db; this.accounts=accounts; }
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
    private String recurrence(String value) { String v=value==null?"":value.toUpperCase(Locale.ROOT); if(!Set.of("","DAILY","WEEKDAYS","WEEKLY","MONTHLY").contains(v)) throw bad("Invalid recurrence"); return v; }
    private String priority(String value) { String v=value==null?"NORMAL":value.toUpperCase(Locale.ROOT); if(!Set.of("LOW","NORMAL","HIGH","URGENT").contains(v))throw bad("Invalid priority");return v; }

    public record Task(String title,String description,String category,String priority,String status,String dueDate,String startAt,String endAt,String recurrence,Long topicId,Long goalId,String reminderAt) {}
    @Operation(summary = "Get Today dashboard", description = "Returns owner-private tasks for a date with completion totals and progress.")
    @GetMapping("/today") public Map<String,Object> today(@RequestHeader(value="Authorization",required=false) String a,@RequestParam(required=false) String date) {
        long id=owner(a); String day=date(date==null?LocalDate.now().toString():date,"date");
        List<Map<String,Object>> tasks=db.queryForList("SELECT * FROM planner_tasks WHERE owner_id=? AND (due_date=?::date OR (start_at IS NOT NULL AND start_at::date=?::date)) ORDER BY CASE priority WHEN 'URGENT' THEN 0 WHEN 'HIGH' THEN 1 WHEN 'NORMAL' THEN 2 ELSE 3 END,start_at NULLS LAST,id",id,day,day);
        long completed=tasks.stream().filter(t->"DONE".equals(t.get("status"))).count();
        return Map.of("date",day,"tasks",tasks,"total",tasks.size(),"completed",completed,"progress",tasks.isEmpty()?0:(int)Math.round(completed*100.0/tasks.size()));
    }
    @GetMapping("/reminders") public List<Map<String,Object>> reminders(@RequestHeader(value="Authorization",required=false) String a,@RequestParam(defaultValue="7") int days){long id=owner(a);int span=Math.max(1,Math.min(days,30));return db.queryForList("SELECT id,title,reminder_at,due_date,priority FROM planner_tasks WHERE owner_id=? AND status IN ('OPEN','IN_PROGRESS') AND reminder_at IS NOT NULL AND reminder_at BETWEEN now()-interval '1 minute' AND now()+(?::text || ' days')::interval ORDER BY reminder_at",id,span);}

    @GetMapping("/tasks") public List<Map<String,Object>> tasks(@RequestHeader(value="Authorization",required=false) String a,@RequestParam(required=false) String from,@RequestParam(required=false) String to,@RequestParam(required=false) String status) {
        long id=owner(a); String f=date(from,"from"),t=date(to,"to");
        return db.queryForList("SELECT * FROM planner_tasks WHERE owner_id=? AND (?::date IS NULL OR COALESCE(due_date,start_at::date)>=?::date) AND (?::date IS NULL OR COALESCE(due_date,start_at::date)<=?::date) AND (?::varchar IS NULL OR status=?) ORDER BY COALESCE(due_date,start_at::date) NULLS LAST,start_at NULLS LAST,id DESC",id,f,f,t,t,status,status);
    }
    @PostMapping("/tasks") @ResponseStatus(HttpStatus.CREATED) public Map<String,Object> addTask(@RequestHeader(value="Authorization",required=false) String a,@RequestBody Task x) {
        long id=owner(a); validateLinks(id,x.topicId(),x.goalId()); String title=text(x.title(),160,"title",true),desc=text(x.description(),4000,"description",false),cat=text(x.category(),40,"category",false),rec=recurrence(x.recurrence());
        String p=priority(x.priority()),s=x.status()==null?"OPEN":x.status().toUpperCase(Locale.ROOT);if(!Set.of("OPEN","IN_PROGRESS","DONE","CANCELLED").contains(s))throw bad("Invalid task status");
        Long task=db.queryForObject("INSERT INTO planner_tasks(owner_id,title,description,category,priority,status,due_date,start_at,end_at,recurrence,topic_id,goal_id,reminder_at) VALUES(?,?,?,?,?,?,?::date,?::timestamptz,?::timestamptz,?,?,?,?::timestamptz) RETURNING id",Long.class,id,title,desc,cat,p,s,date(x.dueDate(),"dueDate"),x.startAt(),x.endAt(),rec,x.topicId(),x.goalId(),x.reminderAt());
        accounts.audit(id,"PLANNER_TASK_CREATE",String.valueOf(task));return Map.of("id",task,"ok",true);
    }
    @PutMapping("/tasks/{taskId}") public Map<String,Boolean> updateTask(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long taskId,@RequestBody Task x) {
        long id=owner(a);validateLinks(id,x.topicId(),x.goalId());String s=x.status()==null?"OPEN":x.status().toUpperCase(Locale.ROOT);if(!Set.of("OPEN","IN_PROGRESS","DONE","CANCELLED").contains(s))throw bad("Invalid task status");
        int n=db.update("UPDATE planner_tasks SET title=?,description=?,category=?,priority=?,status=?,due_date=?::date,start_at=?::timestamptz,end_at=?::timestamptz,recurrence=?,topic_id=?,goal_id=?,reminder_at=?::timestamptz,updated_at=now(),completed_at=CASE WHEN ?='DONE' THEN COALESCE(completed_at,now()) ELSE NULL END WHERE id=? AND owner_id=?",text(x.title(),160,"title",true),text(x.description(),4000,"description",false),text(x.category(),40,"category",false),priority(x.priority()),s,date(x.dueDate(),"dueDate"),x.startAt(),x.endAt(),recurrence(x.recurrence()),x.topicId(),x.goalId(),x.reminderAt(),s,taskId,id);
        if(n==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Task not found");return Map.of("ok",true);
    }
    @DeleteMapping("/tasks/{taskId}") public Map<String,Boolean> deleteTask(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long taskId){long id=owner(a);if(db.update("DELETE FROM planner_tasks WHERE id=? AND owner_id=?",taskId,id)==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Task not found");return Map.of("ok",true);}

    @Operation(summary = "Get calendar range", description = "Returns scheduled and due tasks for a date range of up to 63 days.")
    @GetMapping("/calendar") public Map<String,Object> calendar(@RequestHeader(value="Authorization",required=false) String a,@RequestParam String from,@RequestParam String to) {
        long id=owner(a); String f=date(from,"from"),t=date(to,"to"); if(f==null||t==null||LocalDate.parse(t).isBefore(LocalDate.parse(f))||ChronoUnit.DAYS.between(LocalDate.parse(f),LocalDate.parse(t))>62) throw bad("Calendar range must be 1–63 days");
        return Map.of("from",f,"to",t,"tasks",db.queryForList("SELECT * FROM planner_tasks WHERE owner_id=? AND COALESCE(due_date,start_at::date) BETWEEN ?::date AND ?::date AND status<>'CANCELLED' ORDER BY COALESCE(due_date,start_at::date),start_at NULLS LAST",id,f,t));
    }
    @Operation(summary = "Complete task", description = "Completes a task and creates the next occurrence for supported recurrence rules.")
    @PostMapping("/tasks/{taskId}/complete") public Map<String,Object> completeTask(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long taskId) {
        long id=owner(a); Map<String,Object> task;
        try { task=db.queryForMap("SELECT * FROM planner_tasks WHERE id=? AND owner_id=?",taskId,id); } catch(org.springframework.dao.EmptyResultDataAccessException e) { throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Task not found"); }
        db.update("UPDATE planner_tasks SET status='DONE',completed_at=COALESCE(completed_at,now()),updated_at=now() WHERE id=? AND owner_id=?",taskId,id);
        String recurrence=String.valueOf(task.get("recurrence")); Object nextId=null;
        if(!recurrence.isBlank() && task.get("due_date")!=null) {
            LocalDate current=LocalDate.parse(task.get("due_date").toString()); LocalDate next=switch(recurrence.toUpperCase(Locale.ROOT)){case "DAILY"->current.plusDays(1);case "WEEKDAYS"->{LocalDate d=current.plusDays(1);while(d.getDayOfWeek()==DayOfWeek.SATURDAY||d.getDayOfWeek()==DayOfWeek.SUNDAY)d=d.plusDays(1);yield d;}case "WEEKLY"->current.plusWeeks(1);case "MONTHLY"->current.plusMonths(1);default->null;};
            if(next!=null) nextId=db.queryForObject("INSERT INTO planner_tasks(owner_id,title,description,category,priority,status,due_date,recurrence,topic_id,goal_id,recurrence_parent_id) VALUES(?,?,?,?,?,'OPEN',?::date,?,?,?,?) ON CONFLICT(recurrence_parent_id,due_date) WHERE recurrence_parent_id IS NOT NULL AND due_date IS NOT NULL DO UPDATE SET updated_at=now() RETURNING id",Long.class,id,task.get("title"),task.get("description"),task.get("category"),task.get("priority"),next.toString(),recurrence,task.get("topic_id"),task.get("goal_id"),taskId);
        }
        return Map.of("ok",true,"nextTaskId",nextId==null?0:nextId);
    }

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
    @GetMapping("/habits") public List<Map<String,Object>> habits(@RequestHeader(value="Authorization",required=false) String a,@RequestParam(required=false) String date){long id=owner(a);String d=date(date==null?LocalDate.now().toString():date,"date");return db.queryForList("SELECT h.*, (SELECT count(*) FROM planner_habit_logs l WHERE l.habit_id=h.id AND l.owner_id=h.owner_id AND l.completed=true) AS completions, COALESCE((SELECT min(days.n) FROM generate_series(0,365) AS days(n) WHERE NOT EXISTS(SELECT 1 FROM planner_habit_logs x WHERE x.habit_id=h.id AND x.owner_id=h.owner_id AND x.log_date=current_date-days.n AND x.completed=true)),366) AS streak, EXISTS(SELECT 1 FROM planner_habit_logs l WHERE l.habit_id=h.id AND l.owner_id=h.owner_id AND l.log_date=?::date AND l.completed=true) AS done_today FROM planner_habits h WHERE h.owner_id=? AND h.active=true ORDER BY h.name",d,id);}
    @PostMapping("/habits") @ResponseStatus(HttpStatus.CREATED) public Map<String,Object> addHabit(@RequestHeader(value="Authorization",required=false) String a,@RequestBody Habit x){long id=owner(a);String frequency=x.frequency()==null?"DAILY":x.frequency().toUpperCase(Locale.ROOT);if(!Set.of("DAILY","WEEKDAYS","WEEKLY","CUSTOM").contains(frequency))throw bad("Invalid habit frequency");Long key=db.queryForObject("INSERT INTO planner_habits(owner_id,name,description,frequency,category) VALUES(?,?,?,?,?) RETURNING id",Long.class,id,text(x.name(),120,"habit name",true),text(x.description(),1000,"description",false),frequency,text(x.category(),40,"category",false));return Map.of("id",key,"ok",true);}
    @PutMapping("/habits/{id}") public Map<String,Boolean> updateHabit(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long id,@RequestBody Habit x){long owner=owner(a);String frequency=x.frequency()==null?"DAILY":x.frequency().toUpperCase(Locale.ROOT);if(!Set.of("DAILY","WEEKDAYS","WEEKLY","CUSTOM").contains(frequency))throw bad("Invalid habit frequency");int n=db.update("UPDATE planner_habits SET name=?,description=?,frequency=?,category=?,updated_at=now() WHERE id=? AND owner_id=? AND active=true",text(x.name(),120,"habit name",true),text(x.description(),1000,"description",false),frequency,text(x.category(),40,"category",false),id,owner);if(n==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Habit not found");return Map.of("ok",true);}

    @PostMapping("/habits/{id}/check-ins") public Map<String,Boolean> checkin(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long id,@RequestParam(required=false) String date,@RequestParam(defaultValue="true") boolean completed){long owner=owner(a);String d=date(date==null?LocalDate.now().toString():date,"date");int n=db.update("INSERT INTO planner_habit_logs(owner_id,habit_id,log_date,completed) SELECT ?,id,?::date,? FROM planner_habits WHERE id=? AND owner_id=? ON CONFLICT(habit_id,log_date) DO UPDATE SET completed=EXCLUDED.completed",owner,d,completed,id,owner);if(n==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Habit not found");return Map.of("ok",true);}
    @DeleteMapping("/habits/{id}") public Map<String,Boolean> deleteHabit(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long id){long owner=owner(a);if(db.update("UPDATE planner_habits SET active=false,updated_at=now() WHERE id=? AND owner_id=?",id,owner)==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Habit not found");return Map.of("ok",true);}

    public record Milestone(String title,String dueDate,Boolean completed) {}
    @Operation(summary = "List goal milestones")
    @GetMapping("/goals/{goalId}/milestones") public List<Map<String,Object>> milestones(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long goalId){long id=owner(a);if(db.queryForObject("SELECT count(*) FROM planner_goals WHERE id=? AND owner_id=?",Long.class,goalId,id)==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Goal not found");return db.queryForList("SELECT * FROM planner_goal_milestones WHERE owner_id=? AND goal_id=? ORDER BY due_date NULLS LAST,id",id,goalId);}
    @PostMapping("/goals/{goalId}/milestones") @ResponseStatus(HttpStatus.CREATED) public Map<String,Object> addMilestone(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long goalId,@RequestBody Milestone x){long id=owner(a);if(db.queryForObject("SELECT count(*) FROM planner_goals WHERE id=? AND owner_id=?",Long.class,goalId,id)==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Goal not found");Long key=db.queryForObject("INSERT INTO planner_goal_milestones(owner_id,goal_id,title,due_date,completed,completed_at) VALUES(?,?,?,?::date,?,CASE WHEN ? THEN now() ELSE NULL END) RETURNING id",Long.class,id,goalId,text(x.title(),160,"milestone title",true),date(x.dueDate(),"dueDate"),Boolean.TRUE.equals(x.completed()),Boolean.TRUE.equals(x.completed()));return Map.of("id",key,"ok",true);}
    @PutMapping("/goals/{goalId}/milestones/{id}") public Map<String,Boolean> updateMilestone(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long goalId,@PathVariable long id,@RequestBody Milestone x){long owner=owner(a);boolean done=Boolean.TRUE.equals(x.completed());int n=db.update("UPDATE planner_goal_milestones SET title=?,due_date=?::date,completed=?,completed_at=CASE WHEN ? THEN COALESCE(completed_at,now()) ELSE NULL END,updated_at=now() WHERE id=? AND goal_id=? AND owner_id=?",text(x.title(),160,"milestone title",true),date(x.dueDate(),"dueDate"),done,done,id,goalId,owner);if(n==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Milestone not found");return Map.of("ok",true);}
    @DeleteMapping("/goals/{goalId}/milestones/{id}") public Map<String,Boolean> deleteMilestone(@RequestHeader(value="Authorization",required=false) String a,@PathVariable long goalId,@PathVariable long id){long owner=owner(a);if(db.update("DELETE FROM planner_goal_milestones WHERE id=? AND goal_id=? AND owner_id=?",id,goalId,owner)==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Milestone not found");return Map.of("ok",true);}

    public record SessionInput(Long topicId,String title,String startedAt,String endedAt,String notes) {}
    @GetMapping("/sessions") public List<Map<String,Object>> sessions(@RequestHeader(value="Authorization",required=false) String a){return db.queryForList("SELECT * FROM planner_sessions WHERE owner_id=? ORDER BY started_at DESC LIMIT 200",owner(a));}
    @PostMapping("/sessions") @ResponseStatus(HttpStatus.CREATED) public Map<String,Object> addSession(@RequestHeader(value="Authorization",required=false) String a,@RequestBody SessionInput x){long id=owner(a);if(x.topicId()!=null && db.queryForObject("SELECT count(*) FROM planner_topics WHERE id=? AND owner_id=?",Long.class,x.topicId(),id)==0)throw bad("Topic not found");if(x.startedAt()==null||x.endedAt()==null)throw bad("Session start and end are required");Long key=db.queryForObject("INSERT INTO planner_sessions(owner_id,topic_id,title,started_at,ended_at,notes) VALUES(?,?,?,?::timestamptz,?::timestamptz,?) RETURNING id",Long.class,id,x.topicId(),text(x.title(),160,"session title",true),x.startedAt(),x.endedAt(),text(x.notes(),2000,"notes",false));return Map.of("id",key,"ok",true);}
    @GetMapping("/reports/summary") public Map<String,Object> summary(@RequestHeader(value="Authorization",required=false) String a,@RequestParam(defaultValue="30") int days){long id=owner(a);int span=Math.max(1,Math.min(days,365));Map<String,Object> task=db.queryForMap("SELECT count(*) FILTER(WHERE created_at>=now()-(?::text || ' days')::interval) AS created,count(*) FILTER(WHERE completed_at>=now()-(?::text || ' days')::interval) AS completed FROM planner_tasks WHERE owner_id=?",span,span,id);Map<String,Object> sessions=db.queryForMap("SELECT count(*) AS sessions,COALESCE(sum(extract(epoch FROM (ended_at-started_at))/60),0)::bigint AS minutes FROM planner_sessions WHERE owner_id=? AND started_at>=now()-(?::text || ' days')::interval",id,span);return Map.of("days",span,"tasks",task,"learning",sessions);}
}
