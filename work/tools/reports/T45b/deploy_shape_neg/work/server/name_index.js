// Danh bạ tên hiển thị theo server (luật đổi tên: tên duy nhất trên mỗi server, review T4a điểm 1).
//
// Handler đổi tên chạy ĐỒNG BỘ (index.js xử lý lệnh không await) nên không tự truy vấn Postgres được:
// danh bạ được nạp MỘT LẦN cho mỗi server ở lần đăng nhập đầu tiên (db/characters.js gọi
// ensureLoaded), sau đó chỉ cập nhật bằng reserveName/releaseName. Không quét lại mỗi lần đăng nhập
// (bản cũ làm vậy: O(số nhân vật) mỗi login, chậm dần khi server lớn).
//
// Đây là danh bạ (tên -> id nhân vật), không phải state người chơi: hai người chơi vẫn không dùng chung
// dữ liệu nào. Chống đua giữa hai tiến trình/nhiều lệnh bằng unique index một phần ở DB
// (migrations/005_character_name_unique.sql): trùng tên thì lượt ghi DB thất bại và bị ghi vào
// error_log, còn trong CÙNG tiến trình thì reserveName dưới đây là chốt chặn.
const { pool } = require("./db/config");

const byServer = new Map(); // server_id -> Map(tên thường hoá -> id nhân vật)
const loading = new Map(); // server_id -> Promise (chống nạp trùng khi nhiều socket login cùng lúc)

const key = (name) => String(name || "").trim().toLowerCase();

function loaded(serverId) {
  return byServer.has(Number(serverId));
}

function ensureLoaded(serverId) {
  const sid = Number(serverId);
  if (byServer.has(sid)) return Promise.resolve(byServer.get(sid));
  if (loading.has(sid)) return loading.get(sid);
  const p = pool
    .query("SELECT id, name FROM characters WHERE server_id = $1 AND name <> ''", [sid])
    .then(({ rows }) => {
      const m = new Map();
      for (const r of rows) m.set(key(r.name), Number(r.id));
      byServer.set(sid, m);
      loading.delete(sid);
      return m;
    })
    .catch((e) => {
      loading.delete(sid);
      console.log("[name_index] không nạp được danh bạ tên: " + e.message);
      return null;
    });
  loading.set(sid, p);
  return p;
}

function nameTaken(serverId, name, exceptId) {
  const m = byServer.get(Number(serverId));
  if (!m) return false; // chưa nạp (chưa đăng nhập lần nào) — DB index vẫn là chốt chặn cuối
  const owner = m.get(key(name));
  return owner !== undefined && owner !== Number(exceptId || 0);
}

// id nhân vật mang tên này ở server (0 = không có / danh bạ chưa nạp). Nhắn riêng tra tên qua đây.
function idOf(serverId, name) {
  const m = byServer.get(Number(serverId));
  return (m && m.get(key(name))) || 0;
}

function reserveName(serverId, name, id) {
  const sid = Number(serverId);
  const m = byServer.get(sid) || new Map();
  byServer.set(sid, m);
  m.set(key(name), Number(id));
}

function releaseName(serverId, name) {
  const m = byServer.get(Number(serverId));
  if (m) m.delete(key(name));
}

// Các server đã nạp danh bạ tên (chat_store dùng để tìm server của người nhận tin riêng khi họ offline).
function servers() { return Array.from(byServer.keys()); }

// Dùng cho test/tool: xoá cache để lần ensureLoaded sau đọc lại DB.
function reset() {
  byServer.clear();
  loading.clear();
}

module.exports = { ensureLoaded, loaded, servers, nameTaken, idOf, reserveName, releaseName, reset };
