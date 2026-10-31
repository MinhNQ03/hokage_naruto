// T7a — cầu nối từ web admin sang tiến trình game (hợp đồng ở work/tools/reports/T7a.md).
//
// Web admin ghi DB của riêng nó (nhân vật offline) hoặc đẩy delta qua `pg_notify('ninja_admin')`
// (nhân vật đang online). Module này LISTEN kênh đó và:
//   * character_delta + nhân vật đang online -> áp delta vào state RAM qua `persist.editOther` (nên
//     DB + ledger source='admin' được ghi trong transaction của T5b), rồi đẩy `PlayerAttr` cho các
//     socket của nhân vật; đánh dấu dòng `admin_pending_changes` là 'applied' (hoặc 'rejected').
//   * character_delta + nhân vật offline     -> không có state để áp; admin đã ghi DB trực tiếp nên
//     không làm gì (hàng đợi còn sót được xử lý lúc Login, xem onLogin).
//   * account_ban -> ngắt các socket của tài khoản đó (người chơi thấy lỗi "Tài khoản đã bị khóa").
// Nó cũng giữ `characters.online_at` (dấu hiệu để admin biết nhân vật đang chơi) và xử lý hàng đợi
// admin_pending khi nhân vật Login.
//
// Không handler nào gọi module này; chỉ index.js (Login/close) và LISTEN của Postgres.
const { pool } = require("./db/config");
const S = require("./state");
const persist = require("./db/persist");

const CHANNEL = "ninja_admin";
// ledger kind (admin gửi) -> field trong state.attr. Tên kind trùng LEDGER_ATTR của T5b.
const ATTR_FIELD = { gold: "gold", stone: "stone", sp: "sp", vip_lv: "vip_lv", team_lv: "team_lv" };

// Nhân vật đang online -> các socket của nhân vật đó (2 tab dùng chung một state, cần đẩy cho cả 2).
const sockets = new Map();
let listener = null;
let started = false;

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

function track(ws) {
  const st = ws && ws._state;
  if (!st || !st.player) return;
  const id = n(st.player.id);
  if (!id) return;
  const set = sockets.get(id) || new Set();
  set.add(ws);
  sockets.set(id, set);
}

function untrack(ws) {
  const st = ws && ws._state;
  if (!st || !st.player) return;
  const id = n(st.player.id);
  const set = sockets.get(id);
  if (!set) return;
  set.delete(ws);
  if (!set.size) sockets.delete(id);
}

// Đẩy nguyên bộ attr (phẳng, giống index.js) cho mọi socket của nhân vật.
function pushAttr(characterId) {
  const st = S.onlineState(characterId);
  const set = sockets.get(n(characterId));
  if (!st || !set) return 0;
  const pkg = JSON.stringify({ func_name: "PlayerAttr", data: st.attr });
  let sent = 0;
  for (const ws of set) {
    try {
      if (ws._ready) { ws.send(pkg); sent += 1; }
    } catch (e) { /* socket vừa đóng */ }
  }
  return sent;
}

async function markPending(ids, status, error) {
  if (!ids || !ids.length) return;
  await pool.query(
    "UPDATE admin_pending_changes SET status = $2, applied_at = CASE WHEN $2 = 'applied' THEN now() ELSE NULL END, error = $3 WHERE id = ANY($1::bigint[])",
    [ids, status, error || null]
  ).catch((e) => console.log("[admin-notify] không cập nhật được hàng đợi: " + e.message));
}

// Áp một danh sách delta vào nhân vật đang online. Trả về { applied, rejected, pendingIds } hoặc null
// khi nhân vật không online.
function applyDeltas(characterId, deltas, meta) {
  const st = S.onlineState(characterId);
  if (!st) return null;
  const ok = [];
  const rejected = [];
  for (const d of deltas) {
    const field = ATTR_FIELD[d.kind];
    if (!field) { rejected.push({ d, why: "loại không hỗ trợ: " + d.kind }); continue; }
    const before = n(st.attr[field]);
    const after = before + n(d.delta);
    const min = field === "team_lv" ? 1 : 0;
    if (after < min) { rejected.push({ d, why: field + " sau khi trừ < " + min }); continue; }
    ok.push({ d, field, before, after });
  }
  if (!ok.length) return { applied: 0, rejected, pendingIds: [] };
  // editOther: đổi state của nhân vật (dù handler đang chạy của người khác), ghi DB + ledger
  // source='admin', admin_id — đúng hợp đồng với admin console.
  persist.editOther(characterId, "admin_adjust", meta.params, (other) => {
    for (const x of ok) other.attr[x.field] = x.after;
    return ok.length;
  }, { source: "admin", adminId: meta.adminId });
  return { applied: ok.length, rejected, pendingIds: ok.map((x) => n(x.d.pending_id)).filter(Boolean) };
}

