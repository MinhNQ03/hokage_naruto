// J371 — Huyết Nguyệt: độ khó 1..6 + THƯỞNG THẮNG cố định (mọi người có sát thương > 0 nhận quà bằng nhau).
//   node work/tools/tests/t371_coboss_d6.js
// Thuần: gọi CB.rulesOf / CB.diffList trực tiếp, không cần DB.
"use strict";
process.env.COBOSS_LOSS_FREE = "0";   // J492: bài này kiểm luật thua CŨ (quà thua/trừ chìa); luật thua mới do t492_coboss_loss_free kiểm
const path = require("path");
const CB = require(path.join(__dirname, "../../server/coboss.js"));
const TUNE = require(path.join(__dirname, "../../server/tunables.js"));
const T = (k) => Number(TUNE.get("coboss." + k));
let passes = 0, fails = 0;
const check = (ok, msg, detail) => { console.log((ok ? "PASS  " : "FAIL  ") + msg + (detail === undefined ? "" : " — " + detail)); if (ok) passes += 1; else fails += 1; };
const DMG = [1700000, 900000, 400000, 200000, 26000];
const rowsOf = (dmgs, winBefore) => dmgs.map((dmg, i) => ({ pid: i + 1, dmg, mode: "reward", winBefore: winBefore(i), helpNo: 0 }));
const sum = (cells, type, item) => cells.filter((c) => c.type === type && (item === undefined || c.item_id === item)).reduce((a, c) => a + c.amount, 0);
const gold = (o) => sum(o.cells, 3);
const silver = (o) => sum(o.cells, 1, 10420);
const cellKey = (o) => JSON.stringify(o.cells);

// (1) độ khó 1..6
check(CB.diffList().length === 9 && CB.diffList().join("") === "123456789", "1) diffList() = 1..9 (diff_count mặc định 9, J408)", CB.diffList().join(","));

// (2) THẮNG 5 người, diff 5, tất cả đã thắng độ khó: quà y hệt nhau
const win5 = CB.rulesOf({ win: true, diff: 5, bossHpPct: 100, rows: rowsOf(DMG, () => true) });
check(win5.every((o) => o.cells.length > 0 && cellKey(o) === cellKey(win5[0])), "2) thắng diff 5, 5 người: quà IDENTICAL cho mọi người", win5.map((o) => gold(o)).join("/"));

// (3) người 26000 dmg (<5%) khi THẮNG: quà đủ, không phải trợ giúp
const weak = win5[4];
check(weak.reason !== "low_share" && !weak.as_help && weak.unlock === true && weak.cells.length > 0, "3) thắng: người sát thương 0.8% vẫn nhận quà đủ (không as_help)", "share=" + weak.share + " reason=" + weak.reason);

// (4) THUA bossHpPct 60: quà theo sát thương; người <5% ⇒ trợ giúp/low_share
const lose = CB.rulesOf({ win: false, diff: 5, bossHpPct: 60, rows: rowsOf(DMG, () => true) });
check(gold(lose[0]) > gold(lose[2]) && gold(lose[2]) > 0, "4a) thua: người nhiều dmg nhận nhiều hơn", gold(lose[0]) + " > " + gold(lose[2]));
check(lose[4].reason === "low_share" && lose[4].as_help === true, "4b) thua: người <5% ⇒ low_share/as_help", lose[4].reason);

// (5) lượt đầu: người chưa thắng độ khó nhận nhiều hơn cùng trận
const first = CB.rulesOf({ win: true, diff: 5, bossHpPct: 100, rows: rowsOf(DMG, (i) => i !== 0) });
check(first[0].first_win === true && silver(first[0]) > silver(first[1]) && gold(first[0]) > gold(first[1]) && first[1].first_win === false, "5) lượt đầu nhận nhiều hơn (vàng + Chìa bạc) người đã thắng, cùng trận", silver(first[0]) + " vs " + silver(first[1]));

// (6) diff 6 đơn: chìa bạc 10, vàng = reward_gold_base × 6 (k = 1)
const d6 = CB.rulesOf({ win: true, diff: 6, bossHpPct: 100, rows: rowsOf([500000], () => true) })[0];
check(silver(d6) === 10 && gold(d6) === Math.round(T("reward_gold_base") * T("reward_factor_6")), "6) baseCells diff 6 thắng: chìa bạc = 10, vàng = reward_gold_base×reward_factor_6 (J414)", silver(d6) + "/" + gold(d6));

