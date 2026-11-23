#!/usr/bin/env node
'use strict';
// J392 — đo vòng HỒI SINH LẪN NHAU (Ngoại Đạo Luân Hồi, hiệu ứng 41): Pain 10380 + Hagoromo 11020 cùng đội, đội địch mạnh
// hơn để hai người chết nhiều lần. Đếm số lần chiêu Luân Hồi 20387 được tung mỗi trận. Chỉ ĐO, không ghi gì.
//   node work/tools/sim/j392_lunhui.js [--n 20] [--q 13,15,17]
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '../../..');
const J = require('./j232_balance');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const N = Number(opt('n', 20)), QS = String(opt('q', '13,15,17')).split(',').map(Number);
const patch = JSON.parse(fs.readFileSync(path.join(ROOT, 'work/server/balance_patch.json'), 'utf8'));
const rt = J.runtime(patch);
const clone = (x) => JSON.parse(JSON.stringify(x));
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
rt.ctx.run(`(function(){ var ed = EventDispatcher.shared(); if (ed.__j392) return; ed.__j392 = 1; var o = ed.dispatchEvent;
  ed.dispatchEvent = function(k){ try { if (k === BattleEvent.onCast) { var a = arguments[3]; if (a && a.skill && a.skill.config && a.skill.config.id == 20387) { globalThis.__lh = (globalThis.__lh||0) + 1; (globalThis.__lhl = globalThis.__lhl || []).push(arguments[1] + ':' + a.actor.hero.config.id + '>' + (a.target && a.target.hero ? a.target.hero.config.id : '?')); } } } catch (e) {} return o.apply(this, arguments); }; })()`);
const FOE = (process.env.J392_FOE || '10970,10960,11020,10880,10810').split(',').map(Number); const FQ = Number(process.env.J392_FQ || 17);
for (const q of QS) {
  // J392_PROD=1: đúng 2 đội của biên bản prod 11455140 (23/11): thủ Pain q12 + 10960 q13 + Hagoromo q16; công 10880 q13 + 4 ninja q17.
  const PROD = process.env.J392_PROD === '1';
  const atk = PROD ? rt.sim.buildTeam([[10380, 12], [10960, 13], [11020, 16]].map(([id, qq]) => ({ id, quality: qq, level: 151 })), 'top')
    : rt.sim.buildTeam([10380, 11020, 10010, 10020, 10030].map((id) => ({ id, quality: q, level: 151 })), 'top');
  const def = PROD ? rt.sim.buildTeam([[10880, 13], [10960, 17], [10610, 17], [10710, 17], [10230, 17]].map(([id, qq]) => ({ id, quality: qq, level: 151 })), 'top')
    : rt.sim.buildTeam(FOE.map((id) => ({ id, quality: FQ, level: 151 })), 'top');
  let tot = 0, mx = 0, to = 0; const old = rt.math.random;
  for (let i = 0; i < N; i++) {
    const seed = 1000 + i; rt.math.random = rng(seed); rt.ctx.run('globalThis.__lh = 0; globalThis.__lhl = []');
    rt.sim.runBattle(clone(atk), clone(def), seed);
    const c = Number(rt.ctx.run('globalThis.__lh')) || 0; tot += c; mx = Math.max(mx, c); if (process.env.J392_LOG && c) console.log('  seed ' + seed + ': ' + rt.ctx.run('globalThis.__lhl.join(" ")') + ' | thời gian ' + rt.ctx.run('BattleManager.shared().battleTime()'));
    if (rt.ctx.run('BattleManager.shared().battleTimeup')) to++;
  }
  rt.math.random = old;
  console.log(JSON.stringify({ quality: q, battles: N, lunhui_avg: Math.round(10 * tot / N) / 10, lunhui_max: mx, timeouts: to }));
}
rt.real.close && rt.real.close();
