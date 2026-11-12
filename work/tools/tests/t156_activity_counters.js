// T156 — Hoạt động (chốt 12/11, sự kiện Phúc Lợi Ngày):
//  (1) types 19 "Spin N Roulette" CHỈ tính lượt quay ở VÒNG QUAY MEDAL (kind 4004, types 101), quay 10
//      vẫn tính đủ 10; vòng Vàng/Kim cương không tính.
//  (2) types 18 "Đấu Trường Bóng Tối": DarkArenaFight (khiêu chiến Lôi Đài, thắng hay thua) +1.
//      Lệnh lỗi KHÔNG cộng: index.js gọi SIDE.advance() chỉ sau reply không lỗi (index.js:505-517).
//
// Phần kiểm bằng resolve() (bộ luật server dùng, không chép lại). Id vòng quay lấy từ activity_store
// (kind 4002/4004 đã nạp từ events.json), không hardcode id sự kiện.
//
// Chạy: MOCK_PORT=9156 PGDATABASE=ninja_test node work/tools/tests/t156_activity_counters.js > /tmp/t156.log 2>&1
// (mock phải đang chạy ở MOCK_PORT; phần WS chỉ kiểm lệnh lỗi.)
const path = require("path");
const http = require("http");
const SERVER = path.join(__dirname, "../../server");
const SIDE = require(path.join(SERVER, "side_effects"));
const ACT = require(path.join(SERVER, "activity_store"));
const WSC = require(path.join(__dirname, "../ws_client"));
require(path.join(__dirname, "../ports")).testDatabase(); // chỉ DB *_test

const PORT = Number(process.env.MOCK_PORT || 9156);
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes++; else fails++; };

// Số bộ đếm mà một lệnh cộng vào Hoạt động (resolve = luật server).
const actOf = (cmd, params) => SIDE.resolve({ cmd, params }).activity || {};

// Id vòng quay theo kind, lấy từ dữ liệu đã nạp.
const wheelsOf = (kind) => ACT.ALL.filter((a) => Number(a.kind) === kind && Number(a.types) === 101).map((a) => a.id);
const medal = wheelsOf(4004), gold = wheelsOf(4002), diamond = wheelsOf(4003);

// ---------- (1) types 19: CẢ 3 vòng quay (Medal/Vàng/KC), quay 10 = +10 ----------
check(medal.length > 0, "events.json có vòng quay Medal (kind 4004, types 101): " + medal.join(","));
check(gold.length > 0, "events.json có vòng quay Vàng (kind 4002, types 101): " + gold.join(","));
check(diamond.length > 0, "events.json có vòng quay Kim cương (kind 4003, types 101): " + diamond.join(","));
for (const id of gold.concat(diamond)) {
  check((actOf("Lucky", [id, 1, 1])[19] || 0) === 1, "Lucky vòng Vàng/KC " + id + " quay 1 ⇒ types 19 +1");
}
for (const id of medal) {
  check((actOf("Lucky", [id, 3, 10])[19] || 0) === 10, "Lucky vòng Medal " + id + " quay 10 ⇒ types 19 +10");
}
check(actOf("Lucky", [1, 1, 1])[19] === undefined, "Lucky id không phải vòng quay ⇒ types 19 KHÔNG đổi");
check(actOf("Lucky", [999999, 1, 1])[19] === undefined, "Lucky id lạ 999999 ⇒ types 19 KHÔNG đổi");

// ---------- (2) types 18: DarkArenaFight ----------
const dark = actOf("DarkArenaFight", [800001, 1]);
check(dark[18] === 1, "DarkArenaFight thắng ⇒ types 18 +1");
check(actOf("DarkArenaFight", [800001, 0])[18] === 1, "DarkArenaFight thua ⇒ types 18 +1 (khiêu chiến, không phải thắng)");
const row = SIDE.TABLE.find((r) => r.cmd === "DarkArenaFight");
check(!!row && row.activity && row.activity[18] === 1, "TABLE có dòng DarkArenaFight → types 18");

// ---------- (3) lệnh lỗi trên mock thật: không có phản hồi thành công ⇒ không cộng ----------
(async () => {
  const c = await WSC.connect(PORT, { defaultTimeoutMs: 5000 });
  if (!c) { check(false, "không kết nối được mock " + PORT); return finish(); }
  // Tài khoản mới chưa có đội Lôi Đài ⇒ DarkArenaFight phải báo lỗi (không tiêu lượt, không cộng).
  const r = await c.ask("DarkArenaFight", [800001, 0, 0], 8000);
  const failed = !!(r && (r.error || r.err_code || r.timeout));
  check(failed, "DarkArenaFight khi chưa xếp đội ⇒ lệnh lỗi (" + (r && (r.error ? (r.error.msg || "error") : r.timeout ? "timeout" : "ok")) + ")");
  c.close();
  finish();
})().catch((e) => { check(false, "phần WS lỗi: " + e.message); finish(); });

function finish() {
  console.log("\nTỔNG: " + passes + " PASS / " + fails + " FAIL");
  console.log(fails ? "KẾT QUẢ: FAIL" : "KẾT QUẢ: PASS");
  process.exit(fails ? 1 : 0);
}
