# PostgreSQL database reference

Engine: PostgreSQL 17 (Compose tag `postgres:17`; deployed QA environments used PostgreSQL 17.x). Database and user: `portfolio`. Schema: `public`. Persistent Docker volume: `portfolio_data`. The authoritative DDL is [`schema.sql`](../backend/src/main/resources/schema.sql); this document summarizes verified tables, relationships, constraints and indexes.

See the core ownership ER diagram: [portfolio-core-data-model.mmd](diagrams/portfolio-core-data-model.mmd). Planner field semantics and API ownership rules are in [Life-Planner.md](Life-Planner.md). Business rules require additive backward-compatible changes and a backup before upgrade.

## Tables

### Core and finance

| Table | Columns (type; purpose) | Keys, constraints and indexes |
|---|---|---|
| `members` | `id bigserial` PK; `username text` unique; `display_name text`; `pass_hash text`; `admin boolean` default false; `email varchar(254)` default `''`; `phone varchar(40)` default `''`; `country char(2)` default `IN`; `currency char(3)` default `INR`; `family_view boolean` default false; `blocked boolean` default false; `session_epoch bigint` default 0 | `id` PK; `username` UNIQUE. `session_epoch` guards new issuance and changes on password reset; a trigger revokes sessions on block or epoch change. |
| `auth_sessions` | `token_hash text` (SHA-256 hex PK); `member_id bigint` FK members; `created_at timestamptz`; `last_used_at timestamptz`; `expires_at timestamptz` | Member FK cascade; indexes on member and expiry; 64-character lowercase hex digest, expiry after creation. No raw token. |
| `entries` | `id bigserial` PK; `owner_id bigint` FK members; `kind text` (`INVESTMENT`,`RECEIVABLE`,`PAYABLE`,`ASSET`); `title text`; `platform text` default `''`; `amount numeric(18,2)` >= 0; `invested numeric(18,2)` optional >= 0; `due_date date`; `notes text` default `''`; `shared boolean` default false (legacy marker); `updated_at timestamptz`; `currency char(3)` default `INR` | `id` PK; `owner_id` FK; `entries_owner_id_idx(owner_id, updated_at DESC)`. |
| `personal_notes` | `id bigserial` PK; `owner_id bigint` FK members; `title varchar(120)`; `body varchar(20000)`; `pinned boolean` default false; `task_id bigint` FK planner_tasks set null; `topic_id bigint` FK planner_topics set null; `goal_id bigint` FK planner_goals set null; `updated_at timestamptz` | `id` PK; owner/planner FKs; `personal_notes_owner_order(owner_id, pinned DESC, updated_at DESC, id DESC)`. |
| `financial_items` | `id bigserial` PK; `owner_id bigint` FK members; `module varchar(20)` (`BANK`,`STOCK`,`CRYPTO`,`STAKING`,`FUND`,`LOAN`); `currency char(3)`; `label varchar(160)`; `provider varchar(120)` default `''`; `data jsonb`; `updated_at timestamptz`; `source varchar(30)` default `MANUAL`; `external_id varchar(200)` nullable | `id` PK; `owner_id` FK; `financial_items_owner_module(owner_id, module, updated_at DESC)`; partial unique `financial_items_external_unique(owner_id, source, external_id) WHERE external_id IS NOT NULL` reserved for automatic sync. |
| `api_connections` | `id bigserial` PK; `owner_id bigint` FK members; `provider varchar(30)`; `label varchar(120)`; `secret_envelope text` default `''`; `enabled boolean` default true; `expires_at timestamptz`; `last_sync timestamptz`; `status varchar(30)` default `NEW`; `last_error varchar(250)` default `''`; `updated_at timestamptz` | `id` PK; `owner_id` FK; `api_connections_owner(owner_id)`. |
| `vault_envelopes` | `owner_id bigint` PK/FK members; `revision bigint`; `envelope text`; `updated_at timestamptz` | `owner_id` PK/FK; revision checked by `VaultApi` for optimistic updates. |
| `audit_events` | `id bigserial` PK; `actor_id bigint` nullable FK members; `action varchar(60)`; `target varchar(80)` default `''`; `created_at timestamptz` | `id` PK; `actor_id` FK; `audit_events_actor(actor_id, created_at DESC)`. |
| `schema_releases` | `version varchar(20)` PK; `applied_at timestamptz` default now() | `version` PK; records applied schema increments (`0.3.0`, `0.3.1`, `0.4.0`, `0.5.0`, `0.6.0`, `0.7.0`, `0.8.0`, `0.9.0`). |

### Life Planner and unified state

