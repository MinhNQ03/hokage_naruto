// J290 — MỘT chỗ tính "KỲ" của BXH (Nạp / Lực chiến): chu kỳ = tunable `lb_reward.cycle` (ngày),
// mốc cắt 00:00 giờ VN (UTC+7), tuần bắt đầu THỨ HAI.
//
// Vì sao tách file: `lb_reward.js` (chốt quà) và `leaderboard.js` (xếp hạng + hiện số trên màn BXH)
// phải cắt kỳ GIỐNG NHAU. Trước J290 luật nằm trong lb_reward ⇒ leaderboard xếp theo TỔNG NẠP CẢ ĐỜI
// (`recharge_total`), nên ai nạp nhiều nhất giữ top 1 vĩnh viễn và "đua top" không còn nghĩa
// (người dùng 17/11). Nạp trong kỳ = tổng `usd` của sổ `misc.recharge.log` có `t >= periodStart`.
//
// Công thức periodIdx: 1/1/1970 là thứ Năm ⇒ lệch 3 ngày để kỳ 7 ngày bắt đầu đúng thứ Hai (T185 giữ nguyên).
const TUNE = require("./tunables");

const DAY = 86400;
const VN_OFFSET = 25200;          // UTC+7
const MONDAY_SHIFT = 3 * DAY;     // 1/1/1970 = thứ Năm

function cycleDays() {
  return Math.max(1, Math.floor(Number(TUNE.get("lb_reward.cycle")) || 7));
}
function periodIdx(t, c) {
  const d = Math.max(1, Math.floor(Number(c) || cycleDays()));
  return Math.floor((Number(t) + VN_OFFSET + MONDAY_SHIFT) / (d * DAY));
}
// Giây epoch của mốc ĐẦU kỳ đang chạy (00:00 VN; kỳ 7 ngày = thứ Hai).
function periodStart(t, c) {
  const d = Math.max(1, Math.floor(Number(c) || cycleDays()));
  return periodIdx(t, d) * d * DAY - VN_OFFSET - MONDAY_SHIFT;
}
// Nhãn ngắn cho chữ giải thích màn BXH: "7 ngày" / "1 ngày".
function label(c) {
  const d = Math.max(1, Math.floor(Number(c) || cycleDays()));
  // 30/11: "7 ngày" khó hiểu (người chơi tưởng 7 ngày kể từ lúc nạp) ⇒ ghi rõ mốc lịch giờ VN.
  if (d === 7) return "tuần: T2 00:00 → CN 24:00";
  if (d === 1) return "ngày: 00:00 → 24:00";
  return d + " ngày, chốt 00:00";
}

module.exports = { DAY, cycleDays, periodIdx, periodStart, label };
