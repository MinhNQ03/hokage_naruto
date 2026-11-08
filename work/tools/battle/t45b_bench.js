'use strict';
// T45b: đo thời gian MÔ PHỎNG trong worker (đúng đường production: pool.simulate) với đội mạnh thật
// (hero_snapshot: trang bị + bí kíp + ngọc + nhẫn cụ + Bát Môn). Giả lập 1 vCPU của VPS:
//   taskset -c 0 nice -n 5 node work/tools/battle/t45b_bench.js [N=40]   (BATTLE_YOUNG_MB=0 để bỏ trần young-gen)
// Lôi Đài = 3 ván 5v5 (dark_arena TEAMS=3), Liên server 7v7 = 4..7 ván 5v5 tuần tự (cross_arena teams=7, dừng khi 4 thắng),
// Liên server 1v1 = 1 ván 5v5, Đấu trường = 1 ván 5v5. Ván 1v1 (đội 1 người) đo thêm để tham chiếu.
const { gearTeam } = require('../tests/t45_cases');
const pool = require('../../server/battle/pool');
const N = Number(process.argv[2] || 40);
const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const st = (a) => ({ p50: Math.round(q(a, 0.5)), p95: Math.round(q(a, 0.95)), max: Math.round(Math.max(...a)) });
(async () => {
  await pool.start();
  const t0 = Date.now();
  const one = [], five = [], bytes = [];
  for (let i = 0; i < N; i++) {
    const lv = 45 + (i % 20);
    const a1 = gearTeam(1, i, lv, 4, 1, { bagate: 1 }), d1 = gearTeam(1, i + 3, lv + 2, 4, 1, { bagate: 1 });
    const r1 = await pool.simulate({ atk: a1, def: d1, seed: 1000 + i }); one.push(r1.ms);
    const a5 = gearTeam(5, i, lv, 4 + (i % 2), 1, { bagate: 1 }), d5 = gearTeam(5, i + 5, lv + 2, 4 + (i % 2), 1, { bagate: 1 });
    const r5 = await pool.simulate({ atk: a5, def: d5, seed: 5000 + i }); five.push(r5.ms); bytes.push(r5.fightData.length);
  }
  const sum = (arr, k, off) => { const o = []; for (let i = 0; i + k <= arr.length; i += 1) o.push(arr.slice(i, i + k).reduce((x, y) => x + y, 0)); return o; };
  const out = {
    cpu: process.env.TASKSET || 'n/a', youngMB: process.env.BATTLE_YOUNG_MB === undefined ? 16 : process.env.BATTLE_YOUNG_MB, N,
    '1v1 (1 người)': st(one), 'Đấu trường/Liên server 1v1 (1 ván 5v5)': st(five),
    'Lôi Đài 3 ván': st(sum(five, 3)), '7v7 tối thiểu 4 ván': st(sum(five, 4)), '7v7 tối đa 7 ván': st(sum(five, 7)),
    fightDataBytes5v5: { p50: Math.round(q(bytes, 0.5)), max: Math.max(...bytes) }, wallS: (Date.now() - t0) / 1000, timeoutPerVanMs: pool.TIMEOUT_MS,
  };
  console.log(JSON.stringify(out, null, 1));
  await pool.shutdown();
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
