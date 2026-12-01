'use strict';
// T45d: chốt trận PK do server mô phỏng NỀN (hybrid). Lệnh ArenaFight/DarkArenaFight/CrossArenaFight* trả NGAY gói nhỏ
// `local_fight` (client tự đánh) + `server_settle:1`, rồi đăng ký một JOB NỀN ở đây: mô phỏng (battle/pool.js) → áp kết quả
// (hạng, lịch sử 2 bên, REPLAY nén) vào ĐÚNG state hiện hành của người chơi → persist.
//
// CƠ CHẾ KHOÁ (không bao giờ để bản persist cũ đè dữ liệu mới / mất kết quả):
//  1. Lúc đăng ký job, state được GIỮ trong sổ online bằng "socket ảo" (S.holdOnline). Người chơi thoát/rớt mạng ⇒ state
//     sống + snapshot persist KHÔNG bị nhả; job xong mới nhả (S.releaseHold → sessionEnd của index.js: ghi lần cuối,
//     online_at, untrack).
//  2. Login lại khi job đang chạy ⇒ characters.getOrCreate nạp DB nhưng S.registerOnline trả về CHÍNH state sống đang giữ
//     (cùng cơ chế 2 tab) ⇒ không có hai bản state, không ai ghi đè ai; kết quả áp vào state mà người chơi đang dùng.
//  3. T61 (luật 9/11: lịch sử người đánh PHẢI khớp trận họ vừa xem): mô phỏng nền xong chỉ GIỮ kết quả (status 'ready'),
//     KHÔNG áp. Chốt theo ArenaFightReport HỢP LỆ của client (kết quả + biên bản client, cả 2 dòng lịch sử) nếu tới trước;
//     không có báo cáo ⇒ áp kết quả + biên bản SERVER khi: hết hạn chờ (clientWaitMs), socket người đánh đóng, hoặc người đó
//     bắt đầu trận mới cùng loại (flush). Trạng thái: running → ready → settled(server) | client | failed → refunded.
//     Mỗi job chỉ áp MỘT lần; báo cáo tới khi job running thì GIỮ tới khi ready.
//  4. Job lỗi/quá trần/bị bỏ khỏi hàng ⇒ 'failed': client báo kết quả như luồng cũ (takeOver). Không ai báo trong
//     REFUND_GRACE_MS (client đã thoát vì cờ server_settle) ⇒ HOÀN lượt + CD và lưu (không mất lượt khi không có kết quả).
const S = require('../state');
const persist = require('../db/persist');
const SIM = require('./pool');

const MAX_WAIT_MS = Number(process.env.BATTLE_BG_MAX_WAIT_MS) || 15000;   // chờ trong hàng quá ngưỡng ⇒ bỏ job
const QUEUE_CAP = Number(process.env.BATTLE_BG_QUEUE_MAX) || 8;            // hàng dài hơn ⇒ không nhận job nền mới
const REPORT_HOLD_MS = Number(process.env.BATTLE_REPORT_HOLD_MS) || 12000; // giữ reply ArenaFightReport tối đa
const REFUND_GRACE_MS = Number(process.env.BATTLE_REFUND_GRACE_MS) || 20000;
// T61: hạn chờ client báo = (số ván × thời lượng tối đa 1 ván của engine) + 20 s.
// Thời lượng tối đa 1 ván = BATTLELASTTIME = 90000 ms (client/src/modules/battle/BattleManager.js:9; engine server chạy cùng file).
const ROUND_MAX_MS = 90000, REPORT_SLACK_MS = 20000;
const KEEP_DONE_MS = 5 * 60 * 1000;                                        // nhớ job đã xong để Report muộn tra được

const TEST = process.env.MOCK_TEST === '1';
const active = new Map();   // `${pid}:${kind}` -> job mới nhất
let endHook = null;         // index.js: sessionEnd(state) (ghi lần cuối + nhả sổ online)
function setEnd(fn) { endHook = fn; }

function clientWaitMs(rounds) {
  const ov = Number(process.env.BATTLE_CLIENT_WAIT_MS);
  return ov > 0 ? ov : (Math.max(1, Number(rounds) || 1) * ROUND_MAX_MS + REPORT_SLACK_MS);
}

