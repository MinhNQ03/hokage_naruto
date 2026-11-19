#!/usr/bin/env node
'use strict';
// J321 — hiệu chỉnh Huyết Nguyệt (CoBoss) trên đội THẬT (realcopy). Dùng đúng engine (SIM.simulate) + boss coboss.bossTeam.
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const RP = require('./real_players');
const SIM = require(path.join(ROOT, 'server/battle/pool'));
const TUNE = require(path.join(ROOT, 'server/tunables'));
const SNAP = require(path.join(ROOT, 'server/hero_snapshot'));
const CB = require(path.join(ROOT, 'server/coboss'));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const N = Number(opt('n', 20));
const apply = opt('set', '');   // "coboss.diff_hp_1=2,..."
for (const kv of apply.split(',').filter(Boolean)) { const [k, v] = kv.split('='); TUNE.DEFS[k].def = Number(v); } TUNE.resetCache();
const durOf = (fd) => { try { const r = JSON.parse(fd); let m = 0; for (const k of Object.keys(r)) if (/^\d+$/.test(k)) m = Math.max(m, Number(k)); return m / 1000; } catch (e) { return 0; } };
const dmgPct = (fd, n, hp) => { try { const f = JSON.parse(fd); const ks = Object.keys(f).filter((k) => /^\d+$/.test(k)); const last = f[ks[ks.length - 1]]; const p = (last && last.p) || {}; return Math.max(0, 100 - 100 * (Number((p[String(n + 1)] || [])[2]) || 0) / hp); } catch (e) { return 0; } };
(async () => {
  const all = await RP.list();
  const P = [];
  for (const r of all) { const p = await RP.load(r.rank); P.push({ rank: r.rank, power: p.power, byPower: p.byPower }); }
  if (opt('dump')) { console.log(P.map((p) => 'P' + p.rank + ':' + p.power + ':' + p.byPower.length).join(' ')); }
  const n = P.length;
  const tops = P.slice(0, Math.ceil(n * 0.05) || 1)[0];
  const bot = P.slice(10, 14);  // 4 thấp nhất trong 14 người có lực chiến thật (P11..P14)
  const clone = (r) => Object.assign({}, r);
  const SPLIT = { 1: [5], 2: [3, 2], 3: [2, 2, 1], 4: [2, 1, 1, 1], 5: [1, 1, 1, 1, 1] };
  const pick = (p, k) => p.byPower.slice(0, k).map(clone);
  const room = (members, split) => { const a = []; members.forEach((m, i) => a.push(...pick(m, split[i]))); return a; };
  const rng = (s) => () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
  // step for d: player-ladder step = player rank band
  const bands = { 1: [5, 8], 2: [2, 5], 3: [1, 5], 4: [0, 5] };   // chỉ số P (0-based) [từ, đến)
  const band = (d) => P.slice(bands[d][0], bands[d][1]);
  const comps = (d) => {
    const R = rng(d * 77 + 5), B = band(d);
    const pk = (arr) => arr[Math.floor(R() * arr.length)];
    const top = P[0];
    return {
      solo: () => room([pk(B)], SPLIT[1]),
      room2: () => room([pk(B), pk(B)], SPLIT[2]),
      carry2: () => room([top, pk(bot)], SPLIT[2]),
      room3: () => room([pk(B), pk(B), pk(B)], SPLIT[3]),
      room5: () => room([pk(B), pk(B), pk(B), pk(B), pk(B)], SPLIT[5]),
      carry3: () => room([top, pk(bot), pk(bot)], SPLIT[3]),
      carry5: () => room([top, pk(bot), pk(bot), pk(bot), pk(bot)], SPLIT[5]),
      topSolo: () => room([top], SPLIT[1]),
    };
  };
  const out = [];
  const only = opt('d', ''); const names = opt('comps', '');
  for (let d = 1; d <= 4; d += 1) {
    if (only && Number(only) !== d) continue;
    const C = comps(d);
    for (const name of Object.keys(C)) {
      if (names && names.split(',').indexOf(name) < 0) continue;
      let w = 0, tt = 0, lp = 0;
      for (let s = 1; s <= N; s += 1) {
        const atk = C[name]();
        const def = CB.bossTeam(d, Math.floor(Date.now() / 1000));
        const r = await SIM.simulate({ atk, def, seed: 910000 + d * 1000 + s * 7 }, {});
        if (Number(r.result) === 1) w += 1;
        tt += durOf(r.fightData); lp += dmgPct(r.fightData, atk.length, Number(def[0].hp));
      }
      out.push({ d, name, win: Math.round(100 * w / N), secs: +(tt / N).toFixed(0), bossDmg: Math.round(lp / N) });
      console.log(JSON.stringify(Object.assign({ set: apply }, out[out.length - 1])));
    }
  }
  await RP.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
