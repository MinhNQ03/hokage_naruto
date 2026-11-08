'use strict';
// T45c: bench ca THẬT cỡ lớn (đường production pool.simulate). taskset -c 0 nice -n 5 node t45c_bench.js [N=20] [mode=mirror|vary]
// mirror = cùng đội hai bên (cân sức, kéo dài trận); vary = đội khác nhau theo i. BATTLE_TIMEOUT_MS=60000 để đo không bị cắt.
const { heavyTeam } = require('./t45c_heavy');
const pool = require('../../server/battle/pool');
const N = Number(process.argv[2] || 20), mode = process.argv[3] || 'mirror';
const LV = Number(process.env.HEAVY_LV || 270), SKL = Number(process.env.HEAVY_SKILL || 99);
const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const st = (a) => ({ p50: Math.round(q(a, 0.5)), p95: Math.round(q(a, 0.95)), max: Math.round(Math.max(...a)) });
(async () => {
  await pool.start();
  const ms = [], bytes = [], frames = [], res = [];
  for (let i = 0; i < N; i++) {
    const off = mode === 'mirror' ? i : i, a = heavyTeam(5, off, { lv: LV, skill: SKL }), d = mode === 'mirror' ? heavyTeam(5, off, { lv: LV, skill: SKL }) : heavyTeam(5, off + 5, { lv: LV, skill: SKL });
    const r = await pool.simulate({ atk: a, def: d, seed: 9000 + i }, { timeoutMs: 120000 });
    ms.push(r.ms); bytes.push(r.fightData.length);
    const j = JSON.parse(r.fightData); frames.push(Object.keys(j).length);
  }
  console.log(JSON.stringify({ mode, N, sim_ms: st(ms), all_ms: ms.map(Math.round), frames_p50: q(frames, 0.5), bytes: { p50: Math.round(q(bytes, 0.5)), max: Math.max(...bytes) }}));
  await pool.shutdown(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
