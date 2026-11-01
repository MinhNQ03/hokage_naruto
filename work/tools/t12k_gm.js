// T12k — cấp vàng/kim cương/cấp đội bằng ĐÚNG đường GM có sẵn (work/admin/api/adjust.js) cho nhân vật
// đang chơi trong lần chơi thử bằng click. Không ghi DB trực tiếp (game server là chủ state của người
// chơi đang online — LESSONS "một chủ ghi duy nhất").
//   PGDATABASE=ninja_test node work/tools/t12k_gm.js <tên_tài_khoản> [level] [gold] [stone]
const path = require("path");

const PORTS = require("./ports");
const SCHEMA = (process.env.T12K_SCHEMA || PORTS.schema("t12k")).toLowerCase();
// Console GM mở pool riêng đọc PGOPTIONS của TIẾN TRÌNH NÀY, và server/db/config.js đọc biến đó MỘT LẦN
// lúc require — nên phải đặt TRƯỚC khi require harness, nếu không console ghi vào `public` của ninja_test
// (dữ liệu dùng chung với job khác) và insert admin_audit_log vi phạm khoá ngoại.
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("./t7b_harness");
const H = new Harness({ schema: SCHEMA, mockPort: Number(process.env.MOCK_PORT || 16701) });

(async () => {
  const username = process.argv[2];
  const level = Number(process.argv[3] || 0);
  const gold = Number(process.argv[4] || 0);
  const stone = Number(process.argv[5] || 0);
  const acc = (await sql("SELECT id FROM " + SCHEMA + ".accounts WHERE username = $1", [username]))[0];
  if (!acc) throw new Error("không thấy tài khoản " + username);
  const ch = (await sql("SELECT id, level FROM " + SCHEMA + ".characters WHERE account_id = $1", [acc.id]))[0];
  if (!ch) throw new Error("tài khoản chưa có nhân vật (phải đăng nhập game một lần)");
  const adminId = Number((await sql("SELECT id FROM " + SCHEMA + ".admin_users WHERE username = $1", ["t12k_owner"]))[0].id);
  const adjust = require(path.join(__dirname, "../admin/api/adjust"));
  const out = await adjust.adjust({
    params: [Number(ch.id)],
    body: { level: level ? level - Number(ch.level) : 0, gold, stone, reason: "T12k: dựng tài khoản chơi thử shop (vàng/KC/cấp)" },
    admin: { id: adminId }, ip: "127.0.0.1",
  });
  await H.sleep(500);
  const now = (await sql("SELECT level, gold, stone FROM " + SCHEMA + ".characters WHERE id = $1", [ch.id]))[0];
  console.log("nhân vật " + ch.id + " → " + JSON.stringify(now) + " (mode " + out.mode + ")");
  process.exit(0);
})().catch((e) => { console.error("LỖI", e.message); process.exit(1); });
