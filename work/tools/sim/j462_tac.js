#!/usr/bin/env node
// J462 06/12 — đo chiến thuật Đấu Hạng bằng ENGINE THẬT (không đoán):
//  A. Lật kèo: cùng 2 đội, cùng seed, chạy KHÔNG chiến thuật rồi CÓ chiến thuật ⇒ % trận đổi kết quả (trận cân lực ±10%).
//  B. Giá trị build: kho 7 ngẫu nhiên mỗi bên; bên công chọn 5 theo chiến thuật (hệ+cộng hưởng+duyên+kình địch, chấm điểm
//     bằng tactics()) so với chọn 5 ngẫu nhiên ⇒ chênh tỉ lệ thắng = "xếp đội đúng đáng bao nhiêu".
// Chạy: node tools/sim/j462_tac.js [--n 160] [--rank 800]   (ghi ra file rồi tail)
process.env.MOCK_TEST = process.env.MOCK_TEST || "1";
const path = require("path");
const SRV = path.join(__dirname, "../../server");
const S = require(SRV + "/state");
const R = require(SRV + "/ranked");
const L = require(SRV + "/arena_ladder");
const SNAP = require(SRV + "/hero_snapshot");
const SIM = require(SRV + "/battle/pool");
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? Number(process.argv[i + 1]) : d; };
const N = arg("n", 160), RANK = arg("rank", 800);
let seedR = 12345; const rnd = () => ((seedR = (seedR * 1103515245 + 12345) >>> 0) / 4294967296);
const H = S.CONFIG.hero; const ALL = (Array.isArray(H) ? H : Object.values(H)).filter((h) => h.id >= 10010 && h.id < 11100).map((h) => h.id);
const q = L.qualityAt(RANK), lv = L.levelAt(RANK);
const rec = (id) => S.npcHeroQ(id, lv, q);
const pick = (n) => { const a = ALL.slice(), o = []; while (o.length < n) o.push(a.splice(Math.floor(rnd() * a.length), 1)[0]); return o; };
const pw = (recs) => recs.reduce((s, h) => s + SNAP.power(h), 0);
const num = (x) => Number(x) || 0;
const card = () => 1 + Math.floor(rnd() * 3);
const win = async (a, d, seed) => !!(await SIM.simulate({ atk: a, def: d, seed }, {})).result;
// điểm chiến thuật của đội a gặp đội d (tổng % cộng thêm trung bình − của địch), không chạy trận
function tscore(a, d) {
  const K = ["hp", "atk", "def", "mp", "mp_def"], t = R.tactics(a, d, 0, 0);
  const sum = (rs, base) => rs.reduce((s, r, i) => s + K.reduce((x, k) => x + (num(base[i][k]) ? r[k] / base[i][k] : 1), 0) / K.length, 0);
  return sum(t.atk, a) - sum(t.def, d);
}
function combos(arr, k) { const o = []; const go = (s, c) => { if (c.length === k) { o.push(c.slice()); return; } for (let i = s; i < arr.length; i++) { c.push(arr[i]); go(i + 1, c); c.pop(); } }; go(0, []); return o; }
(async () => {
  await SIM.start();
  let nA = 0, flip = 0, flipUp = 0, base0 = 0, base1 = 0, bSmart = 0, bRand = 0, nB = 0, tries = 0;
  const bondHit = {}, rivHit = {};
  while ((nA < N || nB < N) && tries < N * 20) {
    tries++;
    const A = pick(5).map(rec), B = pick(5).map(rec), pa = pw(A), pb = pw(B);
    if (nA < N && Math.abs(pa - pb) / Math.max(pa, pb) <= 0.1) {
      const seed = 1 + Math.floor(rnd() * 1e9), t = R.tactics(A, B, card(), card());
      const w0 = await win(A, B, seed), w1 = await win(t.atk, t.def, seed);
      nA++; base0 += w0; base1 += w1;
      if (w0 !== w1) { flip++; if (w1 === (pa < pb)) flipUp++; }
      for (const b of t.info.atk.bonds.concat(t.info.def.bonds)) bondHit[b] = (bondHit[b] || 0) + 1;
      for (const r of t.info.riv) rivHit[r] = (rivHit[r] || 0) + 1;
    }
    if (nB < N) {
      const P = pick(7), D = pick(5).map(rec), Pr = P.map(rec);
      let best = null, bs = -1e9;
      for (const c of combos(Pr, 5)) { const s = tscore(c, D); if (s > bs) { bs = s; best = c; } }
      const rnd5 = combos(Pr, 5)[Math.floor(rnd() * 21)];
      const seed = 1 + Math.floor(rnd() * 1e9), c1 = card(), c2 = card();
      const ts = R.tactics(best, D, c1, c2), tr = R.tactics(rnd5, D, c1, c2);
      bSmart += await win(ts.atk, ts.def, seed); bRand += await win(tr.atk, tr.def, seed); nB++;
    }
    if ((nA + nB) % 40 === 0) process.stderr.write(".");
  }
  const pc = (x, n) => (n ? (x * 100 / n).toFixed(1) + "%" : "-");
  console.log(`\nJ462 sim rank ${RANK} (q${q} lv${lv}) n=${N}`);
  console.log(`A. trận cân lực ±10%: lật kèo ${pc(flip, nA)} (trong đó đội yếu hơn lật thắng ${pc(flipUp, flip)}); công thắng không/có chiến thuật ${pc(base0, nA)} / ${pc(base1, nA)}`);
  console.log(`B. kho 7: xếp đội theo chiến thuật thắng ${pc(bSmart, nB)} vs chọn bừa ${pc(bRand, nB)} ⇒ giá trị build ${((bSmart - bRand) * 100 / Math.max(1, nB)).toFixed(1)} điểm %`);
  console.log("duyên kích hoạt:", JSON.stringify(bondHit), "kình địch:", JSON.stringify(rivHit));
  SIM.shutdown && SIM.shutdown(); process.exit(0);
})().catch((e) => { console.log("LỖI", e.stack); process.exit(1); });
