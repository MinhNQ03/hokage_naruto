// Announcements (T7b): the web admin writes rows in Postgres (`announcements`) and the game shows them
// in two places the client already reads:
//   * kind = 'marquee' -> chữ chạy trong làng: `LanternInfo` (danh sách lúc vào làng) và push `Lantern`
//     khi GM vừa tạo thông báo (MainScene.initLantern).
//   * kind = 'notice'  -> bảng thông báo ở màn đăng nhập: HTTP `get_notifications`
//     (modules/login/ServerListView.js:initNotice) — đây là chỗ người chơi thấy thông báo bảo trì.
// server_id NULL = mọi server. Bảng chỉ được ADMIN ghi; game đọc (snapshot RAM, làm mới khi có
// NOTIFY 'announcement' và định kỳ), nên không có chuyện hai bên cùng ghi.
// #142: đồng hồ server là giờ VN (VPS chạy UTC) — pin TZ trước mọi phép đọc giờ.
require("./vn_time");
const { pool } = require("./db/config");

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const epoch = (v) => (v ? Math.floor(new Date(v).getTime() / 1000) : 0);
const ms = (v) => (v ? new Date(v).getTime() : 0);
let cache = [];
let loaded = false;

function row(r) {
  return {
    id: n(r.id),
    server_id: r.server_id === null || r.server_id === undefined ? null : n(r.server_id),
    title: String(r.title || ""),
    text: String(r.text || ""),
    kind: r.kind === "notice" ? "notice" : "marquee",
    interval_sec: Math.max(1, n(r.interval_sec) || 30),
    starts_at: ms(r.starts_at),
    ends_at: ms(r.ends_at),
    created_at: r.created_at,
  };
}

async function reload() {
  const { rows } = await pool.query(
    `SELECT id, server_id, title, text, kind, interval_sec, starts_at, ends_at, created_at
       FROM announcements
      WHERE enabled AND (ends_at IS NULL OR ends_at > now())
      ORDER BY id`
  );
  cache = rows.map(row);
  loaded = true;
  return cache.length;
}

function ready() { return loaded; }
function all() { return cache; }

// Còn hiệu lực ở thời điểm `at` và áp cho server này (server_id NULL = mọi server).
function live(serverId, at) {
  const t = at || Date.now();
  const sid = n(serverId);
  return cache.filter((a) => {
    if (a.starts_at && t < a.starts_at) return false;
    if (a.ends_at && t > a.ends_at) return false;
    return !a.server_id || !sid || a.server_id === sid;
  });
}

// Dạng `LanternInfo` đọc: {lanterns:[{id, from, to, interval, msg}]} với from/to là GIÂY.
function lanterns(serverId, at) {
  const admin = live(serverId, at).filter((a) => a.kind === "marquee").map((a) => ({
    id: a.id,
    from: epoch(a.starts_at || a.created_at) || 0,
    to: epoch(a.ends_at) || epoch(Date.now() + 3650 * 86400 * 1000),
    interval: a.interval_sec,
    msg: a.text,
  }));
  // T177: chữ chạy Giờ Vàng đang diễn ra (require trễ: golden_hour → state, tránh vòng nạp module).
  return require("./golden_hour").lanterns().concat(admin);
}

// Dạng HTTP `get_notifications` đọc: {common:[{title, create_time, content}], special:[...]}.
function notifications(serverId, at, serverNames) {
  const fmt = (v) => {
    const d = new Date(v);
    const p = (x) => String(x).padStart(2, "0");
    return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear() + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  };
  const names = serverNames || {};
  // T178: thông báo MỚI NHẤT lên đầu (cache nạp ORDER BY id ⇒ trước đây thông báo mới nằm dưới cùng).
  return live(serverId, at).filter((a) => a.kind === "notice").sort((x, y) => y.id - x.id).map((a) => ({
    title: (a.server_id && names[a.server_id] ? "[" + names[a.server_id] + "] " : "") + (a.title || "Thông báo"),
    create_time: fmt(a.created_at || Date.now()),
    content: a.text,
  }));
}

module.exports = { reload, ready, all, live, lanterns, notifications };
