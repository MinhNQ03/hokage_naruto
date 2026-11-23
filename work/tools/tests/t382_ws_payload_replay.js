// J382: giới hạn gói WS (J379) phải chứa được biên bản trận lớn nhất server chấp nhận (ArenaFightReport).
// 1 MB đã cắt socket ~10% trận PK trên prod (RangeError: Max payload size exceeded).
const path = require("path");
const SRV = path.join(__dirname, "..", "..", "server");
const SEC = require(path.join(SRV, "security.js"));
const R = require(path.join(SRV, "arena_replay.js"));
let ok = 0, bad = 0;
const check = (c, m) => { if (c) { ok++; console.log("PASS " + m); } else { bad++; console.log("FAIL " + m); } };
const lim = SEC.LIMITS.wsMaxPayload;
check(lim >= 2 * R.MAX_RECORD, "wsMaxPayload " + lim + " >= 2 × MAX_RECORD " + R.MAX_RECORD);
check(lim <= 16 * 1024 * 1024, "wsMaxPayload vẫn chặn gói khổng lồ (<= 16 MB)");
// Gói ArenaFightReport với biên bản đúng MAX_RECORD, chuỗi có ký tự cần escape, vẫn lọt giới hạn.
const rec = ("{\"a\":\"x\\\"y\"}").repeat(Math.ceil(R.MAX_RECORD / 13)).slice(0, R.MAX_RECORD);
const pkg = JSON.stringify({ func_name: "ArenaFightReport", params: [1, 1, 123, rec] });
check(Buffer.byteLength(pkg) <= lim, "gói biên bản tối đa (" + Buffer.byteLength(pkg) + " B) lọt giới hạn");
console.log(bad ? "FAIL " + bad : "PASS " + ok + "/" + ok);
process.exit(bad ? 1 : 0);
