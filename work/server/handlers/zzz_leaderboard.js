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

module.exports = {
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