async function onCharacterDelta(ev) {
  const characterId = n(ev.character_id);
  if (!characterId) return;
  const deltas = (ev.changes || []).map((c) => ({
    kind: c.kind, ref_id: c.ref_id === undefined ? null : c.ref_id,
    delta: n(c.delta), pending_id: c.pending_id,
  }));
  const res = applyDeltas(characterId, deltas, {
    adminId: ev.admin_id,
    params: { reason: ev.reason, audit_id: ev.audit_id, mode: ev.mode, source: "web_admin" },
  });
  if (!res) {
    // Offline: admin đã ghi DB trực tiếp (mode direct) hoặc hàng đợi sẽ được xử lý lúc Login.
    console.log("[admin-notify] nhân vật " + characterId + " không online — bỏ qua delta (xử lý lúc Login)");
    return;
  }
  await persist.idle();
  await markPending(res.pendingIds, "applied");
  if (res.rejected.length) {
    console.log("[admin-notify] " + res.rejected.length + " delta bị từ chối cho nhân vật " + characterId);
  }
  pushAttr(characterId);
  console.log("[admin-notify] áp " + res.applied + " delta của admin cho nhân vật " + characterId +
    " (audit " + ev.audit_id + ")" + (res.rejected.length ? ", " + res.rejected.length + " bị từ chối" : ""));
}

// Khoá tài khoản: gửi Login lỗi 4 rồi đóng mọi socket của tài khoản đó.
function onAccountBan(ev) {
  const account = n(ev.account);
  if (!account) return 0;
  let kicked = 0;
  for (const set of sockets.values()) {
    for (const ws of set) {
      const st = ws._state;
      if (!st || !st.player || n(st.player.user_id) !== account) continue;
      try {
        ws.send(JSON.stringify({ func_name: "Login", error: { code: 4, msg: "Tài khoản đã bị khóa" }, data: {} }));
        setTimeout(() => { try { ws.close(); } catch (e) { /* đã đóng */ } }, 100);
        kicked += 1;
      } catch (e) { /* đã đóng */ }
    }
  }
  if (kicked) console.log("[admin-notify] ngắt " + kicked + " kết nối của tài khoản bị khoá " + account);
  return kicked;
}

function handle(payload) {
  let ev;
  try { ev = JSON.parse(payload); } catch (e) { return Promise.resolve(); }
  if (!ev || !ev.type) return Promise.resolve();
  if (ev.type === "character_delta") return onCharacterDelta(ev).catch((e) => console.log("[admin-notify] lỗi áp delta: " + e.message));
  if (ev.type === "account_ban") { onAccountBan(ev); return Promise.resolve(); }
  return Promise.resolve();
}

// ---------- trạng thái online trong DB (admin đọc cột này để biết có được ghi trực tiếp không) ----------
function onlineAt(characterId, at) {
  return pool.query("UPDATE characters SET online_at = $2::timestamptz WHERE id = $1", [characterId, at || null])
    .catch((e) => console.log("[admin-notify] không cập nhật được online_at: " + e.message));
}

// ---------- hàng đợi admin_pending còn sót (admin ghi lúc tưởng nhân vật online nhưng không phải) ----------
async function applyPending(characterId) {
  const { rows } = await pool.query(
    "SELECT id, kind, delta, reason, audit_id, admin_id FROM admin_pending_changes " +
    "WHERE character_id = $1 AND status = 'pending' ORDER BY id",
    [characterId]
  ).catch(() => ({ rows: [] }));
  if (!rows.length) return 0;
  const st = S.onlineState(characterId);
  if (!st) return 0;
  const deltas = rows.map((r) => ({ kind: r.kind, delta: n(r.delta), pending_id: Number(r.id) }));
  const first = rows[0];
  const res = applyDeltas(characterId, deltas, {
    adminId: n(first.admin_id),
    params: { reason: first.reason, audit_id: n(first.audit_id), mode: "queued-on-login", source: "web_admin" },
  });
  await persist.idle();
  await markPending(res.pendingIds, "applied");
  if (res.rejected.length) {
    console.log("[admin-notify] " + res.rejected.length + " thay đổi chờ bị từ chối khi Login nhân vật " + characterId);
  }
  console.log("[admin-notify] áp " + res.applied + " thay đổi chờ của admin cho nhân vật " + characterId + " lúc Login");
  return res.applied;
}

// Gọi từ index.js sau khi Login đăng ký nhân vật: đánh dấu online + xử lý hàng đợi còn sót.
function onLogin(ws) {
  const st = ws && ws._state;
  if (!st || !st.player) return Promise.resolve();
  const id = n(st.player.id);
  track(ws);
  return onlineAt(id, new Date()).then(() => applyPending(id)).catch((e) => {
    console.log("[admin-notify] lỗi xử lý hàng đợi lúc Login: " + e.message);
  });
}

// Gọi từ index.js khi socket cuối cùng của nhân vật đóng.
function onLastSocketGone(st) {
  const id = n(st && st.player && st.player.id);
  if (id) return onlineAt(id, null);
  return Promise.resolve();
}

// ---------- LISTEN ----------
function listen() {
  started = true;
  pool.connect().then((client) => {
    listener = client;
    client.on("notification", (msg) => { if (msg.channel === CHANNEL) handle(msg.payload); });
    client.on("error", (e) => {
      console.log("[admin-notify] mất kết nối LISTEN: " + e.message);
      listener = null; started = false;
      setTimeout(start, 5000);
    });
    return client.query("LISTEN " + CHANNEL).then(() => {
      console.log("[admin-notify] đang nghe kênh " + CHANNEL + " (thay đổi từ web admin)");
    });
  }).catch((e) => {
    console.log("[admin-notify] không LISTEN được: " + e.message);
    listener = null; started = false;
    setTimeout(start, 5000);
  });
}

function start() {
  if (started) return;
  listen();
}

module.exports = {
  start, track, untrack, onLogin, onLastSocketGone, onAccountBan, onCharacterDelta, applyPending,
  pushAttr, handle, CHANNEL, ATTR_FIELD, sockets,
};
