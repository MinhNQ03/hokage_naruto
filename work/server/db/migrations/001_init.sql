-- 001_init.sql — Postgres schema for the Shinobi Saga (Ninja Rebirth) game backend.
-- Applies idempotently under db/migrate.js (recorded in schema_migrations).
CREATE EXTENSION IF NOT EXISTS citext;

-- ----- servers ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS servers (
  id         smallint PRIMARY KEY,
  name       text NOT NULL,
  status     text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'maintenance', 'closed')),
  open_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----- accounts --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS accounts (
  id           bigserial PRIMARY KEY,
  username     citext NOT NULL UNIQUE,
  pass_hash    text NOT NULL,          -- "salt:hash" (crypto.scrypt)
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz,
  last_ip      inet,
  banned_until timestamptz,
  ban_reason   text
);

-- ----- characters (one per account per server) --------------------------------
CREATE TABLE IF NOT EXISTS characters (
  id          bigserial PRIMARY KEY,
  account_id  bigint NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  server_id   smallint NOT NULL REFERENCES servers(id),
  name        text NOT NULL,
  level       int NOT NULL DEFAULT 1,
  vip_lv      int NOT NULL DEFAULT 0,
  gold        bigint NOT NULL DEFAULT 0,
  stone       bigint NOT NULL DEFAULT 0,
  sp          int NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz,
  data        jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (account_id, server_id),
  UNIQUE (server_id, name)
);

-- Split tables so an admin can query/edit the player's heroes/items/equips directly.
CREATE TABLE IF NOT EXISTS character_heroes (
  character_id bigint NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  hero_id      int NOT NULL,
  data         jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (character_id, hero_id)
);

CREATE TABLE IF NOT EXISTS character_items (
  character_id bigint NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  item_id      int NOT NULL,
  amount       int NOT NULL DEFAULT 0,
  PRIMARY KEY (character_id, item_id)
);

CREATE TABLE IF NOT EXISTS character_equips (
  character_id bigint NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  equip_id     int NOT NULL,
  amount       int NOT NULL DEFAULT 0,
  PRIMARY KEY (character_id, equip_id)
);

-- ----- ledger ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ledger (
  id           bigserial PRIMARY KEY,
  character_id bigint NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  ts           timestamptz NOT NULL DEFAULT now(),
  cmd          text NOT NULL,
  kind         text NOT NULL,          -- 'gold','stone','sp','item','hero','exp',...
  ref_id       bigint,
  delta        bigint NOT NULL,
  before       bigint NOT NULL,
  after        bigint NOT NULL,
  source       text NOT NULL DEFAULT 'player' CHECK (source IN ('player', 'admin', 'system')),
  admin_id     bigint,
  params       jsonb
);
CREATE INDEX IF NOT EXISTS ledger_character_ts_idx ON ledger (character_id, ts);
CREATE INDEX IF NOT EXISTS ledger_cmd_ts_idx ON ledger (cmd, ts);

-- ----- mail ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS mail (
  id           bigserial PRIMARY KEY,
  character_id bigint NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  title        text NOT NULL,
  body         text NOT NULL DEFAULT '',
  attachments  jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at   timestamptz NOT NULL DEFAULT now(),
  read_at      timestamptz,
  claimed_at   timestamptz,
  expires_at   timestamptz,
  source       text NOT NULL DEFAULT 'system'
);
CREATE INDEX IF NOT EXISTS mail_character_idx ON mail (character_id, created_at);

-- ----- gift codes ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gift_codes (
  code         text PRIMARY KEY,
  rewards      jsonb NOT NULL,
  max_uses     int NOT NULL DEFAULT 0,
  per_account  int NOT NULL DEFAULT 1,
  server_id    smallint REFERENCES servers(id),
  starts_at    timestamptz,
  expires_at   timestamptz,
  created_by   bigint,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS gift_code_uses (
  code         text NOT NULL REFERENCES gift_codes(code) ON DELETE CASCADE,
  character_id bigint NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  used_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (code, character_id)
);

-- ----- announcements ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS announcements (
  id         bigserial PRIMARY KEY,
  server_id  smallint REFERENCES servers(id),
  text       text NOT NULL,
  starts_at  timestamptz,
  ends_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----- recharge (record-keeping only; no real payment yet) -------------------
CREATE TABLE IF NOT EXISTS recharge_packages (
  id          int PRIMARY KEY,
  name        text NOT NULL,
  price_cents int NOT NULL,
  rewards     jsonb NOT NULL DEFAULT '{}'::jsonb,
  enabled     boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS recharge_orders (
  id           bigserial PRIMARY KEY,
  account_id   bigint NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  package_id   int NOT NULL REFERENCES recharge_packages(id),
  status       text NOT NULL DEFAULT 'created',
  created_at   timestamptz NOT NULL DEFAULT now(),
  paid_at      timestamptz,
  raw          jsonb
);

-- ----- error log -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS error_log (
  id           bigserial PRIMARY KEY,
  ts           timestamptz NOT NULL DEFAULT now(),
  character_id bigint REFERENCES characters(id) ON DELETE SET NULL,
  cmd          text,
  params       jsonb,
  message      text,
  stack        text
);
CREATE INDEX IF NOT EXISTS error_log_ts_idx ON error_log (ts);

-- ----- admin (for T7) --------------------------------------------------------
CREATE TABLE IF NOT EXISTS admin_users (
  id         bigserial PRIMARY KEY,
  username   citext NOT NULL UNIQUE,
  pass_hash  text NOT NULL,
  role       text NOT NULL DEFAULT 'viewer' CHECK (role IN ('viewer', 'gm', 'owner')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_audit_log (
  id          bigserial PRIMARY KEY,
  admin_id    bigint NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  action      text NOT NULL,
  target_type text,
  target_id   bigint,
  before      jsonb,
  after       jsonb,
  reason      text,
  ip          inet,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- ----- seed: 3 servers -------------------------------------------------------
INSERT INTO servers (id, name, status) VALUES
  (1, 'S1 Làng Lá', 'open'),
  (2, 'S2 Làng Cát', 'open'),
  (3, 'S3 Làng Sương Mù', 'open')
ON CONFLICT (id) DO NOTHING;
