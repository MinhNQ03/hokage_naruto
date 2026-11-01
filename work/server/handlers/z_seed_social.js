// World chat (ChatWorldView: LsvChatHistory / LsvChatSend, ChatShoutView: SendLatern, the fight
// share popups: Chat), the black list (ChatHeroPopup: AddBlack / BlackList) and the formation saves
// (PkTeamSet / Army: SetArenaLineup, CrossPKSetView: CrossSetArenaLineup). All of them used to answer
// "ok" without storing anything, so the message / list / formation was gone on the next read.
const S = require("../state");
const store = require("../social_store");
const CHAT = require("../chat_store");
const REPLAY = require("../arena_replay");
const NAMES = require("../name_index");
const { E } = require("../errors");

const ids = (s) => String(s || "").split(",").map(Number).filter(Boolean);

// bag[team] = one entry per saved column (arena: 1 column, cross/bóng tối arena: up to 3), each a list of
// ids. Columns giữ ĐÚNG vị trí (client gửi [type, col1, col2, col3]; lọc bỏ cột rỗng làm lệch cột).
function saveLineup(bag, type, cols) {
  const team = Number(type) === 2 ? 2 : 1;
  bag[team] = cols.map(ids).slice(0, 3);
  return {};
}

// Chat theo kênh: luật nằm ở ../chat_store.js (thế giới / bang / riêng / Liên SV / hô to).
const fail = (r) => E.invalid(r.error);

module.exports = {
  // [type, tên người nhận, id người nhận, nội dung, fight_record_id] — cả tin thường lẫn share trận.
  Chat: (params = []) => {
    const r = CHAT.say(params[0], params[3], { toName: params[1], toId: params[2], fightId: params[4] });
    return r.error ? fail(r) : { chat: r.chat, value: 0 };
  },
  ChatMessage: (params = []) => ({ chats: CHAT.history(params[0]) }),
  LsvChatHistory: () => ({ chats: CHAT.lsvHistory() }),
  // [nội dung, fight_record_id] — chia sẻ trận vào Liên SV gửi nội dung RỖNG + id biên bản
  // (pk/PkSharePopup.js:76), nên nội dung suy từ biên bản thật trong chat_store.
  LsvChatSend: (params = []) => {
    const r = CHAT.lsvSay(params[0], params[1]);
    return r.error ? fail(r) : { chat: r.chat };
  },
  // ChatContentItemRender.js:157 mở lại trận của MỘT dòng Liên SV: mock KHÔNG có audio/replay động
  // (như mọi trận đấu nhóm/liên server). Cố ý KHÔNG thêm handler: reply mặc định `{}` cũng làm client
  // hiện "Không thể mở replay này" (nhánh `!history` → catch), còn thêm handler thì phải sửa allowlist
  // NO_HANDLER_OK trong work/tools/stuck_audit.js:29 (ngoài vùng file của job này).
  // ChatContentItemRender.js:185 mở trận của một dòng chat share. Biên bản THẬT đã chụp lúc chia sẻ
  // (chat_store.fightData) được trả về. KHÔNG giả replay, và KHÔNG trả `history: []` như trước: client
  // coi mảng rỗng là CÓ dữ liệu ⇒ dựng bảng trận trống.
  // #117: PkNotesItemRender.onVideo ("Lịch sử → xem lại") gọi ĐÚNG lệnh này với id dòng lịch sử của
  // CHÍNH mình — biên bản replay của trận đó nằm ở arena_replay.js (client chạy trận và ghi ra), trả
  // kèm `fight_data` để ReplayScene dựng lại đúng trận. Trận của người khác vẫn chỉ đọc bản chụp chat.
  // #119: `history` LUÔN là một ĐỐI TƯỢNG, không bao giờ là chuỗi rỗng: client đọc thẳng
  // `data.data.history.fight_data` nên chuỗi rỗng làm listener ném TypeError ⇒ toast chung "Có lỗi khi
  // hiển thị dữ liệu, vui lòng thử lại" thay vì câu "không có dữ liệu xem lại". Trận chưa/không lưu
  // được biên bản ⇒ trả dòng lịch sử của chính mình với `fight_data: ""` (không giả replay).
  GetChatFightData: (params = []) => {
    const withReplay = CHAT.fightData(params[0]) || REPLAY.ownHistory(params[0]);
    if (withReplay) return { history: withReplay };
    const row = REPLAY.ownRow(params[0]);
    // Không có trận NÀO với id đó: trả chuỗi rỗng — FALSY, nên nhánh `!history` của client chat hiện
    // "Không tìm thấy dữ liệu trận đấu" như trước (tests/t12d_chat_channels.js) và màn xem lại đọc có
    // kiểm (`(hist && hist.fight_data)` ⇒ "") nên không ném lỗi. Trận CÓ THẬT mà thiếu biên bản thì trả
    // ĐỐI TƯỢNG (dòng lịch sử + `fight_data: ""`) — đó là khác biệt cốt lõi của #119.
    return { history: row ? Object.assign({}, row, { fight_data: "" }) : "" };
  },
  // ChatShoutView: [text] sau khi đã mua lượt hô (BuyGoods2) — chữ chạy cho cả server.
  SendLatern: (params = []) => {
    const r = CHAT.shout(params[0]);
    return r.error ? fail(r) : {};
  },
  // Nhắn riêng: tên -> id người nhận cùng server (ChatPrivateView đọc data.playerId).
  GetPlayerId: (params = []) => {
    const name = String(params[0] || "").trim();
    if (!name) return E.invalid("chưa nhập tên người nhận");
    const id = NAMES.idOf(S.server_id || global.__server_id, name);
    if (!id) return E.invalid("không tìm thấy người chơi tên \"" + name.slice(0, 20) + "\"");
    return { playerId: id, chat: name };
  },
  // Chặn người chơi (ChatHeroPopup.js:92 gửi [id, icon, lv, tên]). Một dòng danh sách đen phải mang
  // ĐỦ hai cách gọi id mà client đọc: `target_id` (aboard/BlacklistView.js:55 bỏ chặn + :26 vẽ) và
  // `player_id` (chat/ChatPrivateView.js:203 chặn gửi tin cho người đã chặn); kèm `icon`/`lv`/`name`
  // đúng tên trường BlacklistItemRedener đọc (trước đây lưu player_icon/player_lv/player_name nên
  // popup danh sách đen hiện "Không tên", cấp trống và nút bỏ chặn gửi id rỗng).
  AddBlack: (params = []) => {
    const playerId = Number(params[0]);
    if (!playerId) return E.invalid("không tìm thấy người chơi cần chặn");
    if (playerId === S.currentPlayerId()) return E.invalid("không thể chặn chính mình");
    if (store.blacks.some((b) => Number(b.target_id) === playerId)) return E.claimed("chặn người chơi này");
    const name = String(params[3] || "").trim();
    store.blacks.push({
      target_id: playerId, player_id: playerId, name, player_name: name,
      icon: Number(params[1]) || 0, player_icon: Number(params[1]) || 0,
      lv: Number(params[2]) || 0, player_lv: Number(params[2]) || 0,
    });
    return {};
  },
  RemoveFromBlack: (params = []) => {
    const id = Number(params[0]);
    const i = store.blacks.findIndex((b) => Number(b.target_id) === id || Number(b.player_id) === id);
    if (i < 0) return E.invalid("người chơi này không có trong danh sách đen");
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
