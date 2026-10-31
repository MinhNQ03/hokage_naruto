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
  // Đội hình thủ bang chiến đã lưu thật (handlers/z_seed_guild.js, bug #87).
  // Đấu nhóm cần replay trận thật: đăng ký xong cũng không có trận nào để đánh.
  Registration: () => chuaCo("đăng ký đấu nhóm"),
  CsRegistration: () => chuaCo("đăng ký đấu nhóm liên server"),
  // Thờ thần, nạp: không có bảng dữ liệu trong ConfigData (thành tựu đã model ở zzz_achievements.js;
  // quà nạp đầu / quà VIP đọc bảng `box_drop` + `vip_level` nên đã model ở zzz_gifts.js — bug #31).
  Worship: () => chuaCo("thờ thần"),
  ReceiveWorship: () => chuaCo("nhận thưởng thờ thần"),
  GetWorShipGold: () => chuaCo("nhận vàng thờ thần"),
  CreateOrder: () => chuaCo("cổng thanh toán"),
  RechargeSuccess: () => chuaCo("nạp tiền"),
  // Điểm bóng tối theo mùa, mỏ kho báu (gán/thu hồi ninja), thuê ninja, bỏ tầng, lượt đánh ải.
  ReceiceDarkArenaRecordPoint: () => chuaCo("điểm bóng tối theo mùa"),
  CrossReceiceDarkArenaRecordPoint: () => chuaCo("điểm bóng tối liên server"),
  HeroRecall: () => chuaCo("thu hồi ninja khỏi mỏ"),
  ResetTreasureLinneup: () => chuaCo("đội hình kho báu"),
  SetHire: () => chuaCo("thuê ninja"),
  RemoveHire: () => chuaCo("huỷ thuê ninja"),
  NoEndSkipLayer: () => chuaCo("bỏ tầng tháp vô hạn"),
  DeleteSecret: () => chuaCo("bí kíp"),
};
