'use strict';
// T45: worker_threads — nạp engine MỘT lần rồi nhận lần lượt các trận (FIFO do pool.js giữ).
const { parentPort } = require('worker_threads');
const v8 = require('v8');
// T45b: nạp engine + chạy 1 trận mẫu (1v1 đội dựng tay) NGAY khi khởi động: hỏng ⇒ báo `fatal` (pool đánh dấu
// failed, mọi lệnh trận về luồng client) thay vì để người chơi chạm lỗi ở trận đầu (VPS thiếu file: ENOENT…).
const engine = require('./engine_node');
const hr = () => Number(process.hrtime.bigint()) / 1e6;
try {
  const t0 = hr();
  engine.load();
  const t1 = hr();
  const rec = (id) => ({ hero_id: id, lv: 30, quality: 1, hp: 7500, atk: 440, def: 150, mp: 440, mp_def: 150, cri: 5, mp_cri: 5,
    skill_1_lv: 4, skill_2_lv: 4, skill_3_lv: 2, skill_4_lv: 1, skill_5_lv: 0 });
  const r = engine.simulate({ atk: [rec(10010)], def: [rec(10020)], seed: 123 });
  if (!r.replay) throw new Error('trận mẫu không sinh biên bản');
  parentPort.postMessage({ ready: true, loadMs: t1 - t0, sampleMs: hr() - t1 });
} catch (e) {
  parentPort.postMessage({ fatal: String((e && e.message) || e) });
}
parentPort.on('message', (job) => {
  const t = process.hrtime.bigint();
  try {
    const r = engine.simulate({ atk: job.atk, def: job.def, seed: job.seed });
    if (!r.replay) throw new Error('engine không sinh biên bản');
    parentPort.postMessage({ id: job.id, result: r.result, fightData: r.fightData, defLost: r.defLost, defCut: r.defCut, defHits: r.defHits, defHeal: r.defHeal, ms: Number(process.hrtime.bigint() - t) / 1e6,
      heapMb: Math.round(v8.getHeapStatistics().used_heap_size / 1048576) });
  } catch (e) {
    parentPort.postMessage({ id: job.id, error: String((e && e.message) || e) });
  }
});
