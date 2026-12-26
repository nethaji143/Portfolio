# API documentation and testing
Development: http://127.0.0.1:8080/swagger-ui/index.html and /v3/api-docs . Production Compose disables both by default. The generated schema reflects controllers/DTOs. POST /api/login with your credentials, copy the temporary token to Authorize (Bearer). Do not share tokens. Every protected endpoint checks Authorization; the version endpoint is public. Never test with real financial data on disposable deployments.

| Area | Endpoints |
|---|---|
| Core | POST /api/login, /api/logout; GET /api/me, /api/version, /api/members; POST /api/members; PUT /api/members/{id}/permissions; GET/PUT /api/profile; GET /api/audit (admin) |
| Legacy | GET/POST /api/entries; PUT/DELETE /api/entries/{id} |
| Finance | GET /api/finance/modules, /items, /dashboard; POST /items, /calculate; PUT/DELETE /items/{id} |
| Notes | GET/POST /api/notes; PUT/DELETE /api/notes/{id} |
| Excel | GET /api/workbooks/export (mode, modules, fields); multipart POST /preview; POST /confirm |
| Connections | GET/POST /api/connections; PUT/DELETE /{id}; GET /{id}/login-url; POST /{id}/authorize, /sync, /price |
| Vault | GET /api/vault/status; GET/PUT /api/vault (experimental) |

Scope defaults mine; family requires admin-granted read permission. 400 validation; 401 missing/expired/blocked; 403 permission/disabled; 404 object not owned; 409 duplicates/conflict; 429 throttled; 502 provider failure; 503 integration key missing. See actual OpenAPI JSON for request/response schemas; detailed error examples and per-operation descriptions still need expansion.


## Life Planner

Planner endpoints are documented in the generated OpenAPI from the `PlannerApi` controller. All require the standard Portfolio bearer token. See [Life Planner API table and examples](Life-Planner.md).
