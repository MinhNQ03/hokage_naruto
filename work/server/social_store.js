// Social state the mock keeps while it runs: the world chat lines (shared per server) and the player's
// black list (per character). Chat / LsvChatSend / SendLatern used to answer "ok" without storing the
// message (the chat list never grew) and AddBlack / RemoveFromBlack changed nothing at all — the
// silent-failure class in tools/dsh/LESSONS.md. tools/delta_audit.js snapshots chats.length / blacks.
const S = require("./state");
const forServer = require("./server_store").forServer;
const NOW = () => Math.floor(Date.now() / 1000);

const chats = () => {
  const s = forServer(global.__server_id);
  if (!s.chats) s.chats = [];
  return s.chats;
};
const blacks = () => S.miscGet("blacks", () => []);

// Row shape the chat listeners read: ChatWorldView (msg, create_time), MainScene red dot
// (player_id, send_to), ChatShareDescribePopup (type, value).
function chatRow(msg) {
  const p = global.__player || {};
  return {
    // Tên/cấp/VIP của CHÍNH người gửi: tài khoản chưa đặt tên thì để RỖNG, không tự nhận "Admin"/VIP 15
    // (T4c — cùng lỗi với DugTreasure/arena row).
    id: chats().length + 1, player_id: S.currentPlayerId(), player_name: String(p.team_name || ""), player_icon: p.icon || 10010,
    player_lv: p.team_lv || 1, player_vip: p.vip_lv || 0, vip_lv: p.vip_lv || 0,
    msg: String(msg || ""), content: String(msg || ""), value: String(msg || ""), send_to: 0, type: 0,
    create_time: NOW(), lsv: 0, source_server: S.server_id || 1, fight_record_id: 0,
  };
}

module.exports = { chatRow, get chats() { return chats(); }, get blacks() { return blacks(); } };
