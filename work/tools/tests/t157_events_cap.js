// T157 — trần số sự kiện events.json. VPS 12/11 có 244 sự kiện; trần cũ 200 làm game từ chối cả file.
// Chạy: node work/tools/tests/t157_events_cap.js   (thuần Node, không cần DB)
const path = require("path");
const ESCH = require(path.join(__dirname, "../../server/events_schema"));
const RAW = require(path.join(__dirname, "../../server/data/events.json"));

let fail = 0;
const check = (name, ok, extra) => {
  console.log((ok ? "PASS  " : "FAIL  ") + name + (extra ? " — " + extra : ""));
  if (!ok) fail += 1;
};

// Nhân bản sự kiện hợp lệ (giữ kind/types/cửa sổ/quà), đổi id để không trùng.
const make = (n) => {
  const base = RAW.events;
  const maxId = Math.max(...base.map((e) => Number(e.id)));
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const src = base[i % base.length];
    out.push(Object.assign({}, src, { id: maxId + 1 + i }));
  }
  return out;
};
const doc = (events) => Object.assign({}, RAW, { events });

check("MAX_EVENTS = 500", ESCH.MAX_EVENTS === 500, "MAX_EVENTS=" + ESCH.MAX_EVENTS);
const base = ESCH.validate(doc(make(RAW.events.length)));
check("file gốc hiện tại: 0 lỗi", base.errors.length === 0, base.errors.slice(0, 3).join(" | "));

const v244 = ESCH.validate(doc(make(244)));
check("244 sự kiện hợp lệ ⇒ 0 lỗi", v244.errors.length === 0, v244.errors.slice(0, 3).join(" | "));

const vMax = ESCH.validate(doc(make(ESCH.MAX_EVENTS)));
check("đúng MAX_EVENTS ⇒ 0 lỗi số lượng", !vMax.errors.some((e) => e.indexOf("tối đa") >= 0));

const vOver = ESCH.validate(doc(make(ESCH.MAX_EVENTS + 1)));
check("MAX_EVENTS+1 ⇒ có lỗi 'tối đa'", vOver.errors.some((e) => e.indexOf("tối đa " + ESCH.MAX_EVENTS) >= 0),
  vOver.errors.slice(0, 2).join(" | "));

console.log(fail ? "KẾT QUẢ: " + fail + " FAIL" : "KẾT QUẢ: tất cả PASS");
process.exit(fail ? 1 : 0);
