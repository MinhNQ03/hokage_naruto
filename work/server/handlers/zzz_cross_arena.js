// Liên server (J100): Đấu trường 1v1 (client modules/crossPK) + 7v7 (modules/crossShadow).
// Nạp CUỐI CÙNG (zzz_) để ghi đè toàn bộ handler giả cũ (handlers/g1.js, g2.js, z_seed_rest.js,
// zzz_record_fixes.js, zzz_charges.js, zzz_unmodeled.js, handlers_ext.js). Luật + kho nằm ở
// server/cross_arena.js (bảng hạng CHUNG mọi server trong server_state, khoá server_id = 0).
const CROSS = require("../cross_arena");
const S = require("../state");
const BG = require("../battle/bg_settle");
const settle = (kind, why, fn) => BG.settleThen(S.currentPlayerId(), kind, why, fn); // T66: người đánh mở màn/lịch sử ⇒ chốt trận nền trước

// Một chỗ đọc state của lệnh (index.js đặt state theo kết nối trước mỗi handler).
const st = () => S.getState();

module.exports = {
  // Cổng vào 2 màn (J116): trước đây z_seed_social.js:105-112 trả enabled:false cho MỌI feature nên
  // Netty.js:390-404 luôn chặn ở "Liên server không có trong bản test local". Nay trả true khi đủ điều
  // kiện mở (cấp + 15 ninja của 7v7, xem CROSS.status); boss/guild_war vẫn đóng kèm lý do riêng.
  CrossServerStatus: () => CROSS.status(st()),

  // ---- 1v1 (modules/crossPK) — trường reply đọc từ CrossPkView.js:57-200, CrossPKChallengeView.js:54-95,
  // CrossPkRankView.js:194-206, CrossPKMainView.js:63-130, CrossPKChallengeItemRender.js:53-84.
  CrossArenaInfo: () => settle("cross", "mở màn", () => CROSS.info(st(), "1v1")),
  CrossArenaRank: (params = []) => CROSS.ranks(st(), "1v1", (params || [])[0]),
  CrossArenaAllRankInfo: () => CROSS.allRankInfo(st(), "1v1"),
  CrossMatchArenaFighters: () => CROSS.matchFighters(st(), "1v1"),
  CrossPlayerArenaInfo: (params = []) => CROSS.playerInfo(st(), "1v1", params),
  CrossSetArenaLineup: (params = []) => CROSS.setLineup(st(), "1v1", params),
  CrossArenaFightHistory: () => settle("cross", "lịch sử", () => CROSS.history(st(), "1v1")),
  CrossArenaFightHistoryInfo: (params = []) => settle("cross", "lịch sử", () => CROSS.historyInfo(st(), "1v1", params)),
  CrossClearArenaFightCD: () => CROSS.clearCd(st(), "1v1"),
  // Trận: cơ chế Đấu trường/Lôi Đài (#117/J64) — server cấp seed + đội thủ (`local_fight`), hạng/lịch
  // sử áp ở ArenaFightReport (handlers/zzz_dark_arena.js chuyển tiếp sang đây). KHÔNG giả replay.
  CrossArenaFight: (params = []) => CROSS.fight(st(), "1v1", params),

  // ---- 7v7 (modules/crossShadow) — CrossShadowView.js:57-130/551-604/613-627/680-693,
  // CrossChallengeView.js:54, CrossShadowEmbattleView.js:395-450, CrossShadowRankView.js:194-206.
  CrossDarkArenaInfo: () => settle("crossDark", "mở màn", () => CROSS.info(st(), "7v7")),
  CrossDarkArenaRank: (params = []) => CROSS.ranks(st(), "7v7", (params || [])[0]),
  CrossDarkArenaAllRankInfo: () => CROSS.allRankInfo(st(), "7v7"),
  CrossMatcDarkhFighters: () => CROSS.matchFighters(st(), "7v7"),
  CrossPlayerDarkArenaInfo: (params = []) => CROSS.playerInfo(st(), "7v7", params),
  CrossSetDarkArenaLineup: (params = []) => CROSS.setLineup(st(), "7v7", params),
  CrossDarkArenaFightHistory: () => settle("crossDark", "lịch sử", () => CROSS.history(st(), "7v7")),
  CrossDarkArenaFightHistoryInfo: (params = []) => settle("crossDark", "lịch sử", () => CROSS.historyInfo(st(), "7v7", params)),
  CrossClearDarkArenaFightCD: () => CROSS.clearCd(st(), "7v7"),
  CrossDarkArenaFight: (params = []) => CROSS.fight(st(), "7v7", params),
  // J304: bấm "Nhận" = nhận Duel Coin đã tích luỹ THEO GIỜ (CS_ShadowExplain_rule điều 8-10:
  // top 200, mỗi giờ trong khung, tốc độ theo hạng, trần cs_max_point) — luật nằm ở cross_arena.claimPoint.
  CrossReceiceDarkArenaRecordPoint: () => settle("crossDark", "nhận điểm", () => CROSS.claimPoint(st())),

  // ---- 3v3 (J274, modules/cross3v3 — bản Play 1.0.3.74): 3 đội x 5 ninja ĐÃ THỨC TỈNH, 5 lượt/ngày,
  // 10 phút chờ, thư hạng 22:00, đóng 00:00-08:00. Tên lệnh đúng như bytecode Play
  // (work/tools/reports/T274/strings_*.txt: Cross3v3Arena*, CrossSet3v3ArenaLineup,
  // CrossMatch3v3ArenaFighters, CrossClear3v3ArenaFightCD, CrossPlayer3v3ArenaInfo).
  Cross3v3ArenaInfo: () => settle("cross3v3", "mở màn", () => CROSS.info(st(), "3v3")),
  Cross3v3ArenaRank: (params = []) => CROSS.ranks(st(), "3v3", (params || [])[0]),
  Cross3v3ArenaAllRankInfo: () => CROSS.allRankInfo(st(), "3v3"),
  CrossMatch3v3ArenaFighters: () => CROSS.matchFighters(st(), "3v3"),
  CrossPlayer3v3ArenaInfo: (params = []) => CROSS.playerInfo(st(), "3v3", params),
  CrossSet3v3ArenaLineup: (params = []) => CROSS.setLineup(st(), "3v3", params),
  Cross3v3ArenaFightHistory: () => settle("cross3v3", "lịch sử", () => CROSS.history(st(), "3v3")),
  Cross3v3ArenaFightHistoryInfo: (params = []) => settle("cross3v3", "lịch sử", () => CROSS.historyInfo(st(), "3v3", params)),
  CrossClear3v3ArenaFightCD: () => CROSS.clearCd(st(), "3v3"),
  Cross3v3ArenaFight: (params = []) => CROSS.fight(st(), "3v3", params),
};
