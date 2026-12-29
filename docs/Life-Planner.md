# Life Planner — Portfolio 0.5.0 (unified workspace, schema release 0.6.0)

## Overview and status

Life Planner is an **implemented** part of the Portfolio application: a responsive web/PWA workspace and a basic Flutter module backed by the same Java 17 / Spring Boot 4.2.1 API and PostgreSQL database as the finance application. It is private to the authenticated member; family-finance viewing permissions do not grant access to another member's planner records, notes or planner state.

The web/PWA opens on one Life-styled page with primary pill tabs **Overview · Plan · Wellbeing · Money · Notebook · Workspace**. **Overview** is the home page and shows all Plan, Wellbeing and Money details, including the private planner documents and finance records. Plan and Wellbeing screens persist a per-member planner document through `/api/planner/state`. The earlier planner screens remain available as **Workspace → Study & reports**, and Notes are merged into the auto-saving **Notebook**. See [UI-Design.md](UI-Design.md) for the unified layout and routes.

## Feature coverage

| Area | Status | Notes |
|---|---|---|
| Unified Plan/Wellbeing workspace (Today, Calendar, Work, Goals, Vision Board, Assistant, Fitness, Self-care, Groceries) | Implemented | Document saved per member via `/api/planner/state`, optimistic version, 4 MB limit |
| Study & reports (Today, Calendar, Tasks, Topics, Goals, Habits, Learning, Reports) | Implemented | Uses legacy `/api/planner/*` APIs; notes merged into Notebook |
| Tasks | Implemented | Create/read/update/delete, priority/status, due date, scheduled start/end, topic/goal links, recurrence, reminder timestamp; completion via `/complete` |
| Recurrence | Implemented with limitation | `DAILY`, `WEEKDAYS`, `WEEKLY`, `MONTHLY`; next instance materialized only when current task is completed, idempotent via unique `(recurrence_parent_id, due_date)` index |
| Topics/subtopics | Implemented | Parent/child hierarchy, category, status, target date |
| Goals and milestones | Implemented | Manual progress 0–100, target date, milestone CRUD; completing tasks does not auto-update goal progress |
| Habits | Implemented | Frequency `DAILY`, `WEEKDAYS`, `WEEKLY`, `CUSTOM`; daily check-in upsert, completion count and streak; delete archives (`active=false`) preserving logs |
| Learning sessions | Implemented | Start/end timestamps required, optional topic ownership check, notes; latest 200 returned |
| Reports | Implemented | 1–365 day window for task created/completed counts and session count/minutes |
| Notes | Implemented | Existing `personal_notes`; revisions auto-save; optional links to owned tasks/topics/goals via `PUT /api/notes/{id}/links` |
| Browser reminders | Implemented with limitation | Opt-in notifications while the supported browser page is open; no server push, background scheduling or guaranteed delivery |
| Flutter planner | Partial | Native Today/Topics/Goals/Habits screen sharing APIs; not pixel-identical to web; unsigned web/macOS/iOS builds verified locally 28 Dec 2026; Android/Windows builds, signing and device tests not verified |

## Web navigation

- **Today** — completion progress, priority-sorted tasks, habit check-ins and browser-reminder opt-in.
- **Calendar** — week and month task calendar; tasks appear by due date or scheduled start date.
- **Work** — top tasks, focus timer, projects (stored in the unified planner document).
- **Goals** — goal cards, progress and milestones (unified document).
- **Vision Board / Assistant / Wellbeing views** — personal planning screens persisted in the per-member document; Assistant is on-device/local UI behavior, not an external AI service.
- **Workspace → Study & reports** — legacy planner tabs (Today, Calendar, Tasks, Topics, Goals, Habits, Learning, Reports) using `/api/planner/*`.
- **Notebook** — opens the existing Notes module with optional task/topic/goal links and the Password vault button (experimental, disabled by default).

## API contract

All endpoints below require `Authorization: Bearer <Portfolio token>`. Dates use `YYYY-MM-DD`; timestamps use ISO-8601 with offset. Swagger UI is at `/swagger-ui/index.html` and JSON at `/v3/api-docs` (development only; production Compose disables Swagger). See [Swagger.md](Swagger.md) for the full endpoint inventory.

