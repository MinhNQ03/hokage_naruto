// J411 — kho điểm CHUNG cả server của "Người Tuyết Khổng Lồ" (Lễ Hội Tuyết Trắng v4b, xmas.js).
// Lưu: một dòng server_state (name = "xmas_comm") — CÙNG kho với xmas_race / lb_reward; mỗi worktree/mock có schema riêng
// (PGOPTIONS search_path) nên chạy song song không đụng nhau, KHÔNG dùng file/cổng cố định.
// RAM là nguồn đọc (lệnh đọc đồng bộ); ghi xuống DB xếp hàng sau khi cộng. Nạp lười lần đầu: điểm cộng trước khi nạp xong
// được GỘP (DB + phần cộng cục bộ) rồi mới ghi, không mất điểm.
const S = require("./state");

const NAME = "xmas_comm";
let backend = null;                 // test thay bằng {load(sid), save(sid, data)}; null = DB thật (server_state)
const mem = new Map();              // serverId -> { totals: {stage: n}, loaded, loading, local: {stage: n} }
let tail = Promise.resolve();

const sidOf = () => Number(global.__server_id || S.server_id) || 1;
const dbBackend = () => ({
  async load(sid) {
    const { pool } = require("./db/config");
    const r = await pool.query("SELECT data FROM server_state WHERE server_id = $1 AND name = $2", [sid, NAME]);
    return (r.rows[0] && r.rows[0].data) || {};
  },
  async save(sid, data) {
    const { pool } = require("./db/config");
    await pool.query(
      `INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3, now())
       ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
      [sid, NAME, JSON.stringify(data)]);
  },
});
const be = () => backend || dbBackend();
const rec = (sid) => { if (!mem.has(sid)) mem.set(sid, { totals: {}, names: {}, loaded: false, loading: null, local: {} }); return mem.get(sid); };
const enqueue = (fn) => { tail = tail.then(fn).catch((e) => console.log("[xmas_comm] " + (e && e.message))); };
const persist = (sid, r) => enqueue(() => be().save(sid, { totals: r.totals, names: r.names }));   // names: J439 tên người tưới giúp

function ensureLoaded(sid) {
  const r = rec(sid);
  if (r.loaded || r.loading) return r.loading;
  if (r.failedAt && Date.now() - r.failedAt < 30000) return null;   // DB lỗi: thử lại sau 30 giây, RAM vẫn chạy
  r.loading = Promise.resolve().then(() => be().load(sid)).then((d) => {
    const base = (d && d.totals) || {};
    for (const k of new Set([...Object.keys(base), ...Object.keys(r.local)])) r.totals[k] = (Number(base[k]) || 0) + (Number(r.local[k]) || 0);
    r.names = Object.assign({}, (d && d.names) || {}, r.names);
    r.local = {}; r.loaded = true;
    if (Object.values(r.totals).some((v) => v)) persist(sid, r);
  }).catch((e) => { r.loading = null; r.failedAt = Date.now(); console.log("[xmas_comm] không nạp được: " + (e && e.message)); });
  return r.loading;
}
function total(stage) {
  const sid = sidOf(), r = rec(sid);
  if (!r.loaded) ensureLoaded(sid);
  return (Number(r.totals[stage]) || 0) + (r.loaded ? 0 : (Number(r.local[stage]) || 0));
}
function add(stage, n) {
  n = Math.floor(Number(n)) || 0;
  if (n <= 0) return;
  const sid = sidOf(), r = rec(sid);
  if (!r.loaded) { r.local[stage] = (Number(r.local[stage]) || 0) + n; r.totals[stage] = (Number(r.totals[stage]) || 0); ensureLoaded(sid); return; }
  r.totals[stage] = (Number(r.totals[stage]) || 0) + n;
  persist(sid, r);
}
// J439: khoá theo tiền tố (lịch sử "ai tưới giúp mình": hb:<nhận>:<ngày>:<người tưới>) + xoá khoá cũ.
function keys(prefix) {
  const sid = sidOf(), r = rec(sid);
  if (!r.loaded) ensureLoaded(sid);
  const out = new Set();
  for (const k of Object.keys(r.totals)) if (k.indexOf(prefix) === 0 && Number(r.totals[k])) out.add(k);
  if (!r.loaded) for (const k of Object.keys(r.local)) if (k.indexOf(prefix) === 0 && Number(r.local[k])) out.add(k);
  return [...out];
}
// J439: tên hiển thị theo pid (người tưới giúp có thể rời bang/offline khi người nhận mở lịch sử).
function setName(pid, name) {
  const sid = sidOf(), r = rec(sid), k = String(pid);
  if (!name || r.names[k] === name) return;
  r.names[k] = String(name).slice(0, 40);
  if (!r.loaded) { ensureLoaded(sid); return; }
  persist(sid, r);
}
const nameOf = (pid) => rec(sidOf()).names[String(pid)] || "";
function drop(pred) {
  const sid = sidOf(), r = rec(sid);
  let n = 0;
  for (const k of Object.keys(r.totals)) if (pred(k)) { delete r.totals[k]; n++; }
  for (const k of Object.keys(r.local)) if (pred(k)) { delete r.local[k]; n++; }
  if (n && r.loaded) persist(sid, r);
  return n;
}
// total() trước khi nạp = totals (chưa có DB) + local; sau khi nạp local đã gộp vào totals.
// Test: thay kho (null = DB thật) và xoá RAM.
function _reset(b) { backend = b || null; mem.clear(); }
const idle = () => tail;
module.exports = { total, add, keys, drop, setName, nameOf, ensureLoaded, idle, _reset };
