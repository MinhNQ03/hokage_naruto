// T160 — sự kiện nạp tích luỹ (types 1) "1,<usd>": client phải nhận mốc <usd> (không phải "1").
// Bug 12/11: client đọc conditions[0] = "1" ⇒ hiện "400/1", bấm nhận thì server từ chối "400/800".
// Chạy: node work/tools/tests/t160_recharge_cond.js   (thuần Node, không cần DB/server)
const path = require("path");
const fs = require("fs");
const os = require("os");

// Bản sao file sự kiện có 3 dòng thử, nạp qua GAME_EVENTS_FILE (không đụng events.json thật).
const REAL = require(path.join(__dirname, "../../server/data/events.json"));
const base = REAL.events.find((e) => Number(e.types) === 1);
const other = REAL.events.find((e) => Number(e.types) === 16) || base;
const maxId = Math.max(...REAL.events.map((e) => Number(e.id)));
const mk = (id, src, conditions, types) => Object.assign({}, src, { id, conditions, types });
const A = mk(maxId + 1, base, "1,500", 1);
const B = mk(maxId + 2, base, "20", 1);
const C = mk(maxId + 3, other, "1,5", 16);
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "t160-")), "events.json");
fs.writeFileSync(tmp, JSON.stringify(Object.assign({}, REAL, { events: REAL.events.concat([A, B, C]) })));
process.env.GAME_EVENTS_FILE = tmp;

const ACT = require(path.join(__dirname, "../../server/activity_store"));

let fail = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fail += 1; };

const out = ACT.eventsForClient(Math.floor(Date.now() / 1000));
const flat = Object.values(out).reduce((a, b) => a.concat(b), []);
const find = (id) => flat.find((e) => Number(e.id) === id);

check(!!find(A.id), "sự kiện thử 'types 1 1,500' được nạp");
check(find(A.id) && find(A.id).conditions === "500", "types 1 \"1,500\" ⇒ client nhận conditions \"500\" (thực tế " + (find(A.id) || {}).conditions + ")");
check(find(B.id) && find(B.id).conditions === "20", "types 1 \"20\" (lịch cũ) ⇒ giữ \"20\" (thực tế " + (find(B.id) || {}).conditions + ")");
check(find(C.id) && find(C.id).conditions === "1,5", "types 16 \"1,5\" (không phải nạp) ⇒ giữ \"1,5\" (thực tế " + (find(C.id) || {}).conditions + ")");

// Test WS (ReceivedEventAward mốc 500 với nạp 400 ⇒ từ chối) cần server chạy với GAME_EVENTS_FILE này —
// chưa làm trong T160; kiểm chặn server bằng code: handler cond[1] đã có sẵn ở zz_events.js:303-315.

console.log(fail ? "KẾT QUẢ: " + fail + " FAIL" : "KẾT QUẢ: tất cả PASS");
process.exit(fail ? 1 : 0);
