# PostgreSQL database reference
Engine: PostgreSQL 17 (Compose tag postgres:17 selects installed patch; live smoke environment used PostgreSQL 17.5). Database/user: portfolio. Schema public. Existing volume portfolio_data. The authoritative DDL is [schema.sql](../backend/src/main/resources/schema.sql).

## Tables
| Table | Columns (type; purpose) | PK/FK and indexes |
|---|---|---|
| members | id bigint; username text; display_name text; pass_hash text; admin boolean; email varchar(254); phone varchar(40); country char(2); currency char(3); family_view boolean; blocked boolean | id PK; username UNIQUE |
| entries | id bigint; owner_id bigint; kind text; title/platform text; amount/invested numeric(18,2); due_date date; notes text; shared boolean; updated_at timestamptz; currency char(3) | id PK; owner_id FK members; entries_owner_id_idx(owner_id,updated_at DESC) |
| personal_notes | id bigint; owner_id bigint; title varchar(120); body varchar(20000); pinned boolean; task_id/topic_id/goal_id nullable planner links; updated_at timestamptz | id PK; owner_id FK; personal_notes_owner_order(owner_id,pinned DESC,updated_at DESC,id DESC) |
| financial_items | id bigint; owner_id bigint; module varchar(20); currency char(3); label varchar(160); provider varchar(120); data jsonb; updated_at timestamptz; source varchar(30); external_id varchar(200) | id PK; owner_id FK; financial_items_owner_module(owner_id,module,updated_at DESC); partial UNIQUE(owner_id,source,external_id) where external_id not null (reserved for automatic sync) |
| api_connections | id bigint; owner_id bigint; provider varchar(30); label varchar(120); secret_envelope text; enabled boolean; expires_at/last_sync timestamptz; status varchar(30); last_error varchar(250); updated_at timestamptz | id PK; owner_id FK; api_connections_owner(owner_id) |
| vault_envelopes | owner_id bigint; revision bigint; envelope text; updated_at timestamptz | owner_id PK/FK members; optimistic revision |
| audit_events | id bigint; actor_id bigint nullable; action varchar(60); target varchar(80); created_at timestamptz | id PK; actor_id FK members; audit_events_actor(actor_id,created_at DESC) |
| schema_releases | version varchar(20); applied_at timestamptz | version PK |

All new financial data uses a common relational table with module discriminator, strict Java validation and JSONB module-specific typed fields, rather than six duplicated ownership tables. SQL CHECK constrains module names. See FinanceService.MODULES for canonical field definitions and validation; see Financial-Formulas.md for calculated values. No calculated fields stored as source inputs.
| Module | JSON fields |
|---|---|
| BANK | balance, last4 |
| STOCK | quantity, average, price, symbol |
| CRYPTO | quantity, invested, price, symbol |
| STAKING | quantity, invested, price, start, maturity, rate, earned, withdrawn, status, separate |
| FUND | invested, units, nav, schemeCode |
| LOAN | type, principal, rate, period, method, start, maturity, months, paid, outstanding, emi, due, status |

Decimals validated (money ≤2 decimal places, quantities ≤12), dates ISO, status/method enumerated. Strings limited. Currency copied from profile at creation; legacy entries default INR. No foreign-currency conversion. Missing values remain unknown, not zero. Legacy entries retained separately rather than guessing module type.

## Migration
The application executes schema.sql at startup. CREATE TABLE/INDEX IF NOT EXISTS, ADD COLUMN IF NOT EXISTS and schema release INSERT ON CONFLICT are additive. This is a lightweight migration, not a Flyway history/transaction rollback system. Backup before upgrade. Inspect:
```sql
SELECT * FROM schema_releases ORDER BY applied_at;
SELECT table_name FROM information_schema.tables WHERE table_schema='public';
SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname='public';
```
DBeaver on development: jdbc:postgresql://127.0.0.1:5432/portfolio. Do not query or export pass_hash or secret_envelope. No database port publish in production.


## Related diagrams

[Core ownership ER diagram](diagrams/database.mmd). Planner tables are additive; see [Life Planner](Life-Planner.md) for their fields and API ownership rules.


## Planner and unified workspace state

- **v0.4.0–0.5.0** — additive `planner_*` tables store member-private tasks, topics, goals, goal milestones, habits, habit check-ins and learning sessions. v0.5.0 adds task recurrence-parent and reminder timestamps plus milestone storage.
- **v0.6.0** — additive `planner_state` stores one private JSONB Life Planner document per member with an optimistic `version` counter and `updated_at`; the unified web shell saves through `/api/planner/state`. Existing finance, Notes and vault tables are unchanged.

Foreign keys cascade with member deletion; topic/goal/note relationships and planner state are owner-validated by APIs. See [Life Planner](Life-Planner.md) for field semantics and endpoint usage.
