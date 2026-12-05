// J462 — NHẬT KÝ ĐẤU HẠNG (truy vết khi người chơi báo lỗi): mỗi sự kiện đổi RP / lượt / quà / loạt / Giải =
//   1 dòng journal  "[rank] {"ev":…,"pid":…,…}"  (tra nhanh: tools/dsh/ranked_trace.sh)
//   1 dòng bảng     ranked_log(t, pid, ev, d)    (bền 45 ngày — người chơi hay báo lỗi muộn, journal xoay vòng)
// Ghi gộp lô 3 s (không chặn lệnh người chơi); DB lỗi ⇒ giữ đệm thử lại (trần 5000 dòng), journal vẫn có đủ.
// pid = 0: sự kiện toàn cục (chốt mùa, Giải).
const dbcfg = require("./db/config");

const TABLE = "ranked_log";
const KEEP_DAYS = 45, BUF_MAX = 5000, FLUSH_MS = 3000, PRUNE_MS = 6 * 3600 * 1000;
let buf = [], timer = null, ready = null, lastPrune = 0, chain = Promise.resolve();
const q = (sql, a) => dbcfg.pool.query(sql, a);

function ensure() {
  if (!ready) {
    ready = q("CREATE TABLE IF NOT EXISTS " + TABLE + " (id bigserial PRIMARY KEY, t timestamptz NOT NULL DEFAULT now(), pid bigint NOT NULL, ev text NOT NULL, d jsonb NOT NULL)", [])
      .then(() => q("CREATE INDEX IF NOT EXISTS " + TABLE + "_pid_t ON " + TABLE + " (pid, t)", []))
      .catch((e) => { ready = null; throw e; });
  }
  return ready;
}
function log(ev, pid, d) {
  const id = Number(pid) || 0, body = d || {};
  let s;
  try { s = JSON.stringify(body); } catch (e) { s = "{}"; }
  console.log("[rank] {\"ev\":" + JSON.stringify(String(ev)) + ",\"pid\":" + id + (s.length > 2 ? "," + s.slice(1) : "}"));
  buf.push([id, String(ev), s]);
  if (buf.length > BUF_MAX) buf.splice(0, buf.length - BUF_MAX);
  if (!timer) { timer = setTimeout(flush, FLUSH_MS); if (timer.unref) timer.unref(); }
}
function flush() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (!buf.length) return chain;
  const rows = buf; buf = [];
  chain = chain.then(async () => {
    try {
      await ensure();
      await q("INSERT INTO " + TABLE + " (pid, ev, d) SELECT p, e, d::jsonb FROM unnest($1::bigint[], $2::text[], $3::text[]) AS x(p, e, d)",
        [rows.map((r) => r[0]), rows.map((r) => r[1]), rows.map((r) => r[2])]);
    } catch (e) {
      console.log("[rank] ghi " + TABLE + " lỗi (" + rows.length + " dòng, journal vẫn đủ): " + e.message);
      buf = rows.concat(buf).slice(-BUF_MAX);
      if (!timer) { timer = setTimeout(flush, FLUSH_MS * 10); if (timer.unref) timer.unref(); }
    }
  });
  return chain;
}
// Nhịp phút (ranked.tick): xoá dòng quá KEEP_DAYS, tối đa 6 giờ một lần.
function prune(nowMs) {
  const now = nowMs || Date.now();
  if (now - lastPrune < PRUNE_MS) return chain;
  lastPrune = now;
  chain = chain.then(() => ensure().then(() => q("DELETE FROM " + TABLE + " WHERE t < now() - ($1::int * interval '1 day')", [KEEP_DAYS])))
    .catch((e) => console.log("[rank] dọn " + TABLE + " lỗi: " + e.message));
  return chain;
}

module.exports = { log, flush, prune, TABLE, KEEP_DAYS };
