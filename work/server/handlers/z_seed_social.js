// World chat (ChatWorldView: LsvChatHistory / LsvChatSend), cross-server gate (Netty.withCrossAccess)
// and lineup saves that the client sends without reading a reply body.
const NOW = () => Math.floor(Date.now() / 1000);
const chats = [];

function chatRow(msg) {
  const p = global.__player || {};
  return {
    player_id: 1, player_name: p.team_name || "Admin", player_icon: p.icon || 10010, player_lv: p.team_lv || 50,
    player_vip: p.vip_lv || 15, vip_lv: p.vip_lv || 15, msg, create_time: NOW(),
    lsv: 0, source_server: 1, fight_record_id: 0,
  };
}

module.exports = {
  LsvChatHistory: () => ({ chats: chats.slice(-30) }),
  LsvChatSend: (params = []) => {
    const msg = String(params[0] || "").trim();
    if (!msg) return { error: { code: 1, msg: "Nội dung gửi không được trống" } };
    chats.push(chatRow(msg));
    return {};
  },
  // Single local server: cross-server modes stay closed with a clear reason (their battles also need replays).
  CrossServerStatus: () => ({
    features: ["arena", "boss", "dark_arena", "guild_war"].map((feature) => ({
      feature, enabled: false, message: "Liên server không có trong bản test local.",
    })),
  }),
  SetArenaLineup: () => ({}),
  SetGroupFightLineupEx: () => ({}),
};