| Table | Columns (type; purpose) | Keys, constraints and indexes |
|---|---|---|
| `planner_topics` | `id bigserial` PK; `owner_id bigint` FK members cascade; `parent_id bigint` self FK set null; `name varchar(120)`; `description varchar(3000)`; `category varchar(40)`; `status varchar(20)` default `NOT_STARTED` (`NOT_STARTED`,`IN_PROGRESS`,`COMPLETED`,`ON_HOLD`); `target_date date`; `created_at`; `updated_at` | `id` PK; `UNIQUE(owner_id, id)` for composite FKs; `planner_topics_owner_parent(owner_id, parent_id, name)`. |
| `planner_goals` | `id bigserial` PK; `owner_id bigint` FK members cascade; `title varchar(160)`; `description varchar(3000)`; `category varchar(40)`; `status varchar(20)` default `ACTIVE` (`ACTIVE`,`COMPLETED`,`PAUSED`,`CANCELLED`); `target_date date`; `progress smallint` default 0 check 0–100; `created_at`; `updated_at` | `id` PK; `planner_goals_owner_target(owner_id, target_date)`. |
| `planner_tasks` | `id bigserial` PK; `owner_id bigint` FK members cascade; `title varchar(160)`; `description varchar(4000)`; `category varchar(40)`; `priority varchar(10)` default `NORMAL` (`LOW`,`NORMAL`,`HIGH`,`URGENT`); `status varchar(20)` default `OPEN` (`OPEN`,`IN_PROGRESS`,`DONE`,`CANCELLED`); `due_date date`; `start_at`/`end_at timestamptz`; `recurrence varchar(30)` default `''`; `topic_id`; `goal_id` FK set null; `recurrence_parent_id` self FK cascade; `reminder_at timestamptz`; `created_at`; `updated_at`; `completed_at` | `id` PK; composite owner/topic FK set null; check end > start when both present; indexes `planner_tasks_owner_due(owner_id, due_date, status, priority)` and `planner_tasks_owner_start(owner_id, start_at)`; unique partial `planner_tasks_recurrence_instance(recurrence_parent_id, due_date) WHERE both NOT NULL`. |
| `planner_goal_milestones` | `id bigserial` PK; `owner_id bigint` FK members cascade; `goal_id bigint` FK goals cascade; `title varchar(160)`; `due_date date`; `completed boolean` default false; `completed_at timestamptz`; `created_at`; `updated_at` | `id` PK; `UNIQUE(owner_id, id)`; `planner_milestones_goal(owner_id, goal_id, due_date, id)`. |
| `planner_habits` | `id bigserial` PK; `owner_id bigint` FK members cascade; `name varchar(120)`; `description varchar(1000)`; `frequency varchar(20)` default `DAILY` (`DAILY`,`WEEKDAYS`,`WEEKLY`,`CUSTOM`); `category varchar(40)`; `active boolean` default true; `created_at`; `updated_at` | `id` PK; `planner_habits_owner_active(owner_id, active, name)`. |
| `planner_habit_logs` | `id bigserial` PK; `owner_id bigint` FK members cascade; `habit_id bigint` FK habits cascade; `log_date date`; `completed boolean` default true; `created_at` | `id` PK; `UNIQUE(habit_id, log_date)`; `planner_habit_logs_owner_date(owner_id, log_date DESC)`. |
| `planner_sessions` | `id bigserial` PK; `owner_id bigint` FK members cascade; `topic_id bigint` composite owner FK set null; `title varchar(160)`; `started_at`/`ended_at timestamptz`; `notes varchar(2000)`; `created_at`; check ended > started | `id` PK; `planner_sessions_owner_started(owner_id, started_at DESC)`. |
| `planner_state` | `owner_id bigint` PK/FK members cascade; `data jsonb`; `version bigint` default 1; `updated_at timestamptz` | One private unified planner document per member; `PlannerStateApi` increments `version` and rejects stale saves with `409`; payload limit 4 MB. |

## Financial module JSON shapes

All detailed finance data lives in `financial_items.data` with strict Java validation; calculations are derived and not stored as source inputs. See `FinanceService.MODULES` for canonical field metadata and [Financial-Formulas.md](Financial-Formulas.md) for calculations.

| Module | JSON fields |
|---|---|
| `BANK` | `balance` (required money), `last4` (4 digits when present) |
| `STOCK` | `quantity`, `average` (required), `price`, `symbol` |
| `CRYPTO` | `quantity` (required), `invested`, `price`, `symbol` |
| `STAKING` | `quantity`, `start`, `maturity`, `status` (`ACTIVE`,`MATURED`,`WITHDRAWN`) required; `invested`, `price`, `rate`, `earned`, `withdrawn`, `separate` optional |
| `FUND` | `invested` required; `units`, `nav`, `schemeCode` optional |
| `LOAN` | `type` (`GOLD`,`PERSONAL`,`SHG`,`HOME`,`OTHER`), `principal`, `rate`, `period` (`ANNUAL`,`MONTHLY`), `method` (`REDUCING`,`SIMPLE`), `start`, `maturity`, `status` (`ACTIVE`,`CLOSED`) required; `months`, `paid`, `outstanding`, `emi`, `due` optional |

