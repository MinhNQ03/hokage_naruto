// GM cấp cấp đội qua ĐÚNG đường console "Tiền & Thể lực" (work/admin/api/adjust.js) cho job T12i.
// usage: PGDATABASE=ninja_test PGOPTIONS="-c search_path=j99,public" node gm_level.js <username|char_id> <level_delta>
const path = require("path");
const ADMIN_DIR = path.join(__dirname, "../../../admin");
const { pool } = require(path.join(ADMIN_DIR, "lib/db"));

(async () => {
  const who = String(process.argv[2] || "");
  const delta = Number(process.argv[3] || 10);
  const idArg = Number(who) || 0;
  const { rows } = await pool.query(
    `SELECT c.id, c.name, c.level, a.username FROM characters c JOIN accounts a ON a.id = c.account_id
      WHERE ($1 > 0 AND c.id = $1) OR ($1 = 0 AND a.username = $2) ORDER BY c.id DESC LIMIT 1`,
    [idArg, who]
  );
  if (!rows.length) { console.log("không thấy nhân vật " + who); process.exit(1); }
  const ch = rows[0];
  let adminId = 0;
  try {
    const a = await pool.query("SELECT id FROM admin_users ORDER BY id LIMIT 1");
    adminId = a.rows.length ? Number(a.rows[0].id) : 0;
  } catch (e) { /* bảng chưa có */ }
  let out;
  try {
    const adjust = require(path.join(ADMIN_DIR, "api/adjust"));
    out = await adjust.adjust({
      params: [ch.id], body: { level: delta, reason: "J34: dựng cấp đội để tái hiện lỗi xem lại trận Đấu trường" },
      admin: { id: adminId }, ip: "127.0.0.1",
    });
  } catch (e) {
    console.log("adjust lỗi: " + e.message);
    process.exit(1);
  }
  console.log(JSON.stringify({ character: ch, mode: out.mode, level: (out.character || {}).level }));
  await pool.end();
})();
