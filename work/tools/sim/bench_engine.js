'use strict';
// J309 — BENCH engine mô phỏng trận (đường production: battle/pool.js 1 worker FIFO) trên đội hình THẬT.
// Bộ ca cố định ở j309_cases.json (sinh bằng j309_cases.js; arena/kiểu 1 ván, Lôi Đài 3 ván, Đấu trường
// giới hạn, boss guild, boss liên server; ≥ 20 lượt mỗi loại, seed cố định).
//
//   node work/tools/sim/bench_engine.js [--n=24] [--json=out.json] [--cats=arena,dark]
//        mặc định: đo qua worker (đúng production) — số ms do worker tự báo (chỉ phần mô phỏng).
//   muốn so trước/sau: work/tools/sim/bench_ab.js (mỗi biến thể 1 tiến trình, chạy xen kẽ từng loại trận).
//
// In bảng: ms/trận p50/p95, ms/lượt request (Lôi Đài = 3 ván), RSS/heap cuối.
const fs = require('fs');
const path = require('path');
const CASES = JSON.parse(fs.readFileSync(path.join(__dirname, 'j309_cases.json'), 'utf8'));
const pool = require(path.join(__dirname, '../../server/battle/pool'));
const engine = require(path.join(__dirname, '../../server/battle/engine_node'));

const argv = process.argv.slice(2);
const arg = (k, d) => { const a = argv.find((x) => x.startsWith('--' + k + '=')); return a === undefined ? d : a.split('=')[1]; };
const has = (k) => argv.includes('--' + k);
const N = Number(arg('n', 0)) || 1e9;
const INPROC = has('inproc');    // đo trong tiến trình chính (dùng cho node --cpu-prof: profiler chỉ thấy main thread)
const JSON_OUT = arg('json', '');

const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const st = (a) => ({ n: a.length, p50: Math.round(q(a, 0.5)), p95: Math.round(q(a, 0.95)), max: Math.round(Math.max.apply(null, a)),
  avg: Math.round(a.reduce((x, y) => x + y, 0) / a.length) });
const mb = (x) => Math.round(x / 1048576);
const mem = () => { const m = process.memoryUsage(); return { rssMB: mb(m.rss), heapMB: mb(m.heapUsed) }; };

const CATS = arg('cats', '');
const catKeys = CATS ? CATS.split(',') : Object.keys(CASES.cats);
const runsOf = (k) => CASES.cats[k].runs.slice(0, N);
const battlesOf = (k) => runsOf(k).reduce((n, r) => n + r.seeds.length, 0);

async function viaPool() {
  if (!INPROC) await pool.start();
  const out = { mode: INPROC ? 'inproc' : 'pool', youngMB: process.env.BATTLE_YOUNG_MB === undefined ? 16 : process.env.BATTLE_YOUNG_MB, cats: {} };
  for (const k of catKeys) {
    const per = [], perRun = [], bytes = [];
    const t0 = Date.now();
    for (const run of runsOf(k)) {
      let sum = 0;
      for (const seed of run.seeds) {
        if (INPROC) {
          const t = process.cpuUsage(); const rr = engine.simulate({ atk: CASES.teams[run.atk], def: CASES.teams[run.def], seed });
          const ms = (process.cpuUsage(t).user + process.cpuUsage(t).system) / 1000;
          per.push(ms); sum += ms; bytes.push(rr.fightData.length);
          continue;
        }
        const r = await pool.simulate({ atk: CASES.teams[run.atk], def: CASES.teams[run.def], seed });
        per.push(r.ms); sum += r.ms; bytes.push(r.fightData.length);
      }
      perRun.push(sum);
    }
    out.cats[k] = { label: CASES.cats[k].label, ms: per.map((x) => Math.round(x)), van: st(per), luot: st(perRun), wallS: +((Date.now() - t0) / 1000).toFixed(1),
      bytesKB: Math.round(q(bytes, 0.5) / 1024), mem: mem() };
  }
  if (!INPROC) await pool.shutdown();
  return out;
}

// (Đã bỏ chế độ --ab trong cùng tiến trình: 2 context engine trong 1 tiến trình KHÔNG cho cùng kết quả —
//  xem work/tools/sim/bench_ab.js, nơi đo A/B bằng nhiều tiến trình chạy xen kẽ.)

(async () => {
  const memStart = mem();
  const out = await viaPool();
  out.memStart = memStart;
  out.date = new Date().toISOString().slice(0, 16).replace('T', ' ');
  console.log('# J309 bench ' + out.mode + ' — ' + out.date + ' — node ' + process.version + (out.youngMB !== undefined ? ' BATTLE_YOUNG_MB=' + out.youngMB : ''));
  console.log(table(out));
  if (JSON_OUT) { fs.writeFileSync(JSON_OUT, JSON.stringify(out, null, 1)); console.log('json ' + JSON_OUT); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
