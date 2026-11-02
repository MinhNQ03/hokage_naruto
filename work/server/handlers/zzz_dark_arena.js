// Màn Lôi Đài Kage (bóng tối) — toàn bộ lệnh của `modules/Shadow/*` (bug #137).
//
// Đặt tên file `zzz_` để nạp SAU `g1..g4`, `z_seed_rest` (DarkArenaInfo cũ) và `zzz_record_fixes`
// (MatcDarkhFighters/PlayerDarkArenaInfo cũ — seed bịa 3 đối thủ cùng avatar Minato). Luật + dữ liệu ở
// `server/dark_arena.js`; file này chỉ là bảng lệnh.
//
// Vì sao KHÔNG có trận: client Lôi Đài chỉ PHÁT LẠI 3 biên bản do server sinh
// (`ShadowEmbattleView.js:363-420` đọc `useZip, fightData1..3`), mock không có engine mô phỏng trận nên
// KHÔNG giả replay (xem docs/game_spec/dau_truong.md §11 + luật "không giả thành công" T1c3). Lệnh trả
// lỗi tiếng Việt nói rõ, client tự đóng Loading và mở lại nút.
const S = require("../state");
const DA = require("../dark_arena");
const { E } = require("../errors");

module.exports = {
  // Trạng thái màn: hạng + 3 đội thủ/đội công của MÌNH, lượt, CD, tốc độ tích luỹ Xu Kage, điểm đã tích.
  DarkArenaInfo: () => DA.info(),

  // 3 đối thủ để khiêu chiến (client lặp khoá 1..3 để vẽ — ChallengeView.js:25-45).
  MatcDarkhFighters: () => DA.match(),

  // Đội hình 3 đội của MỘT đối thủ; cũng chính là dòng client gửi lại `player_id` khi vào trận.
  PlayerDarkArenaInfo: (params = []) => DA.foe((params || [])[0]),

  // Bảng xếp hạng Lôi Đài (ShadowRankView + ShadowRankItemRender).
  DarkArenaRank: () => DA.rankList(),

  // Lịch sử trận: không có trận nào chạy được (xem đầu file) ⇒ danh sách RỖNG, không bịa dòng.
  DarkArenaFightHistory: () => ({ history: [] }),
  DarkArenaFightHistoryInfo: () => ({ history: [] }),

  // Nhận Xu Kage đã tích luỹ (nút "Nhận").
  ReceiceDarkArenaRecordPoint: () => DA.claim(),

  // Trận 3 ván: kiểm đủ điều kiện (cấp 52, ≥15 ninja, có đội thủ, 0h–8h, lượt, CD, đối thủ thật) rồi
  // từ chối bằng câu tiếng Việt — mock không có engine để sinh `fightData1..3` thật.
  DarkArenaFight: (params = []) => {
    const fail = DA.fightGate();
    if (fail) return fail;
    const fid = Number((params || [])[0]);
    if (!DA.isNpcId(fid)) return E.darkArenaFoe();
    return E.unsupported("trận Lôi Đài 3 ván");
  },
};
