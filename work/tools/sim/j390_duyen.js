#!/usr/bin/env node
'use strict';
// J390 — đo sức mạnh từng duyên ra trận bằng TRẬN GƯƠNG: đội X (BẬT duyên) đấu CHÍNH đội X (TẮT duyên),
// cùng seed, đổi bên (DuyenBattle.onlySide). 50% = duyên vô dụng; càng xa 50% càng mạnh. Chỉ ĐO, không ghi gì.
// Đội = thành viên nhóm + lấp bằng tướng META (không tạo duyên nào).
//   node work/tools/sim/j390_duyen.js [--n 100] [--q 17] [--only 1001,1009] [--max-sec 900]
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '../../..');
const J = require('./j232_balance');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const N = Number(opt('n', 100)), Q = Number(opt('q', 17)), LV = 151, MAXSEC = Number(opt('max-sec', 900));
const patch = JSON.parse(fs.readFileSync(path.join(ROOT, 'work/server/balance_patch.json'), 'utf8'));
const FILL = [10970, 10960, 11020, 10880];
const clone = (x) => JSON.parse(JSON.stringify(x));
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const rt = J.runtime(patch);
const fr = {}; for (const r of rt.real.S.CONFIG.friendship) fr[r.id] = String(r.heros).split('/').map(Number);
const mk = (ids) => rt.sim.buildTeam(ids.map((id) => ({ id, quality: Q, level: LV })), 'top');
const only = opt('only', '') ? opt('only').split(',') : null;
const t0 = Date.now(), rows = [];
const seeds = (() => { const r = rng(390); return Array.from({ length: N / 2 }, () => 1 + Math.floor(r() * 2147483645)); })();
const LIST = Object.keys(patch.battle_bonds.bonds).concat(['REF10', 'REF20']);   // mốc chuẩn: nhóm 1019 (3 người) +10%/+20% mọi chỉ số đầu trận
for (const fid of LIST) {
  if (only && !only.includes(fid)) continue;
  if ((Date.now() - t0) / 1000 > MAXSEC) { console.log('DỪNG: quá ' + MAXSEC + ' giây'); break; }
  const ref = fid.startsWith('REF') ? Number(fid.slice(3)) / 100 : 0, gid = ref ? '1019' : fid;
  if (ref) rt.ctx.run(`globalThis.__bbk = globalThis.__bbk || BALANCE_PATCH.battle_bonds.bonds; BALANCE_PATCH.battle_bonds.bonds = { 1019: { effects: [{ on: 'start', kind: 'buff', stats: ['hp', 'atk', 'mp', 'def', 'mp_def'], v: ${ref} }] } };`);
  const mem = fr[gid].slice(0, 5), team = mk(mem.concat(FILL.filter((x) => !mem.includes(x))).slice(0, 5));
  let wins = 0, hp = 0, margin = 0, old = rt.math.random;
  try {
    for (const seed of seeds) for (const side of [0, 1]) {
      rt.math.random = rng(seed);
      rt.ctx.run('DuyenBattle.onlySide = ' + side);
      const r = rt.sim.runBattle(clone(team), clone(team), seed);   // side 0: đội tấn công có duyên; side 1: đội thủ có duyên
      const win = side === 0 ? r.win : !r.win;
      wins += win ? 1 : 0; hp += side === 0 ? r.hpA : r.hpB; margin += side === 0 ? r.hpA - r.hpB : r.hpB - r.hpA;
    }
  } finally { rt.math.random = old; rt.ctx.run('DuyenBattle.onlySide = null'); if (ref) rt.ctx.run('BALANCE_PATCH.battle_bonds.bonds = __bbk;'); }
  const kind = ref ? 'MỐC +' + ref * 100 + '% mọi chỉ số' : patch.battle_bonds.bonds[fid].effects.map((x) => x.on + '/' + x.kind + (x.mods ? ':' + x.mods.join(',') : '')).join('+');
  const row = { fid, kind, win: Math.round(1000 * wins / N) / 10, margin: Math.round(10 * margin / N) / 10, hp: Math.round(hp / N) };
  rows.push(row); console.log(JSON.stringify(row));
}
console.log('XONG ' + rows.length + ' nhóm, n=' + N + ', phẩm ' + Q + ', ' + Math.round((Date.now() - t0) / 1000) + ' giây');
rt.real.close && rt.real.close();
