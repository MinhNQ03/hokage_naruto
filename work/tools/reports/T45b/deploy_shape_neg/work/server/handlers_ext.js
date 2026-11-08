// Extra mock handlers (merged into handlers in index.js). Each value: (params = []) => data object.
// Shapes follow what the client listeners read (see work/tools/scan_report.json).
const S = require("./state");
const TUNE = require("./tunables");
const { E } = require("./errors");
// T31 #176: MẶC ĐỊNH của tunable `arena.daily_fights` (xem handlers/zz_arena.js).
const ARENA_DAILY_FIGHTS = 5; // PkView.js:604 DAILY_FIGHTS

// A mode whose fight MUST be replayed by the real server. The player gets a Vietnamese reason (T3q5),
// not "mock: <Command> needs a real battle replay", and pkg.error carries a code the client knows.
const unsupported = (mode) => () => E.unsupported(mode);

const emptyHistory = () => ({ history: [] });

module.exports = {
  // Chat: listener reads data.data.chat (send_to 0 = world, shown in the list).
  Chat: (params = []) => ({
    chat: {
      id: Date.now(), send_to: params[0] || 0, content: params[1] || "",
      // Người gửi là CHÍNH người chơi: tên thật (rỗng nếu chưa đặt), VIP thật — không tự nhận "Admin"/VIP 15.
      sender_name: String((S.attr && S.attr.team_name) || ""), sender_id: S.currentPlayerId(),
      time: Math.floor(Date.now() / 1000), vip: Number((S.attr && S.attr.vip_lv) || 0),
    },
    value: 0,
  }),
  // DailyGet: echo the key the caller asked for.
  DailyGet: (params = []) => ({ key: params[0], value: 0 }),
  // Items: UseItem / UseGiftBagCode return the (possibly empty) drop list.
  UseItem: (params = []) => ({ items: [], use_item_id: params[0] }),
  UseGiftBagCode: () => ({ items: [] }),
  BuySoulShopItem: () => ({ extraItems: [] }),
  // Arena: skipReply path shows the result panel directly (no replay needed).
  // Echo the client request id (params[4]) so PkTeamSet matches the reply to its request.
  // ArenaInfo.fightCount is the number of fights ALREADY used (PkView: còn lại = DAILY_FIGHTS -
  // fightCount), so each arena fight adds one and buying extra fights (BuyGoods2 3001) lowers it.
  ArenaFight: (params = []) => {
    // PkFoeItemRender.js:50 chặn nút khi fightCount >= PkView.DAILY_FIGHTS (5): server phải từ chối cùng
    // lý do để một client khác không đánh quá lượt, và để lượt được reset hằng ngày (side_effects).
    if (Number(S.arena.fight_count) >= TUNE.get("arena.daily_fights")) return E.arenaNoFight();
    S.arena.fight_count += 1;
    return { skipReply: 1, isWin: 1, settled: 1, seed: 0, fight_data: "", reward: {}, arena_request_id: params[4] };
  },
  // Group / cross / shadow fights always play a replay -> explicit error, not a fake win.
  // Overridden by handlers/g1.js (same shape there): an empty replay record so the client shows
  // ERROR_REPLAYDATA instead of returning silently on err_code.
  AfterGroupFight: () => ({ useZip: 0, fightData: "" }),
  CsAfterGroupFight: unsupported("đấu bang liên server"),
  // #182 (J118): màn Đấu Trường Giới Hạn (`client/src/modules/pk/ArenaLimitedView.js`) gửi 8 lệnh bằng
  // TÊN CHUỖI (`sendPackage("LimitedArenaX", ...)`, listener `addListener("LimitedArenaX", ...)`) nên
  // mọi scanner SVRCMD không thấy. Trước đây KHÔNG có handler ⇒ mock trả `{}` mà không kèm `error` ⇒
  // listener đọc `data.data.*` và văng "Có lỗi khi hiển thị dữ liệu". Chế độ này chạy theo mùa/khung giờ
  // của máy chủ thật, chưa model ⇒ trả lỗi tiếng Việt rõ (mỗi listener đều kiểm getPkgError trước khi dùng).
  LimitedArenaInfo: unsupported("Đấu Trường Giới Hạn"),
  LimitedArenaLineup: unsupported("Đấu Trường Giới Hạn"),
  LimitedArenaFight: unsupported("Đấu Trường Giới Hạn"),
  LimitedArenaOpponents: unsupported("Đấu Trường Giới Hạn"),
  LimitedArenaHistory: unsupported("Đấu Trường Giới Hạn"),
  LimitedArenaRank: unsupported("Đấu Trường Giới Hạn"),
  LimitedArenaBuyFights: unsupported("Đấu Trường Giới Hạn"),
  LimitedArenaClearCD: unsupported("Đấu Trường Giới Hạn"),
  CrossBossFight: unsupported("Boss liên server"),
  DarkArenaFight: unsupported("Đấu Trường Bóng Tối"),
  // History lists.
  CsGroupFightHistoryInfo: emptyHistory,
  DarkArenaFightHistoryInfo: emptyHistory,
  GroupFightHistoryInfo: emptyHistory,
  GetChatFightData: emptyHistory,
  // Rank points.
  ReceiceDarkArenaRecordPoint: () => ({ point: 0 }),
  // Guild.
  PlayerGroupInfo: () => ({ group: null, playerGroup: null }),
  SearchGroup: () => ({ groups: [], logs: [] }),
};
