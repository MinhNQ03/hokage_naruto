'use strict';
// J445c — ConfigData ĐÃ ÁP balance_patch (rows_add: Hồn Kinshiki 21070…), ĐÚNG MỘT LẦN mỗi tiến trình.
// `require` ConfigData.json trả cùng một đối tượng cache ⇒ mọi module dùng chung bản đã vá; cờ không liệt kê
// `__balancePatched` chặn áp lần 2 (hero_quality_mul là phép NHÂN — áp 2 lần = sai chỉ số tướng).
// Trước J445c: events_schema dựng IDS ngay lúc require ⇒ thấy 21070 hay không tuỳ thứ tự nạp module
// (chạy riêng lucky_store/events_schema ⇒ "21070 không có trong ConfigData" dù game vẫn trao được).
const path = require("path");
const CONFIG = require(path.join(__dirname, "../decoded/res_vn/res/ConfigData.json"));
if (!CONFIG.__balancePatched) {
  require("./balance_patch").apply(CONFIG, require("./balance_patch.json"));
  Object.defineProperty(CONFIG, "__balancePatched", { value: true, enumerable: false });
}
module.exports = CONFIG;