function simOpts(kind) { return { kind: 'nền ' + kind, maxWaitMs: MAX_WAIT_MS, maxQueue: QUEUE_CAP }; }

function withState(st, fn) {
  const prev = S.getState(), prevPlayer = global.__player, prevServer = global.__server_id;
  S.setState(st);
  global.__player = st.attr;
  global.__server_id = st.server_id || 0;
  try { return fn(); } finally { S.setState(prev); global.__player = prevPlayer; global.__server_id = prevServer; }
}

// Chạy `fn` trong state của người chơi rồi ghi (persist) phần đã đổi.
function applyTo(st, cmd, fn) {
  const cap = persist.capture(st);
  try { return withState(st, fn); } finally { persist.after(st, cmd, [], cap); }
}

function release(job) {
  if (job.released) return;
  job.released = true;
  if (job.noHold) return;
  const st = job.state;
  if (S.liveSockets(st) > 0) { S.releaseHold(st); return; }   // còn socket thật: chỉ bỏ "socket ảo"
  if (endHook) endHook(st); else S.releaseHold(st);            // socket cuối: kết thúc phiên (ghi lần cuối…)
}

function finish(job, status) {
  job.status = status;
  if (job.timer) { clearTimeout(job.timer); job.timer = null; }
  if (job.waitTimer) { clearTimeout(job.waitTimer); job.waitTimer = null; }
  if (job.readyResolve) job.readyResolve(status);
  if (job.doneResolve) job.doneResolve(status);
  const key = job.pid + ':' + job.kind;
  const t = setTimeout(() => { if (active.get(key) === job) active.delete(key); }, KEEP_DONE_MS); t.unref();
}

function fail(job, why) {
  if (job.status !== 'running' && job.status !== 'ready') return;
  if (job.waitTimer) { clearTimeout(job.waitTimer); job.waitTimer = null; }
  console.log('[battle] nền ' + job.kind + ' ' + (why.indexOf('BATTLE_DROPPED') === 0 ? 'bỏ' : why.indexOf('BATTLE_TIMEOUT') === 0 ? 'quá trần' : 'lỗi') + ': ' + why + ' pid=' + job.pid);
  finish(job, 'failed');
  const doRefund = () => {
    if (job.status !== 'failed') return;
    try { applyTo(job.state, 'BattleRefund', () => job.refund && job.refund()); } catch (e) { console.log('[battle] hoàn lượt lỗi: ' + e.message); }
    finish(job, 'refunded');
    console.log('[battle] nền ' + job.kind + ' hoàn lượt (không có kết quả) pid=' + job.pid);
    release(job);
  };
  if (S.liveSockets(job.state) === 0) return doRefund();          // người chơi đã thoát, không ai báo ⇒ hoàn ngay
  job.timer = setTimeout(doRefund, REFUND_GRACE_MS);             // còn online: chờ client báo (luồng cũ)
  job.timer.unref();
}

