// T282 — người đăng nhập ĐẦU TIÊN sau khi server khởi động nhận thư quà hạng theo ConfigData thay vì quà
// admin sửa (ID 17: ĐT Giới hạn hạng 10 ra Táo ×450 + Rương nhẫn cụ ×5, admin đặt Táo ×450 + KC ×450).
// Gốc: index.js Login gọi SIDE.due/CROSS.due (gửi thư đến hạn, đọc RANKR.rewardFor = cache) TRƯỚC RANKR.load.
// Kiểm 2 lớp: (A) thứ tự trong index.js; (B) hành vi module: cache rỗng ⇒ rewardFor null (đường mặc định),
// sau load() ⇒ đúng dòng admin — chứng minh thư chỉ đúng khi load chạy trước.
// Chạy: PGDATABASE=ninja_test node work/tools/tests/t282_reward_override_order.js
const fs = require("fs");
const path = require("path");
const SRV = path.join(__dirname, "../../server");
let fails = 0, passes = 0;
const check = (ok, msg, info) => { console.log((ok ? "PASS  " : "FAIL  ") + msg + (info !== undefined ? " — " + info : "")); ok ? passes++ : fails++; };

// (A) thứ tự trong Login + nạp sẵn lúc khởi động
const src = fs.readFileSync(path.join(SRV, "index.js"), "utf8");
const iDue = src.indexOf("await SIDE.due(ws._state);");
const before = src.slice(Math.max(0, iDue - 800), iDue);
for (const m of ["RANKR", "BPR", "GBR"]) {
  check(iDue > 0 && new RegExp(m + "\\.load\\(").test(before), m + ".load chạy TRƯỚC SIDE.due trong Login");
}
const iListen = src.indexOf("httpServer.listen(PORT");
const startup = src.slice(Math.max(0, iListen - 1500), iListen);
check(/await RANKR\.load\(true\)/.test(startup), "RANKR.load(true) chạy trước khi mở cổng (thư chốt theo hẹn giờ)");

// (B) hành vi module với cấu hình giống VPS (hạng 10 = Táo 450 + KC 450)
(async () => {
  const RR = require(path.join(SRV, "rank_rewards"));
  const { pool } = require(path.join(SRV, "db/config"));
  const prev = (await pool.query("SELECT data FROM server_state WHERE server_id=0 AND name='rankRewards'")).rows[0];
  const cfg = { limited_arena: [{ rank_start: 10, rank_end: 10, level: 0, point: null,
    items: [{ type: 1, item_id: 10150, amount: 450 }, { type: 5, item_id: 0, amount: 450 }] }] };
  try {
    await pool.query("INSERT INTO server_state(server_id,name,data) VALUES(0,'rankRewards',$1) ON CONFLICT (server_id,name) DO UPDATE SET data=EXCLUDED.data", [cfg]);
    check(RR.rewardFor("limited_arena", 10) === null, "cache CHƯA nạp ⇒ rewardFor null (rơi về ConfigData = có rương) — đúng gốc lỗi");
    await RR.load(true);
    const ov = RR.rewardFor("limited_arena", 10);
    const mi = RR.mailItems(ov || []);
    check(Array.isArray(ov) && ov.length === 2 && !ov.some((x) => Number(x.item_id) === 11020), "sau load ⇒ đúng quà admin, không có Rương nhẫn cụ 11020", JSON.stringify(ov));
    check(mi.some((x) => x.type === 4 && x.amount === 450) && mi.some((x) => x.type === 1 && x.item_id === 10150 && x.amount === 450), "thư đổi đúng: Táo ×450 + Kim cương ×450 (ActiveItem 4)", JSON.stringify(mi));
  } finally {
    if (prev) await pool.query("UPDATE server_state SET data=$1 WHERE server_id=0 AND name='rankRewards'", [prev.data]);
    else await pool.query("DELETE FROM server_state WHERE server_id=0 AND name='rankRewards'");
    await pool.end();
  }
  console.log("TỔNG: " + passes + " PASS / " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("LỖI " + e.stack); process.exit(1); });
