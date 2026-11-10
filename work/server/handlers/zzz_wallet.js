// J135 — nạp tiền qua chuyển khoản + ví $ ảo. File này nạp CUỐI (zzz_) nên ghi đè stub
// `CreateOrder` của handlers/g1.js:58 và zzz_unmodeled.js:22. Luật/giá/QR nằm ở server/wallet.js.
//
// HỢP ĐỒNG (giữ nguyên cho J136 phía client):
//   WalletInfo []  → data {balance, content, rate_text:"1.000 VND = 4$"}
//   CreateOrder [goodsId, ...] → ví đủ: data {paid:1, balance, rewards:[...]}
//                                thiếu: data {paid:0, balance, price_usd, need_vnd, content, qr_url}
//                                (KHÔNG phải lỗi); thẻ đã mua trong tháng ⇒ lỗi tiếng Việt.
const S = require("../state");
const { E } = require("../errors");
const W = require("../wallet");

module.exports = {
  WalletInfo: () => W.walletInfo(S.getState()),

  CreateOrder: (params = []) => {
    const goodsId = Number((params || [])[0]) || 0;
    // Handler giữ state của ĐÚNG kết nối này (index.js đặt S.setState khi gọi), nên chụp lại `st`
    // rồi truyền tường minh: phần chờ DB chạy sau khi index.js đã khôi phục state cũ.
    const st = S.getState();
    // Chỉ ĐỌC (giá + cấu hình TK nhận tiền + goods_drop) chạy bất đồng bộ; mọi thay đổi state nằm
    // trong `done` — index.js chụp snapshot persist NGAY TRƯỚC `done`, nên sửa state sớm hơn sẽ
    // không được ghi xuống DB.
    const p = W.prepare(st, goodsId);
    return {
      __async: p,
      done: (ctx, err) => (err || !ctx ? E.server() : W.createOrder(st, goodsId, { cfg: ctx.cfg })),
    };
  },
};
