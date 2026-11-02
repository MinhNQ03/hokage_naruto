#!/usr/bin/env node
// T14 (J49) — sửa main.js NATIVE lấy từ gói mẫu (pack.sh chép vào gói) để bản cập nhật nóng NẠP ĐƯỢC.
//
// Gói mẫu lọc MỌI đường dẫn dưới getWritablePath() khỏi search path:
//     var searchPaths = ["res_vn/", "res_common/"];
//     ... if (previousPaths[p].indexOf(writable) !== 0 ...)   ← bỏ writable
// nên code AssetsManager tải về writable/res_<lang>/ không bao giờ được nạp. Nay đặt writable lên ĐẦU:
//     [writable/res_vn/, writable/res_common/, res_vn/, res_common/, ...gốc]
// (thư mục chưa có thì engine tự bỏ qua tệp không tồn tại).
//
//   node work/tools/pack/native_paths.js <main.js đã dàn dựng>
const fs = require("fs");

const file = process.argv[2];
if (!file) { console.error("dùng: node native_paths.js <main.js>"); process.exit(2); }
let src = fs.readFileSync(file, "utf8");

const OLD = '        var searchPaths = ["res_vn/", "res_common/"];';
const NEW = [
  '        // T14 (J49): bản cập nhật nóng nằm ở writable/res_<lang>/ — phải tìm TRƯỚC code trong gói.',
  '        var writableRoot = writable ? (writable.charAt(writable.length - 1) === "/" ? writable : writable + "/") : "";',
  '        var searchPaths = [writableRoot + "res_vn/", writableRoot + "res_common/", "res_vn/", "res_common/"];',
].join("\n");

if (src.indexOf('writableRoot + "res_vn/"') >= 0) {
  console.log("[native-paths] " + file + ": đã có writable trong search path (giữ nguyên)");
  process.exit(0);
}
if (src.indexOf(OLD) < 0) {
  console.error("LỖI: không thấy dòng search path cũ trong " + file + " — main.js mẫu đã đổi, cập nhật native_paths.js");
  process.exit(1);
}
src = src.replace(OLD, NEW);
fs.writeFileSync(file, src);
if (src.indexOf('writableRoot + "res_vn/"') < 0) {
  console.error("LỖI: sửa main.js không thành công");
  process.exit(1);
}
console.log("[native-paths] " + file + ": writable/res_<lang>/ được tìm trước code trong gói");
