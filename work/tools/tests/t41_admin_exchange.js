// T41: kiểm hai hàm đổi thưởng (types 15) của trang admin Chu kỳ — exchangeParse / exchangeBuild.
// t7b.js có code chạm `window` lúc nạp nên không require được trong node: đọc file, cắt đúng 2 hàm bằng regex, chạy trong vm.
// Chạy: node work/tools/tests/t41_admin_exchange.js   (exit 1 nếu có ca FAIL)
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const SRC = path.resolve(__dirname, "../../admin/public/t7b.js");
const text = fs.readFileSync(SRC, "utf8");
const m = text.match(/function exchangeParse\([\s\S]*?\n}\n[\s\S]*?function exchangeBuild\([\s\S]*?\n}\n/);
if (!m) { console.log("FAIL: không tìm thấy exchangeParse/exchangeBuild trong t7b.js"); process.exit(1); }
const sandbox = {};
vm.runInNewContext(m[0] + "\n;this.exchangeParse = exchangeParse; this.exchangeBuild = exchangeBuild;", sandbox);
const { exchangeParse, exchangeBuild } = sandbox;

let pass = 0, fail = 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function check(name, fn) {
  try {
    const r = fn();
    if (r === true) { pass++; console.log("PASS " + name); }
    else { fail++; console.log("FAIL " + name + " — " + r); }
  } catch (e) { fail++; console.log("FAIL " + name + " — ném lỗi: " + e.message); }
}

check("parse \"10;0;1,10430,100\"", () => {
  const p = exchangeParse("10;0;1,10430,100");
  const want = { times: 10, vip: 0, items: [{ type: 1, item_id: 10430, amount: 100 }] };
  return same(p, want) ? true : "được " + JSON.stringify(p);
});
check("build lại \"10;0;1,10430,100\"", () => {
  const got = exchangeBuild({ times: 10, vip: 0, items: [{ type: 1, item_id: 10430, amount: 100 }] });
  return got === "10;0;1,10430,100" ? true : "được " + got;
});
check("round-trip \"5;3;1,10430,100-3,0,50000\"", () => {
  const s = "5;3;1,10430,100-3,0,50000";
  const p = exchangeParse(s);
  if (p.items.length !== 2) return "số vật phẩm " + p.items.length;
  const b = exchangeBuild(p);
  return b === s ? true : "build ra " + b;
});
check("chuỗi rỗng ⇒ {times:1,vip:0,items:[]}, không ném lỗi", () => {
  const p = exchangeParse("");
  return same(p, { times: 1, vip: 0, items: [] }) ? true : "được " + JSON.stringify(p);
});
check("build không có vật phẩm không ném lỗi", () => {
  const b = exchangeBuild({ times: 1, vip: 0, items: [] });
  return b === "1;0;" ? true : "được " + b;
});
check("build ô nhập rỗng (chuỗi) dùng mặc định", () => {
  const b = exchangeBuild({ times: "", vip: "", items: [{ type: 3, item_id: 0, amount: "50" }] });
  return b === "1;0;3,0,50" ? true : "được " + b;
});

console.log("TỔNG: " + pass + " PASS / " + fail + " FAIL");
process.exit(fail ? 1 : 0);
