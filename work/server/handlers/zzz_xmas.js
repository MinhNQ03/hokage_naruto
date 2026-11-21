// J366 Lễ Hội Tuyết Trắng — lệnh client. Logic ở xmas.js; ở đây chỉ mở tham số + đổi {err} ⇒ lỗi chuẩn.
// Mọi lệnh ghi trả lại TOÀN BỘ info() để màn Hub vẽ lại một lần (không gọi thêm lệnh đọc ⇒ không lệch số).
const X = require("../xmas");
const { E } = require("../errors");
const arg = (p, i) => (Array.isArray(p) ? p[i] : (i === 0 ? p : undefined));
function wrap(r) {
  if (r && r.err) return r.stone ? E.stone(r.stone) : E.invalidMsg(r.err);
  return Object.assign(X.info(), { got: (r && r.got) || [], skin: (r && r.skin) || 0 });
}
module.exports = {
  // Lệnh ĐỌC: không ghi state (ngày đăng nhập ghi ở Login; skin nợ cấp ở Login/nhận mốc).
  XmasInfo: () => X.info(),
  XmasClaimDay: (p) => wrap(X.claimDay(arg(p, 0))),
  XmasClaimTask: (p) => wrap(X.claimTask(arg(p, 0))),
  XmasShopBuy: (p) => wrap(X.shopBuy(arg(p, 0), arg(p, 1))),
  XmasBuyChoco: (p) => wrap(X.buyChoco(arg(p, 0))),
  XmasClaimSpin: (p) => wrap(X.claimMilestone(arg(p, 0))),
  XmasClaimRecharge: (p) => wrap(X.claimRecharge(arg(p, 0))),
};
