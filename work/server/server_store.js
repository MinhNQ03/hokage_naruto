// Per-server shared state (world chat, guild, raid rooms). The single mock process hosts all three
// servers, so each server's store is keyed by server_id (from global.__server_id, set by index.js
// before each handler). Players on the same server share this; S1 and S2 never do.
const stores = new Map();

function forServer(serverId) {
  const id = Number(serverId) || 1;
  if (!stores.has(id)) stores.set(id, {});
  return stores.get(id);
}

module.exports = { forServer };
