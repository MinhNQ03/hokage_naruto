'use strict';
// T45: MỘT worker nóng (engine nạp sẵn) + hàng đợi FIFO + trần thời gian mỗi trận.
// Quá trần ⇒ giết worker (không treo vòng lặp chính), dựng worker mới, trả lỗi BATTLE_TIMEOUT cho trận đó;
// các trận đang chờ vẫn chạy tiếp trên worker mới. 1 vCPU ⇒ 1 worker là đủ, trận chạy lần lượt.
const path = require('path');
const { Worker } = require('worker_threads');

// T45c: trần mỗi ván theo số đo ca THẬT cỡ lớn (5 ninja cấp 270, sao/Bát Môn 200/bí kíp+ngọc đầy, hai bên cân sức) trên 1 vCPU
// sau tối ưu: p99 ≈ 5,7 s (ca cân sức lv270 kéo hết giờ); ×2 ⇒ 11,4 s, kẹp tối đa 10000 (VPS chậm hơn dev ~1,4×). BATTLE_TIMEOUT_MS vẫn đè được.
const TIMEOUT_MS = Number(process.env.BATTLE_TIMEOUT_MS) || 10000;
const QUEUE_MAX = Number(process.env.BATTLE_QUEUE_MAX) || 200;
const LOAD_TIMEOUT_MS = 20000;
// J460 (1/12 prod): engine RÒ heap qua từng trận (bot S3 mô phỏng rất nhiều) ⇒ worker chạm trần old-gen 384 MB và V8
// "Reached heap limit" GIẾT CẢ TIẾN TRÌNH server (5 lần 30/11–1/12, web 502). Worker báo heap sau mỗi trận; quá ngưỡng ⇒
// thay worker mới GIỮA 2 trận (nạp ~0,5 s), không trận nào bị huỷ.
const RECYCLE_MB = Number(process.env.BATTLE_RECYCLE_MB) || 260;
// J465 (prod 1/12: 5 lần sập cả ninja-game "heap out of memory" trong worker ở 384 MB, KHÔNG lần nào có "thay worker"
// ⇒ 1 trận vọt >120 MB giữa chừng; cấp phát chuỗi lớn vượt trần làm V8 abort CẢ tiến trình chứ không chỉ worker).
// Trần nâng lên 768 MB (RAM 1.9 GB + swap 2 GB, đỉnh chỉ tạm thời); ghi trận đang chạy ra CUR_FILE để biết trận nào sau khi sập.
const WORKER_MB = Number(process.env.BATTLE_WORKER_MB) || 768;
const CUR_FILE = process.env.BATTLE_CUR_FILE || path.join(__dirname, '..', 'data', 'battle_cur.json');   // PrivateTmp=yes xoá /tmp khi restart
const fs = require('fs');
try {
  const prev = JSON.parse(fs.readFileSync(CUR_FILE, 'utf8'));
  if (prev && prev.t) console.log('[battle] trận đang chạy lúc tiến trình trước dừng: ' + JSON.stringify(prev).slice(0, 400));
  fs.unlinkSync(CUR_FILE);
} catch (_) {}
function noteCur(job) {
  try {
    if (!job) { fs.writeFileSync(CUR_FILE, '{}'); return; }
    const n = (a) => (Array.isArray(a) ? a.length : '?');
    fs.writeFileSync(CUR_FILE, JSON.stringify({ t: new Date().toISOString(), kind: job.kind, pid: job.pid || null, atk: n(job.atk), def: n(job.def), seed: job.seed, timeoutMs: job.timeoutMs }));
  } catch (_) {}
}
const YOUNG_MB = process.env.BATTLE_YOUNG_MB === undefined ? 16 : Number(process.env.BATTLE_YOUNG_MB); // 0 = không giới hạn (chỉ để đo)

// T45b: cờ + trạng thái engine. BATTLE_SERVER=0 ép TẮT (mọi lệnh trận về luồng cũ: client tự đánh, chốt ở
// *FightReport). state: idle (chưa nạp, nạp lười ở trận đầu) | loading | ready | failed (nạp/trận mẫu hỏng).
// usable() = có nên để SERVER tính trận không; false ⇒ handler trả `local_fight` như trước T45.
const ENABLED = process.env.BATTLE_SERVER !== '0';
const LOADING_GRACE_MS = 8000;   // đang nạp quá lâu ⇒ coi như chưa dùng được, trận đi luồng client
const RETRY_FAILED_MS = 60000;   // engine hỏng: thử nạp lại mỗi phút (tự lành), trong lúc đó luồng client
let state = 'idle', stateAt = Date.now(), lastError = '';
function setState(s, err) { state = s; stateAt = Date.now(); if (err !== undefined) lastError = err; }
function usable() {
  if (!ENABLED) return false;
  if (state === 'failed') { if (Date.now() - stateAt > RETRY_FAILED_MS && !worker) spawn(); return false; }
  if (state === 'loading' && Date.now() - stateAt > LOADING_GRACE_MS) return false;
  return true;
}
function fail(err) {
  const msg = String((err && err.message) || err);
  console.log('[battle] engine HỎNG: ' + msg + ' — dùng luồng client tự đánh');
  const w = worker; worker = null; ready = null;
  if (w) w.terminate().catch(() => {});
  setState('failed', msg);
  const e = Object.assign(new Error('BATTLE_ERROR: engine hỏng: ' + msg), { code: 'BATTLE_ERROR' });
  if (cur) { const j = cur; cur = null; clearTimeout(j.timer); j.reject(e); }
  while (queue.length) queue.shift().reject(e);
}

