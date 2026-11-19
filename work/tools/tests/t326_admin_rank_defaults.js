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

// ---- cross_1v1 (J340 người dùng 19/11: thư 1v1 CHỈ Hoa Hồng theo rương → mặc định admin == số thư trao)
const d1 = RR.defaults("cross_1v1");
const lv1 = [...new Set(d1.map((x) => x.level))];
const rawRose = (box) => Number((((S.CONFIG.box_drop || []).find((r) => Number(r.box_id) === Number(box) && Number(r.type) === 1 && Number(r.item_id) === 10120)) || {}).amount) || 0;
check(lv1.length >= 2, "1v1 mặc định có dòng theo dải cấp: " + lv1.length + " cấp");
let c1ok = true, c1rt = true, c1n = 0;
for (const lv of lv1) for (const r of RANKS) {
  const row = rowAt(d1.filter((x) => x.level === lv), r, lv);
  const rose = CA.roses1v1(lv, r);
  if (!(rose > 0)) { if (row) c1ok = false; continue; }
  c1n++;
  if (!row || !same(row.items, [{ type: 1, item_id: CA.FLOWER_ID, amount: rose }])) c1ok = false;
  if (!same(CA.splitOverrideMail(row.items), { items: [{ type: 1, item_id: CA.FLOWER_ID, amount: rose }], bonusPoint: 0 })) c1rt = false;
}
check(c1ok && c1n > 0, `1v1 mặc định == thư đang trao: Hoa Hồng theo cs_arena_rank_box (${c1n} ô hạng×cấp)`);
check(c1rt, "1v1 lưu nguyên mặc định ⇒ thư y hệt (không kèm KC/vàng/chìa)");
check(!d1.some((x) => x.items.some((it) => Number(it.type) === 5 || Number(it.type) === CA.COIN_BOX_TYPE || Number(it.item_id) === CA.SILVER_KEY_ID)),
  "1v1 mặc định KHÔNG có Kim cương / Duel Coin / Chìa bạc");
const t1 = S.CONFIG.cs_arena_rank_box.find((x) => Number(x.level) === lv1[0] && 1 >= Number(x.rank_start) && 1 <= Number(x.rank_end));
check(t1 && Number(rowAt(d1, 1, lv1[0]).items[0].amount) === rawRose(t1.box_id) && rawRose(t1.box_id) === 89,
  "1v1 hạng 1 (cấp " + lv1[0] + ") = " + rawRose(t1 && t1.box_id) + " Hoa Hồng, đúng dòng 10120 của box_drop " + (t1 && t1.box_id));
// ---- cross_7v7_mail (J340: thư 22:00 = Chìa bạc + Duel Coin; khoá RIÊNG, `cross_7v7` vẫn là Xu theo giờ)
const d7m = RR.defaults("cross_7v7_mail");
for (const r of RANKS) {
  const row = rowAt(d7m, r, 0);
  const keys = CA.silverKeys7v7(r), coin = CA.coin7v7(r);
  const k = row && row.items.find((x) => Number(x.type) === 1 && Number(x.item_id) === CA.SILVER_KEY_ID);
  const c = row && row.items.find((x) => Number(x.type) === CA.COIN_BOX_TYPE);
  check(row && (k ? k.amount : 0) === keys && (c ? c.amount : 0) === coin && keys > 0, `7v7 THƯ hạng ${r}: mặc định chìa ${keys} + coin ${coin}`);
  check(same(CA.splitOverrideMail(row.items), { items: [{ type: 1, item_id: CA.SILVER_KEY_ID, amount: keys }], bonusPoint: coin }), `7v7 THƯ hạng ${r}: lưu nguyên mặc định ⇒ thư y hệt`);
}
check(rowAt(d7m, 201, 0) === undefined && CA.mailJob("7v7", 201, 70) === null, "7v7 THƯ chỉ top 200 (hạng 201 không có mặc định/thư)");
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
