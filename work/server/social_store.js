// Social state the mock keeps while it runs: the world chat lines and the player's black list.
// Chat / LsvChatSend / SendLatern used to answer "ok" without storing the message (the chat list
// never grew) and AddBlack / RemoveFromBlack changed nothing at all — the silent-failure class in
// tools/dsh/LESSONS.md. tools/delta_audit.js snapshots chats.length / blacks to prove the change.
const NOW = () => Math.floor(Date.now() / 1000);

const chats = [];
const blacks = []; // { player_id, player_name, player_icon, player_lv }

// Row shape the chat listeners read: ChatWorldView (msg, create_time), MainScene red dot
// (player_id, send_to), ChatShareDescribePopup (type, value).
function chatRow(msg) {
  const p = global.__player || {};
  return {
    id: chats.length + 1, player_id: require("./state").currentPlayerId(), player_name: p.team_name || "Admin", player_icon: p.icon || 10010,
    player_lv: p.team_lv || 50, player_vip: p.vip_lv || 15, vip_lv: p.vip_lv || 15,
    msg: String(msg || ""), content: String(msg || ""), value: String(msg || ""), send_to: 0, type: 0,
    create_time: NOW(), lsv: 0, source_server: 1, fight_record_id: 0,
  };
}

module.exports = { chats, blacks, chatRow };