let worker = null, ready = null, cur = null, seq = 0;
const queue = [];
const stats = { done: 0, timeouts: 0, errors: 0, msTotal: 0 };

function spawn() {
  const w = new Worker(path.join(__dirname, 'worker.js'), {
    // Trần thế hệ trẻ: mặc định V8 để vùng "young" của worker phình theo rác mỗi trận (RSS 147 → 263 MB sau
    // 120 trận, load_smoke báo "RAM tăng 75%"); 16 MB giữ RSS ~165 MB phẳng, thời gian trận không đổi.
    resourceLimits: Object.assign({ maxOldGenerationSizeMb: WORKER_MB }, YOUNG_MB > 0 ? { maxYoungGenerationSizeMb: YOUNG_MB } : {}),
  });
  worker = w;
  setState('loading');
  let ok;
  ready = new Promise((res) => { ok = res; });
  const lt = setTimeout(() => { if (worker === w) fail(new Error('worker nạp engine quá hạn')); }, LOAD_TIMEOUT_MS);
  lt.unref();
  w.on('message', (m) => {
    if (worker !== w) return;
    if (m.fatal) { clearTimeout(lt); fail(new Error(m.fatal)); return; }
    if (m.ready) {
      clearTimeout(lt); setState('ready'); ok(true);
      console.log('[battle] engine sẵn sàng: nạp ' + Math.round(m.loadMs) + 'ms, trận mẫu ' + Math.round(m.sampleMs) + 'ms');
      pump(); return;
    }
    if (!cur || cur.id !== m.id) return;
    const job = cur; cur = null; clearTimeout(job.timer);
    noteCur(null);
    if (m.error) { stats.errors++; job.reject(Object.assign(new Error('BATTLE_ERROR: ' + m.error), { code: 'BATTLE_ERROR' })); }
    else { stats.done++; stats.msTotal += m.ms; job.resolve({ result: m.result, fightData: m.fightData, ms: m.ms, waitMs: job.startedAt - job.queuedAt, queueLen: job.qlen }); }
    w.jobs = (w.jobs || 0) + 1;
    if (m.heapMb > RECYCLE_MB) {
      stats.recycles = (stats.recycles || 0) + 1;
      console.log('[battle] thay worker: heap ' + m.heapMb + 'MB > ' + RECYCLE_MB + 'MB sau ' + w.jobs + ' trận');
      worker = null; ready = null;
      w.terminate().catch(() => {});
      spawn();
    }
    pump();
  });
  w.on('error', (e) => { if (worker === w) (state === 'loading' ? fail(e) : kill(e)); });
  w.on('exit', () => { if (worker === w) (state === 'loading' ? fail(new Error('worker thoát lúc nạp engine')) : kill(new Error('worker thoát bất ngờ'))); });
  return w;
}
function kill(err) {
  const w = worker; worker = null; ready = null;
  if (state !== 'failed') setState('idle');
  if (w) w.terminate().catch(() => {});
  if (cur) { const j = cur; cur = null; clearTimeout(j.timer); j.reject(err.code ? err : Object.assign(err, { code: 'BATTLE_ERROR' })); }
  if (queue.length) { spawn(); }
}
function pump() {
  if (cur || !queue.length || !worker) return;
  const job = queue.shift();
  if (job.waitTimer) clearTimeout(job.waitTimer);
  job.startedAt = Date.now();
  cur = job;
  noteCur(job);
  job.timer = setTimeout(() => {
    stats.timeouts++;
    console.log('[battle] quá trần ' + job.kind + ' ' + job.timeoutMs + 'ms (frame/bytes: chưa biết, worker bị giết giữa trận)');
    kill(Object.assign(new Error('BATTLE_TIMEOUT: trận quá ' + job.timeoutMs + ' ms'), { code: 'BATTLE_TIMEOUT' }));
  }, job.timeoutMs);
  // CHỈ MOCK_TEST=1: BATTLE_TEST_SIM_MS làm mỗi trận "chạy" thêm N ms (dựng hàng đợi/job đang dở xác định cho test t45g).
  const hold = process.env.MOCK_TEST === '1' ? Number(process.env.BATTLE_TEST_SIM_MS) || 0 : 0;
  const w = worker;
  const go = () => { if (worker === w && cur === job) w.postMessage({ id: job.id, atk: job.atk, def: job.def, seed: job.seed }); };
  if (hold > 0) setTimeout(go, hold); else go();
}

