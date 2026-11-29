// J325→J447: món tím tốc độ (Áo choàng Kage 120201, Giày 130201) = ½ Băng đô huyền thoại 100201 như Shinobi
// (25:13), ở rương cao cấp 11020 (52002/52005) và huyền thoại 11030 (52003/g52003); tổng tím 52003 giữ 12,3%.
// Dùng S.drawFrom + S.boxPools thật của server. Chạy: node work/tools/tests/t325_kage_rate.js
const S = require("../../server/state.js");
const KAGE = 120201, N = 200000;
let fail = 0, total = 0;
const ok = (c, m) => { total++; if (!c) { fail++; console.log("FAIL", m); } };
const q = {}; for (const r of S.CONFIG.ninja_tool) q[r.id] = Number(r.quality);
const cfg = (id) => S.CONFIG.item.find((r) => r.id === id);
for (const box of [52002, 52005, 52003, "g52003"]) {
  const pool = S.boxPools[box]; const tot = pool.reduce((a, r) => a + r.weight, 0);
  const cnt = {}; for (let i = 0; i < N; i++) { const r = S.drawFrom(box); cnt[r.item_id] = (cnt[r.item_id] || 0) + 1; }
  let worst = 0;
  for (const r of pool) { const e = 100 * r.weight / tot, o = 100 * (cnt[r.item_id] || 0) / N; worst = Math.max(worst, Math.abs(e - o)); const tol = Math.max(0.2, 4.5 * 100 * Math.sqrt((e / 100) * (1 - e / 100) / N)); /* 23/11: ngưỡng cố định 0,2 ≈ 3σ ⇒ đỏ ngẫu nhiên (52002 exp 10,94 obs 10,73) */ ok(Math.abs(e - o) <= tol, `${box} ${r.item_id} exp ${e.toFixed(2)} obs ${o.toFixed(2)} (±${tol.toFixed(2)})`); }
  const wOf = (id) => (pool.find((r) => r.item_id === id) || {}).weight;
  const k = 100 * wOf(KAGE) / tot, hb = wOf(100201);
  for (const sp of [KAGE, 130201]) if (wOf(sp)) ok(Math.abs(wOf(sp) / hb - 0.5) <= 0.03, `${box} ${sp} = ½ băng đô (${wOf(sp)}/${hb})`);
  if (box === 52003) { const p = 100 * pool.filter((r) => q[r.item_id] === 4).reduce((a, r) => a + r.weight, 0) / tot; ok(Math.abs(p - 12.3) < 0.15, `52003 tổng tím ${p.toFixed(2)}% ≈ 12,3%`); }
  console.log(`${box}: total ${tot}, kage ${k.toFixed(2)}%, max |exp-obs| ${worst.toFixed(3)} pp`);
}
// bảo đảm lượt thứ 10: 11020 -> add_exp 52005, 11030 -> g52003; toàn phẩm 4 (tím)
for (const [id, main, g] of [[11020, 52002, 52005], [11030, 52003, "g52003"]]) {
  const c = cfg(id), bonus = Number(c.add_exp) || S.GUARANTEE_BOX[Number(c.merge_id)];
  ok(Number(c.merge_id) === main && bonus === g, `${id} pools ${c.merge_id}/${bonus}`);
  ok(S.boxPools[g].every((r) => q[r.item_id] === 4), `${id} guarantee pool all purple`);
  for (let i = 0; i < 5000; i++) if (q[S.drawFrom(g).item_id] !== 4) { ok(false, `${id} guarantee drew non-purple`); break; }
}
// idempotent: nạp lại không đổi
delete require.cache[require.resolve("../../server/state.js")];
const S2 = require("../../server/state.js");
ok(S2.boxPools[52002].find((r) => r.item_id === KAGE).weight === 13, "reload 52002 weight");
ok(S2.boxPools[52003].find((r) => r.item_id === KAGE).weight === S.boxPools[52003].find((r) => r.item_id === KAGE).weight, "reload 52003 weight");
console.log(`TỔNG: ${total - fail}/${total} PASS`); process.exit(fail ? 1 : 0);