// o = { state, kind, foeId, receipt, run(opts) → Promise<kết quả mô phỏng>, apply(rs) → {isWin, note_id}|null (chạy TRONG state),
//       refund() }. Trả job hoặc null nếu không giữ được state.
function start(o) {
  const st = o.state;
  const pid = Number(st && st.player && st.player.id) || 0;
  // CHỈ MOCK_TEST=1 (đối chứng âm của t45g): BATTLE_BG_NOHOLD=1 bỏ cơ chế giữ state ⇒ job áp vào state CŨ sau khi nhả.
  const noHold = TEST && process.env.BATTLE_BG_NOHOLD === '1';
  if (!pid || (!noHold && !S.holdOnline(st))) return null;
  const job = { noHold, pid, kind: o.kind, foeId: Number(o.foeId) || 0, receipt: o.receipt, state: st, status: 'running', result: null,
    refund: o.refund, released: false, t0: Date.now(), timer: null, waitTimer: null, rs: null, applyFn: o.apply,
    rounds: o.rounds || 1, validClient: o.validClient || (() => false), applyOnReady: '' };
  job.done = new Promise((res) => { job.doneResolve = res; });
  job.readyP = new Promise((res) => { job.readyResolve = res; });   // running → (ready | kết thúc)
  flush(pid, o.kind, 'trận mới cùng loại');                          // job cũ cùng loại chưa chốt ⇒ chốt theo server TRƯỚC
  active.set(pid + ':' + o.kind, job);
  // CHỈ MOCK_TEST=1: BATTLE_BG_TEST_DELAY_MS trì hoãn bắt đầu job (dựng cửa sổ "job đang dở" xác định cho test).
  const delay = TEST ? Number(process.env.BATTLE_BG_TEST_DELAY_MS) || 0 : 0;
  (delay > 0 ? new Promise((r) => setTimeout(r, delay)) : Promise.resolve()).then(() => o.run(simOpts(o.kind))).then((rs) => {
    if (job.status !== 'running') { release(job); return; }       // client đã chốt thay (takeOver) trong lúc chờ
    job.rs = rs;
    job.status = 'ready';                                          // T61: GIỮ kết quả, chưa áp
    job.readyResolve('ready');
    if (job.applyOnReady) { serverApply(job, job.applyOnReady); return; }
    job.waitTimer = setTimeout(() => serverApply(job, 'hết hạn chờ báo cáo'), clientWaitMs(job.rounds));
    job.waitTimer.unref();
  }, (err) => {
    if (job.status !== 'running') { release(job); return; }
    fail(job, String((err && err.message) || err));
  });
  return job;
}

// Áp kết quả + biên bản SERVER (job 'ready'). Job còn 'running' ⇒ nhớ lý do, áp ngay khi mô phỏng xong.
function serverApply(job, why) {
  if (job.status === 'running') { if (!job.applyOnReady) job.applyOnReady = why; return; }
  if (job.status !== 'ready') return;
  if (job.waitTimer) { clearTimeout(job.waitTimer); job.waitTimer = null; }
  job.status = 'settling';
  let res = null;
  try { res = applyTo(job.state, 'BattleSettle', () => job.applyFn(job.rs)); } catch (e) { console.log('[battle] áp kết quả nền lỗi: ' + (e && e.stack)); }
  if (!res) { job.status = 'ready'; return fail(job, 'áp kết quả không được (biên bản sai dạng/biên nhận mất)'); }
  job.result = res;
  finish(job, 'settled');
  const list = Array.isArray(job.rs) ? job.rs : [job.rs];
  const sum = (k) => Math.round(list.reduce((x, r) => x + ((r && r[k]) || 0), 0));
  const last = list[list.length - 1] || {};
  console.log('[battle] nền ' + job.kind + ' sim=' + sum('ms') + 'ms chờ=' + sum('waitMs') + 'ms hàng=' +
    (last.queueLen === undefined ? '?' : last.queueLen) + ' ván=' + list.length + ' tổng=' + (Date.now() - job.t0) + 'ms isWin=' + res.isWin + ' pid=' + job.pid);
  release(job);
}

// Người chơi bắt đầu trận mới cùng loại ⇒ chốt job cũ (theo server) trước.
function flush(pid, kind, why) {
  const j = active.get(pid + ':' + kind);
  if (j && (j.status === 'running' || j.status === 'ready')) serverApply(j, why);
}

// Socket CUỐI của người đánh đóng ⇒ không còn ai báo: chốt mọi job chưa chốt của họ theo server.
function socketClosed(st) {
  if (!st || S.liveSockets(st) > 0) return;
  const pid = Number(st.player && st.player.id) || 0;
  for (const kind of ['arena', 'dark', 'cross', 'crossDark', 'cross3v3']) {
    const j = active.get(pid + ':' + kind);
    if (j && j.state === st && (j.status === 'running' || j.status === 'ready')) serverApply(j, 'socket người đánh đóng');
  }
}

// Job mới nhất (đang chạy HOẶC mới xong trong KEEP_DONE_MS) của người chơi đánh đúng đối thủ này.
function find(pid, foeId) {
  let best = null;
  for (const kind of ['arena', 'dark', 'cross', 'crossDark', 'cross3v3']) {
    const j = active.get(pid + ':' + kind);
    if (j && j.foeId === Number(foeId) && (!best || j.t0 > best.t0)) best = j;
  }
  return best;
}

