// T176: Tháp mở rộng (độ khó 11-14) — quà rương theo tunables tower_ex.*, fight_ms, tower_ex trong NoEndTowerInfo.
// Độ khó 10 không đổi. Chạy: PGDATABASE=ninja_test MOCK_PORT=60500 node work/tools/tests/t176_tower_ex.js
const path = require("path");
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails += 1; };
const S = require(path.join(__dirname, "../../server/state"));
const TUNE = require(path.join(__dirname, "../../server/tunables"));
const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
global.__player = S.attr;
const setTune = (vals) => TUNE.reload({ query: async () => ({ rows: Object.entries(vals).map(([key, value]) => ({ key, value: String(value) })) }) });
const boxOf = (ch) => Number(CONF.chapter_box.find((r) => Number(r.chapter_id) === ch).box_id);
const rowsOf = (ch) => CONF.box_drop.filter((r) => Number(r.box_id) === boxOf(ch));
const amt = (rows, t, id) => rows.filter((r) => Number(r.type) === t && (id == null || Number(r.item_id) === id)).reduce((a, r) => a + Number(r.amount), 0);
const bag = (id) => Number(S.items[id]) || 0;
// Ải thứ n của tháp d (qua n tầng ⇒ rương của ải start+n).
const START = { 10: 85000, 11: 90000, 12: 95000, 13: 100000, 14: 105000 };
function openLayer(d, n) {
  S.misc.noEnd = {};
  handlers.NoEndTowerInfo([d]);
  let sign;
  for (let i = 0; i < n; i++) {
    sign = handlers.BeforeNoEndTowerFight(["1", d]).sign;
    handlers.AfterNoEndTowerFight([sign, 1, 3]);
    if (i < n - 1) { S.misc.noEnd[d].chest = 0; }
  }
  const b = { gold: S.attr.gold, stone: S.attr.stone, p: bag(10140), k: bag(10420) };
  const ob = handlers.OpenNoEndTowerBox([d]);
  return { ob, d: { gold: S.attr.gold - b.gold, stone: S.attr.stone - b.stone, p: bag(10140) - b.p, k: bag(10420) - b.k } };
}
(async () => {
  S.attr.gold = 1e6; S.attr.stone = 1e5;
  await setTune({});
  // chọn ải có Chìa bạc / không có Bí
  const hasKey = (ch) => amt(rowsOf(ch), 1, 10420) > 0, hasPump = (ch) => amt(rowsOf(ch), 1, 10140) > 0;
  const find = (d, f) => { for (let n = 1; n <= 500; n++) if (f(START[d] + n)) return n; return 0; };
  for (const d of [11, 14]) {
    const nKey = find(d, hasKey), nNoPump = find(d, (c) => !hasPump(c)), nPump = find(d, hasPump);
    check(nKey > 0 && nNoPump > 0 && nPump > 0, `d=${d} có ải Chìa(${nKey}), ải không Bí(${nNoPump}), ải có Bí(${nPump})`);
    for (const [name, n] of [["Chìa", nKey], ["không Bí", nNoPump], ["có Bí", nPump]]) {
      const ch = START[d] + n, rows = rowsOf(ch);
      const r = openLayer(d, n);
      const wantKey = hasKey(ch) ? 10 : 0;
      check(!r.ob.error && amt(r.ob.rewards, 1, 10140) === 5 && r.d.p === 5 && r.d.k === wantKey * 1 + (hasKey(ch) ? 0 : amt(rows, 1, 10420)) &&
        r.d.gold === amt(rows, 4) && r.d.stone === amt(rows, 5),
        `d=${d} ải ${ch} (${name}): Bí +${r.d.p}, Chìa +${r.d.k}, vàng +${r.d.gold}, KC +${r.d.stone}`);
    }
  }
  // đối chứng d=10: y như config (trừ Bí đỏ theo tầng — J359, xem t359_vocuc_pumpkin.js)
  { const r = openLayer(10, 1), rows = rowsOf(85001);
    check(!r.ob.error && r.d.p === 1 /* J359: Tháp Vô Cực tầng 1 = 1 Bí (tower_vc.*) */ && r.d.k === amt(rows, 1, 10420) && r.d.gold === amt(rows, 4), "d=10 y như config (Bí " + r.d.p + ", Chìa " + r.d.k + ")"); }
  // đổi tunable
  await setTune({ "tower_ex.pumpkin": 7, "tower_ex.silver_key": 0, "tower_ex.gold_mul": 2 });
  { const n = find(12, hasKey), ch = 95000 + n, rows = rowsOf(ch), r = openLayer(12, n);
    check(r.d.p === 7 && r.d.k === amt(rows, 1, 10420) && r.d.gold === amt(rows, 4) * 2 && r.d.stone === amt(rows, 5),
      `tunable pumpkin=7 silver_key=0 gold_mul=2 ⇒ Bí ${r.d.p}, Chìa giữ ${r.d.k}, vàng ${r.d.gold}`); }
  await setTune({ "tower_ex.pumpkin": 0 });
  { const n = find(13, hasPump), r = openLayer(13, n);
    check(r.d.p === 0 && !(r.ob.rewards || []).some((x) => Number(x.item_id) === 10140), "pumpkin=0 ⇒ bỏ Bí"); }
  await setTune({});
  // Info + fight_ms
  S.misc.noEnd = {};
  check(handlers.NoEndTowerInfo([12]).tower_ex && handlers.NoEndTowerInfo([12]).tower_ex.pumpkin === 5, "NoEndTowerInfo d=12 có tower_ex");
  check(handlers.NoEndTowerInfo([10]).tower_ex === undefined, "NoEndTowerInfo d=10 không có tower_ex");
  check(handlers.BeforeNoEndTowerFight(["1", 13]).fight_ms === 100000, "BeforeNoEndTowerFight d=13 fight_ms=100000");
  check(handlers.BeforeNoEndTowerFight(["1", 10]).fight_ms === undefined, "BeforeNoEndTowerFight d=10 không fight_ms");
  console.log(fails ? "TỔNG: " + fails + " FAIL" : "TỔNG: tất cả PASS");
  process.exit(fails ? 1 : 0);
})();
