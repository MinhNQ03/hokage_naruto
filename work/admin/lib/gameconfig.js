'use strict';
// ConfigData.json ĐÃ ÁP vá cân bằng (rows_add/rows_update…) — cùng cách server/state.js:14 dùng.
// Trước đây admin đọc ConfigData.json thô nên các vật phẩm thêm bằng balance_patch.rows_add (vd Hồn Kinshiki
// 21070) KHÔNG có trong danh sách chọn/kiểm quà: ô vật phẩm hiện trống/sai và lưu bị từ chối "không có
// trong ConfigData". MỘT chỗ nạp duy nhất cho mọi file admin; `require` cache nên chỉ vá một lần.
const path = require("path");
const CONFIG = require(path.join(__dirname, "../../server/config_patched")); // J445c: một chỗ vá chung
module.exports = CONFIG;
