// T175 — mốc cùng nhóm dùng CHUNG tiến độ (activity_store.processOf).
// Bug (ảnh người chơi id25): admin thêm mốc mới "Gold Spent" 300M giữa chu kỳ ⇒ tiến độ mốc mới đếm
// từ 0 (53.135.325) trong khi mốc cũ đã 200.985.525 ⇒ không nhận được mốc 200M.
// Sửa: processOf nhánh "còn lại" lấy MAX tiến độ các sự kiện cùng kind + types + cửa sổ chu kỳ.
// Chạy: node work/tools/tests/t175_tier_shared.js   (thuần Node, không cần DB/server)
const path = require("path");
const fs = require("fs");
const os = require("os");

const REAL = require(path.join(__dirname, "../../server/data/events.json"));
const src = REAL.events.find((e) => Number(e.types) === 6) || REAL.events[0];
const other = REAL.events.find((e) => Number(e.kind) !== Number(src.kind)) || src;
const maxId = Math.max(...REAL.events.map((e) => Number(e.id)));
const mk = (id, base, over) => Object.assign({}, base, { id }, over);
const OLD = mk(maxId + 1, src, { types: 6, kind: src.kind });
const NEW = mk(maxId + 2, src, { types: 6, kind: src.kind });
const K2 = mk(maxId + 3, src, { types: 6, kind: other.kind === src.kind ? src.kind + 1 : other.kind });
const T2 = mk(maxId + 4, src, { types: 5, kind: src.kind });
const X1 = mk(maxId + 5, src, { types: 15, kind: src.kind, conditions: "5;0;1,1,1" });
const X2 = mk(maxId + 6, src, { types: 15, kind: src.kind, conditions: "5;0;1,1,1" });
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "t175-")), "events.json");
fs.writeFileSync(tmp, JSON.stringify(Object.assign({}, REAL, { events: REAL.events.concat([OLD, NEW, K2, T2, X1, X2]) })));
process.env.GAME_EVENTS_FILE = tmp;

const ACT = require(path.join(__dirname, "../../server/activity_store"));

let fail = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fail += 1; };
const A = (id) => ACT.activityById(id);

check(!!A(OLD.id) && !!A(NEW.id) && !!A(K2.id) && !!A(T2.id), "4 sự kiện thử được nạp");
const p = { [OLD.id]: 200985525, [NEW.id]: 53135325, [K2.id]: 7, [T2.id]: 9 };

check(ACT.processOf(A(NEW.id), p) === 200985525, "mốc mới cùng kind/types ⇒ nhận tiến độ mốc cũ 200985525");
check(ACT.processOf(A(OLD.id), p) === 200985525, "mốc cũ giữ nguyên 200985525");
check(ACT.processOf(A(K2.id), p) === 7, "khác kind ⇒ không bị ảnh hưởng (7)");
check(ACT.processOf(A(T2.id), p) === 9, "khác types ⇒ không bị ảnh hưởng (9)");
check(ACT.processOf(A(NEW.id), { [OLD.id]: 0, [NEW.id]: 53135325 }) === 53135325, "không có mốc cũ tiến độ cao hơn ⇒ giữ đúng của mình");
check(ACT.processOf(A(X2.id), { [X1.id]: 3, [X2.id]: 0 }) === 0, "types 15 (đổi thưởng) các mục độc lập ⇒ không gộp (0)");

console.log(fail ? "KẾT QUẢ: FAIL (" + fail + ")" : "KẾT QUẢ: PASS");
process.exit(fail ? 1 : 0);
