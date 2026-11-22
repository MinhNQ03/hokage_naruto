// J359 — Tháp Vô Cực (độ khó 10): rương MỖI tầng có Bí đỏ = min(cap, base + floor((tầng-1)/step)).
// d=11 (Tháp mở rộng) không đổi; base=0 ⇒ tắt; client ES5 (NoEndRewardBoxItem.towerVcRows) cùng số với server.
// Chạy: MOCK_PORT=62000 node work/tools/tests/t359_vocuc_pumpkin.js
const path = require("path");
const fs = require("fs");
const vm = require("vm");
const S = require(path.join(__dirname, "../../server/state"));
const TUNE = require(path.join(__dirname, "../../server/tunables"));
const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails += 1; };
global.__player = S.attr;
const setTune = (vals) => TUNE.reload({ query: async () => ({ rows: Object.entries(vals).map(([key, value]) => ({ key, value: String(value) })) }) });
const bag = (id) => Number(S.items[id]) || 0;

// Client ES5: nạp NoEndRewardBoxItem.js trong vm với cc.Layer.extend giả ⇒ lấy towerVcRows.
const src = fs.readFileSync(path.join(__dirname, "../../client/src/modules/losttower/NoEndRewardBoxItem.js"), "utf8");
let proto = null;
vm.runInNewContext(src, { cc: { Layer: { extend: (p) => { proto = p; return function () {}; } } } });
const clientPumpkin = (layer, cfg) => proto.towerVcRows([], layer, cfg).filter((r) => Number(r.item_id) === 10140).reduce((a, r) => a + r.amount, 0);

// Qua n tầng của tháp d rồi mở rương tầng cuối; trả {rewards, p: Bí nhận được}.
function openLayer(d, n) {
  S.misc.noEnd = {};
  handlers.NoEndTowerInfo([d]);
  for (let i = 0; i < n; i++) {
    const sign = handlers.BeforeNoEndTowerFight(["1", d]).sign;
    handlers.AfterNoEndTowerFight([sign, 1, 3]);
    if (i < n - 1) S.misc.noEnd[d].chest = 0;
  }
  const p0 = bag(10140);
  const ob = handlers.OpenNoEndTowerBox([d]);
  return { ob, p: bag(10140) - p0 };
}
const pump = (rows) => (rows || []).filter((r) => Number(r.type) === 1 && Number(r.item_id) === 10140).reduce((a, r) => a + Number(r.amount), 0);

(async () => {
  S.attr.gold = 1e6; S.attr.stone = 1e5;
  await setTune({});
  const cfg = handlers.NoEndTowerInfo([10]).tower_vc;
  check(cfg && cfg.pumpkin_base === 1 && cfg.pumpkin_step === 5 && cfg.pumpkin_cap === 15, "NoEndTowerInfo(10).tower_vc = 1/5/15");
  check(!handlers.NoEndTowerInfo([11]).tower_vc, "d=11 không có tower_vc");
  // Trạng thái bắt đầu layer 0; n lần thắng ⇒ s.layer = n (rương ải start+n) ⇒ tầng L = L lần thắng.
  const exp = (layer) => { const n = Math.min(15, 1 + Math.floor((layer - 1) / 5)); return layer >= 30 ? n * 2 : n; };
  for (const L of [1, 5, 6, 29, 30, 35, 40, 71, 120]) {
    const r = openLayer(10, L);
    check(!r.ob.error && r.p === exp(L) && pump(r.ob.rewards) === exp(L) && clientPumpkin(L, cfg) === exp(L), `tầng ${L} ⇒ ${exp(L)} Bí (nhận ${r.p}, client ${clientPumpkin(L, cfg)})`);
  }
  const exp1 = { 1: 1, 5: 1, 6: 2, 29: 6, 30: 12, 31: 14, 40: 16, 71: 30, 120: 30, 75: 30, 70: 28 };
  for (const L of Object.keys(exp1)) check(clientPumpkin(+L, cfg) === exp1[L], `client tầng ${L} = ${exp1[L]}`);
  // Tổng Bí leo 1→50 và 1→100 (tầng 1..L).
  const sum = (L) => { let t = 0; for (let i = 1; i <= L; i++) t += exp(i); return t; };
  console.log("TỔNG Bí 1→50 =", sum(50), " 1→100 =", sum(100));
  // d=11 không đổi (vẫn theo tower_ex.pumpkin = 5)
  const r11 = openLayer(11, 3);
  check(!r11.ob.error && r11.p === TUNE.get("tower_ex.pumpkin"), `d=11 vẫn ${TUNE.get("tower_ex.pumpkin")} Bí (nhận ${r11.p})`);
  // Đổi tunables: step 10, cap 4
  await setTune({ "tower_vc.pumpkin_step": 10, "tower_vc.pumpkin_cap": 4, "tower_vc.pumpkin_mul": 1 });
  const r2 = openLayer(10, 41);   // 1+floor(40/10)=5 → cap 4
  check(r2.p === 4, `step=10 cap=4 tầng 41 ⇒ 4 Bí (nhận ${r2.p})`);
  // base = 0 ⇒ tắt
  await setTune({ "tower_vc.pumpkin_base": 0 });
  const r0 = openLayer(10, 7);
  check(!r0.ob.error && r0.p === 0 && pump(r0.ob.rewards) === 0, "base=0 ⇒ không có Bí");
  check(clientPumpkin(7, { pumpkin_base: 0, pumpkin_step: 5, pumpkin_cap: 15 }) === 0, "client base=0 ⇒ 0");
  await setTune({});
  // J377: Chìa bạc từ tầng 30 (+1 mỗi 20 tầng, tối đa 5) + quà vàng/vật phẩm +25% mỗi 10 tầng (tối đa ×3), KC giữ nguyên.
  const cfg2 = handlers.NoEndTowerInfo([10]).tower_vc;
  const sumT = (rows, t, id) => (rows || []).filter((r) => Number(r.type) === t && (id == null || Number(r.item_id) === id)).reduce((a, r) => a + Number(r.amount), 0);
  const raw = (L) => S.boxDropRows(S.chapterBoxId(85000 + ((L - 1) % 200) + 1));
  const keyExp = { 1: 0, 29: 0, 30: 1, 49: 1, 50: 2, 89: 3, 110: 5, 205: 5 };
  const mulExp = { 1: 1, 10: 1, 11: 1.25, 30: 1.5, 81: 3, 205: 3 };
  for (const L of [1, 10, 11, 29, 30, 49, 50, 81, 89, 110, 205]) {
    const r = openLayer(10, L), rows = r.ob.rewards, base = raw(L);
    if (keyExp[L] != null) check(sumT(rows, 1, 10420) === keyExp[L], `tầng ${L} ⇒ ${keyExp[L]} Chìa bạc (nhận ${sumT(rows, 1, 10420)})`);
    if (mulExp[L] != null && sumT(base, 4) > 0) check(sumT(rows, 4) === Math.round(sumT(base, 4) * mulExp[L]), `tầng ${L} vàng ×${mulExp[L]} = ${sumT(rows, 4)}`);
    check(sumT(rows, 5) === sumT(base, 5), `tầng ${L} KC giữ nguyên ${sumT(base, 5)}`);
    check(rows.length > 0, `tầng ${L} rương không rỗng`);
    const cl = proto.towerVcRows(base, L, cfg2);
    check(JSON.stringify(cl) === JSON.stringify(rows), `tầng ${L} client == server`);
  }
  console.log(fails ? `FAIL ${fails}` : "ALL PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
