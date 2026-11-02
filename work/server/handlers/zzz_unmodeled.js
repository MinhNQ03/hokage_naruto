// Commands for features the mock does not model. They answered `{}` / `ok()` before, so the client
// showed "thành công" and nothing happened (silent failure, see work/tools/dsh/LESSONS.md). They now
// refuse with a Vietnamese message: the player sees why, and tools/delta_audit.js keeps each of them
// in the errorOnly group (error + no money taken). Loads last so it overrides the earlier stubs.
const { E } = require("../errors");
// Cùng một câu cho mọi tính năng chưa model: nói ĐÚNG là bản test chưa có, không giả thành công.
const chuaCo = (what) => E.unsupported(what);

module.exports = {
  // Bang hội (T11d, #81-#86): danh sách/tạo/xin vào/duyệt/rời/phân quyền/kế thừa bang đã model ở
  // handlers/zz_guild*.js + server/guild_store.js (state chung của server, lưu Postgres).
  // Đổi tuyên ngôn bang đã model ở handlers/zz_guild.js (T11d, #84).
  // Bang chiến (khiêu chiến) đã model ở handlers/zz_guild.js: kiểm Chủ Bang/Trưởng Lão, trước 18h,
  // >= 10 thành viên, >= 5000 tài nguyên rồi trừ tài nguyên (DeclareWarRuleView_01..05 — bug #86).
  // Chỉ đấu nhóm LIÊN SERVER là không model được: cần cổng liên server thật (CrossServerStatus
  // guild_war.enabled = false, z_seed_social.js).
  CsRegistration: () => chuaCo("đăng ký đấu nhóm liên server"),
  // Lễ bái (thờ thần) đã model ở handlers/zz_guild.js (T11d, #83): trừ đúng WORSHIP_*_COST, +thể lực
  // người đi lễ bái, +vàng chờ nhận của người được lễ bái (ReceiveWorship).
  // Nạp: không có cổng thanh toán trong bản test (quà nạp đầu / quà VIP đọc bảng `box_drop` +
  // `vip_level` nên đã model ở zzz_gifts.js — bug #31).
  CreateOrder: () => chuaCo("cổng thanh toán"),
  RechargeSuccess: () => chuaCo("nạp tiền"),
  // Điểm bóng tối theo mùa, mỏ kho báu (gán/thu hồi ninja), lượt đánh ải.
  // (NoEndSkipLayer KHÔNG còn ở đây: T11e #92 đã model — bỏ tầng trừ NOEND_TOWER_SKIP_COST_COIN, xem
  // handlers/zz_modes.js.)
  // J63 (#137): `ReceiceDarkArenaRecordPoint` (nút "Nhận" của Lôi Đài) ĐÃ MODEL — trừ điểm tích luỹ +
  // cộng Xu Kage ở handlers/zzz_dark_arena.js + server/dark_arena.js. Chỉ bản LIÊN SERVER còn chưa có.
  CrossReceiceDarkArenaRecordPoint: () => chuaCo("điểm bóng tối liên server"),
  HeroRecall: () => chuaCo("thu hồi ninja khỏi mỏ"),
  ResetTreasureLinneup: () => chuaCo("đội hình kho báu"),
  // SetHire/RemoveHire KHÔNG còn ở đây: #135 đã model trại lính cho thuê (handlers/zzz_guild_hires.js).
  DeleteSecret: () => chuaCo("bí kíp"),
};
