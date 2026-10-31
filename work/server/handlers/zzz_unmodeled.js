// Commands for features the mock does not model. They answered `{}` / `ok()` before, so the client
// showed "thành công" and nothing happened (silent failure, see work/tools/dsh/LESSONS.md). They now
// refuse with a Vietnamese message: the player sees why, and tools/delta_audit.js keeps each of them
// in the errorOnly group (error + no money taken). Loads last so it overrides the earlier stubs.
const { E } = require("../errors");
// Cùng một câu cho mọi tính năng chưa model: nói ĐÚNG là bản test chưa có, không giả thành công.
const chuaCo = (what) => E.unsupported(what);

module.exports = {
  // Bang hội: PlayerGroupInfo trả group null, chưa có bảng bang trong mock. GetGroupInfo là màn thông
  // tin bang (UnionWarView.js:325 đọc data.group) nên cũng phải báo lỗi rõ, không trả `{group:{}}`.
  CreateGroup: () => chuaCo("tạo bang hội"),
  GetGroupInfo: () => chuaCo("thông tin bang hội"),
  ApplyGroup: () => chuaCo("xin vào bang"),
  CancelApplyGroup: () => chuaCo("huỷ xin vào bang"),
  ExitGroup: () => chuaCo("rời bang"),
  ExtendGroupBoss: () => chuaCo("gia hạn boss bang"),
  SetGroupNotice: () => chuaCo("đổi thông báo bang"),
  SetGroupRole: () => chuaCo("phân quyền bang"),
  TransferBoss: () => chuaCo("chuyển boss bang"),
  SetGroupFightLineup: () => chuaCo("đội hình đấu bang"),
  SetGroupFightLineupEx: () => chuaCo("đội hình đấu bang"),
  CsSetGroupFightLineup: () => chuaCo("đội hình đấu bang liên server"),
  // Đấu nhóm cần replay trận thật: đăng ký xong cũng không có trận nào để đánh.
  Registration: () => chuaCo("đăng ký đấu nhóm"),
  CsRegistration: () => chuaCo("đăng ký đấu nhóm liên server"),
  // Thờ thần, VIP, nạp: không có bảng dữ liệu trong ConfigData (thành tựu đã model ở zzz_achievements.js).
  Worship: () => chuaCo("thờ thần"),
  ReceiveWorship: () => chuaCo("nhận thưởng thờ thần"),
  GetWorShipGold: () => chuaCo("nhận vàng thờ thần"),
  ReceiveFirstRecharge: () => chuaCo("quà nạp đầu"),
  ReceiveVipGiftBag: () => chuaCo("quà VIP"),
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
  ResetChapter: () => chuaCo("mua thêm lượt đánh ải"),
  DeleteSecret: () => chuaCo("bí kíp"),
};