| Method | Endpoint | Purpose |
|---|---|---|
| GET/PUT | `/api/planner/state` | Read/save the member's unified planner document. `GET` returns `{data, version}` (`version` 0 when none saved); `PUT` accepts `{data, version}`, data must be a JSON object, max UTF-8 size 4 MB (`413`), stale version/conflict returns `409`, response `{version}` incremented. |
| GET | `/api/planner/today?date=` | Today tasks and completion progress |
| GET | `/api/planner/reminders?days=7` | Owner's open/in-progress reminders in the next 1–30 days (clamped) |
| GET | `/api/planner/tasks?from=&to=&status=` | Query tasks by date/status |
| POST | `/api/planner/tasks` | Create task |
| PUT/DELETE | `/api/planner/tasks/{taskId}` | Update/delete task |
| POST | `/api/planner/tasks/{taskId}/complete` | Complete task and materialize next recurring instance |
| GET | `/api/planner/calendar?from=&to=` | Calendar tasks; maximum 63 days |
| GET/POST | `/api/planner/topics` | List/create topics |
| PUT/DELETE | `/api/planner/topics/{id}` | Update/delete topic |
| GET/POST | `/api/planner/goals` | List/create goals |
| PUT/DELETE | `/api/planner/goals/{id}` | Update/delete goal |
| GET/POST | `/api/planner/goals/{goalId}/milestones` | List/create goal milestones |
| PUT/DELETE | `/api/planner/goals/{goalId}/milestones/{id}` | Update/delete milestone |
| GET/POST | `/api/planner/habits` | List active habits/create habit |
| PUT/DELETE | `/api/planner/habits/{id}` | Update/archive habit |
| POST | `/api/planner/habits/{id}/check-ins?date=&completed=` | Upsert habit check-in |
| GET/POST | `/api/planner/sessions` | List latest 200 / create learning sessions |
| GET | `/api/planner/reports/summary?days=30` | Productivity summary (1–365 days) |
| PUT | `/api/notes/{id}/links` | Link an existing note to owned task/topic/goal |

### Task example

```json
{
  "title": "Study Kafka consumer groups",
  "description": "Review partition assignment and rebalancing",
  "category": "LEARNING",
  "priority": "HIGH",
  "status": "OPEN",
  "dueDate": "2026-12-27",
  "startAt": "2026-12-27T19:00:00+05:30",
  "endAt": "2026-12-27T20:00:00+05:30",
  "recurrence": "WEEKLY",
  "topicId": null,
  "goalId": null,
  "reminderAt": "2026-12-27T18:45:00+05:30"
}
```

Supported recurrence values are `DAILY`, `WEEKDAYS`, `WEEKLY`, `MONTHLY` or empty. The next task instance is created when the current recurring task is completed; it is not pre-generated. The unique recurrence-instance index makes completion idempotent for a given parent/date.

## Privacy and data model

Planner tables are additive: `planner_tasks`, `planner_topics`, `planner_goals`, `planner_goal_milestones`, `planner_habits`, `planner_habit_logs`, `planner_sessions` and (schema release `0.6.0`) `planner_state` (one JSONB document per member with optimistic `version`). Tasks may store reminder timestamps and recurrence-parent references. Notes remain in `personal_notes`; the `/links` endpoint validates every linked object against the authenticated owner. Owner IDs are never accepted from client payloads. Existing finance sharing settings do not affect planner visibility. Full table/index detail is in [Database.md](Database.md).

## Known limitations

- Browser notifications require explicit permission and an open Portfolio page. Native push delivery, server-side scheduling and guaranteed background notifications are not included.
- Recurrence generates the next occurrence only when a task is completed; skipped/overdue occurrences are not auto-filled.
- Flutter's planner UI is native and shares the APIs, but its screen set is not pixel-identical to the web interface; the responsive website is the closest match to the reference design.
- Goal progress is user-maintained; completing tasks does not automatically change goal progress.
- The unified planner document is server-saved per member with optimistic conflict reporting; it is not a multi-user collaborative planner.
- The web Notes tab opens the existing Notes experience with optional task/topic/goal relationship selectors.

## Related diagrams and docs

- [Integrated Life Planner diagram](diagrams/portfolio-life-planner.mmd)
- [Navigation diagram](diagrams/navigation.mmd)
- [UI Design](UI-Design.md), [Database](Database.md), [Swagger](Swagger.md), [Testing](Testing.md)

## Family view

See [Business Rules](Business-Rules.md) and the [User guide](User-Guide.md). The shared Today view uses the current India date, schedule blocks and matching tasks and events. Daily plan includes planner schedules and study task summaries. Wellbeing has a separate projection. Receiving a section never imports it into the recipient’s planner.
