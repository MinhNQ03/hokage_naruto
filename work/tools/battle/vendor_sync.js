'use strict';
// T45b: chép ĐÚNG các file engine mà server/battle/engine_node.js nạp từ work/client vào work/server/battle/vendor/
// (VPS không có work/client). Chạy sau MỖI lần sửa file engine trong client: node work/tools/battle/vendor_sync.js
// Danh sách lấy từ chính engine_node.VENDOR_FILES (không chép tay). Test t45v canh md5.
const fs = require('fs');
const path = require('path');
const E = require('../../server/battle/engine_node');
let n = 0;
for (const [rel, src] of E.VENDOR_FILES) {
  const dst = path.join(E.VENDOR, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  const b = fs.readFileSync(src);
  if (!fs.existsSync(dst) || !fs.readFileSync(dst).equals(b)) { fs.writeFileSync(dst, b); n++; }
}
console.log('vendor_sync: ' + E.VENDOR_FILES.length + ' file, cập nhật ' + n);
