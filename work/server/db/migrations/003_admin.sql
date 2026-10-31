-- 002_admin.sql — web admin console (T7a): admin login sessions + indexes for the audit views.
-- Adds only new objects (001_init.sql already has admin_users, admin_audit_log and ledger; do not
-- edit that file). Applied by `node db/migrate.js` in one transaction, like the other migrations.

-- Admin session cookie: the DB stores sha256 of the cookie value, never the cookie itself, so a
-- database dump does not hand out logged-in sessions. Expired rows are deleted on login/verify.
CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash   text PRIMARY KEY,
  admin_id     bigint NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  ip           inet,
  user_agent   text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS admin_sessions_admin_idx ON admin_sessions (admin_id, expires_at);

-- History page: the audit trail is read newest-first and filtered by target, ledger by source.
CREATE INDEX IF NOT EXISTS admin_audit_log_created_idx ON admin_audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS admin_audit_log_target_idx ON admin_audit_log (target_type, target_id);
CREATE INDEX IF NOT EXISTS ledger_source_ts_idx ON ledger (source, ts DESC);
