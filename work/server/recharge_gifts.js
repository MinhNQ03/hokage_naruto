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
//  · Điều kiện quà nạp đầu (bug #118): phải CÓ ít nhất một lần nạp thành công — đọc bộ đếm nạp thật
//    `misc.recharge.count` (ghi ở admin/api/recharge.js khi đơn nạp thành 'paid'). Không dùng VIP.
//
// Phần thưởng trao qua S.grant (bảng số hiệu BOXDROPTYPE của `box_drop`, đúng như mở rương), không
// qua giveRewards: giveRewards dùng bảng số hiệu TaskReward/ActiveItem — type 3 của box_drop là NINJA
// còn type 3 của ActiveItem là VÀNG, chính là lỗi "ninja id 0 ×1.000.000" của thư tân thủ cũ (#26).
const S = require("./state");
const { E } = require("./errors");
// J154: quà nạp đầu do admin đặt (bảng server_state 'uiConfig'), xem handlers/zzz_ui_config.js.
const UICFG = require("./handlers/zzz_ui_config");

const GV = S.GV;
const FIRST_RECHARGE_ID = Number(GV.FIRST_RECHARGE_ID) || 0;
// Thứ tự cố định 5 → 9 → 11 → 13 (GiftView.updateGift: chỉ đưa quà chưa nhận đầu tiên).
const VIP_ORDER = [5, 9, 11, 13];
const VIP_BOX = {};
for (const n of VIP_ORDER) VIP_BOX[n] = Number(GV["VIP_" + n + "_BOX"]) || 0;

const vipFlags = () => S.miscGet("giftFlags", () => ({ vip: {} })).vip;
const hadFirst = () => Number(S.attr.had_recharge_gift) === 1;
const hadVip = (n) => Boolean(vipFlags()[Number(n)]);

// Bậc quà VIP đang hiển thị — NGUỒN DUY NHẤT cho client (lệnh `VipGiftInfo`). Luật người dùng chốt
// 2026-11-10 (J123): bậc = bậc LỚN NHẤT trong VIP_ORDER ≤ vip_lv mà CHƯA nhận; đã nhận hết các bậc
// ≤ vip_lv ⇒ hiện bậc hiện tại (lớn nhất ≤ vip_lv) ở trạng thái đã nhận; vip_lv < 5 ⇒ bậc 5 đang khoá.
// `state`: 0 = chưa đủ VIP (nút Nhận báo mã 16001 như cũ), 1 = nhận được, 2 = đã nhận.
// Client cũ (GiftView.js:95-99 trước J123) cứng VIP_5/had_vip5_gift, không so vip_lv.
function vipGiftState() {
  const lv = Number(S.attr.vip_lv) || 0;
  const tiers = VIP_ORDER.map((n) => ({ tier: n, box: VIP_BOX[n], claimed: Boolean(hadVip(n)) }));
  const eligible = VIP_ORDER.filter((n) => n <= lv);
  const unclaimed = eligible.filter((n) => !hadVip(n));
  let tier = eligible.length ? Math.max.apply(null, eligible) : VIP_ORDER[0];
  let state = eligible.length ? 2 : 0;
  if (unclaimed.length) { tier = Math.max.apply(null, unclaimed); state = 1; }
  return {
    vip_lv: lv,
    first: { claimed: hadFirst(), box: FIRST_RECHARGE_ID },
    tier, state, box: VIP_BOX[tier] || 0, tiers,
  };
}

// Bộ đếm NẠP THẬT của nhân vật (`misc.recharge.count`, khai báo MISC_KINDS). Chỉ MỘT chỗ ghi: chỗ ghi
// nhận một đơn nạp đã THANH TOÁN — admin/api/recharge.js (nhân vật offline ghi thẳng
// `characters.data.misc.recharge`, online đi qua delta `recharge` của admin_notify.applyDeltas).
// KHÔNG dùng vip_exp/vip_lv để đoán "đã nạp": VIP exp còn đến từ nhiệm vụ ngày, quà, box (bug #118).
// Đọc KHÔNG tạo khoá (DailyGet là lệnh đọc).
function rechargeCountOf(st) {
  const r = st && st.misc ? st.misc.recharge : null;
  return Number(r && r.count) || 0;
}
const rechargeCount = () => rechargeCountOf(S.getState());
const hadRecharge = () => rechargeCount() > 0;
// Đặt số lần nạp — dùng trong editOther của delta admin khi nhân vật đang online.
function setRechargeCount(st, value) {
  const misc = st.misc || (st.misc = {});
  const r = misc.recharge || (misc.recharge = {});
  r.count = Math.max(0, Number(value) || 0);
  return r.count;
}

