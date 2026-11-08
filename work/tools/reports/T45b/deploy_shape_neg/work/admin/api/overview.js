// Overview page data: the three number cards + the server list for the header selector.
const { pool } = require("../lib/db");
const auth = require("../lib/auth");

// "Đang online" — CÙNG một luật với mọi route đổi nhân vật (lib/online.js): nhân vật đang có socket ⇔
// `characters.online_at` khác NULL (game đặt lúc Login, xoá khi socket cuối đóng, quét mồ côi lúc khởi
// động). Đừng đếm theo `last_seen_at`: người đang chơi > 5 phút sẽ bị đếm là offline (#128).
async function overview() {
  const { rows } = await pool.query(
    `SELECT (SELECT count(*) FROM characters WHERE online_at IS NOT NULL)::int AS online,
            (SELECT count(*) FROM accounts)::int AS accounts,
            (SELECT count(*) FROM servers)::int AS servers,
            (SELECT count(*) FROM characters)::int AS characters,
            (SELECT count(*) FROM accounts WHERE banned_until > now())::int AS banned,
            (SELECT count(*) FROM error_log WHERE ts > now() - interval '24 hours')::int AS errors_24h,
            (SELECT count(*) FROM admin_audit_log WHERE created_at > now() - interval '24 hours')::int AS audit_24h,
            (SELECT count(*) FROM ledger)::bigint AS ledger_rows,
            (SELECT pg_total_relation_size('ledger'))::bigint AS ledger_bytes,
            (SELECT count(*) FROM error_log)::bigint AS error_rows`
  );
  return rows[0];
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

module.exports = { overview, bootstrap };
