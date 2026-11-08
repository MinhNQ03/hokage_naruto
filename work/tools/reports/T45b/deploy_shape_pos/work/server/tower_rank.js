"use strict";
// Bảng hạng Tháp vô hạn / Tháp mở rộng (NoEndTowerRank) gồm CẢ người chơi đã thoát: handler đồng bộ
// không query DB được, nên nạp `misc.noEnd` của mọi nhân vật trong server MỘT lần lúc Login (như
// name_index / guild_store), rồi cập nhật trong RAM từ state của người đang online mỗi lần xem bảng.
const { pool } = require("./db/config");

const byServer = new Map(); // server_id -> Map(character_id -> {player_id, player_name, player_lv, icon, noEnd})
const loading = new Map();

function ensureLoaded(serverId) {
  const sid = Number(serverId);
  if (byServer.has(sid)) return Promise.resolve(byServer.get(sid));
  if (loading.has(sid)) return loading.get(sid);
  const p = pool
    .query(
      "SELECT id, name, level, data #>> '{attr,icon}' AS icon, data #> '{misc,noEnd}' AS ne " +
        "FROM characters WHERE server_id = $1 AND name <> '' AND data #> '{misc,noEnd}' IS NOT NULL",
      [sid]
    )
    .then(({ rows }) => {
      const m = new Map();
      for (const r of rows) {
        m.set(Number(r.id), {
          player_id: Number(r.id),
          player_name: String(r.name || ""),
          player_lv: Number(r.level) || 1,
          icon: Number(r.icon) || 0,
          noEnd: r.ne && typeof r.ne === "object" ? r.ne : {},
        });
      }
      byServer.set(sid, m);
      loading.delete(sid);
      return m;
    })
    .catch((e) => {
      loading.delete(sid);
      console.log("[tower_rank] không nạp được bảng hạng tháp: " + e.message);
      return null;
    });
  loading.set(sid, p);
  return p;
}

// Ghi đè bản ghi của một nhân vật bằng state đang sống (tên/cấp/avatar/tầng mới nhất).
function fromState(st) {
  return {
    player_id: Number(st.player.id) || 0,
    player_name: String((st.attr && st.attr.team_name) || ""),
    player_lv: Number(st.attr && st.attr.team_lv) || 1,
    icon: Number(st.attr && st.attr.icon) || 0,
    noEnd: (st.misc && st.misc.noEnd) || {},
  };
}

// Danh sách hàng cho độ khó `d`: người đã thoát (từ DB, chỉ ai đã leo ít nhất 1 tầng) + người online
// (luôn có mặt, dữ liệu sống). `self` luôn có trong bảng.
function rows(serverId, d, onlineStates, self) {
  const sid = Number(serverId) || 0;
  const stored = byServer.get(sid);
  const merged = new Map();
  if (stored) {
    for (const rec of stored.values()) {
      const s = rec.noEnd[d];
      if (s && ((Number(s.layer) || 0) > 0 || (Number(s.max_layer) || 0) > 0)) merged.set(rec.player_id, rec);
    }
  }
  for (const st of onlineStates) {
    if (!st || !st.player) continue;
    if (st !== self && (Number(st.server_id) || 0) !== sid) continue;
    const rec = fromState(st);
    if (stored && rec.player_name) stored.set(rec.player_id, rec);
    merged.set(rec.player_id, rec);
  }
  const out = [];
  for (const rec of merged.values()) {
    const s = rec.noEnd[d] || {};
    out.push({
      player_id: rec.player_id,
      player_name: rec.player_name,
      player_lv: rec.player_lv,
      icon: rec.icon,
      group_name: "",
      layer: Number(s.layer) || 0,
      max_layer: Number(s.max_layer) || 0,
    });
  }
  out.sort((a, b) => (b.layer - a.layer) || (b.max_layer - a.max_layer) || (a.player_id - b.player_id));
  return out;
}

// Lúc người chơi THOÁT: ghi tầng mới nhất vào bảng RAM, vì có thể lúc họ online không ai mở bảng hạng.
function note(st) {
  if (!st || !st.player || !st.misc || !st.misc.noEnd) return;
  const stored = byServer.get(Number(st.server_id) || 0);
  const rec = fromState(st);
  if (stored && rec.player_id && rec.player_name) stored.set(rec.player_id, rec);
}

function reset() {
  byServer.clear();
  loading.clear();
}

module.exports = { ensureLoaded, rows, note, reset };
