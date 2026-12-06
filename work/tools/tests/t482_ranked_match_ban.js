// J482 — Đấu Hạng: (1) ghép trận không lặp mãi người bị truy nã (Kaiser id157 RP 9 chỉ ra 38/19 — top 2/3 chuỗi 6/5),
// (2) bị cấm không còn LUÔN đúng 2 con mạnh nhất (Koji + Asura mọi trận). Dữ liệu = bảng prod 06/12 11:15.
//   node work/tools/tests/t482_ranked_match_ban.js
process.env.MOCK_TEST = "1";
const R = require("../../server/ranked");
let pass = 0, fail = 0;
const ck = (c, n, d) => { (c ? pass++ : fail++); console.log((c ? "PASS " : "FAIL ") + n + (d !== undefined ? " — " + d : "")); };
// bảng prod (pid: rp, streak); Kaiser = 157 RP 9
const prod = { 32: [280, 0], 38: [172, 6], 19: [168, 5], 25: [84, 1], 176: [76, 0], 21: [51, 1], 178: [0, 0], 17: [0, 0], 195: [0, 0], 152: [0, 0] };
const rows = Object.entries(prod).map(([pid, [rp, streak]]) => ({ pid: +pid, rp, streak }));
const my = 9, within = (lo, hi) => rows.filter((x) => x.rp >= my + lo && x.rp <= my + hi);
const cands = within(-150, 150), wanted = within(-300, 300).filter((x) => R.bountyOf(x) > 0);
ck(wanted.map((x) => x.pid).sort().join() === "19,38", "dựng lại prod: người bị truy nã trong tầm = 38, 19", wanted.map((x) => x.pid).join());
const roll = (prob, N) => { const seen = {}; let prev = new Set(), wantedHits = 0, repeat = 0;
  for (let k = 0; k < N; k++) {
    const seed = 1e6 + k * 7919, pool = R.foeDrawPool(cands, wanted, prev, seed, prob);
    const x = pool[(seed * 2654435761 >>> 0) % pool.length];   // như pickFoes: bốc đều trong kho
    if (prev.has(x.pid)) repeat++;
    seen[x.pid] = (seen[x.pid] || 0) + 1; if (R.bountyOf(x) > 0) wantedHits++; prev = new Set([x.pid]);
  } return { distinct: Object.keys(seen).length, wantedHits, repeat, seen }; };
const old = roll(1, 200);
ck(old.distinct === 2 && old.wantedHits === 200, "đối chứng: luật cũ (luôn truy nã) ⇒ 200 lượt chỉ ra 2 người 38/19", JSON.stringify(old.seen));
const nw = roll(0.34, 200);
ck(nw.distinct >= 7, "luật mới: 200 lượt ra ≥7 người khác nhau", nw.distinct + " " + JSON.stringify(nw.seen));
ck(nw.wantedHits >= 40 && nw.wantedHits <= 100, "truy nã vẫn hay gặp (~1/3 lượt, 20–50%)", nw.wantedHits + "/200");
ck(nw.repeat === 0, "đổi đối thủ không ra lại người vừa hiện", nw.repeat);
ck(R.foeDrawPool([cands[0]], [], new Set([cands[0].pid]), 5, 0.34).length === 1, "chỉ còn 1 người ⇒ vẫn ra họ (không bỏ trống)");
ck(R.foeDrawPool(cands, [], new Set(), 5, 1).length === cands.length, "không ai bị truy nã ⇒ bốc đều cả tầm");
// (2) cấm: 9 ninja mạnh → yếu; Koji/Asura = 2 đầu
const all = [10970, 10840, 10710, 10540, 10650, 10760, 10020, 10400, 10480];
const sets = {}; let inTop = true, stable = true, bothTop = 0;
for (let k = 1; k <= 60; k++) {
  const b = R.banPick(all, 2, 4, 157 * 7919 + k * 104729);
  if (b.length !== 2 || b.some((id) => all.indexOf(id) >= 4)) inTop = false;
  if (R.banPick(all, 2, 4, 157 * 7919 + k * 104729).join() !== b.join()) stable = false;
  if (b.join() === "10970,10840") bothTop++;
  sets[b.join()] = 1;
}
ck(inTop, "luôn cấm đúng 2 con, trong 4 con mạnh nhất");
ck(stable, "cùng người + cùng số trận ⇒ cùng lệnh cấm (màn Cấm–Chọn = lúc đánh; đổi đối thủ không đổi cấm)");
ck(Object.keys(sets).length >= 5, "sau mỗi trận lệnh cấm đổi (≥5/6 cặp xuất hiện trong 60 trận)", Object.keys(sets).length);
ck(bothTop < 30, "không còn mất CẢ Koji + Asura mọi trận (≈1/6)", bothTop + "/60");
ck(R.banPick(all.slice(0, 6), 1, Math.min(1, 4), 3).length === 1 && R.banPick(all.slice(0, 5), 0, 0, 3).length === 0, "ít ninja: 6 con cấm 1, 5 con không cấm");
console.log(`\nt482: ${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