// Khởi động sớm (gọi lúc server mở cổng) để trận đầu tiên không phải chờ nạp engine (~0,6 s).
function start() { if (!worker) spawn(); return ready; }

// simulate({atk, def, seed}, {timeoutMs}) → Promise<{result, fightData, ms}>. Trần tính từ lúc BẮT ĐẦU chạy
// trận (không tính thời gian xếp hàng/nạp engine).
// J458 (1/12, #19 S1 Boss liên server DMG 0): máy bận (bot/nhiều trận) ⇒ trận chạy quá trần, bị giết giữa chừng ⇒ handler
// ghi 0 sát thương. Engine tất định theo seed ⇒ chạy LẠI 1 lần, chen ĐẦU hàng, trần ×2.5 (≥ 25 s). Job bot_* không thử lại.
function simulate(job, opts) {
  const o = opts || {};
  return simulateOnce(job, o).catch((e) => {
    if (!e || e.code !== 'BATTLE_TIMEOUT' || o.noRetry || o.front || /^bot_/.test(String(o.kind || ''))) throw e;
    stats.retries = (stats.retries || 0) + 1;
    const t = Math.max(25000, Math.round((o.timeoutMs || TIMEOUT_MS) * 2.5));
    console.log('[battle] thử lại trận quá trần với trần ' + t + 'ms (' + (o.kind || 'trận') + ')');
    return simulateOnce(job, Object.assign({}, o, { timeoutMs: t, front: true, maxWaitMs: 0 }));
  });
}
function simulateOnce(job, opts) {
  return new Promise((resolve, reject) => {
    if (state === 'failed' && !usable()) return reject(Object.assign(new Error('BATTLE_ERROR: engine hỏng: ' + lastError), { code: 'BATTLE_ERROR' }));
    const o = opts || {};
    // T45d: job NỀN (server chốt sau khi client đã tự đánh) có trần hàng đợi riêng + trần CHỜ: chờ quá `maxWaitMs`
    // thì BỎ khỏi hàng (BATTLE_DROPPED) để client báo kết quả như luồng cũ, không chặn người khác.
    if (o.maxQueue && queue.length >= o.maxQueue) return reject(Object.assign(new Error('BATTLE_BUSY: hàng đợi nền đầy (' + queue.length + ')'), { code: 'BATTLE_BUSY' }));
    if (queue.length >= QUEUE_MAX) return reject(Object.assign(new Error('BATTLE_BUSY: hàng đợi đầy'), { code: 'BATTLE_BUSY' }));
    const item = { id: ++seq, kind: o.kind || ((job.atk ? job.atk.length : '?') + 'v' + (job.def ? job.def.length : '?')), atk: job.atk, def: job.def, seed: job.seed, resolve, reject,
      timeoutMs: o.timeoutMs || TIMEOUT_MS, queuedAt: Date.now(), qlen: queue.length + (cur ? 1 : 0) };
    if (o.maxWaitMs) {
      item.waitTimer = setTimeout(() => {
        const ix = queue.indexOf(item);
        if (ix < 0) return;
        queue.splice(ix, 1);
        reject(Object.assign(new Error('BATTLE_DROPPED: chờ quá ' + o.maxWaitMs + ' ms'), { code: 'BATTLE_DROPPED' }));
      }, o.maxWaitMs);
      item.waitTimer.unref();
    }
    if (o.front) queue.unshift(item); else queue.push(item);
    if (!worker) spawn(); else pump();
  });
}
// J458b: tắt engine ⇒ BÁO LỖI cho trận đang chạy + đang chờ (trước đây `cur` không bao giờ xong ⇒ pump() kẹt, mọi người
// gọi simulate sau đó treo mãi — 1/12 bot b1/b2/b5 treo phiên > 15 phút khi bot này tắt engine giữa lúc bot kia đang mô phỏng).
function shutdown() {
  const w = worker; worker = null; ready = null;
  if (state !== 'failed') setState('idle');
  const err = () => Object.assign(new Error('BATTLE_ERROR: engine đã tắt'), { code: 'BATTLE_ERROR' });
  if (cur) { const j = cur; cur = null; clearTimeout(j.timer); j.reject(err()); }
  while (queue.length) { const j = queue.shift(); if (j.waitTimer) clearTimeout(j.waitTimer); j.reject(err()); }
  if (w) return w.terminate();
  return Promise.resolve();
}
module.exports = { start, simulate, shutdown, stats, TIMEOUT_MS, usable, status: () => state, queueLength: () => queue.length + (cur ? 1 : 0) };
