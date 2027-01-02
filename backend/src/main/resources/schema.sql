CREATE TABLE IF NOT EXISTS members (
 id BIGSERIAL PRIMARY KEY, username TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL, pass_hash TEXT NOT NULL, admin BOOLEAN NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS entries (
 id BIGSERIAL PRIMARY KEY, owner_id BIGINT NOT NULL REFERENCES members(id),
 kind TEXT NOT NULL CHECK(kind IN ('INVESTMENT','RECEIVABLE','PAYABLE','ASSET')),
 title TEXT NOT NULL, platform TEXT NOT NULL DEFAULT '', amount NUMERIC(18,2) NOT NULL CHECK(amount>=0),
 invested NUMERIC(18,2) CHECK(invested>=0), due_date DATE, notes TEXT NOT NULL DEFAULT '',
 shared BOOLEAN NOT NULL DEFAULT false, updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS personal_notes (
 id BIGSERIAL PRIMARY KEY,
 owner_id BIGINT NOT NULL REFERENCES members(id),
 title VARCHAR(120) NOT NULL,
 body VARCHAR(20000) NOT NULL,
 pinned BOOLEAN NOT NULL DEFAULT false,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS personal_notes_owner_order
 ON personal_notes(owner_id, pinned DESC, updated_at DESC, id DESC);

-- 0.3.0: additive, idempotent upgrade; preserve every legacy row.
CREATE TABLE IF NOT EXISTS schema_releases (
 version VARCHAR(20) PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE members ADD COLUMN IF NOT EXISTS email VARCHAR(254) NOT NULL DEFAULT '';
ALTER TABLE members ADD COLUMN IF NOT EXISTS phone VARCHAR(40) NOT NULL DEFAULT '';
ALTER TABLE members ADD COLUMN IF NOT EXISTS country CHAR(2) NOT NULL DEFAULT 'IN';
ALTER TABLE members ADD COLUMN IF NOT EXISTS currency CHAR(3) NOT NULL DEFAULT 'INR';
ALTER TABLE members ADD COLUMN IF NOT EXISTS family_view BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE members ADD COLUMN IF NOT EXISTS blocked BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE entries ADD COLUMN IF NOT EXISTS currency CHAR(3) NOT NULL DEFAULT 'INR';
CREATE INDEX IF NOT EXISTS entries_owner_id_idx ON entries(owner_id, updated_at DESC);
-- Typed financial fields, common ownership boundary. Module-specific constraints enforced by Java.
CREATE TABLE IF NOT EXISTS financial_items (
 id BIGSERIAL PRIMARY KEY, owner_id BIGINT NOT NULL REFERENCES members(id),
 module VARCHAR(20) NOT NULL CHECK(module IN ('BANK','STOCK','CRYPTO','STAKING','FUND','LOAN')),
 currency CHAR(3) NOT NULL, label VARCHAR(160) NOT NULL, provider VARCHAR(120) NOT NULL DEFAULT '',
 data JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 source VARCHAR(30) NOT NULL DEFAULT 'MANUAL', external_id VARCHAR(200)
);
CREATE INDEX IF NOT EXISTS financial_items_owner_module ON financial_items(owner_id,module,updated_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS financial_items_external_unique ON financial_items(owner_id,source,external_id) WHERE external_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS api_connections (
 id BIGSERIAL PRIMARY KEY, owner_id BIGINT NOT NULL REFERENCES members(id),
 provider VARCHAR(30) NOT NULL, label VARCHAR(120) NOT NULL,
 secret_envelope TEXT NOT NULL DEFAULT '', enabled BOOLEAN NOT NULL DEFAULT true,
 expires_at TIMESTAMPTZ, last_sync TIMESTAMPTZ, status VARCHAR(30) NOT NULL DEFAULT 'NEW',
 last_error VARCHAR(250) NOT NULL DEFAULT '', updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS api_connections_owner ON api_connections(owner_id);
CREATE TABLE IF NOT EXISTS vault_envelopes (
 owner_id BIGINT PRIMARY KEY REFERENCES members(id), revision BIGINT NOT NULL,
 envelope TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS audit_events (
 id BIGSERIAL PRIMARY KEY, actor_id BIGINT REFERENCES members(id),
 action VARCHAR(60) NOT NULL, target VARCHAR(80) NOT NULL DEFAULT '',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_events_actor ON audit_events(actor_id, created_at DESC);
INSERT INTO schema_releases(version) VALUES ('0.3.0') ON CONFLICT DO NOTHING;

-- A block invalidates every token issued in a previous session generation.
ALTER TABLE members ADD COLUMN IF NOT EXISTS session_epoch BIGINT NOT NULL DEFAULT 0;
INSERT INTO schema_releases(version) VALUES ('0.3.1') ON CONFLICT DO NOTHING;


-- 0.4.0 Life Planner: additive tables; existing finance and Notes data remain untouched.
CREATE TABLE IF NOT EXISTS planner_topics (
 id BIGSERIAL PRIMARY KEY, owner_id BIGINT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
 parent_id BIGINT REFERENCES planner_topics(id) ON DELETE SET NULL,
 name VARCHAR(120) NOT NULL, description VARCHAR(3000) NOT NULL DEFAULT '',
 category VARCHAR(40) NOT NULL DEFAULT '', status VARCHAR(20) NOT NULL DEFAULT 'NOT_STARTED'
   CHECK(status IN ('NOT_STARTED','IN_PROGRESS','COMPLETED','ON_HOLD')),
 target_date DATE, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(owner_id,id)
);
CREATE INDEX IF NOT EXISTS planner_topics_owner_parent ON planner_topics(owner_id,parent_id,name);
CREATE TABLE IF NOT EXISTS planner_goals (
 id BIGSERIAL PRIMARY KEY, owner_id BIGINT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
 title VARCHAR(160) NOT NULL, description VARCHAR(3000) NOT NULL DEFAULT '', category VARCHAR(40) NOT NULL DEFAULT '',
 status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','COMPLETED','PAUSED','CANCELLED')),
 target_date DATE, progress SMALLINT NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS planner_goals_owner_target ON planner_goals(owner_id,target_date);
CREATE TABLE IF NOT EXISTS planner_tasks (
 id BIGSERIAL PRIMARY KEY, owner_id BIGINT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
 title VARCHAR(160) NOT NULL, description VARCHAR(4000) NOT NULL DEFAULT '', category VARCHAR(40) NOT NULL DEFAULT '',
 priority VARCHAR(10) NOT NULL DEFAULT 'NORMAL' CHECK(priority IN ('LOW','NORMAL','HIGH','URGENT')),
 status VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','IN_PROGRESS','DONE','CANCELLED')),
 due_date DATE, start_at TIMESTAMPTZ, end_at TIMESTAMPTZ,
 recurrence VARCHAR(30) NOT NULL DEFAULT '', topic_id BIGINT, goal_id BIGINT REFERENCES planner_goals(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), completed_at TIMESTAMPTZ,
 CONSTRAINT planner_task_time_order CHECK(end_at IS NULL OR start_at IS NULL OR end_at>start_at),
 FOREIGN KEY(owner_id,topic_id) REFERENCES planner_topics(owner_id,id) ON DELETE SET NULL (topic_id)
);
CREATE INDEX IF NOT EXISTS planner_tasks_owner_due ON planner_tasks(owner_id,due_date,status,priority);
CREATE INDEX IF NOT EXISTS planner_tasks_owner_start ON planner_tasks(owner_id,start_at);
CREATE TABLE IF NOT EXISTS planner_habits (
 id BIGSERIAL PRIMARY KEY, owner_id BIGINT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
 name VARCHAR(120) NOT NULL, description VARCHAR(1000) NOT NULL DEFAULT '',
 frequency VARCHAR(20) NOT NULL DEFAULT 'DAILY' CHECK(frequency IN ('DAILY','WEEKDAYS','WEEKLY','CUSTOM')),
 category VARCHAR(40) NOT NULL DEFAULT '', active BOOLEAN NOT NULL DEFAULT true,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS planner_habits_owner_active ON planner_habits(owner_id,active,name);
CREATE TABLE IF NOT EXISTS planner_habit_logs (
 id BIGSERIAL PRIMARY KEY, owner_id BIGINT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
 habit_id BIGINT NOT NULL REFERENCES planner_habits(id) ON DELETE CASCADE,
 log_date DATE NOT NULL, completed BOOLEAN NOT NULL DEFAULT true, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(habit_id,log_date)
);
CREATE INDEX IF NOT EXISTS planner_habit_logs_owner_date ON planner_habit_logs(owner_id,log_date DESC);
CREATE TABLE IF NOT EXISTS planner_sessions (
 id BIGSERIAL PRIMARY KEY, owner_id BIGINT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
 topic_id BIGINT, title VARCHAR(160) NOT NULL, started_at TIMESTAMPTZ NOT NULL, ended_at TIMESTAMPTZ NOT NULL,
 notes VARCHAR(2000) NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(ended_at>started_at), FOREIGN KEY(owner_id,topic_id) REFERENCES planner_topics(owner_id,id) ON DELETE SET NULL (topic_id)
);
CREATE INDEX IF NOT EXISTS planner_sessions_owner_started ON planner_sessions(owner_id,started_at DESC);
ALTER TABLE personal_notes ADD COLUMN IF NOT EXISTS task_id BIGINT REFERENCES planner_tasks(id) ON DELETE SET NULL;
ALTER TABLE personal_notes ADD COLUMN IF NOT EXISTS topic_id BIGINT REFERENCES planner_topics(id) ON DELETE SET NULL;
ALTER TABLE personal_notes ADD COLUMN IF NOT EXISTS goal_id BIGINT REFERENCES planner_goals(id) ON DELETE SET NULL;
INSERT INTO schema_releases(version) VALUES ('0.4.0') ON CONFLICT DO NOTHING;

-- 0.5.0 Life Planner completion: recurrence instances, goal milestones and reminder metadata.
ALTER TABLE planner_tasks ADD COLUMN IF NOT EXISTS recurrence_parent_id BIGINT REFERENCES planner_tasks(id) ON DELETE CASCADE;
ALTER TABLE planner_tasks ADD COLUMN IF NOT EXISTS reminder_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS planner_tasks_recurrence_instance
 ON planner_tasks(recurrence_parent_id,due_date) WHERE recurrence_parent_id IS NOT NULL AND due_date IS NOT NULL;
CREATE TABLE IF NOT EXISTS planner_goal_milestones (
 id BIGSERIAL PRIMARY KEY, owner_id BIGINT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
 goal_id BIGINT NOT NULL REFERENCES planner_goals(id) ON DELETE CASCADE,
 title VARCHAR(160) NOT NULL, due_date DATE, completed BOOLEAN NOT NULL DEFAULT false,
 completed_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(owner_id,id)
);
CREATE INDEX IF NOT EXISTS planner_milestones_goal ON planner_goal_milestones(owner_id,goal_id,due_date,id);
INSERT INTO schema_releases(version) VALUES ('0.5.0') ON CONFLICT DO NOTHING;

-- 0.6.0 Life Planner screens: one private JSON document per member. Additive only.
CREATE TABLE IF NOT EXISTS planner_state (
 owner_id BIGINT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
 data JSONB NOT NULL, version BIGINT NOT NULL DEFAULT 1,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO schema_releases(version) VALUES ('0.6.0') ON CONFLICT DO NOTHING;

-- Private workspaces. Existing profile email is unverified and never a login alias.
ALTER TABLE members ADD COLUMN IF NOT EXISTS login_email varchar(254) UNIQUE;
ALTER TABLE members ADD COLUMN IF NOT EXISTS google_subject varchar(255) UNIQUE;
CREATE TABLE IF NOT EXISTS family_access (
 owner_id bigint REFERENCES members(id) ON DELETE CASCADE,
 recipient_id bigint REFERENCES members(id) ON DELETE CASCADE,
 sections text NOT NULL, digest text UNIQUE, expires_at timestamptz,
 PRIMARY KEY(owner_id,recipient_id), CHECK(owner_id<>recipient_id),
 CHECK ((digest IS NULL) = (expires_at IS NULL))
);
INSERT INTO schema_releases(version) VALUES ('0.7.0') ON CONFLICT DO NOTHING;

-- 0.8.0: immutable random restore identity and minimal deletion tombstones.
ALTER TABLE members ADD COLUMN IF NOT EXISTS account_uuid UUID NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX IF NOT EXISTS members_account_uuid_unique ON members(account_uuid);
CREATE TABLE IF NOT EXISTS deleted_accounts (
 account_uuid UUID PRIMARY KEY, deleted_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS backup_safety (
 singleton BOOLEAN PRIMARY KEY CHECK(singleton),
 journal_id UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
 initialized BOOLEAN NOT NULL DEFAULT false
);
INSERT INTO backup_safety(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION protect_account_uuid() RETURNS trigger LANGUAGE plpgsql AS '
BEGIN
 IF TG_OP = ''UPDATE'' AND NEW.account_uuid IS DISTINCT FROM OLD.account_uuid THEN
   RAISE EXCEPTION ''Account UUID is immutable'';
 END IF;
 IF TG_OP = ''INSERT'' AND EXISTS (SELECT 1 FROM deleted_accounts WHERE account_uuid=NEW.account_uuid) THEN
   RAISE EXCEPTION ''Deleted account UUID cannot be reused'';
 END IF;
 RETURN NEW;
END;';
DROP TRIGGER IF EXISTS protect_account_uuid ON members;
CREATE TRIGGER protect_account_uuid BEFORE INSERT OR UPDATE OF account_uuid ON members
 FOR EACH ROW EXECUTE FUNCTION protect_account_uuid();
INSERT INTO schema_releases(version) VALUES ('0.8.0') ON CONFLICT DO NOTHING;

-- 0.9.0: persistent bearer sessions; only SHA-256 digests of random tokens.
CREATE TABLE IF NOT EXISTS auth_sessions (
 token_hash TEXT PRIMARY KEY CHECK(token_hash ~ '^[0-9a-f]{64}$'),
 member_id BIGINT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
 created_at TIMESTAMPTZ NOT NULL,
 last_used_at TIMESTAMPTZ NOT NULL,
 expires_at TIMESTAMPTZ NOT NULL,
 CHECK(expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS auth_sessions_member ON auth_sessions(member_id);
CREATE INDEX IF NOT EXISTS auth_sessions_expiry ON auth_sessions(expires_at);

-- Revocation is atomic with password reset (epoch change) and operator blocking.
-- Unblocking never resurrects a session. New session insertion locks its member
-- and checks the observed epoch before issuing the token.
CREATE OR REPLACE FUNCTION revoke_member_auth_sessions() RETURNS trigger LANGUAGE plpgsql AS '
BEGIN
 DELETE FROM auth_sessions WHERE member_id=NEW.id;
 RETURN NEW;
END;';
DROP TRIGGER IF EXISTS revoke_member_auth_sessions ON members;
CREATE TRIGGER revoke_member_auth_sessions AFTER UPDATE OF session_epoch, blocked ON members
 FOR EACH ROW WHEN (OLD.session_epoch IS DISTINCT FROM NEW.session_epoch OR (NEW.blocked AND NOT OLD.blocked))
 EXECUTE FUNCTION revoke_member_auth_sessions();
INSERT INTO schema_releases(version) VALUES ('0.9.0') ON CONFLICT DO NOTHING;
