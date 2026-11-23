#!/usr/bin/env node
'use strict';
// J395 — đo ảnh hưởng của sửa "sát thương kèm / thu sát thương (hiệu ứng 28/56) chỉ trừ máu khi đủ giết".
// Mỗi tướng có hiệu ứng này (Kiba, Sai, Raikage IV, Shisui, Shimon Gai, Kashin Koji, Boruto) vào đội 5 người
// đấu đội tham chiếu, cặp đối xứng (đổi bên, cùng seed). Chạy 1 lần TRƯỚC khi sửa, 1 lần SAU, so cùng seed.
//   node work/tools/sim/j395_append.js [--n 160] [--q 17] > out.json
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '../../..');
const J = require('./j232_balance');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const N = Number(opt('n', 160)), Q = Number(opt('q', 17));
const patch = JSON.parse(fs.readFileSync(path.join(ROOT, 'work/server/balance_patch.json'), 'utf8'));
const rt = J.runtime(patch);
const HEROES = String(opt('heroes', '10270,10300,10440,10610,10760,10970,11000')).split(',').map(Number);
const MATES = [10020, 10030, 10810, 10880];            // đồng đội cố định
const REF = [10010].concat(MATES);                      // đội ĐỐI CHỨNG: chỉ khác đúng 1 tướng (Naruto 10010) ⇒ thắng ~50%, nhạy
const t = (ids) => rt.sim.buildTeam(ids.map((id) => ({ id, quality: Q, level: 151 })), 'top');
// Đếm số lần sát thương kèm KHÔNG đủ giết (chỗ sửa áp dụng) — đọc qua sự kiện onHeal mà khối này phát.
rt.ctx.run(`(function(){ var ed = EventDispatcher.shared(); if (ed.__j395) return; ed.__j395 = 1; var o = ed.dispatchEvent;
  ed.dispatchEvent = function(k){ try { if (k === BattleEvent.onHeal) { globalThis.__ap = (globalThis.__ap||0) + 1; }
    if (k === BattleEvent.onCast) { var a = arguments[3]; var id = a && a.skill && a.skill.config && a.skill.config.id;
      if (id) { var m = globalThis.__casts || (globalThis.__casts = {}); m[id] = (m[id] || 0) + 1; } } } catch (e) {} return o.apply(this, arguments); }; })()`);
const CAST_IDS = String(opt('casts', '20501,30501,20505,30505,20031,30031,20035,30035,20311,30311,20315,30315')).split(',');
const out = {};
for (const h of HEROES) {
  rt.ctx.run('globalThis.__ap = 0; globalThis.__casts = {}');
  const r = J.pair(rt, t([h].concat(MATES)), t(REF), { n: N, seed: 395 }, 'j395');
  out[h] = { winPct: r.winPct, wilson95: r.wilson95Pct, hpA: Math.round(r.avgHpPctA * 10) / 10, hpB: Math.round(r.avgHpPctB * 10) / 10,
    timeouts: r.timeouts, onHealEvents: Number(rt.ctx.run('globalThis.__ap')) || 0,
    casts: (() => { const m = rt.ctx.run('globalThis.__casts') || {}; const o2 = {}; CAST_IDS.forEach((id) => { if (m[id]) o2[id] = m[id]; }); return o2; })() };
  process.stderr.write(h + ' ' + JSON.stringify(out[h]) + '\n');
}
// đối chứng: Hinata 10040 thay 10010 (không có hiệu ứng 28/56) — trước/sau phải GIỐNG HỆT (chỗ sửa không chạm)
const ctl = J.pair(rt, t([10040].concat(MATES)), t(REF), { n: N, seed: 395 }, 'j395');
out.control_10040 = { winPct: ctl.winPct, hpA: Math.round(ctl.avgHpPctA * 10) / 10, hpB: Math.round(ctl.avgHpPctB * 10) / 10 };
console.log(JSON.stringify(out));
rt.real.close && rt.real.close();
