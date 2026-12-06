// J165 — lệnh `GetLeaderboard` cho màn "Bảng Xếp Hạng" (2 tab: NẠP / LỰC CHIẾN).
//
// Màn hình: work/client/src/modules/rank/LeaderboardView.js. Toàn bộ luật + nguồn số nằm ở
// work/server/leaderboard.js (đọc phần đầu file đó). Ở đây CHỈ:
//   · nhận tham số `[tab]` (chuỗi "recharge" | "power", thiếu/sai ⇒ "recharge" như tab mặc định),
//   · gọi LEADERBOARD.view(state của kết nối, tab) — hàm BẤT ĐỒNG BỘ vì lần đầu/ hết 60 s phải đọc DB,
//     nên handler trả dạng `{__async, done}` đúng khuôn index.js:585-617 (giống zzz_wallet.CreateOrder).
//
// Trả về: { tab, server_id, explain, rows:[{rank,id,name,lv,icon,value}], me:{rank,value}|null }
//   · rows đã sắp hạng 1..50, chỉ người CÙNG server_id; tab NẠP bỏ người có tổng = 0,
//   · me = null ⇒ client in "Bạn chưa có thứ hạng" (đúng yêu cầu), ngược lại "#hạng | giá trị",
//   · explain = chữ giải thích in ở thanh đáy ("Tổng USD đã nạp" / "5 ninja mạnh nhất").
const S = require("../state");
const LB = require("../leaderboard");
const { E } = require("../errors");
const RANKR = require("../rank_rewards");
const PERIOD = require("../lb_period");

// J360: bảng quà hạng cho popup "Quà xếp hạng" — đọc qua rank_rewards (admin sửa thì thấy ngay).
const MODE_OF = { recharge: "lb_nap", power: "lb_power" };
function rewardTable(tab) {
  const t = tab === "power" ? "power" : "recharge";
  const mode = MODE_OF[t];
  const rows = RANKR.defaults(mode).map((r) => ({ rank_start: r.rank_start, rank_end: r.rank_end, items: r.items.map((x) => ({ type: x.type, item_id: x.item_id, amount: x.amount })) }));
  // Admin đã sửa (server_state) thì ưu tiên bảng admin.
  const adm = RANKR.cfgNow()[mode];
  const src = Array.isArray(adm) && adm.length ? adm.map((r) => ({
    rank_start: r.rank_start, rank_end: r.rank_end, items: (r.items || []).map((x) => ({ type: x.type, item_id: x.item_id, amount: x.amount })),
  })) : rows;
  const c = PERIOD.cycleDays();
  const now = Math.floor(Date.now() / 1000);
  const next = PERIOD.periodStart(now, c) + c * PERIOD.DAY;
  const extra = t === "recharge"
    ? [{ rank: 1, text: "Khung động TOP NẠP + avatar Naruto Cửu Vĩ" }, { rank: 2, text: "Khung TOP NẠP" }, { rank: 3, text: "Khung TOP NẠP" }]
    : [{ rank: 1, text: "Avatar động Naruto/Sasuke/Itachi + khung TOP SERVER" }];
  // J488: lần chốt KẾ TIẾP nằm trong tháng 12 ⇒ báo khung động quà VĨNH VIỄN (client mới in ở phần Lưu ý; client cũ bỏ qua trường lạ).
  const LR = require("../lb_reward");
  const promo_frames = LR.promoFrame(next, 1) ? LR.PROMO.tiers.map(([a, b, id]) => ({ id, label: "Top " + (a === b ? a : a + "–" + b) })) : [];
  return { tab: t, cycle_label: PERIOD.label(c), next_settle_sec: Math.max(0, next - now), rows: src, extra, promo_frames };
}

module.exports = {
  GetLbRewardTable: (params = []) => {
    const tab = Array.isArray(params) ? params[0] : params;
    if (!S.getState()) return E.server();
    return {
      __async: RANKR.load().catch(() => null).then(() => rewardTable(tab)),
      done: (res, err) => (err || !res ? E.server() : res),
    };
  },
  GetLeaderboard: (params = []) => {
    const tab = Array.isArray(params) ? params[0] : params;
    const st = S.getState();
    if (!st) return E.server();
    return {
      __async: LB.view(st, tab),
      done: (res, err) => (err || !res ? E.server() : res),
    };
  },
};
