# API documentation and testing

Development Swagger UI: `http://127.0.0.1:8080/swagger-ui/index.html`; OpenAPI JSON: `http://127.0.0.1:8080/v3/api-docs`. Production Compose disables both by default. The generated schema reflects Spring controllers, request records, response types, operation descriptions and tags. Sign in through `POST /api/login`, then use the returned bearer token in Swagger's **Authorize** control. Never share tokens or use real financial data in disposable deployments.

| Area | Endpoints |
|---|---|
| Core | POST `/api/login`, `/api/logout`; GET `/api/me`, `/api/version`, `/api/members`; POST `/api/members`; PUT `/api/members/{id}/permissions`; GET/PUT `/api/profile`; GET `/api/audit` (admin) |
| Legacy | GET/POST `/api/entries`; PUT/DELETE `/api/entries/{id}` |
| Finance | GET `/api/finance/modules`, `/items`, `/dashboard`; POST `/items`, `/calculate`; PUT/DELETE `/items/{id}` |
| Notes | GET/POST `/api/notes`; PUT/DELETE `/api/notes/{id}`; PUT `/api/notes/{id}/links` |
| Life Planner | GET `/api/planner/today`, `/tasks`, `/calendar`, `/reminders`; POST `/tasks`; PUT/DELETE `/tasks/{id}`; POST `/tasks/{id}/complete`; CRUD `/topics`, `/goals`, `/habits`; goal milestone CRUD; habit check-ins; learning sessions; productivity summary |
| Excel | GET `/api/workbooks/export`; multipart POST `/preview`; POST `/confirm` |
| Connections | GET/POST `/api/connections`; PUT/DELETE `/{id}`; GET `/{id}/login-url`; POST `/{id}/authorize`, `/sync`, `/price` |
| Vault | GET `/api/vault/status`; GET/PUT `/api/vault` (experimental) |

## Life Planner OpenAPI details

`PlannerApi` is tagged **Life Planner** and `NotesApi` is tagged **Notes**. The generated specification includes task scheduling/reminders, supported recurrence values (`DAILY`, `WEEKDAYS`, `WEEKLY`, `MONTHLY`), calendar date bounds (maximum 63 days), goal milestones, habit check-ins, learning sessions, report periods (1–365 days), and owner-private note relationships. All require the normal Portfolio bearer token.

See [Life Planner](Life-Planner.md) for endpoint descriptions, JSON examples, validation rules, ownership boundaries and notification limitations.

## Common status codes

- `400`: invalid fields, dates, recurrence values or cross-owner relationship.
- `401`: missing, expired or blocked session.
- `403`: insufficient permission or disabled operation.
- `404`: object is not owned by the authenticated member or does not exist.
- `409`: duplicate/conflicting change.
- `429`: rate limited.
- `502` / `503`: provider or integration configuration failure.

The live `/v3/api-docs` response is authoritative for the deployed build. Do not infer that an endpoint is deployed until the app has been rebuilt and the generated spec has been checked.


## Related diagrams

[API request flow](diagrams/api.mmd). This is a conceptual flow, not an endpoint inventory.
