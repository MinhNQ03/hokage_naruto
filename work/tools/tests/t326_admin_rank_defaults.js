// T326 (J326) — Admin "Quà xếp hạng": mặc định == bảng server đang TRAO; lưu nguyên mặc định ⇒ thư y hệt không ghi đè.
//   node work/tools/tests/t326_admin_rank_defaults.js
const path = require("path");
const SERVER = path.join(__dirname, "../../server");
const S = require(path.join(SERVER, "state"));
const RR = require(path.join(SERVER, "rank_rewards"));
const CA = require(path.join(SERVER, "cross_arena"));
const CB = require(path.join(SERVER, "cs_boss"));
const LA = require(path.join(SERVER, "limited_arena"));
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); ok ? passes++ : fails++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const RANKS = [1, 12, 100, 200];
const rowAt = (rows, rank, lv) => rows.find((x) => rank >= x.rank_start && rank <= x.rank_end && (!x.level || !lv || x.level === lv));

// ---- cross_1v1
const d1 = RR.defaults("cross_1v1");
for (const r of RANKS) {
  const row = rowAt(d1, r, 0);
  const keys = CA.silverKeys1v1(r), coin = CA.coin1v1(r);
  const k = row && row.items.find((x) => x.type === 1 && x.item_id === CA.SILVER_KEY_ID);
  const c = row && row.items.find((x) => x.type === CA.COIN_BOX_TYPE);
  check(row && (k ? k.amount : 0) === keys && (c ? c.amount : 0) === coin && keys > 0, `1v1 hạng ${r}: mặc định chìa ${keys} + coin ${coin}`);
  // vòng lưu nguyên: thư = {items:[chìa], bonusPoint:coin} đúng như đường không ghi đè
  const sp = CA.splitOverride1v1(row.items);
  check(same(sp, { items: [{ type: 1, item_id: CA.SILVER_KEY_ID, amount: keys }], bonusPoint: coin }), `1v1 hạng ${r}: lưu nguyên mặc định ⇒ thư y hệt không ghi đè`);
}
// ---- cs_boss
const dB = RR.defaults("cs_boss");
const lvls = [...new Set(dB.map((x) => x.level))];
check(lvls.length > 0, "cs_boss mặc định có dòng theo cấp: " + lvls.length + " cấp");
let bossOk = true, bossRt = true, n = 0;
for (const lv of lvls) for (const r of RANKS) {
  const box = CB.rankBox(lv, r);
  const row = rowAt(dB.filter((x) => x.level === lv), r, lv);
  if (!box) { if (row) bossOk = false; continue; }
  n++;
  const want = CB.mailAttachments(null, r, box);
  if (!row || !same(row.items, want)) bossOk = false;
  if (!same(CB.mailAttachments(RR.mailItems(row.items).length ? row.items : [], r, box), want)) bossRt = false;
}
check(bossOk && n > 0, `cs_boss mặc định == thư đang trao (hoa + chìa sắt) cho hạng ${RANKS} × ${lvls.length} cấp (${n} ô)`);
check(bossRt, "cs_boss lưu nguyên mặc định ⇒ thư y hệt (không cộng đôi chìa sắt)");
const fr = rowAt(dB, 1, lvls[0]);
check(fr && fr.items.some((x) => x.item_id === CB.FLOWER_ID) && fr.items.some((x) => x.item_id === CB.IRON_KEY_ID), "cs_boss hạng 1: có Hoa Hồng 10120 + Chìa sắt 10410");
// ---- cross_7v7
const d7 = RR.defaults("cross_7v7");
for (const r of RANKS) { const row = rowAt(d7, r, 0); const t = CA.HOUR_POINT_7V7.find((x) => r >= x[0] && r <= x[1]); check(same(row ? row.point : 0, t ? t[2] : 0), `7v7 hạng ${r}: điểm/giờ == HOUR_POINT_7V7`); }
// ---- arena / dark_arena (rương) , limited_arena
for (const [mode, col] of [["arena", "box_id"], ["dark_arena", "box_id2"]]) {
  const d = RR.defaults(mode), tbl = S.CONFIG.arena_rank_box;
  for (const r of RANKS) {
    const t = tbl.find((x) => r >= x.rank_start && r <= x.rank_end), row = rowAt(d, r, 0);
    check(same(row ? row.items : [], t ? RR.boxItems(t[col]) : []), `${mode} hạng ${r}: mặc định == rương ${t ? t[col] : "-"}`);
  }
}
const dl = RR.defaults("limited_arena");
for (const r of RANKS) { const row = rowAt(dl, r, 0); const t = S.CONFIG.arena_rank_box.find((x) => r >= x.rank_start && r <= x.rank_end); check(same(row ? row.items : [], t ? (LA.rankReward(t.rank_start) || []) : []), `limited_arena hạng ${r}: mặc định == rankReward`); }
console.log(`TỔNG: ${passes} PASS, ${fails} FAIL`);
process.exit(fails ? 1 : 0);
