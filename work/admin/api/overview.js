// Overview page data: the three number cards + the server list for the header selector.
const { pool } = require("../lib/db");
const auth = require("../lib/auth");

// "Đang online" is read from the DB, not from the game process: a character counts as online when
// it was seen in the last 5 minutes (characters.last_seen_at is written on login by T5a). Until the
// game server publishes a live session count this is the honest number available to the console.
const ONLINE_WINDOW_MIN = 5;

async function overview() {
  const { rows } = await pool.query(
    `SELECT (SELECT count(*) FROM characters WHERE last_seen_at > now() - ($1 || ' minutes')::interval)::int AS online,
            (SELECT count(*) FROM accounts)::int AS accounts,
            (SELECT count(*) FROM servers)::int AS servers,
            (SELECT count(*) FROM characters)::int AS characters,
            (SELECT count(*) FROM accounts WHERE banned_until > now())::int AS banned,
            (SELECT count(*) FROM error_log WHERE ts > now() - interval '24 hours')::int AS errors_24h,
            (SELECT count(*) FROM admin_audit_log WHERE created_at > now() - interval '24 hours')::int AS audit_24h`,
    [String(ONLINE_WINDOW_MIN)]
  );
  return Object.assign({ online_window_min: ONLINE_WINDOW_MIN }, rows[0]);
}

async function bootstrap(ctx) {
  const { rows } = await pool.query("SELECT id, name, status FROM servers ORDER BY id");
  return {
    admin: ctx.admin,
    can_write: auth.can(ctx.admin.role, "gm"),
    roles: auth.ROLE_RANK,
    servers: rows.map((r) => ({ id: Number(r.id), name: r.name, status: r.status })),
  };
}

module.exports = { overview, bootstrap, ONLINE_WINDOW_MIN };
