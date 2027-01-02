# API documentation and Swagger

Development Swagger UI: `http://127.0.0.1:8080/swagger-ui/index.html`. OpenAPI JSON: `http://127.0.0.1:8080/v3/api-docs`. Production Compose forces `PORTFOLIO_SWAGGER_ENABLED=false`, disabling both. The generated schema reflects Spring controllers, request records, response types, `@Operation`/`@Tag` metadata and security metadata (`Portfolio API`, version `0.5.0`).

Sign in with `POST /api/login` using a bootstrap/member account, then use the returned bearer token in Swagger's **Authorize** control (the UI does not persist authorization across reloads). Never share tokens or use real financial data in disposable deployments. Bearer token format and API contracts are unchanged: schema 0.9.0 keeps only token hashes and member/time metadata in PostgreSQL. Unexpired sessions survive app restart but never a backup restore; logout invalidates the presented token, and password reset, blocking or account deletion invalidates all sessions for that member.

## Endpoint inventory

All `/api/*` routes except `POST /api/login` and `GET /api/version` require `Authorization: Bearer <token>`.

| Area | Endpoints |
|---|---|
| Core/auth | POST `/api/login`, `/api/logout`, GET `/api/me`, `/api/version`, GET/PUT `/api/profile` |
| Registration | GET `/api/signup` for enabled methods. POST under that path to `/send` (email), `/verify` (email, username, name, password, code), `/google` (code, verifier) or `/native` (idToken). |
| Family | GET `/api/sharing` lists active grants and outgoing invitations. POST there with username and sections (TODAY, PLAN, PORTFOLIO, LOANS, NOTES, WELLBEING). POST `/api/sharing/claim` with code. GET `/api/sharing/{owner}/{section}`. DELETE `/api/sharing/{recipient}`. |
| Operations | GET `/api/admin/summary`. Member directory, permissions and audit-list endpoints retired. Legacy family scope resolves to the owner only. |
| Legacy entries | `GET /api/entries?scope=mine\|family`; `POST /api/entries`; `PUT /api/entries/{id}`; `DELETE /api/entries/{id}` |
| Finance | `GET /api/finance/modules`; `GET /api/finance/items?scope=&module=`; `POST /api/finance/items`; `PUT /api/finance/items/{id}`; `DELETE /api/finance/items/{id}`; `POST /api/finance/calculate`; `GET /api/finance/dashboard?scope=` |
| Notes | `GET /api/notes`; `POST /api/notes`; `PUT /api/notes/{id}`; `PUT /api/notes/{id}/links`; `DELETE /api/notes/{id}` |
| Unified planner state | `GET /api/planner/state`; `PUT /api/planner/state` (`{data, version}`, optimistic `409`, 4 MB limit) |
| Life Planner | `GET /api/planner/today?date=`; `GET /api/planner/reminders?days=7`; `GET/POST /api/planner/tasks`; `PUT/DELETE /api/planner/tasks/{taskId}`; `POST /api/planner/tasks/{taskId}/complete`; `GET /api/planner/calendar?from=&to=`; `GET/POST /api/planner/topics`; `PUT/DELETE /api/planner/topics/{id}`; `GET/POST /api/planner/goals`; `PUT/DELETE /api/planner/goals/{id}`; `GET/POST /api/planner/goals/{goalId}/milestones`; `PUT/DELETE /api/planner/goals/{goalId}/milestones/{id}`; `GET/POST /api/planner/habits`; `PUT/DELETE /api/planner/habits/{id}`; `POST /api/planner/habits/{id}/check-ins?date=&completed=`; `GET/POST /api/planner/sessions`; `GET /api/planner/reports/summary?days=30` |
| Excel workbooks | `GET /api/workbooks/export?mode=template\|data&modules=&fields=`; multipart `POST /api/workbooks/preview`; `POST /api/workbooks/confirm` |
| API connections | `GET/POST /api/connections`; `PUT/DELETE /api/connections/{id}`; `GET /api/connections/{id}/login-url`; `POST /api/connections/{id}/authorize`; `POST /api/connections/{id}/sync`; `POST /api/connections/{id}/price` |
| Password Vault (experimental) | `GET /api/vault/status`; `GET /api/vault`; `PUT /api/vault` (disabled unless `PORTFOLIO_VAULT_ENABLED=true`) |

## Life Planner and Notes OpenAPI details

`PlannerApi` and `PlannerStateApi` are tagged **Life Planner**; `NotesApi` is tagged **Notes**. The generated specification documents task scheduling/reminders, supported recurrence values (`DAILY`, `WEEKDAYS`, `WEEKLY`, `MONTHLY`), calendar bounds (maximum 63 days), goal milestones, habit check-ins, learning sessions, report periods (1–365 days), owner-private note relationships and planner state conflict behavior. All require the normal Portfolio bearer token.

See [Life-Planner.md](Life-Planner.md) for endpoint semantics, examples, validation rules, ownership boundaries and notification limitations. See [API-Integration.md](API-Integration.md) for provider setup and [Security.md](Security.md) for access-control details.

## Common status codes

- `400`: invalid fields, dates, recurrence/status values, malformed workbook, expired preview or cross-owner relationship.
- `401`: missing, expired, blocked or invalid session.
- `403`: insufficient permission, admin-only action or disabled vault.
- `404`: object is not owned by the authenticated member or does not exist.
- `409`: optimistic version/revision conflict, duplicate username, duplicate/conflicting state or disabled connection.
- `413`: planner document exceeds 4 MB.
- `429`: login/provider rate limit or preview limit.
- `502` / `503`: provider failure or missing integration encryption key.

The live `/v3/api-docs` response is authoritative for the deployed build. Do not infer that an endpoint is deployed elsewhere until the app has been rebuilt and the generated spec has been checked. Do not create hand-written API contracts that compete with the generated OpenAPI output.

## Diagram

[API request flow](diagrams/api.mmd) is a conceptual model, not an endpoint inventory.

## Account deletion (unreleased)

All routes require a valid ordinary member bearer session; administrators are forbidden. Member identity is never supplied as a request target.

| Method | Path | Behavior |
|---|---|---|
| GET | `/api/account-deletion` | Returns `google` and `available` booleans. |
| GET | `/api/account-deletion/export` | Own non-secret JSON records from a consistent read-only snapshot; no password hashes, connection secret envelopes, vault or incoming shared records. Session revalidated within the snapshot. |
| POST | `/api/account-deletion` | Body `{"confirmation":"DELETE","password":"<current password>"}`; atomically delete password-based account. |
| POST | `/api/account-deletion/google/start` | Body `{"confirmation":"DELETE"}`; returns short-lived `state`, PKCE `challenge`, `client` and `redirect`. |
| POST | `/api/account-deletion/google/complete` | Body `{"state":"<state>","code":"<Google authorization code>"}`; verify existing subject and delete. |

Successful deletion returns `{"ok":true}` only after commit; do not subsequently call logout. Wrong confirmation/verification: 400/403; expired bearer: 401; unsafe graph/rollback: 409; rate limit: 429; unavailable Google configuration or deletion journal: 503. Never log request bodies or codes.
