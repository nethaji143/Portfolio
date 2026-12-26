# Life Planner — v0.4.0

## Purpose
Life Planner is an owner-private productivity workspace inside Portfolio. It complements, and does not replace, financial records or private Notes. All planner endpoints require the same Portfolio bearer session as the rest of the API. Data is scoped to the authenticated member; family financial sharing does not expose planner records.

## First release scope

- **Today:** tasks due today or scheduled to start today, priority ordering, completion count and progress percentage.
- **Tasks:** title, description, category, priority, status, due date, optional start/end time, recurrence label, optional topic and goal links. Status values: `OPEN`, `IN_PROGRESS`, `DONE`, `CANCELLED`. Priority values: `LOW`, `NORMAL`, `HIGH`, `URGENT`.
- **Topics:** editable subject hierarchy through `parentId`, description, category, status and target date. Suggested starter categories include Software Engineering, AI & Learning, Portfolio Project, Finance and Personal; these are not hard-coded.
- **Goals:** title, description, category, status, target date and manual progress percentage.
- **Habits:** daily/weekday/weekly/custom frequency, category, active state and dated check-ins. A habit is archived by deactivation rather than deleting its history.
- **Learning sessions:** topic-linked start/end timestamps and notes, with a 200-session history limit in the client-facing API response (latest 200).
- **Reports:** task created/completed counts and learning session minutes for a requested period (1–365 days).

The Flutter first screen currently exposes Today, Topics, Goals and Habits. Task creation and completion are available from Today. Calendar navigation, editing dialogs for all item types, recurrence generation, push/local notifications, rich habit streak calculation, milestone editing, and Notes linking UI are future increments; the database/API groundwork must not be mistaken for completed UI.

## REST API

All paths are prefixed `/api/planner` and require `Authorization: Bearer <token>`.

| Method | Path | Description |
|---|---|---|
| GET | `/today?date=YYYY-MM-DD` | Day tasks and completion summary |
| GET | `/tasks?from=&to=&status=` | Filter tasks by due date/status |
| POST | `/tasks` | Create task |
| PUT/DELETE | `/tasks/{id}` | Update/delete own task |
| GET/POST | `/topics` | List/create topics |
| PUT/DELETE | `/topics/{id}` | Update/delete own topic |
| GET/POST | `/goals` | List/create goals |
| PUT/DELETE | `/goals/{id}` | Update/delete own goal |
| GET/POST | `/habits` | List/create active habits |
| POST | `/habits/{id}/check-ins?date=&completed=` | Upsert dated check-in |
| DELETE | `/habits/{id}` | Deactivate own habit |
| GET/POST | `/sessions` | List latest 200/create learning sessions |
| GET | `/reports/summary?days=30` | Productivity summary |

Example task:

```json
{
  "title": "Study Kafka consumer groups",
  "description": "Review partition assignment and rebalancing",
  "category": "LEARNING",
  "priority": "HIGH",
  "status": "OPEN",
  "dueDate": "2026-12-27",
  "startAt": null,
  "endAt": null,
  "recurrence": "",
  "topicId": null,
  "goalId": null
}
```

Use ISO date strings (`YYYY-MM-DD`) and ISO-8601 timestamps with an offset for scheduled/session times. Do not send a local timestamp without an offset.

## Data and privacy

`planner_tasks`, `planner_topics`, `planner_goals`, `planner_habits`, `planner_habit_logs`, and `planner_sessions` are additive tables. They reference the authenticated member. The API always obtains `owner_id` from the bearer session and never accepts an owner ID from a client request. Topic links use owner-aware foreign keys. Habit check-ins are unique per habit/date. Existing finance tables and records are not rewritten. Notes have nullable relationship columns prepared for future linking; the current Notes UI does not yet expose those relationships.

## Migration and deployment

The migration is appended to the existing idempotent `backend/src/main/resources/schema.sql` and records release `0.4.0`. Back up PostgreSQL before deployment. Existing installations should keep their current Compose project name, `.env`, and volume, then rebuild/restart the app using the normal upgrade process. Never run `docker compose down -v` for an upgrade.

Development database access remains bound to `127.0.0.1:5432`; production must use `compose.prod.yaml`, which does not publish the database port. Planner data is included in normal PostgreSQL backups.

## Known limitations / next increment

1. Recurrence is stored as a rule label; this release does not materialize future task instances.
2. No notification delivery or background scheduler is included.
3. Week/month calendar UI and event/time-block entity are not included yet; tasks can carry scheduled timestamps.
4. Goal progress is manually maintained; task completion does not automatically update goal progress.
5. Habit completion history is stored, but consecutive-day streaks are not yet calculated.
6. Flutter currently provides create flows and task/habit completion; full edit forms and delete/archive confirmations remain to be implemented.
7. The existing Notes list remains independent in the UI despite nullable link columns.
