// Màn Lôi Đài Kage (bóng tối) — toàn bộ lệnh của `modules/Shadow/*` (bug #137) + trận 3 ván (J64 #139).
//
// Đặt tên file `zzz_` để nạp SAU `g1..g4`, `z_seed_rest` (DarkArenaInfo cũ) và `zzz_record_fixes`
// (MatcDarkhFighters/PlayerDarkArenaInfo cũ — seed bịa 3 đối thủ cùng avatar Minato). Luật + dữ liệu ở
// `server/dark_arena.js`; file này chỉ là bảng lệnh.
//
// TRẬN 3 VÁN (J64): làm ĐÚNG cách Đấu trường thường (#117) — client Lôi Đài CŨNG chạy trận thật như PvE
// (FightScene), server chỉ cấp đội thủ + seed (`local_fight`) rồi chờ kết quả THẬT qua ArenaFightReport.
// Vì vậy lệnh `ArenaFightReport` được ĐỊNH NGHĨA LẠI ở đây: foe id 800001..810000 là Lôi Đài, còn lại
// chuyển nguyên sang `handlers/zz_arena.js` (Đấu trường thường) — zzz_* nạp sau nên ghi đè, không được
// làm mất đường của #117/#119.
const DA = require("../dark_arena");
const ARENA = require("./zz_arena");
const { E } = require("../errors");
const S = require("../state");
const BG = require("../battle/bg_settle");
const settle = (kind, why, fn) => BG.settleThen(S.currentPlayerId(), kind, why, fn); // T66

module.exports = {
  // Trạng thái màn: hạng + 3 đội thủ/đội công của MÌNH, lượt, CD, tốc độ tích luỹ Xu Kage, điểm đã tích.
  DarkArenaInfo: () => settle("dark", "mở màn", () => DA.info()),

  // 3 đối thủ để khiêu chiến (client lặp khoá 1..3 để vẽ — ChallengeView.js:25-45).
  MatcDarkhFighters: () => DA.match(),

  // Đội hình 3 đội của MỘT đối thủ; cũng chính là dòng client gửi lại `player_id` khi vào trận.
  PlayerDarkArenaInfo: (params = []) => DA.foe((params || [])[0]),

  // Bảng xếp hạng Lôi Đài (ShadowRankView + ShadowRankItemRender).
  DarkArenaRank: () => DA.rankList(),

  // Lịch sử trận: mỗi trận Lôi Đài MỘT dòng, 3 cột is_atk_win_1..3 (ShadowNotesItemRender.js:19-40).
  DarkArenaFightHistory: () => settle("dark", "lịch sử", () => ({ history: DA.history() })),
  // Nút camera của một ván: `history.fight_data` = biên bản ván đó (arena_replay.roundData).
  DarkArenaFightHistoryInfo: (params = []) => settle("dark", "lịch sử", () => DA.historyInfo(params)),

  // Nhận Xu Kage đã tích luỹ (nút "Nhận").
  ReceiceDarkArenaRecordPoint: () => DA.claim(),

  // Trận 3 ván: kiểm đủ điều kiện (cấp 52, ≥15 ninja, 3 đội công + đội thủ, 0h–8h, lượt, CD, đối thủ
  // thật) rồi TIÊU 1 lượt + đặt CD, giao 3 ván cho client chạy (`local_fight` + 3 seed + 3 đội thủ).
  // Hạng/lịch sử chỉ áp khi client báo ở ArenaFightReport — server KHÔNG đoán kết quả.
  DarkArenaFight: (params = []) => DA.fight(params),

  // Kết quả THẬT. Lôi Đài (foe id 800001..810000) do dark_arena.report áp; đấu trường thường giữ nguyên.
  // T66: client THOÁT giữa trận server-settle ⇒ chốt NGAY (cả 2 bên thấy lịch sử), trả kết quả đã chốt; không có job ⇒ {}.
  ArenaFightQuit: (params = []) => {
    const pid = S.currentPlayerId();
    const j = BG.find(pid, Number((params || [])[0]));
    if (!j) return {};
    return BG.settleThen(pid, j.kind, "client thoát", () => (j.status === "settled" && j.result ? { isWin: j.result.isWin, note_id: j.result.note_id } : {}));
  },
  ArenaFightReport: (params = []) => {
    const foeId = Number(((params || [])[0]));
    // T45d: có job NỀN của trận này (đang chạy / mới xong) ⇒ chốt theo kết quả SERVER (giữ reply tới khi job xong);
    // job lỗi/bỏ/quá hạn ⇒ về đúng đường chốt-theo-client cũ của loại trận đó. Không chốt hai lần.
    const BG = require("../battle/bg_settle");
    const job = BG.find(S.currentPlayerId(), foeId);
    if (job) {
      const CROSS0 = require("../cross_arena");
      const legacy = (pp) => (job.kind === "arena" ? ARENA.ArenaFightReport(pp) : job.kind === "dark" ? DA.report(pp)
        : CROSS0.report(S.getState(), job.kind === "cross" ? "1v1" : job.kind === "crossDark" ? "7v7" : "3v3", pp));
      return BG.report(job, params, legacy, (pp) => (Number((pp || [])[1]) === 1 ? 1 : 0),
        (j) => ({ isWin: j.result.isWin, reward: {}, note_id: j.result.note_id, replay: 1 }));
    }
    // J100: biên nhận Liên server (1v1/7v7) đang mở cho đúng đối thủ này ⇒ áp hạng/lịch sử Liên server.
    const CROSS = require("../cross_arena");
    const pendKind = CROSS.pendingKind(S.getState(), foeId);
    if (pendKind) return CROSS.report(S.getState(), pendKind, params);
    const pd = require("../arena_match").pending(S.getState(), "dark");
    if (DA.isNpcId(foeId) || (pd && Number(pd.foeId) === foeId)) return DA.report(params);
    return ARENA.ArenaFightReport(params);
  },
};
