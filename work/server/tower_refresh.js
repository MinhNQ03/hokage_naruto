// J338 (người dùng 19/11) — LÀM MỚI Tháp Vô Cực / Tháp Mở Rộng: 1 lượt/THÁNG cho MỖI tháp, bộ đếm
// RIÊNG theo id goods2. Nguồn:
// - Mã làm mới 17001 (tháp 10) + 19001..19004 (tháp 11..14) — client `Chapter.GetNoendTowerRefreshId`
//   (work/client/src/baseModel/Chapter.js:59-78). Bảng goods2 của ConfigData có ĐÚNG 5 id này
//   `reset_type` = 1, mọi id khác 0 ⇒ reset_type 1 = hạn mức THEO THÁNG; mỗi id 2 dòng giá:
//   dòng 1 price 0 (miễn phí), dòng 2 price 15000.
// - Client đọc `ServerInfo.playerInfo`: PLAYER_GOODS2_COUNT_ID_<id> = số lượt ĐÃ DÙNG trong tháng và
//   PLAYER_GOODS2_COUNT_ID_TIME_<id> (giây) để biết tháng của lượt đó — khác tháng ⇒ count = 0
//   (NOEndTowerView.js:188-210); chặn khi left <= 0 (NOEndTowerView.js:497-499).
// - Tác dụng: "Trở về cấp 1 sau khi làm mới, cấp tối đa giữ nguyên" (LANSTR LostTowerView_Remind_Tips,
//   work/decoded/res_vn/res/language/vn.json) ⇒ noEndState(d): layer = 0, chest = 0, GIỮ max_layer
//   (zz_modes.js noEndState/NoEndTowerInfo).
//
// Tháng tính theo giờ VN (vn_time.js ghim process.env.TZ = Asia/Ho_Chi_Minh; server/index.js:9).
// Reset THÁNG là LƯỜI: chỉ so tháng khi ĐỌC/MUA, không tick nền; lệnh ĐỌC không ghi state.
require("./vn_time");
const S = require("./state");

const TOWER_BY_ID = { 17001: 10, 19001: 11, 19002: 12, 19003: 13, 19004: 14 };
const RESET_TYPE_MONTH = 1;
const nowSec = () => Math.floor(Date.now() / 1000);

// Tập id goods2 có cột reset_type = 1 — đọc từ config, KHÔNG ghim danh sách id trong đường xử lý.
let MONTHLY = null;
function monthlyIds() {
  if (MONTHLY) return MONTHLY;
  MONTHLY = new Set();
  for (const r of (S.CONFIG && S.CONFIG.goods2) || []) {
    if (Number(r.reset_type) === RESET_TYPE_MONTH) MONTHLY.add(Number(r.id));
  }
  return MONTHLY;
}
const isMonthly = (id) => monthlyIds().has(Number(id));
const towerOf = (id) => TOWER_BY_ID[Number(id)] || 0;

// Khoá tháng "YYYY-MM" theo giờ VN của một mốc giây epoch.
function monthKey(sec) {
  const d = new Date(Number(sec) * 1000);
  const m = d.getMonth() + 1;
  return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m;
}

const timeOf = (st, id) => Number((((st && st.misc) || {}).goods2CountTime || {})[id]) || 0;

// J452 (người dùng 30/11, luật bản gốc Ninja Rebirth): Tháp Vô Cực (10, 17001) mỗi tháng ĐÚNG 2 lượt —
// lượt 1 MIỄN PHÍ, lượt 2 trả `tower_vc.refresh_kc` KC (goods2 17001 có 2 dòng giá). Không cộng dồn
// tháng trước. Tháp Mở rộng (11-14) giữ 1 lượt/tháng trả `tower_ex.refresh_kc` (J338b).
const limitOf = (id) => (towerOf(id) === 10 ? 2 : 1);
// Giá lượt thứ (used+1) trong tháng — kim cương (price_type 2). Chỉ đọc tunable, không hardcode.
function priceOf(id, used) {
  const TUNE = require("./tunables");
  if (towerOf(id) === 10) return used > 0 ? TUNE.get("tower_vc.refresh_kc") : 0;
  return TUNE.get("tower_ex.refresh_kc");
}

// Số lượt ĐÃ DÙNG trong THÁNG hiện tại (0..limitOf). CHỈ ĐỌC — không tạo khoá, không sửa state.
function usedInMonth(st, id, now) {
  const raw = Number(((st && st.goods2Count) || {})[id]) || 0;
  if (raw <= 0) return 0;
  const at = timeOf(st, id);
  // Bản ghi CŨ (trước J338: có count, chưa có thời điểm) ⇒ coi như đã dùng 1 lượt trong tháng này.
  if (!at) return 1;
  if (monthKey(at) !== monthKey(now === undefined ? nowSec() : now)) return 0;
  return Math.min(raw, limitOf(id));
}

// Ghi nhận đã dùng thêm 1 lượt: count = số lượt trong tháng + thời điểm mua (giây) để sang tháng tự
// về 0 (tháng mới luôn bắt đầu lại từ lượt miễn phí, không cộng dồn).
function markUsed(st, id, now) {
  const t = now === undefined ? nowSec() : now;
  st.goods2Count[Number(id)] = usedInMonth(st, id, t) + 1;
  st.misc.goods2CountTime = st.misc.goods2CountTime || {};
  st.misc.goods2CountTime[Number(id)] = t;
}

// Làm mới tháp: về tầng 1 CHƯA ĐÁNH (layer 0, không rương chờ), GIỮ kỷ lục max_layer.
function refreshTower(st, id) {
  const d = towerOf(id);
  if (!d || !st || !st.misc) return false;
  st.misc.noEnd = st.misc.noEnd || {};
  const s = st.misc.noEnd[d] || (st.misc.noEnd[d] = { layer: 0, max_layer: 0, chest: 0 });
  s.layer = 0;
  s.chest = 0;
  return true;
}

// Bản ghi CŨ (count > 0, chưa có thời điểm): đóng dấu thời điểm = BÂY GIỜ ở đường GHI (reset ngày) ⇒
// "coi như đã dùng trong tháng hiện tại" mà tháng sau vẫn trả lại lượt. Lệnh ĐỌC không gọi hàm này.
function adoptLegacy(st, now) {
  if (!st || !st.goods2Count) return;
  const t = now === undefined ? nowSec() : now;
  for (const id of monthlyIds()) {
    if ((Number(st.goods2Count[id]) || 0) > 0 && !timeOf(st, id)) {
      st.misc.goods2CountTime = st.misc.goods2CountTime || {};
      st.misc.goods2CountTime[id] = t;
    }
  }
}

// playerInfo cho ServerInfo: 5 cặp khoá (count + thời điểm) — client NOEndTowerView đọc thẳng.
function playerInfoKeys(st, now) {
  const out = {};
  const t = now === undefined ? nowSec() : now;
  for (const id of monthlyIds()) {
    const used = usedInMonth(st, id, t);
    out["PLAYER_GOODS2_COUNT_ID_" + id] = used;
    out["PLAYER_GOODS2_COUNT_ID_TIME_" + id] = used ? timeOf(st, id) : 0;
  }
  return out;
}

module.exports = {
  TOWER_BY_ID, RESET_TYPE_MONTH, nowSec, monthlyIds, isMonthly, towerOf, monthKey, timeOf,
  usedInMonth, markUsed, limitOf, priceOf, refreshTower, adoptLegacy, playerInfoKeys,
};
