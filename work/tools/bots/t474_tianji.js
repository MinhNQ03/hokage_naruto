// J474 test (không cần DB): Điền Kỵ 7v7/3v3 + khung canh giờ + lịch canh giờ.
const R = require("../../server/bots/runner");
let fail = 0; const ok = (c, n) => { console.log((c ? "PASS " : "FAIL ") + n); if (!c) fail++; };
const SNAP = { totalPower: (rs) => rs.reduce((s, r) => s + r.p, 0), snapshotTeam: (rs) => rs.map((r) => ({ p: r.p })), heroPower: (r) => r.p, power: (r) => r.p };
const foeOf = (powers) => Object.fromEntries(powers.map((ps, i) => ["def_heros_" + (i + 1), JSON.stringify(ps.map((p) => ({ p })))]));
// 35 ninja: 100, 99, … 66
const pw = new Map(); const ids = []; for (let i = 0; i < 35; i++) { pw.set(1000 + i, 100 - i); ids.push(1000 + i); }
// Đối thủ: 3 đội rất mạnh (vị trí 1,4,7), 4 đội vừa
const foe = foeOf([[400, 400, 400, 400, 400], [80, 80, 80], [70, 70, 70, 70], [400, 400, 400, 400, 400], [60, 60], [75, 75, 75, 75], [400, 400, 400, 400, 400]]);
const pl = R.crossPlan(SNAP, pw, ids, foe, 7);
ok(pl && pl.need === 4, "7v7 cần 4 ván");
ok(pl && JSON.stringify(pl.targets.slice().sort()) === JSON.stringify([1, 2, 4, 5]), "chủ lực đánh đúng 4 vị trí thủ yếu (2,3,5,6): " + (pl && pl.targets.map((x) => x + 1)));
ok(pl && [0, 3, 6].every((i) => pl.cols[i].length >= 1), "vị trí chấp thua mỗi đội ≥1 ninja");
ok(pl && pl.cols.every((c) => c.length <= 5) && new Set(pl.cols.flat()).size === pl.cols.flat().length, "≤5/đội, không trùng ninja");
ok(pl && pl.minMargin >= 0.9, "trội ≥0.9× ⇒ vào danh sách mô phỏng (" + (pl && pl.minMargin.toFixed(2)) + ")");
const top20 = ids.slice(0, 20);
ok(pl && pl.targets.every((i) => pl.cols[i].every((id) => top20.includes(id))), "20 ninja mạnh nhất đều nằm ở 4 đội chủ lực");
const alts = R.crossAlts(SNAP, pw, ids, foe, 7, pl);
ok(alts.length === 5 && new Set(alts.map((a) => a.targets.slice().sort().join())).size === 5 && alts.every((a) => a.targets.length === 4), "7v7 có 5 cách xếp thay thế khác nhau, mỗi cách 4 chủ lực");
// Đối thủ toàn đội mạnh ⇒ trội < 0.9 ⇒ không đánh
const hard = foeOf(Array.from({ length: 7 }, () => [400, 400, 400, 400, 400]));
const ph = R.crossPlan(SNAP, pw, ids, hard, 7);
ok(ph && ph.minMargin < 0.9, "đối thủ quá mạnh ⇒ trội " + (ph && ph.minMargin.toFixed(2)) + " < 0.9 (bỏ qua, không phí lượt)");
// 3v3 cần 2
const p3 = R.crossPlan(SNAP, pw, ids.slice(0, 15), foeOf([[500, 500, 500, 500, 500], [50, 50], [60, 60]]), 3);
ok(p3 && p3.need === 2 && JSON.stringify(p3.targets.slice().sort()) === "[1,2]", "3v3 chủ lực 2 vị trí yếu");
// Thiếu ninja (ít hơn số đội) ⇒ null
ok(R.crossPlan(SNAP, pw, ids.slice(0, 5), foe, 7) === null, "thiếu ninja ⇒ không xếp");
// Khung canh giờ
ok(R.inSnipeWindow("7v7", 21 * 60 + 45) && R.inSnipeWindow("7v7", 21 * 60 + 58) && !R.inSnipeWindow("7v7", 21 * 60 + 59) && !R.inSnipeWindow("7v7", 21 * 60 + 40), "khung 7v7 = 21:44–21:58");
ok(R.inSnipeWindow("1v1", 19 * 60 + 50) && !R.inSnipeWindow("1v1", 21 * 60 + 50), "khung 1v1 = 19:44–19:58");
// Lịch: cấp ≥70 có 2 phiên canh giờ, cấp <70 không
const P = R.PROFILES[0];
const d1 = R.planDay(P, 1, { teamLv: 80 }), d2 = R.planDay(P, 1, { teamLv: 61 });
const sn = Object.entries(d1.snipe);
ok(sn.length === 2 && sn.some(([m, v]) => v === "1v1" && m >= 1185 && m <= 1187) && sn.some(([m, v]) => v === "7v7,3v3" && m >= 1305 && m <= 1307) && sn.every(([m]) => d1.starts.includes(Number(m))), "lịch cấp 80 có phiên 19:45 + 21:45 " + JSON.stringify(d1.snipe));
ok(Object.keys(d2.snipe).length === 0, "cấp 61 không có phiên canh giờ");
console.log(fail ? "T474 FAIL " + fail : "T474 ALL PASS"); process.exit(fail ? 1 : 0);