// T82 — sổ nạp theo THỜI ĐIỂM ĐƠN: `misc.recharge.log` = [{ t: <giây>, usd: <số $ nguyên> }].
// Sự kiện types 1 "Tổng nạp đạt mốc" cần tổng $ TRONG khoảng [from,to] của sự kiện, không phải tổng
// đời — nên phải giữ từng đơn chứ không chỉ một tổng. Cùng MỘT chủ ghi với `count`: chỗ ghi nhận một
// đơn nạp đã THANH TOÁN (admin/api/recharge.js: offline ghi thẳng characters.data, online đi qua
// delta `recharge` của admin_notify.applyDeltas).
// `usd` = số $ NGUYÊN của gói = floor(recharge_packages.price_cents / 100). Nguồn đơn vị: cột
// `price_cents` là cent USD (cùng đơn vị admin/api/recharge.js in trong thư "x.xx USD"); repo không có
// bảng quy đổi sang tiền khác.
function rechargeLogOf(st) {
  const r = st && st.misc ? st.misc.recharge : null;
  return r && Array.isArray(r.log) ? r.log : [];
}

// Tổng $ đã nạp trong [from,to] — nguồn tiến độ của MỌI sự kiện types 1 (activity_store.processOf).
function rechargeUsdOf(st, from, to) {
  const f = Number(from) || 0, t = Number(to) || 0;
  let sum = 0;
  for (const e of rechargeLogOf(st)) {
    const at = Number(e && e.t) || 0;
    if (at >= f && at <= t) sum += Math.max(0, Math.round(Number(e && e.usd) || 0));
  }
  return sum;
}

// Ghi thêm một đơn đã thanh toán vào sổ (KHÔNG đụng `count` — count do caller đặt như cũ).
function appendRechargeLog(st, usd, at) {
  const misc = st.misc || (st.misc = {});
  const r = misc.recharge || (misc.recharge = {});
  if (!Array.isArray(r.log)) r.log = [];
  r.log.push({ t: Math.floor(Number(at) || Date.now() / 1000), usd: Math.max(0, Math.round(Number(usd) || 0)) }); // T218: làm tròn $/đơn
  return r.log;
}

// Trao CẢ rương `box_drop` (mọi dòng), trả lại danh sách đã trao để test/UI đối chiếu.
function grantBox(boxId) {
  const rows = boxId ? S.boxDropRows(boxId) : [];
  rows.forEach((r) => S.grant(r));
  return rows;
}

// Nhận quà nạp đầu. Điều kiện "đã nạp" do NGƯỜI DÙNG chốt (bug #118): chỉ trao khi nhân vật ĐÃ CÓ ít
// nhất một lần nạp thành công — nguồn là bộ đếm nạp thật ở trên, không phải cấp VIP. Client không kiểm
// (GiftView.js:117-134 luôn cho bấm "Nhận" rồi để server quyết), nên server là chỗ duy nhất nói lý do.
function claimFirst() {
  if (hadFirst()) return E.claimed("quà nạp đầu");
  if (!FIRST_RECHARGE_ID) return E.unsupported("quà nạp đầu (chưa có FIRST_RECHARGE_ID)");
  if (!hadRecharge()) return E.firstRechargeNeeded();
  // J154: admin đặt quà nạp đầu riêng (server_state 'uiConfig'.first_gift) ⇒ trao ĐÚNG các dòng đó,
  // cùng bảng số hiệu BOXDROPTYPE như box_drop nên vẫn đi qua S.grant; chưa đặt ⇒ cả rương như cũ.
  const custom = UICFG.firstGiftRows();
  let rows;
  if (custom) { custom.forEach((r) => S.grant(r)); rows = custom; }
  else rows = grantBox(FIRST_RECHARGE_ID);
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
  // J133 (người dùng chốt 10/11): BỎ luật "phải nhận quà nạp đầu trước mới nhận quà VIP". Trong một
  // phiên chơi, lần mở ĐẦU mục quà hiện quà VIP theo cấp hiện tại dù quà nạp đầu còn chưa nhận
  // (GiftView.js _giftOpenCount). Vẫn giữ: vip đủ bậc + mỗi bậc một lần.
  if (!VIP_BOX[n]) return E.unsupported("quà VIP " + n + " (chưa có VIP_" + n + "_BOX)");
  if (hadVip(n)) return E.claimed("quà VIP " + n);
  // J123: BỎ luật "phải nhận bậc thấp trước". Bậc hiển thị là bậc LỚN NHẤT ≤ vip_lv chưa nhận
  // (vipGiftState), nên vip 9/11 nhận thẳng rương 9/11 dù bậc 5 chưa nhận — nếu còn luật cũ thì
  // đúng bậc client đang mời sẽ bị từ chối. Mỗi bậc vẫn chỉ một lần (hadVip ở trên).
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

module.exports = {
  FIRST_RECHARGE_ID, VIP_ORDER, VIP_BOX, hadFirst, hadVip, hadRecharge, rechargeCount, rechargeCountOf, setRechargeCount,
  rechargeLogOf, rechargeUsdOf, appendRechargeLog,
  claimFirst, claimVip, vipGiftState, dailyValue, grantBox,
};
