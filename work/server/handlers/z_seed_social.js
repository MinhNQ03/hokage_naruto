// World chat (ChatWorldView: LsvChatHistory / LsvChatSend, ChatShoutView: SendLatern, the fight
// share popups: Chat), the black list (ChatHeroPopup: AddBlack / BlackList) and the formation saves
// (PkTeamSet / Army: SetArenaLineup, CrossPKSetView: CrossSetArenaLineup). All of them used to answer
// "ok" without storing anything, so the message / list / formation was gone on the next read.
const S = require("../state");
const store = require("../social_store");

const ids = (s) => String(s || "").split(",").map(Number).filter(Boolean);

// bag[team] = one entry per saved column (arena: 1 column, cross/bóng tối arena: up to 3), each a list of
// ids. Columns giữ ĐÚNG vị trí (client gửi [type, col1, col2, col3]; lọc bỏ cột rỗng làm lệch cột).
function saveLineup(bag, type, cols) {
  const team = Number(type) === 2 ? 2 : 1;
  bag[team] = cols.map(ids).slice(0, 3);
  return {};
}

// ChatWorldView sends [text]; an empty line is refused instead of echoing an empty bubble.
function pushChat(params) {
  const msg = String(params[0] || "").trim();
  if (!msg) return { error: { code: 1, msg: "Nội dung gửi không được trống" } };
  store.chats.push(store.chatRow(msg));
  return null;
}

module.exports = {
  LsvChatHistory: () => ({ chats: store.chats.slice(-30) }),
  LsvChatSend: (params = []) => {
    const err = pushChat(params);
    if (err) return err;
    return { chat: store.chats[store.chats.length - 1] };
  },
  // Share a fight into world/society chat: [type, "", send_to, json]. The row is stored so the next
  // LsvChatHistory shows it; the reply keeps the fields the popup listener reads.
  Chat: (params = []) => {
    const row = store.chatRow(String(params[3] || params[1] || ""));
    if (!row.msg.trim()) return { error: { code: 1, msg: "Nội dung gửi không được trống" } };
    row.type = Number(params[0]) || 0;
    row.send_to = Number(params[2]) || 0;
    store.chats.push(row);
    return { chat: row, value: 0 };
  },
  // ChatShoutView: [text] — a world shout is a chat line with no target.
  SendLatern: (params = []) => {
    const err = pushChat(params);
    if (err) return err;
    store.chats[store.chats.length - 1].type = 2;
    return {};
  },
  AddBlack: (params = []) => {
    const playerId = Number(params[0]);
    if (!playerId) return { error: { code: 1, msg: "Không tìm thấy người chơi" } };
    if (store.blacks.some((b) => b.player_id === playerId)) return { error: { code: 1, msg: "Người chơi đã có trong danh sách đen" } };
    store.blacks.push({
      player_id: playerId, player_name: String(params[3] || ""),
      player_icon: Number(params[1]) || 0, player_lv: Number(params[2]) || 0,
    });
    return {};
  },
  RemoveFromBlack: (params = []) => {
    const i = store.blacks.findIndex((b) => b.player_id === Number(params[0]));
    if (i < 0) return { error: { code: 1, msg: "Người chơi không có trong danh sách đen" } };
    store.blacks.splice(i, 1);
    return {};
  },
  BlackList: () => ({ blacks: store.blacks.slice() }),
  SetArenaLineup: (params = []) => saveLineup(S.arena.lineups, params[0], params.slice(1)),
  SetDarkArenaLineup: (params = []) => saveLineup(S.arena.dark_lineups, params[0], params.slice(1)),
  CrossSetArenaLineup: (params = []) => saveLineup(S.arena.cross_lineups, params[0], params.slice(1)),
  CrossSetDarkArenaLineup: (params = []) => saveLineup(S.arena.cross_dark_lineups, params[0], params.slice(1)),
  // Single local server: cross-server modes stay closed with a clear reason (their battles also need replays).
  CrossServerStatus: () => ({
    features: ["arena", "boss", "dark_arena", "guild_war"].map((feature) => ({
      feature, enabled: false, message: "Liên server không có trong bản test local.",
    })),
  }),
};
