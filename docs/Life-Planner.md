# Life Planner — Portfolio v0.5.0

## Overview
Life Planner is a responsive web/PWA workspace and a Flutter module inside Portfolio. It is backed by the same Java 17 / Spring Boot API and PostgreSQL database as the finance application. It is private to the authenticated member; family-finance viewing permissions do not grant access to another member's planner records.

> **Unified web shell (unreleased):** the web/PWA now opens on one Life-styled page with pill tabs **Plan · Wellbeing · Money · Notebook · Workspace**. The original planner tabs below are preserved as **Study & reports** under Workspace, and Notes are merged into the auto-saving Notebook. See [UI-Design.md](UI-Design.md) for the unified layout and routes.

## Release plan and completion status

1. **Website-style UI** — delivered in the responsive Portfolio web/PWA: the unified Life-styled shell adds Plan (Today, Calendar, Work, Goals, Vision Board, Assistant), Wellbeing, Money, merged Notebook and Workspace; the earlier planner tabs remain under Study & reports. Flutter retains native planner screens and a separate Notes screen. The shared REST API is the source of truth.
2. **Core functionality** — delivered: task create/read/update/delete; completion; due-date and schedule filtering; weekly/monthly calendar ranges; DAILY/WEEKDAYS/WEEKLY/MONTHLY recurrence materialized on completion; topics and subtopics; goals and milestones; habit create/edit/check-in/archive; session capture; link existing Notes to task/topic/goal; reminder timestamp storage and due-reminder query.
3. **Productivity** — delivered: Today progress, priority ordering, habit completion totals and current streak, learning-session history, goal progress/milestones and 30-day task/learning summary. Browser notifications are opt-in and work only while the Portfolio page is open in a supported browser; this is not a background push service and does not guarantee delivery when the browser is closed.
4. **Full testing** — test coverage is included for validation, owner isolation, API smoke checks, frontend syntax and migration structure. Actual Maven/Flutter/PostgreSQL/Docker integration execution must be performed in the user's environment if those toolchains/services are not available in the patch preparation environment. Do not treat unexecuted tests as passing.
5. **Release** — v0.5.0 migration is additive/idempotent; update the application image and preserve the existing PostgreSQL volume. Backup before deployment; never run `docker compose down -v` during an upgrade.

## Web navigation

- **Today** — completion progress, priority-sorted tasks, habit check-ins and browser-reminder opt-in.
- **Calendar** — week and month task calendar. Tasks appear by due date or scheduled start date.
- **Tasks** — create/edit/delete, status, category, priority, due date, scheduled start/end, recurrence and reminder time.
- **Topics** — topic/subtopic hierarchy and learning session entry.
- **Goals** — target date, progress and milestones.
- **Habits** — frequency, check-ins, completion totals, streak and archive.
- **Learning** — recorded sessions and notes.
- **Reports** — task created/completed and learning session totals for the last 30 days.
- **Notes** — opens the existing Portfolio Notes module; there is no duplicate Notebook store.

## API contract

All endpoints below require `Authorization: Bearer <Portfolio token>`. Dates use `YYYY-MM-DD`; timestamps should be ISO-8601 with an offset. The Swagger UI at `/swagger-ui/index.html` and JSON at `/v3/api-docs` are generated from the Spring controllers and DTOs. Development only: enable Swagger with `PORTFOLIO_SWAGGER_ENABLED=true`; production defaults it off.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/planner/today?date=` | Today tasks and completion progress |
| GET | `/api/planner/tasks?from=&to=&status=` | Query tasks by date/status |
| POST | `/api/planner/tasks` | Create task |
| PUT/DELETE | `/api/planner/tasks/{id}` | Update/delete task |
| POST | `/api/planner/tasks/{id}/complete` | Complete task and materialize next recurring instance |
| GET | `/api/planner/calendar?from=&to=` | Calendar tasks; maximum 63 days |
| GET | `/api/planner/reminders?days=7` | Owner's reminders in the requested horizon |
| GET/POST | `/api/planner/topics` | List/create topics |
| PUT/DELETE | `/api/planner/topics/{id}` | Update/delete topic |
| GET/POST | `/api/planner/goals` | List/create goals |
| PUT/DELETE | `/api/planner/goals/{id}` | Update/delete goal |
| GET/POST | `/api/planner/goals/{goalId}/milestones` | List/create goal milestones |
| PUT/DELETE | `/api/planner/goals/{goalId}/milestones/{id}` | Update/delete milestone |
| GET/POST | `/api/planner/habits` | List/create habits |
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

Supported recurrence values are `DAILY`, `WEEKDAYS`, `WEEKLY`, `MONTHLY`, or empty. The next task instance is created when the current recurring task is completed; it is not pre-generated in advance. The unique recurrence-instance index makes completion idempotent for a given parent/date.

## Privacy and data model

Tables are additive: `planner_tasks`, `planner_topics`, `planner_goals`, `planner_goal_milestones`, `planner_habits`, `planner_habit_logs`, `planner_sessions`. Tasks may store reminder timestamps and recurrence-parent references. Notes remain in `personal_notes`; the `/links` endpoint validates every linked object against the authenticated owner. Owner IDs are never accepted from client payloads. Existing finance sharing settings do not affect planner visibility.

## Known limitations

- Browser notifications require explicit permission and an open Portfolio page. Native push delivery, server-side scheduling, and guaranteed background notifications are not included.
- Recurrence generates the next occurrence only when a task is completed; skipped/overdue occurrences are not auto-filled.
- Flutter's planner UI is native and shares the same APIs, but its screen set is not pixel-identical to the web interface; the responsive website is the closest match to the reference page.
- Goal progress is user-maintained; completing tasks does not automatically change goal progress.
- The web Notes tab opens the existing Notes experience. The existing note editor exposes optional task/topic/goal relationship selectors.
