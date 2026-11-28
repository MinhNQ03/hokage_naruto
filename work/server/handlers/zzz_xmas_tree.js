// J425 Cây Thông Ước Nguyện — lệnh client. Logic ở xmas_tree.js; đây chỉ mở tham số + đổi {err} ⇒ lỗi chuẩn.
// Mọi lệnh ghi trả lại TOÀN BỘ info() để màn Hub vẽ lại một lần.
const S = require("../state");
const TREE = require("../xmas_tree");
const { E } = require("../errors");
const arg = (p, i) => (Array.isArray(p) ? p[i] : (i === 0 ? p : undefined));
function wrap(r, st) {
  if (r && r.err) return E.invalidMsg(r.err);
  return Object.assign(TREE.info(st), { got: (r && r.got) || [], levelUps: (r && r.levelUps) || 0 });
}
module.exports = {
  XmasTreeInfo: () => TREE.info(S.getState()),                       // đồng bộ Nước suy ra rồi trả trạng thái
  XmasTreeWater: (p) => { const st = S.getState(); return wrap(TREE.water(st, arg(p, 0), arg(p, 1)), st); },   // [số lượt | "max", reqId]
  XmasTreeClaim: (p) => {
    const st = S.getState(), kind = arg(p, 0);
    if (kind !== "ms" && kind !== "pass" && kind !== "village") return E.invalidMsg("Loại nhận quà không hợp lệ");
    return wrap(TREE.claimMilestone(st, arg(p, 1), arg(p, 2), kind), st);   // [kind "ms"|"pass"|"village", mốc lv (village: 1..5), lựa chọn]
  },
  // J425b: mua Nước bằng KC/vàng theo thang giá ngày. [kind "kc"|"gold", số lượt]
  XmasTreeBuy: (p) => { const st = S.getState(); return wrap(TREE.buyWater(st, arg(p, 0), arg(p, 1)), st); },
  // J425b: tưới giúp thành viên CÙNG bang (cả 2 +1 Nước, mỗi cặp 1 lần/ngày). [playerId]
  XmasTreeHelp: (p) => { const st = S.getState(); return wrap(TREE.help(st, arg(p, 0)), st); },
  // J425b: Hái Sao Ước (đổi Điểm Ước sau cấp 60, trần tuần). [id món, số lượng]
  XmasTreeExchange: (p) => { const st = S.getState(); return wrap(TREE.exchange(st, arg(p, 0), arg(p, 1)), st); },
  // J425b: BXH Nước hoạt động trong server (đọc DB) — khuôn {__async, done} như XmasRace.
  XmasTreeRank: () => {
    const st = S.getState();
    if (!st) return E.server();
    const r = TREE.rank(st);
    return { __async: r.__async, done: (res, err) => (err || !res ? E.server() : { rank: res }) };
  },
};
