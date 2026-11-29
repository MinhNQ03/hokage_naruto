#!/usr/bin/env node
'use strict';
// J443 — 6P Naruto (10810) phẩm ≥15: skill mở màn 20817 "tấn công chung với Minato + choáng 4,5s" (BattleUnit cộng thêm).
// Lỗi 29/11 (id32 s1 báo không thấy): skill thiên phú 40811 Rikudo Kekkai (T267, priority 0, cd 7) giành lượt 0,
// 30813 lượt 1, 30812 lượt 2 ⇒ 20817 (priority 2) lùi tới lượt ≥3, Naruto thường chết/hết trận trước ⇒ chỉ nổ ~40 % trận.
// Vá: balance_patch skill 20817 priority 0.5 ⇒ Kekkai vẫn lượt 0, 20817 lượt 1. Kiểm bằng engine trận thật (j232 runtime).
//   node work/tools/tests/t443_naruto_20817.js
const path = require('path'), fs = require('fs');
const ROOT = path.resolve(__dirname, '../../..');
const J = require(path.join(ROOT, 'work/tools/sim/j232_balance.js'));
const patch = JSON.parse(fs.readFileSync(path.join(ROOT, 'work/server/balance_patch.json'), 'utf8'));
let fail = 0; const ok = (n, c, d) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + JSON.stringify(d))); if (!c) fail++; };
ok('balance_patch có skill 20817 priority 0.5', patch.skill['20817'] && patch.skill['20817'].priority === 0.5, patch.skill['20817']);
const rt = J.runtime(patch);
rt.ctx.run(`(function(){window.__s=[];var A=BattleAI.prototype,f=A.getIdea;A.getIdea=function(bm,u){var r=f.apply(this,arguments);
 try{if(u&&u.hero.config.id==10810&&r&&r.skill)window.__s.push([u.getRound(),r.skill.id]);}catch(e){}return r;};})()`);
const mk = (ids, q) => rt.sim.buildTeam(ids.map((id) => ({ id, quality: q, level: 151 })), 'top');
const N = 20; let early = 0, any = 0, kek0 = 0, q14 = 0;
for (let s = 0; s < N; s++) {
  rt.ctx.run('window.__s=[]');
  rt.sim.runBattle(mk([10810, 10820, 10970, 10960, 10880], 15), mk([10970, 10960, 10840, 11020, 10880], 15), 7000 + s);
  const seq = JSON.parse(rt.ctx.run('JSON.stringify(window.__s)'));
  const first = seq.find((x) => x[1] === 20817);
  if (first) any++; if (first && first[0] <= 1) early++;
  if (seq.length && seq[0][0] === 0 && seq[0][1] === 40811) kek0++;
  rt.ctx.run('window.__s=[]');
  rt.sim.runBattle(mk([10810, 10820, 10970, 10960, 10880], 14), mk([10970, 10960, 10840, 11020, 10880], 14), 7000 + s);
  if (JSON.parse(rt.ctx.run('JSON.stringify(window.__s)')).some((x) => x[1] === 20817)) q14++;
}
ok('Kekkai 40811 vẫn là đòn lượt 0 (' + kek0 + '/' + N + ')', kek0 === N, { kek0 });
ok('20817 nổ ở lượt ≤1 mọi trận Naruto còn sống tới lượt 1 (' + early + '/' + any + ')', any > 0 && early === any, { early, any });
ok('20817 nổ ở ≥60 % trận (' + any + '/' + N + ')', any >= N * 0.6, { any });
ok('phẩm 14 không có 20817 (' + q14 + ')', q14 === 0, { q14 });
rt.real.close && rt.real.close();
console.log(fail ? 'T443 ĐỎ — FAIL ' + fail : 'T443 XANH');
process.exit(fail ? 1 : 0);
