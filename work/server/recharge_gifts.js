// Quà nạp đầu + quà VIP (bug #31). Đặc tả: work/docs/game_spec/vip_recharge.md.
//
// Luật (mọi số/id đọc từ ConfigData, không có hằng số tự đặt):
//  · Quà nạp đầu  = CẢ rương `global_var.FIRST_RECHARGE_ID` = 50041 trong bảng `box_drop`
//    (50 hồn 20540, 5.000.000 vàng, 500 thể lực, 5.000 kim cương). GiftView.js:62-66 luôn mở quà
//    nạp đầu trước, nên một tài khoản chỉ nhận được 1 lần (`had_recharge_gift`).
//  · Quà VIP 5/9/11/13 = rương `global_var.VIP_5_BOX/VIP_9_BOX/VIP_11_BOX/VIP_13_BOX`
//    (50051/50061/50071/50091). Client chặn khi `vip_lv < N` (GiftView.js:178-180, mã 16001) và chỉ
//    đưa ra quà CHƯA nhận đầu tiên trong thứ tự 5 → 9 → 11 → 13, nên server giữ đúng thứ tự đó.
//  · Cờ đã nhận: quà nạp đầu ở `attr.had_recharge_gift` (field HUD client đọc, Player.js:300-330);
//    quà VIP ở S.misc.giftFlags (khoá "progress" trong live_state.MISC_KINDS) — cả hai đọc lại được
//    qua DailyGet `FIRST_RECHARGE` / `VIP_GIFTBAG_<n>` (DropMenu.js:459-478).
//
// Phần thưởng trao qua S.grant (bảng số hiệu BOXDROPTYPE của `box_drop`, đúng như mở rương), không
// qua giveRewards: giveRewards dùng bảng số hiệu TaskReward/ActiveItem — type 3 của box_drop là NINJA
// còn type 3 của ActiveItem là VÀNG, chính là lỗi "ninja id 0 ×1.000.000" của thư tân thủ cũ (#26).
const S = require("./state");
const { E } = require("./errors");

const GV = S.GV;
const FIRST_RECHARGE_ID = Number(GV.FIRST_RECHARGE_ID) || 0;
// Thứ tự cố định 5 → 9 → 11 → 13 (GiftView.updateGift: chỉ đưa quà chưa nhận đầu tiên).
const VIP_ORDER = [5, 9, 11, 13];
const VIP_BOX = {};
for (const n of VIP_ORDER) VIP_BOX[n] = Number(GV["VIP_" + n + "_BOX"]) || 0;

const vipFlags = () => S.miscGet("giftFlags", () => ({ vip: {} })).vip;
const hadFirst = () => Number(S.attr.had_recharge_gift) === 1;
const hadVip = (n) => Boolean(vipFlags()[Number(n)]);

// Trao CẢ rương `box_drop` (mọi dòng), trả lại danh sách đã trao để test/UI đối chiếu.
function grantBox(boxId) {
  const rows = boxId ? S.boxDropRows(boxId) : [];
  rows.forEach((r) => S.grant(r));
  return rows;
}

// Nhận quà nạp đầu. Server thật có kiểm "đã nạp thật" hay không chưa xác định được từ client
// (vip_recharge.md "Kỳ vọng cho tài khoản mới"), nên chỉ chặn nhận hai lần.
function claimFirst() {
  if (hadFirst()) return E.claimed("quà nạp đầu");
  if (!FIRST_RECHARGE_ID) return E.unsupported("quà nạp đầu (chưa có FIRST_RECHARGE_ID)");
  const rows = grantBox(FIRST_RECHARGE_ID);
  S.attr.had_recharge_gift = 1;
  return { reward: rows };
}

// Nhận quà VIP `vip` (5/9/11/13).
function claimVip(vip) {
  const n = Number(vip);
  if (VIP_ORDER.indexOf(n) < 0) return E.invalid("quà VIP chỉ có 5, 9, 11 hoặc 13");
  if (Number(S.attr.vip_lv) < n) return E.noVip(n);
  // Phải nhận quà nạp đầu trước: client luôn mở gói quà nạp đầu trước khi tới quà VIP
  // (GiftView.initLayer:62-66 `had_recharge_gift == 0` ⇒ chỉ có gói nạp đầu).
  if (!hadFirst()) return E.invalid("hãy nhận quà nạp đầu trước khi nhận quà VIP " + n);
  if (!VIP_BOX[n]) return E.unsupported("quà VIP " + n + " (chưa có VIP_" + n + "_BOX)");
  if (hadVip(n)) return E.claimed("quà VIP " + n);
  // Mỗi quà một lần, theo thứ tự: chưa nhận quà thấp hơn thì chưa tới lượt quà này.
  const before = VIP_ORDER.filter((x) => x < n && !hadVip(x));
  if (before.length) return E.invalid("hãy nhận quà VIP " + before[0] + " trước");
  const rows = grantBox(VIP_BOX[n]);
  vipFlags()[n] = 1;
  return { reward: rows };
}

// Giá trị DailyGet cho các khoá cờ nhận quà (DropMenu.js:459-478).
function dailyValue(key) {
  if (key === "FIRST_RECHARGE") return hadFirst() ? 1 : 0;
  const m = /^VIP_GIFTBAG_(\d+)$/.exec(key);
  return m ? (hadVip(m[1]) ? 1 : 0) : undefined;
}

module.exports = { FIRST_RECHARGE_ID, VIP_ORDER, VIP_BOX, hadFirst, hadVip, claimFirst, claimVip, dailyValue, grantBox };
