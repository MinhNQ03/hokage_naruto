'use strict';
// T45: đo ms CPU/trận + bộ nhớ nạp engine (+ tuỳ chọn --worker: chạy trong worker_threads).
const { Worker, isMainThread, parentPort } = require('worker_threads');
const { CASES, team } = require('../tests/t45_cases');
function bench(N) {
  const m0 = process.memoryUsage();
  const engine = require('../../server/battle/engine_node.js');
  let t = process.hrtime.bigint(); engine.load(); const loadMs = Number(process.hrtime.bigint() - t) / 1e6;
  global.gc && global.gc();
  const m1 = process.memoryUsage();
  const kinds = { '1v1': [1, 1], '3v3': [3, 3], '5v5': [5, 5] }; const out = { loadMs, rssMB: (m1.rss - m0.rss) / 1048576, heapMB: (m1.heapUsed - m0.heapUsed) / 1048576 };
  for (const k in kinds) {
    const [a, d] = kinds[k]; const ms = []; let sz = 0, wins = 0;
    for (let i = 0; i < N; i++) {
      const lv = 20 + (i % 20), atk = team(a, i, lv, 1 + (i % 2), 0.8 + (i % 5) / 5), def = team(d, i + 5, lv + (i % 7) - 3, 1 + (i % 2), 0.8 + ((i * 3) % 5) / 5);
      const c0 = process.cpuUsage(); const r = engine.simulate({ atk, def, seed: 1000 + i });
      const c = process.cpuUsage(c0); ms.push((c.user + c.system) / 1000); sz += r.replayJson.length; wins += r.result ? 1 : 0;
    }
    const warm = ms.slice(Math.min(5, ms.length >> 2)).sort((x, y) => x - y);
    out[k] = { n: N, avg: warm.reduce((s, x) => s + x, 0) / warm.length, p50: warm[warm.length >> 1], p95: warm[Math.floor(warm.length * 0.95)], max: warm[warm.length - 1], replayKB: sz / N / 1024, winRate: wins / N };
  }
  out.rssTotalMB = process.memoryUsage().rss / 1048576;
  return out;
}
if (isMainThread) {
  const N = Number(process.argv[2] || 60);
  if (process.argv.includes('--worker')) {
    const w = new Worker(__filename, { workerData: null, resourceLimits: { maxOldGenerationSizeMb: 256 } });
    w.on('message', m => { console.log(JSON.stringify(m, null, 1)); });
    w.postMessage(N);
    w.on('message', () => w.terminate());
  } else console.log(JSON.stringify(bench(N), null, 1));
} else parentPort.on('message', n => parentPort.postMessage(bench(n)));
