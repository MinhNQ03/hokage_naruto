'use strict';
// T45: worker_threads — nạp engine MỘT lần rồi nhận lần lượt các trận (FIFO do pool.js giữ).
const { parentPort } = require('worker_threads');
const engine = require('./engine_node');
engine.load();
parentPort.postMessage({ ready: true });
parentPort.on('message', (job) => {
  const t = process.hrtime.bigint();
  try {
    const r = engine.simulate({ atk: job.atk, def: job.def, seed: job.seed });
    if (!r.replay) throw new Error('engine không sinh biên bản');
    parentPort.postMessage({ id: job.id, result: r.result, fightData: r.fightData, ms: Number(process.hrtime.bigint() - t) / 1e6 });
  } catch (e) {
    parentPort.postMessage({ id: job.id, error: String((e && e.message) || e) });
  }
});
