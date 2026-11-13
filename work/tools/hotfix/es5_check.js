#!/usr/bin/env node
// Chặn cú pháp ES6+ trong JS client trước khi đóng cập nhật nóng: engine native (SpiderMonkey cũ của
// cocos2d-x trên iOS/Android) không chạy let/const/=>/template/class/... trong khi Chrome vẫn chạy ⇒
// "web xanh, điện thoại đơ" (T96). Bỏ chuỗi + chú thích rồi tìm token cấm.
//   node es5_check.js <file.js> [...]       → exit 1 khi có vi phạm, in file:dòng
const fs = require("fs");
const BAD = [
  [/(^|[^\w$.])let\s+[\w$[{]/, "let"], [/(^|[^\w$.])const\s+[\w$[{]/, "const"], [/=>/, "=>"],
  [/`/, "template string"], [/(^|[^\w$.])class\s+[\w$]+\s*(extends|\{)/, "class"], [/\.\.\.[\w$[{(]/, "spread/rest"],
  [/(^|[^\w$.])async\s+function/, "async"], [/(^|[^\w$.])await\s/, "await"], [/\?\./, "?."], [/\?\?/, "??"],
];
function strip(src) {
  let out = "", i = 0, q = null;
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (q) { if (c === "\\") { out += "  "; i += 2; continue; } if (c === q) { q = null; out += c; } else out += c === "\n" ? "\n" : " "; i++; continue; }
    if (c === "/" && n === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (c === "/" && n === "*") { const e = src.indexOf("*/", i + 2); const blk = src.slice(i, e < 0 ? src.length : e + 2); out += blk.replace(/[^\n]/g, " "); i += blk.length; continue; }
    if (c === '"' || c === "'") { q = c; out += c; i++; continue; }
    out += c; i++;
  }
  return out;
}
let bad = 0;
for (const f of process.argv.slice(2)) {
  if (!/\.js$/.test(f)) continue;
  strip(fs.readFileSync(f, "utf8")).split("\n").forEach((line, k) => {
    for (const [re, name] of BAD) if (re.test(line)) { console.log(`${f}:${k + 1}: ${name}`); bad++; }
  });
}
if (bad) { console.log(`ES5: ${bad} vi phạm — sửa trước khi đóng cập nhật nóng`); process.exit(1); }
console.log("ES5: OK");
