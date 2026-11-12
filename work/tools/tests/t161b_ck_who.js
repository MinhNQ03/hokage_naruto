// T161b — đối chiếu tên OCR với tài khoản thật: fixName (thuần) + ca kiểm tĩnh route/gọi API.
// Chạy: node work/tools/tests/t161b_ck_who.js   (không cần DB/server)
const path = require("path");
const fs = require("fs");

const ROOT = path.join(__dirname, "../..");
const ADMIN = path.join(ROOT, "admin");
const { fixName } = require(path.join(ADMIN, "public/ck_parse.js"));

let fail = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fail += 1; };

check(fixName("Linhi902", "Linh1902") === "Linh1902", "fixName: 'Linhi902' → 'Linh1902' (i→1)");
check(fixName("abc", "Linh1902") === null, "fixName: 'abc' ≠ 'Linh1902' ⇒ null");
check(fixName("Linh1902", "Linh1902") === "Linh1902", "fixName: khớp đúng ⇒ tên thật");
check(fixName("LINH1902", "Linh1902") === "Linh1902", "fixName: khác hoa/thường ⇒ tên thật");
check(fixName("Linh19O2", "Linh1902") === "Linh1902", "fixName: O→0 ⇒ tên thật");
check(fixName("Lin1902", "Linh1902") === "Linh1902", "fixName: thiếu 1 ký tự (lev 1) ⇒ tên thật");
check(fixName("Linh1902", "") === null && fixName("", "Linh1902") === null, "fixName: rỗng ⇒ null");

const server = fs.readFileSync(path.join(ADMIN, "server.js"), "utf8");
check(/\["GET", \/\^\\\/api\\\/rechargephoto\\\/who\$\/, rechargephoto\.who, "viewer"\]/.test(server), "server.js: route GET /api/rechargephoto/who (viewer)");

const rp = fs.readFileSync(path.join(ADMIN, "public/rechargephoto.js"), "utf8");
check(rp.includes('"/api/rechargephoto/who?id="'), "rechargephoto.js: gọi /api/rechargephoto/who");

const api = fs.readFileSync(path.join(ADMIN, "api/rechargephoto.js"), "utf8");
check(/module\.exports = \{[^}]*\bwho\b/.test(api), "api/rechargephoto.js: export who");

console.log(fail ? "KẾT QUẢ: " + fail + " FAIL" : "KẾT QUẢ: tất cả PASS");
process.exit(fail ? 1 : 0);
