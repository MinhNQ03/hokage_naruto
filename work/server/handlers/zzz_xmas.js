// J366 Lễ Hội Tuyết Trắng — lệnh client. Logic ở xmas.js; ở đây chỉ mở tham số + đổi {err} ⇒ lỗi chuẩn.
// Mọi lệnh ghi trả lại TOÀN BỘ info() để màn Hub vẽ lại một lần (không gọi thêm lệnh đọc ⇒ không lệch số).
const S = require("../state");
const X = require("../xmas");
const { E } = require("../errors");
const arg = (p, i) => (Array.isArray(p) ? p[i] : (i === 0 ? p : undefined));
function wrap(r) {
  if (r && r.err) return r.stone ? E.stone(r.stone) : (r.gold ? E.gold(r.gold) : E.invalidMsg(r.err));
  return Object.assign(X.info(), { got: (r && r.got) || [], skin: (r && r.skin) || 0 });
}
module.exports = {
  // Lệnh ĐỌC: không ghi state (ngày đăng nhập ghi ở Login; skin nợ cấp ở Login/nhận mốc).
  XmasInfo: () => X.info(),
  XmasClaimDay: (p) => wrap(X.claimDay(arg(p, 0))),
  XmasClaimTask: (p) => wrap(X.claimTask(arg(p, 0))),
  XmasShopBuy: (p) => wrap(X.shopBuy(arg(p, 0), arg(p, 1))),
  XmasBuyChoco: (p) => wrap(X.buyChoco(arg(p, 0), arg(p, 1) === 1 || arg(p, 1) === "gold")),   // [số lượng, 1 = trả bằng vàng]
  XmasClaimSpin: (p) => wrap(X.claimMilestone(arg(p, 0))),
  // Lệnh ĐỌC bất đồng bộ (BXH tuần đọc DB, không ghi state) — khuôn {__async, done} như GetLeaderboard.
  XmasRace: () => {
    const st = S.getState();
    if (!st) return E.server();
    return { __async: require("../xmas_race").view(st), done: (res, err) => (err || !res ? E.server() : { race: res }) };   // bọc `race` (không có `phase` ở gốc) để Hub không nhầm với XmasInfo
  },
  XmasRaceClaim: (p) => wrap(X.claimRaceMs(arg(p, 0), arg(p, 1))),
  XmasClaimRecharge: (p) => wrap(X.claimRecharge(arg(p, 0))),
};