// T66: người đánh mở màn/lịch sử của chế độ ⇒ chắc chắn đã rời trận ⇒ chốt theo server TRƯỚC khi trả dữ liệu.
// job 'ready' ⇒ chốt ngay rồi gọi fn(); job 'running' ⇒ giữ reply tới khi xong (tối đa REPORT_HOLD_MS) rồi chốt + fn().
function settleThen(pid, kind, why, fn) {
  const j = active.get(pid + ':' + kind);
  if (!j || (j.status !== 'running' && j.status !== 'ready')) return fn();
  if (j.status === 'ready') { serverApply(j, why); return fn(); }
  const hold = new Promise((res) => { const t = setTimeout(res, REPORT_HOLD_MS); t.unref(); j.readyP.then(() => { clearTimeout(t); res(); }); });
  // J461: barrier ⇒ index.js giữ các lệnh SAU của socket này tới khi trận chốt (đọc hạng không bị cũ).
  return { __async: hold, barrier: true, done: () => { serverApply(j, why); return fn(); } };
}

// client chốt thay job (job lỗi/bỏ/quá hạn giữ reply): từ đây kết quả mô phỏng (nếu về muộn) bị bỏ.
function takeOver(job) {
  if (job.status === 'running' || job.status === 'ready' || job.status === 'failed') {
    const wasRunning = job.status === 'running';
    finish(job, 'client');
    if (!wasRunning) release(job);
    else job.takeOverPending = true;       // run() còn chạy: release khi nó về (nhánh `status !== 'running'` ở trên)
  }
}

// Reply ArenaFightReport cho job: `legacy(params)` là hàm chốt-theo-client cũ của đúng loại trận,
// `clientWin(params)` đọc kết quả client báo (để log lệch), `mk(job)` dựng reply từ kết quả server.
function report(job, params, legacy, clientWin, mk) {
  const settledReply = () => {
    const cw = clientWin(params);
    if (cw !== null && cw !== job.result.isWin) console.log('[battle] lệch client=' + cw + ' server=' + job.result.isWin + ' ' + job.kind + ' pid=' + job.pid + ' (đã chốt theo server)');
    return mk(job);
  };
  // T61: job 'ready' + báo cáo HỢP LỆ ⇒ chốt theo KẾT QUẢ + BIÊN BẢN CLIENT (legacy lưu biên bản cho cả 2 dòng); không hợp lệ ⇒ SERVER.
  const decide = () => {
    if (job.status === 'settled') return settledReply();
    if (job.status === 'client' || job.status === 'refunded' || job.status === 'failed') { takeOver(job); return legacy(params); }
    if (job.status === 'ready') {
      let ok = false;
      try { ok = !!job.validClient(params, job); } catch (e) { ok = false; }
      if (ok) {
        const cw = clientWin(params);
        const sw = job.rs && (Array.isArray(job.rs) ? null : (job.rs.result ? 1 : 0));
        if (sw !== null && cw !== null && cw !== sw) console.log('[battle] lệch client=' + cw + ' server=' + sw + ' ' + job.kind + ' pid=' + job.pid + ' (chốt theo CLIENT)');
        takeOver(job);
        return legacy(params);
      }
      console.log('[battle] báo cáo client không hợp lệ ' + job.kind + ' pid=' + job.pid + ' ⇒ chốt theo server');
      serverApply(job, 'báo cáo client sai dạng');
      return job.status === 'settled' ? settledReply() : legacy(params);
    }
    return null;
  };
  if (job.status !== 'running') return decide();
  const hold = new Promise((res) => { const t = setTimeout(res, REPORT_HOLD_MS); t.unref(); job.readyP.then(() => { clearTimeout(t); res(); }); });
  return {
    __async: hold,
    barrier: true,   // J461: lệnh sau (CrossDarkArenaAllRankInfo…) chờ trận chốt rồi mới đọc hạng
    done: () => {
      const r = decide();
      if (r) return r;
      takeOver(job);          // sim vẫn chưa xong sau REPORT_HOLD_MS ⇒ client chốt (luồng cũ)
      return legacy(params);
    },
  };
}

module.exports = { start, find, report, takeOver, flush, settleThen, socketClosed, clientWaitMs, setEnd, simOpts, applyTo, withState, MAX_WAIT_MS, REPORT_HOLD_MS };
