// Quà nạp đầu + quà VIP (bug #31). Trước đây hai lệnh này trả "cần máy chủ thật" (zzz_unmodeled) dù
// config có đủ: rương `FIRST_RECHARGE_ID` = 50041 và bốn rương VIP 50051/50061/50071/50091 trong bảng
// `box_drop`, cùng `vip_level`. Luật + cờ đã nhận nằm ở MỘT chỗ: work/server/recharge_gifts.js.
// Client: GiftView.js:134 (ReceiveFirstRecharge) đặt had_recharge_gift = 1 sau khi thành công;
// GiftView.js:183 (ReceiveVipGiftBag [5|9|11|13]) chỉ đọc lỗi/không lỗi rồi đặt had_vipN_gift = 1.
const GIFTS = require("../recharge_gifts");

module.exports = {
  ReceiveFirstRecharge: () => {
    const r = GIFTS.claimFirst();
    if (r && r.error) return r;
    return {};
  },
  ReceiveVipGiftBag: (params = []) => {
    const r = GIFTS.claimVip((params || [])[0]);
    if (r && r.error) return r;
    return {};
  },
  // J123: bậc quà VIP đang hiển thị + trạng thái từng bậc (recharge_gifts.vipGiftState). Client mới
  // (GiftView.loadVipGift) đọc lệnh này thay vì cứng VIP_5; client/máy cũ không gửi lệnh nên không đổi.
  VipGiftInfo: () => GIFTS.vipGiftState(),
};
