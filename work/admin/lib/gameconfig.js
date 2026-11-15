'use strict';
// ConfigData.json ĐÃ ÁP vá cân bằng (rows_add/rows_update…) — cùng cách server/state.js:14 dùng.
// Trước đây admin đọc ConfigData.json thô nên các vật phẩm thêm bằng balance_patch.rows_add (vd Hồn Kinshiki
// 21070) KHÔNG có trong danh sách chọn/kiểm quà: ô vật phẩm hiện trống/sai và lưu bị từ chối "không có
// trong ConfigData". MỘT chỗ nạp duy nhất cho mọi file admin; `require` cache nên chỉ vá một lần.
const path = require("path");
const CONFIG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
if (!CONFIG.__balancePatched) {
  require(path.join(__dirname, "../../server/balance_patch")).apply(CONFIG, require(path.join(__dirname, "../../server/balance_patch.json")));
  Object.defineProperty(CONFIG, "__balancePatched", { value: true, enumerable: false });
}
module.exports = CONFIG;