// (7) BXH: điểm vẫn theo sát thương khi thắng
check(win5[0].points > win5[1].points && win5[1].points > win5[2].points && win5[2].points > 0, "7) điểm BXH vẫn tăng theo sát thương", win5.slice(0, 3).map((o) => o.points).join("/"));

// (8) MVP chỉ là huy hiệu: không nhân quà
check(win5[0].mvp === true && win5[1].mvp !== true, "8) MVP vẫn đánh dấu người dmg cao nhất, quà không khác người khác");

// (9) thắng nhưng dmg 0 (chế độ thưởng) vẫn là low_share
const zero = CB.rulesOf({ win: true, diff: 5, bossHpPct: 100, rows: rowsOf([900000, 0], () => true) })[1];
check(zero.reason === "low_share" && zero.as_help === true, "9) thắng, dmg 0: vẫn low_share/trợ giúp", zero.reason);

// J371 — đội boss theo mức: 5 = Ngũ Vĩ + Kaguya, 6 = Ngũ + Tứ Vĩ + Kaguya, 1–4 = Vĩ thú của tuần + Kaguya.
const NOW = Math.floor(Date.now() / 1000);
check(JSON.stringify(CB.lineupOf(5, NOW)) === "[16501]", "10) mức 5 = Ngũ Vĩ", CB.lineupOf(5, NOW));
check(JSON.stringify(CB.lineupOf(6, NOW)) === "[16601,16501]", "11) mức 6 = Lục Vĩ + Ngũ Vĩ (J408)", CB.lineupOf(6, NOW));
check(CB.lineupOf(2, NOW).length === 1 && CB.lineupOf(2, NOW)[0] === CB.weekInfo(NOW).boss.id, "12) mức 1–4 = boss tuần", CB.lineupOf(2, NOW));
for (const d of [4, 5, 6]) {
  const bt = CB.bossTeam(d, NOW);
  const pool = Math.floor(TUNE.get("coboss.boss_hp_base") * TUNE.get("coboss.diff_hp_" + d));
  const sum = bt.reduce((a, r) => a + r.hp, 0);
  check(bt.length === CB.lineupView(d, NOW).length && sum === pool, "13) mức " + d + ": " + bt.length + " đơn vị, tổng máu = pool", sum + " vs " + pool);
  check(bt[bt.length - 1].hero_id === 17001 || bt[bt.length - 1].id === 17001, "14) mức " + d + ": Kaguya đứng cuối", bt.map((r) => r.hero_id || r.id));
}
check(/Saiken \+ Kokuo \+ Kaguya/.test(CB.lineupName(6, NOW)), "15) tên đội mức 6", CB.lineupName(6, NOW));

// J371 — Chìa vàng (10430) cố định theo mức 0/0/1/1/2/2 (J414, bảng mới 0/0/1/1/2/2/3/3/4), như nhau cho mọi người, không nhân hệ số; thua = 0.
const gk = (c) => ((c || []).find((x) => x.item_id === 10430) || {}).amount || 0;
[0, 0, 1, 1, 2, 2].forEach((want, i) => {
  const o = CB.rulesOf({ win: true, diff: i + 1, bossHpPct: 100, rows: [1, 2, 3, 4, 5].map((p) => ({ pid: p, dmg: 1e5 * p, mode: "reward", winBefore: p > 1, helpNo: 0 })) });
  check(o.every((r) => gk(r.cells) === want), "16) mức " + (i + 1) + ": mỗi người " + want + " chìa vàng (kể cả người thắng lần đầu)", o.map((r) => gk(r.cells)));
});
const lose6 = CB.rulesOf({ win: false, diff: 6, bossHpPct: 80, rows: [{ pid: 1, dmg: 9e5, mode: "reward", winBefore: true, helpNo: 0 }, { pid: 2, dmg: 5e5, mode: "reward", winBefore: true, helpNo: 0 }] });
check(lose6.every((r) => gk(r.cells) === 0), "17) thua: không có chìa vàng", lose6.map((r) => gk(r.cells)));

console.log("\nT371: " + passes + " PASS / " + fails + " FAIL");
process.exit(fails ? 1 : 0);
