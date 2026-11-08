// T56 — canh bài học ★ LAG (work/tools/dsh/LESSONS.md): KHÔNG gỡ log đo thời gian ([login]/[trace]/[slow]/[ws] mở,
// TRACE_LOGIN_MS) trong work/server/index.js — đó là thứ duy nhất đo được lag trên điện thoại (JSC iOS, không JIT).
// KHÔNG bỏ bản sửa O(N) T55 (chỉ đẩy sendFullState khi NỐI LẠI) và T56 (setAllTactics một lượt + _tacticMap).
// Chạy: node work/tools/tests/t56_perf_trace_guard.js — không cần mock/DB, chỉ đọc chuỗi nguồn.
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..", "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

const index = read("work/server/index.js");
const login = read("work/client/src/modules/login/LoginLogic.js");
const player = read("work/client/src/baseModel/Player.js");

const checks = [
  ["index.js: log [login] sid=", () => index.includes('"[login] sid="')],
  ["index.js: log [trace] pid=", () => index.includes('"[trace] pid="')],
  ["index.js: log [slow] ", () => index.includes('"[slow] "')],
  ["index.js: log [ws] mở", () => index.includes('"[ws] mở')],
  ["index.js: TRACE_LOGIN_MS", () => index.includes("TRACE_LOGIN_MS")],
  ["index.js: sendFullState chỉ khi nối lại (params[2] > 0)",
    () => /returning\s*&&\s*Number\(params[^)]*\[2\]\)\s*>\s*0/.test(index)],
  ["LoginLogic.js: gamePlayer.setAllTactics(", () => login.includes("gamePlayer.setAllTactics(")],
  ["Player.js: setAllTactics:", () => player.includes("setAllTactics:")],
  ["Player.js: _tacticMap", () => player.includes("_tacticMap")],
];

let pass = 0, fail = 0;
for (const [name, fn] of checks) {
  let ok = false;
  try { ok = !!fn(); } catch (e) { ok = false; }
  if (ok) pass++; else fail++;
  console.log((ok ? "PASS " : "FAIL ") + name);
}
console.log("TỔNG: " + pass + " PASS / " + fail + " FAIL");
process.exit(fail ? 1 : 0);
