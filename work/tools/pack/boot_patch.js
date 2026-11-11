#!/usr/bin/env node
// J145 — thay khối iosBoot (bộ nạp code lúc khởi động) trong main.js bằng bản chuẩn ios_boot.js.
//   node work/tools/pack/boot_patch.js <main.js>          # sửa tại chỗ
//   node work/tools/pack/boot_patch.js --check <main.js>  # chỉ kiểm, khác ⇒ exit 1
// Gói thật dùng main.js NATIVE lấy từ IPA (pack.sh) nên bộ nạp cũ vẫn nằm trong gói nếu không vá.
var fs = require("fs");
var path = require("path");

var CANON = path.join(__dirname, "ios_boot.js");
var canon = fs.readFileSync(CANON, "utf8").replace(/\s+$/, "\n");
var canonLines = canon.split("\n");

var args = process.argv.slice(2);
var check = args[0] === "--check";
var target = check ? args[1] : args[0];
if (!target) { console.error("usage: boot_patch.js [--check] <main.js>"); process.exit(2); }

var lines = fs.readFileSync(target, "utf8").split("\n");
var start = -1;
for (var i = 0; i < lines.length; i++) {
    if (/^var iosBoot\s*=\s*\{/.test(lines[i])) { start = i; break; }
}
if (start < 0) { console.error("FAIL: " + target + " không có khối 'var iosBoot = {'"); process.exit(1); }
var end = -1;
for (var j = start + 1; j < lines.length; j++) {
    if (/^\};$/.test(lines[j])) { end = j; break; }
}
if (end < 0) { console.error("FAIL: " + target + " không thấy dòng kết thúc '};' của iosBoot"); process.exit(1); }
// Gộp cả các dòng chú thích ngay trên khối (chú thích chuẩn nằm trong ios_boot.js).
while (start > 0 && /^\/\//.test(lines[start - 1])) start--;

var current = lines.slice(start, end + 1).join("\n");
if (check) {
    if (current === canon.replace(/\n$/, "")) { console.log("OK: " + target + " khớp ios_boot.js"); process.exit(0); }
    console.error("FAIL: " + target + " KHÁC ios_boot.js (nạp theo lô / màn chờ chưa được vá)");
    process.exit(1);
}

var out = lines.slice(0, start).concat(canonLines, lines.slice(end + 1)).join("\n");
fs.writeFileSync(target, out);
console.log("OK: vá iosBoot trong " + target + " (dòng " + (start + 1) + "-" + (end + 1) + ")");