Validation includes money scale ≤ 2 decimal places, quantities ≤ 12 decimals, date range 1900–2200, ISO dates, bounded strings, last-four-digit format, rate ≤ 1000, tenure 1–600 months where applicable, maturity not before start, withdrawn reward not exceeding confirmed rewards, and closed loans requiring zero/null outstanding. Currency is copied from the member profile at creation; missing values remain unknown rather than zero. Legacy `entries` stay separate from detailed modules to avoid guessing types or double counting.

## Migration and schema releases

The application executes `schema.sql` at startup with `spring.sql.init.mode=always`. Statements are additive/idempotent (`CREATE TABLE/INDEX IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, `INSERT ... ON CONFLICT DO NOTHING`). There is no Flyway/Liquibase history or automatic rollback system. Always back up first and preserve the PostgreSQL volume; never run `docker compose down -v` during an upgrade.

| Release | Change |
|---|---|
| `0.3.0` | Additive member profile/family/block columns, legacy entry currency, `financial_items`, `api_connections`, `vault_envelopes`, `audit_events`, indexes, `schema_releases` |
| `0.3.1` | `members.session_epoch` for block-triggered session invalidation |
| `0.4.0` | Planner `planner_topics`, `planner_goals`, `planner_tasks`, `planner_habits`, `planner_habit_logs`, `planner_sessions`; note links `task_id`/`topic_id`/`goal_id` |
| `0.5.0` | Task recurrence link + reminder timestamp + recurrence-instance unique index; `planner_goal_milestones` |
| `0.6.0` | Unified workspace `planner_state` JSONB document table |
| `0.7.0` | Verified identity fields and family access |
| `0.8.0` | Immutable UUID, deletion tombstones and journal identity |
| `0.9.0` | Persistent hashed bearer sessions, revocation trigger and indexes |

Inspect a deployment:

```sql
SELECT * FROM schema_releases ORDER BY applied_at;
SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name;
SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY tablename, indexname;
```

Development DBeaver connection: `jdbc:postgresql://127.0.0.1:5432/portfolio`, user `portfolio`, password `POSTGRES_PASSWORD` from local `.env`. Do not query or export `pass_hash` or `secret_envelope`. Production does not publish the database port.

## Private workspace migration

`schema_releases` records 0.7.0. The migration adds nullable unique `login_email` and `google_subject` to members. Existing profile emails are unverified. Legacy family flags remain for data compatibility only. The `family_access` primary key is (owner_id, recipient_id). Both reference members. An invitation holds a section list, digest and expiry. Redemption clears digest and expiry. Revocation deletes that pair. See [upgrade steps](Deployment-README.md#private-workspace-upgrade).

The [admin personal-data preflight](Deployment-README.md#admin-personal-data-preflight) uses the existing public-schema ownership columns and a read-only snapshot, discovering current and future planner tables without changing the schema or revealing personal records.

## Account-deletion transaction (unreleased)

Schema 0.8.0 adds unique, non-null random `members.account_uuid` (backfilled and immutable by database trigger), `deleted_accounts(account_uuid UUID PRIMARY KEY, deleted_at TIMESTAMPTZ)` and a singleton `backup_safety` row with journal identity and initialization state. Tombstones have no member FK and store no numeric ID or user details. The service inventories every FK referencing `members` at runtime and refuses deletion if the inventory differs from its explicit supported list. In one short PostgreSQL transaction it locks the ownership graph, validates the signed-in non-admin member and checks for cross-owner planner/note links. It explicitly deletes `auth_sessions` by `member_id` (included in the FK inventory but never in export), deletes `family_access` rows where either endpoint is the member, then explicitly deletes owner rows in `personal_notes`, `entries`, `financial_items`, `api_connections`, `vault_envelopes`, `planner_habit_logs`, `planner_goal_milestones`, `planner_sessions`, `planner_tasks`, `planner_habits`, `planner_goals`, `planner_topics` and `planner_state`. Delete `audit_events` by `actor_id`, then the `members` row. Insert one anonymous `ACCOUNT_DELETE` audit event (`actor_id NULL`, empty target) in the same transaction. `schema_releases`, sequences and all unrelated records remain unchanged. Any failure rolls back database changes; all deleted-member sessions fail immediately after commit because their rows and member no longer exist.

The same transaction inserts the UUID/time tombstone; a durable remote intent precedes it and the journal outcome is recorded after completion. Restoration reuses the owner purge by UUID, not numeric ID. See [Backup and recovery](Backup-and-Recovery.md) for initialization, independent journal and production verification gates.
