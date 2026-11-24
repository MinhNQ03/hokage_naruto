// J404 Thiền Chakra — lệnh client. Logic ở online_gift.js; đây chỉ mở tham số + đổi {err} ⇒ lỗi chuẩn.
// Mọi lệnh trả lại TOÀN BỘ info() để màn vẽ lại một lần.
const S = require("../state");
const O = require("../online_gift");
const { E } = require("../errors");
const arg = (p, i) => (Array.isArray(p) ? p[i] : (i === 0 ? p : undefined));
function wrap(r) {
  if (r && r.err) return E.invalidMsg(r.err);
  return Object.assign(O.info(S.getState(), undefined, r.x), { got: r.got || [] });
}
module.exports = {
  OnlineInfo: () => O.info(S.getState()),                     // lệnh ĐỌC: không ghi state
  OnlineTick: () => wrap(O.tick(S.getState())),
  OnlineClaim: (p) => wrap(O.claim(S.getState(), arg(p, 0), arg(p, 1))),
  OnlineWeekClaim: (p) => wrap(O.claimWeek(S.getState(), arg(p, 0))),
};
