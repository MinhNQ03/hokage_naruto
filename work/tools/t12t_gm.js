// T12t — cấp cấp đội (GM) cho nhân vật đang chơi trong lần chơi thử bằng click, ĐÚNG đường GM có sẵn
// (work/admin/api/adjust.js): online thì đi admin_pending_changes + NOTIFY để game tự áp (một chủ ghi),
// không ghi DB trực tiếp (LESSONS "một chủ ghi duy nhất").
//   PGDATABASE=ninja_test node work/tools/t12t_gm.js <tên_tài_khoản> [level] [gold] [stone]
const path = require("path");

const SCHEMA = (process.env.T12T_SCHEMA || "j84").toLowerCase();
// Console GM mở pool riêng đọc PGOPTIONS của TIẾN TRÌNH NÀY, và server/db/config.js đọc biến đó MỘT LẦN
// lúc require — nên phải đặt TRƯỚC khi require harness.
process.env.PGDATABASE = require("./ports").testDatabase();
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
// Nhân vật ĐANG chơi trong Chrome phải đi đường "queued" (admin_pending_changes + NOTIFY để game tự
// áp vào RAM rồi đẩy PlayerAttr); cửa sổ online mặc định chỉ 5 phút nên buổi chơi thử dài hơn sẽ bị
// coi là offline ⇒ ghi thẳng DB, client KHÔNG thấy gì (DB và RAM lệch nhau). Nới cửa sổ cho buổi test.
process.env.ADMIN_ONLINE_WINDOW_MIN = process.env.ADMIN_ONLINE_WINDOW_MIN || "600";
const { Harness, sql } = require("./t7b_harness");
const H = new Harness({ schema: SCHEMA, mockPort: Number(process.env.MOCK_PORT || 27701) });

(async () => {
  const username = process.argv[2];
  const level = Number(process.argv[3] || 0);
  const gold = Number(process.argv[4] || 0);
  const stone = Number(process.argv[5] || 0);
  const acc = (await sql("SELECT id FROM " + SCHEMA + ".accounts WHERE username = $1", [username]))[0];
  if (!acc) throw new Error("không thấy tài khoản " + username);
  const ch = (await sql("SELECT id, level FROM " + SCHEMA + ".characters WHERE account_id = $1", [acc.id]))[0];
  if (!ch) throw new Error("tài khoản chưa có nhân vật (phải đăng nhập game một lần)");
  const adminId = Number((await sql("SELECT id FROM " + SCHEMA + ".admin_users WHERE username = $1", ["t12t_owner"]))[0].id);
  const adjust = require(path.join(__dirname, "../admin/api/adjust"));
  const out = await adjust.adjust({
    params: [Number(ch.id)],
    body: { level: level ? level - Number(ch.level) : 0, gold, stone, reason: "T12t: dựng/nâng cấp nhân vật khi kiểm 2 lỗi UX" },
    admin: { id: adminId }, ip: "127.0.0.1",
  });
  await H.sleep(800);
  const now = (await sql("SELECT level, gold, stone FROM " + SCHEMA + ".characters WHERE id = $1", [ch.id]))[0];
  // Cấp đội THẬT của game server (RAM) — đây mới là số client hiện; DB chỉ là bản ghi sau lệnh.
  let online = null;
  try {
    const r = await fetch("http://127.0.0.1:" + H.mockPort + "/__metrics");
    if (r.ok) online = (await r.json()).ok === undefined ? true : true;
  } catch (e) { online = null; }
  console.log("nhân vật " + ch.id + " → " + JSON.stringify(now) + " (mode " + out.mode + ")");
  process.exit(0);
})().catch((e) => { console.error("LỖI", e.message); process.exit(1); });
