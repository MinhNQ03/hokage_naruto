// Per-server shared state (world chat, guild, raid rooms). The single mock process hosts all three
// servers, so each server's store is keyed by server_id (from global.__server_id, set by index.js
// before each handler). Players on the same server share this; S1 and S2 never do.
const stores = new Map();

function forServer(serverId) {
  const id = Number(serverId) || 1;
  if (!stores.has(id)) stores.set(id, {});
  return stores.get(id);
}

// J146: "Reset như mới mở" xoá dữ liệu của MỘT server trong DB (admin/api/servers.js reset) rồi gọi
// hàm này để bỏ kho RAM của server đó (bang hội, kênh chat, xếp hạng đấu trường, biên bản trận…). Kho
// được dựng lại rỗng ở lần dùng sau nên KHÔNG cần khởi động lại tiến trình game. Kho của server khác và
// kho dùng chung server_id = 0 (Liên server) giữ nguyên.
function forget(serverId) {
  return stores.delete(Number(serverId) || 1);
}

module.exports = { forServer, forget };
