// J40B — cấp vàng/kim cương/cấp/VIP cho nhân vật chơi thử qua ĐÚNG đường GM (work/admin/api/adjust.js),
// không ghi DB trực tiếp. Nhân vật phải OFFLINE (chờ characters.online_at = NULL) như LESSONS.
//   PGDATABASE=ninja_test PGOPTIONS="-c search_path=j87,public" node work/tools/reports/T12o/gm.js <user> <level> <gold> <stone> <vip>
process.env.PGOPTIONS = process.env.PGOPTIONS || "-c search_path=j87,public";
const path = require("path");
const { pool } = require(path.join(__dirname, "../../../server/db/config"));

const [user, levelArg, goldArg, stoneArg, vipArg] = process.argv.slice(2);

(async () => {
  const acc = (await pool.query("SELECT id FROM accounts WHERE username = $1", [user])).rows[0];
  if (!acc) throw new Error("không thấy tài khoản " + user);
  const ch = (await pool.query("SELECT id, level, gold, stone, vip_lv, online_at FROM characters WHERE account_id = $1", [acc.id])).rows[0];
  if (!ch) throw new Error("tài khoản chưa có nhân vật");
  for (let i = 0; i < 20 && ch.online_at; i++) {
    await new Promise((r) => setTimeout(r, 500));
    ch.online_at = (await pool.query("SELECT online_at FROM characters WHERE id = $1", [ch.id])).rows[0].online_at;
  }
  const adj = (await pool.query("SELECT id FROM admin_users WHERE username = $1", ["j40b_owner"])).rows[0];
  const adjust = require(path.join(__dirname, "../../../admin/api/adjust"));
  const out = await adjust.adjust({
    params: [Number(ch.id)],
    body: {
      level: Number(levelArg || 0) - Number(ch.level),
      gold: Number(goldArg || 0),
      stone: Number(stoneArg || 0),
      vip: Number(vipArg || 0),
      reason: "J40B: dựng tài khoản chơi thử (kiểm #120/#121 bằng click)",
    },
    admin: { id: Number(adj.id) }, ip: "127.0.0.1",
  });
  const now = (await pool.query("SELECT level, gold, stone, vip_lv FROM characters WHERE id = $1", [ch.id])).rows[0];
  console.log("nhân vật " + ch.id + " mode=" + out.mode + " → " + JSON.stringify(now));
  await pool.end();
  process.exit(0);
})().catch((e) => { console.error("LỖI", e.message); process.exit(1); });
