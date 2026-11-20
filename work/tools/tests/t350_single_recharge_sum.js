// T350 (người dùng chốt 20/11): Single Recharge CỘNG DỒN các đơn gói KC lẻ trong CÙNG một ngày server
// (mốc 05:00). Tái hiện Linh1902 id25: $28 + $128 cùng ngày ⇒ mở mốc $149.99. Không cần DB.
const path = require("path");
const SERVER = path.join(__dirname, "..", "..", "server");
const ACT = require(path.join(SERVER, "activity_store"));
const SE = require(path.join(SERVER, "side_effects"));
let passes = 0, fails = 0;
const check = (ok, m) => { ok ? passes++ : fails++; console.log((ok ? "PASS  " : "FAIL  ") + m); };
// Mốc giả cùng dạng dòng kind 1830 (pack_usd + khung forever từ 14/11 22:00) — không phụ thuộc DB.
const FROM = 1794668400, TO = 1893430740;
const mk = (id, usd) => ({ id, kind: 1830, types: 21, pack_usd: usd, from: FROM, to: TO, cycle: "forever" });
const T99 = mk(9001, 99.99), T149 = mk(9002, 149.99), T299 = mk(9003, 299);
const now = Math.floor(Date.now() / 1000);
const dayStart = (() => { let t = now; const k = SE.dayKey(now); while (SE.dayKey(t - 60) === k) t -= 60; return t; })();
const buy = (t, g, usd) => ({ kind: "buy", goods_id: g, usd: -usd, t });
const st = (log, packBuys) => ({ attr: { vip_lv: 12 }, misc: { wallet: { log }, packBuys: packBuys || {}, packBuysV: 2 } });
const P = (s, a) => ACT.processOf(a, 0, s);
const t1 = dayStart + 600, t2 = dayStart + 1200;
let s = st([buy(t1, 3001, 28), buy(t2, 3002, 128)]);
check(P(s, T149) === 1 && !ACT.packActive(s, T149), "t1 $28 + $128 cùng ngày = $156 ⇒ mở 149.99, chưa nhận");
check(P(s, T299) === 0, "t2 $156 chưa đủ mốc ~299");
s = st([buy(t1 - 86400, 3001, 28), buy(t2, 3002, 128)]);
check(P(s, T149) === 0, "t3 $28 hôm qua + $128 hôm nay KHÔNG cộng (khác ngày)");
s = st([buy(t1, 3001, 28), buy(t2, 3002, 128)], { [T149.id]: t2 + 5 });
check(P(s, T149) === 0 && ACT.packActive(s, T149), "t4 đã nhận 149.99 sau 2 đơn ⇒ 'đã nhận', không mở lại");
s = st([buy(t1, 3002, 128), buy(t2, 3001, 28)], { [T99.id]: t1 + 5 });
check(P(s, T99) === 0, "t5 đã nhận 99.99 bằng đơn $128, mua thêm $28 ⇒ chỉ cộng đơn SAU lần nhận ($28) ⇒ không mở lại 99.99");
check(P(s, T149) === 1, "t6 cùng lúc đó mốc 149.99 (chưa nhận) vẫn cộng $128+$28 ⇒ mở");
s = st([buy(t1, 3001, 28), buy(t2, 3002, 128), buy(t2 + 10, 1001, 500)]);
check(P(s, T299) === 0, "t7 gói không phải KC lẻ (1001) không tính vào tổng");
console.log("\nT350 " + passes + " PASS / " + fails + " FAIL");
process.exit(fails ? 1 : 0);
