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
//  3. Mỗi job chỉ áp MỘT lần (job.status 'running' → 'settled'|'failed'|'client'|'refunded'); ArenaFightReport của client gặp
//     job đang chạy thì bị GIỮ (async) tới khi xong, rồi trả kết quả ĐÃ CHỐT bằng kết quả SERVER.
//  4. Job lỗi/quá trần/bị bỏ khỏi hàng ⇒ 'failed': client báo kết quả như luồng cũ (takeOver). Không ai báo trong
//     REFUND_GRACE_MS (client đã thoát vì cờ server_settle) ⇒ HOÀN lượt + CD và lưu (không mất lượt khi không có kết quả).
const S = require('../state');
const persist = require('../db/persist');
const SIM = require('./pool');

const MAX_WAIT_MS = Number(process.env.BATTLE_BG_MAX_WAIT_MS) || 15000;   // chờ trong hàng quá ngưỡng ⇒ bỏ job
const QUEUE_CAP = Number(process.env.BATTLE_BG_QUEUE_MAX) || 8;            // hàng dài hơn ⇒ không nhận job nền mới
const REPORT_HOLD_MS = Number(process.env.BATTLE_REPORT_HOLD_MS) || 12000; // giữ reply ArenaFightReport tối đa
const REFUND_GRACE_MS = Number(process.env.BATTLE_REFUND_GRACE_MS) || 20000;
const KEEP_DONE_MS = 5 * 60 * 1000;                                        // nhớ job đã xong để Report muộn tra được

const TEST = process.env.MOCK_TEST === '1';
const active = new Map();   // `${pid}:${kind}` -> job mới nhất
let endHook = null;         // index.js: sessionEnd(state) (ghi lần cuối + nhả sổ online)
function setEnd(fn) { endHook = fn; }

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
  if (job.doneResolve) job.doneResolve(status);
  const key = job.pid + ':' + job.kind;
  const t = setTimeout(() => { if (active.get(key) === job) active.delete(key); }, KEEP_DONE_MS); t.unref();
}

function fail(job, why) {
  if (job.status !== 'running') return;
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
    refund: o.refund, released: false, t0: Date.now(), timer: null };
  job.done = new Promise((res) => { job.doneResolve = res; });
  active.set(pid + ':' + o.kind, job);
  // CHỈ MOCK_TEST=1: BATTLE_BG_TEST_DELAY_MS trì hoãn bắt đầu job (dựng cửa sổ "job đang dở" xác định cho test).
  const delay = TEST ? Number(process.env.BATTLE_BG_TEST_DELAY_MS) || 0 : 0;
  (delay > 0 ? new Promise((r) => setTimeout(r, delay)) : Promise.resolve()).then(() => o.run(simOpts(o.kind))).then((rs) => {
    if (job.status !== 'running') { release(job); return; }       // client đã chốt thay (takeOver) trong lúc chờ
    let res = null;
    try { res = applyTo(st, 'BattleSettle', () => o.apply(rs)); } catch (e) { console.log('[battle] áp kết quả nền lỗi: ' + (e && e.stack)); }
    if (res) {
      job.result = res;
      finish(job, 'settled');
      const list = Array.isArray(rs) ? rs : [rs];
      const sum = (k) => Math.round(list.reduce((x, r) => x + ((r && r[k]) || 0), 0));
      const last = list[list.length - 1] || {};
      console.log('[battle] nền ' + job.kind + ' sim=' + sum('ms') + 'ms chờ=' + sum('waitMs') + 'ms hàng=' + (last.queueLen === undefined ? '?' : last.queueLen) +
        ' ván=' + list.length + ' tổng=' + (Date.now() - job.t0) + 'ms isWin=' + res.isWin + ' pid=' + pid);
      release(job);
    } else fail(job, 'áp kết quả không được (biên bản sai dạng/biên nhận mất)');
  }, (err) => {
    if (job.status !== 'running') { release(job); return; }
    fail(job, String((err && err.message) || err));
  });
  return job;
}

// Job mới nhất (đang chạy HOẶC mới xong trong KEEP_DONE_MS) của người chơi đánh đúng đối thủ này.
function find(pid, foeId) {
  let best = null;
  for (const kind of ['arena', 'dark', 'cross', 'crossDark']) {
    const j = active.get(pid + ':' + kind);
    if (j && j.foeId === Number(foeId) && (!best || j.t0 > best.t0)) best = j;
  }
  return best;
}

// client chốt thay job (job lỗi/bỏ/quá hạn giữ reply): từ đây kết quả mô phỏng (nếu về muộn) bị bỏ.
function takeOver(job) {
  if (job.status === 'running' || job.status === 'failed') {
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
    if (cw !== null && cw !== job.result.isWin) console.log('[battle] lệch client=' + cw + ' server=' + job.result.isWin + ' ' + job.kind + ' pid=' + job.pid);
    return mk(job);
  };
  if (job.status === 'settled') return settledReply();
  if (job.status === 'client' || job.status === 'refunded') return legacy(params);
  const hold = new Promise((res) => { const t = setTimeout(res, REPORT_HOLD_MS); t.unref(); job.done.then(() => { clearTimeout(t); res(); }); });
  return {
    __async: hold,
    done: () => {
      if (job.status === 'settled') return settledReply();
      takeOver(job);
      return legacy(params);
    },
  };
}

module.exports = { start, find, report, takeOver, setEnd, simOpts, applyTo, withState, MAX_WAIT_MS, REPORT_HOLD_MS };
