'use strict';
// T45: MỘT worker nóng (engine nạp sẵn) + hàng đợi FIFO + trần thời gian mỗi trận.
// Quá trần ⇒ giết worker (không treo vòng lặp chính), dựng worker mới, trả lỗi BATTLE_TIMEOUT cho trận đó;
// các trận đang chờ vẫn chạy tiếp trên worker mới. 1 vCPU ⇒ 1 worker là đủ, trận chạy lần lượt.
const path = require('path');
const { Worker } = require('worker_threads');

const TIMEOUT_MS = Number(process.env.BATTLE_TIMEOUT_MS) || 3000;
const QUEUE_MAX = Number(process.env.BATTLE_QUEUE_MAX) || 200;
const LOAD_TIMEOUT_MS = 20000;

let worker = null, ready = null, cur = null, seq = 0;
const queue = [];
const stats = { done: 0, timeouts: 0, errors: 0, msTotal: 0 };

function spawn() {
  const w = new Worker(path.join(__dirname, 'worker.js'), {
    // Trần thế hệ trẻ: mặc định V8 để vùng "young" của worker phình theo rác mỗi trận (RSS 147 → 263 MB sau
    // 120 trận, load_smoke báo "RAM tăng 75%"); 16 MB giữ RSS ~165 MB phẳng, thời gian trận không đổi.
    resourceLimits: { maxOldGenerationSizeMb: 384, maxYoungGenerationSizeMb: 16 },
  });
  worker = w;
  let ok;
  ready = new Promise((res) => { ok = res; });
  const lt = setTimeout(() => { if (worker === w) kill(new Error('worker nạp engine quá hạn')); }, LOAD_TIMEOUT_MS);
  lt.unref();
  w.on('message', (m) => {
    if (worker !== w) return;
    if (m.ready) { clearTimeout(lt); ok(true); pump(); return; }
    if (!cur || cur.id !== m.id) return;
    const job = cur; cur = null; clearTimeout(job.timer);
    if (m.error) { stats.errors++; job.reject(Object.assign(new Error('BATTLE_ERROR: ' + m.error), { code: 'BATTLE_ERROR' })); }
    else { stats.done++; stats.msTotal += m.ms; job.resolve({ result: m.result, fightData: m.fightData, ms: m.ms }); }
    pump();
  });
  w.on('error', (e) => { if (worker === w) kill(e); });
  w.on('exit', () => { if (worker === w) kill(new Error('worker thoát bất ngờ')); });
  return w;
}
function kill(err) {
  const w = worker; worker = null; ready = null;
  if (w) w.terminate().catch(() => {});
  if (cur) { const j = cur; cur = null; clearTimeout(j.timer); j.reject(err.code ? err : Object.assign(err, { code: 'BATTLE_ERROR' })); }
  if (queue.length) { spawn(); }
}
function pump() {
  if (cur || !queue.length || !worker) return;
  const job = queue.shift();
  cur = job;
  job.timer = setTimeout(() => {
    stats.timeouts++;
    kill(Object.assign(new Error('BATTLE_TIMEOUT: trận quá ' + job.timeoutMs + ' ms'), { code: 'BATTLE_TIMEOUT' }));
  }, job.timeoutMs);
  worker.postMessage({ id: job.id, atk: job.atk, def: job.def, seed: job.seed });
}

// Khởi động sớm (gọi lúc server mở cổng) để trận đầu tiên không phải chờ nạp engine (~0,6 s).
function start() { if (!worker) spawn(); return ready; }

// simulate({atk, def, seed}, {timeoutMs}) → Promise<{result, fightData, ms}>. Trần tính từ lúc BẮT ĐẦU chạy
// trận (không tính thời gian xếp hàng/nạp engine).
function simulate(job, opts) {
  return new Promise((resolve, reject) => {
    if (queue.length >= QUEUE_MAX) return reject(Object.assign(new Error('BATTLE_BUSY: hàng đợi đầy'), { code: 'BATTLE_BUSY' }));
    queue.push({ id: ++seq, atk: job.atk, def: job.def, seed: job.seed, resolve, reject, timeoutMs: (opts && opts.timeoutMs) || TIMEOUT_MS });
    if (!worker) spawn(); else pump();
  });
}
function shutdown() { const w = worker; worker = null; ready = null; if (w) return w.terminate(); return Promise.resolve(); }
module.exports = { start, simulate, shutdown, stats, TIMEOUT_MS };
