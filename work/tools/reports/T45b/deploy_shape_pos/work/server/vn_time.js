// #142 — MỌI đồng hồ phía server tính theo GIỜ VIỆT NAM, không theo múi giờ của máy chủ.
//
// Loại lỗi: "đúng giờ mà server bảo chưa tới giờ". Người chơi 18:09 (giờ VN) bấm nhận ramen khung
// 18:00-20:00, server trả "chưa tới khung giờ" vì `side_effects.staminaWindow` dùng
// `Date.getHours()` = giờ của TIẾN TRÌNH, mà VPS chạy UTC (18:09 VN = 11:09 UTC). Client thì tính khung
// theo giờ VN (`MissionMain.js:202` `NumUnit.getServerTimeByZone()` + `Cache.timezoneOffset` =
// `offset` 25200 server trả ở `rpc_handlers.js` `Time`). CÙNG một lỗi ở mọi chỗ server đọc đồng hồ:
// reset ngày 05:00, thư hạng Đấu trường 21:00, tuần Tháp, khung bang chiến, "hôm nay" của điểm danh.
//
// Sửa theo LOẠI, một chỗ: pin `process.env.TZ` của tiến trình NGAY khi module này được nạp (Node gửi
// thông báo đổi timezone nên MỌI `new Date()` sau đó — `getHours/setHours/getDate/getDay` — đều là giờ
// VN), rồi module này được require ở đầu `index.js` và ở mọi module có đọc đồng hồ, nên chạy mock với
// `TZ=UTC` bên ngoài vẫn ra giờ VN (đó là đối chứng âm của `tests/t17_tz_hire_block.js`).
//
// KHÔNG dùng `process.env.TZ || "Asia/Ho_Chi_Minh"` như bản systemd: nếu ai đó đặt TZ=UTC trong môi
// trường thì bug quay lại. Múi giờ của game là luật của GAME (offset 25200), không phải của máy chủ.
const VN_TZ = "Asia/Ho_Chi_Minh";
process.env.TZ = VN_TZ;

// Giờ trong ngày (0-23) theo giờ VN của một mốc giây (mặc định: bây giờ). Có để chỗ đọc nào cần
// tường minh "giờ VN" mà không phụ thuộc `Date.getHours()` của tiến trình.
function hourVN(nowSec) {
  const ms = nowSec === undefined ? Date.now() : Number(nowSec) * 1000;
  return new Date(ms).getHours();
}

module.exports = { VN_TZ, hourVN };
