// Runtime metrics for the T5c load test, exposed on GET /__metrics (test builds only, MOCK_TEST=1).
//
// The load test has to answer three questions with numbers, not guesses: how much RAM the mock takes
// over time, how long the persist queue waits behind a slow Postgres, and which command spends its
// time where (snapshot/serialize vs handler). Everything here is a ring buffer of the last KEEP
// samples per command, so the memory the metrics themselves take stays bounded no matter how long the
// mock runs. Outside a test build every recorder is a no-op: the normal build pays one boolean test.
const enabled = process.env.MOCK_TEST === "1";
const KEEP = 512;

function pct(sorted, p) {
  if (!sorted.length) return 0;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[i];
}

// Share one percentile implementation: persist.js reports its queue/write latencies through addSample.
function summarize(values) {
  if (!values.length) return { n: 0, p50: 0, p95: 0, max: 0 };
  const s = values.slice().sort((a, b) => a - b);
  return { n: values.length, p50: +pct(s, 50).toFixed(3), p95: +pct(s, 95).toFixed(3), max: +s[s.length - 1].toFixed(3) };
}

function push(arr, v) {
  arr.push(v);
  if (arr.length > KEEP) arr.shift();
}

// name -> { n, cap: [], han: [], last }
const cmds = new Map();
function command(name, captureMs, handlerMs) {
  if (!enabled) return;
  let b = cmds.get(name);
  if (!b) { b = { n: 0, cap: [], han: [], err: 0 }; cmds.set(name, b); }
  b.n++;
  push(b.cap, captureMs);
  push(b.han, handlerMs);
}

function commandError(name) {
  if (!enabled) return;
  let b = cmds.get(name);
  if (!b) { b = { n: 0, cap: [], han: [], err: 0 }; cmds.set(name, b); }
  b.err++;
}

function commands() {
  const out = [];
  for (const [name, b] of cmds) {
    const cap = summarize(b.cap), han = summarize(b.han);
    out.push({ cmd: name, n: b.n, err: b.err, capture_p50: cap.p50, capture_p95: cap.p95, handler_p50: han.p50, handler_p95: han.p95 });
  }
  return out.sort((a, b) => b.n - a.n);
}

// Lỗi loại "reply nói lỗi nhưng state vẫn đổi": lệnh lỗi không được ghi gì (T5b), nên nếu state
// đổi thì ledger/DB lệch âm thầm. index.js kiểm bằng snapshot chỉ trên đường lỗi (hiếm) và ghi ở đây.
const invariant = new Map();
function changedOnError(name, rows) {
  if (!enabled) return;
  invariant.set(name, (invariant.get(name) || 0) + 1);
  console.log("[INVARIANT] " + name + " trả lỗi nhưng đổi state: " + JSON.stringify(rows).slice(0, 300));
}
function invariants() {
  return Array.from(invariant.entries()).map(([cmd, n]) => ({ cmd, n }));
}

const startedAt = Date.now();
function memory() {
  const m = process.memoryUsage();
  return {
    rss_mb: +(m.rss / 1048576).toFixed(1),
    heap_used_mb: +(m.heapUsed / 1048576).toFixed(1),
    heap_total_mb: +(m.heapTotal / 1048576).toFixed(1),
    external_mb: +(m.external / 1048576).toFixed(1),
  };
}

module.exports = { enabled, command, commandError, commands, memory, summarize, changedOnError, invariants, startedAt };
