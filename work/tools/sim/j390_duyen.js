#!/usr/bin/env node
'use strict';
// J390 — đo sức mạnh từng duyên ra trận: đội = thành viên nhóm + lấp bằng tướng META (không tạo duyên),
// đấu đội META cố định; so % thắng khi BẬT vs TẮT battle_bonds (cùng seed, đổi bên). Chỉ ĐO.
//   node work/tools/sim/j390_duyen.js [--n 40] [--q 17] [--only 1001,1009] [--max-sec 900]
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '../../..');
const J = require('./j232_balance');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const N = Number(opt('n', 40)), Q = Number(opt('q', 17)), LV = 151, MAXSEC = Number(opt('max-sec', 900));
const patch = JSON.parse(fs.readFileSync(path.join(ROOT, 'work/server/balance_patch.json'), 'utf8'));
const FILL = [10970, 10960, 11020, 10880];
const META = [10970, 10960, 10840, 11020, 10880];
const clone = (x) => JSON.parse(JSON.stringify(x));
const rt = J.runtime(patch);
const CFG = rt.real.S.CONFIG;
const fr = {}; for (const r of CFG.friendship) fr[r.id] = String(r.heros).split('/').map(Number);
const mk = (ids) => rt.sim.buildTeam(ids.map((id) => ({ id, quality: Q, level: LV })), 'top');
const metaQ = {}; for (const q of [17, 15, 13, 11, 9, 7, 5, 3, 1]) metaQ[q] = rt.sim.buildTeam(META.map((id) => ({ id, quality: q, level: LV })), 'top');
const only = opt('only', '') ? opt('only').split(',') : null;
const t0 = Date.now();
const rows = [];
for (const fid of Object.keys(patch.battle_bonds.bonds)) {
  if (only && !only.includes(fid)) continue;
  if ((Date.now() - t0) / 1000 > MAXSEC) { console.log('DỪNG: quá ' + MAXSEC + ' giây'); break; }
  const mem = fr[fid].slice(0, 5), ids = mem.concat(FILL.filter((x) => !mem.includes(x))).slice(0, 5);
  let team;
  try { team = mk(ids); } catch (e) { console.log(JSON.stringify({ fid, err: String(e.message).slice(0, 80) })); continue; }
  rt.ctx.run('globalThis.__bb = globalThis.__bb || BALANCE_PATCH.battle_bonds; BALANCE_PATCH.battle_bonds = null;');
  // đối thủ META hạ bậc tới khi đội (tắt duyên) thắng 25–75% ⇒ chênh lệch không bị kẹt ở 0%/100%
  let meta = metaQ[17], mq = 17;
  for (const q of Object.keys(metaQ).map(Number).sort((a, b) => b - a)) { meta = metaQ[q]; mq = q; if (J.pair(rt, clone(team), clone(meta), { n: 16, seed: 3901 }, 'auto').winPct >= 25) break; }
  rt.ctx.run('BALANCE_PATCH.battle_bonds = __bb;');
  const on = J.pair(rt, clone(team), clone(meta), { n: N, seed: 390 }, 'auto');
  rt.ctx.run('BALANCE_PATCH.battle_bonds = null;');
  const off = J.pair(rt, clone(team), clone(meta), { n: N, seed: 390 }, 'auto');
  rt.ctx.run('BALANCE_PATCH.battle_bonds = __bb;');
  const e = patch.battle_bonds.bonds[fid].effects.map((x) => x.on + '/' + x.kind).join('+');
  const row = { fid, kind: e, mq, on: on.winPct, off: off.winPct, delta: on.winPct - off.winPct, hpOn: Math.round(on.avgHpPctA), hpOff: Math.round(off.avgHpPctA) };
  rows.push(row);
  console.log(JSON.stringify(row));
}
console.log('XONG ' + rows.length + ' nhóm trong ' + Math.round((Date.now() - t0) / 1000) + ' giây');
rt.real.close && rt.real.close();
