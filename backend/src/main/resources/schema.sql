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
