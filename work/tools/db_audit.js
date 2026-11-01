// db_audit.js — giữ lớp lỗi "test/tool tự kết nối Postgres vào NHẦM database" (T12a, 12h 1/11).
//
// Sự cố thật: `tests/t11i_beast.js` (và nhiều tool cùng kiểu) mở client `pg` bằng
// `cfg.PGDATABASE`, mà `~/.config/ninja-game/db.env` đặt `PGDATABASE=ninja` (DB NGƯỜI DÙNG), trong khi
// tiến trình mock con lại nhận `process.env.PGDATABASE || "ninja_test"`. Chạy test mà quên biến môi
// trường ⇒ DROP/CREATE SCHEMA + `UPDATE characters` + `INSERT character_items` chạm DB thật (đã xảy ra:
// 2 nhân vật id 40/41 trong `ninja` bị đổi vàng/đá/VIP, đã khôi phục từ backup — xem reports/T12a.md).
// Cùng họ với luật "tool/test không được trỏ cứng cổng 8899": mọi kết nối DB của test phải đi qua
// `tools/ports.js testDatabase()` (mặc định `ninja_test`, TỪ CHỐI DB không kết thúc bằng `_test`).
//
// Quét TĨNH, tự liệt kê mọi file trong work/tools (trừ reports/), không danh sách tự chọn:
//   A. `database: cfg.PGDATABASE` / `database: dbcfg.cfg.PGDATABASE`  → phải có `testDatabase(` hoặc
//      một guard `_test` trong cùng file.
//   B. `"-d", cfg.PGDATABASE` (psql)                                  → như A.
//   C. hằng `PGDATABASE: "ninja"` / `PGDATABASE || "ninja"`           → FAIL thẳng (DB người dùng).
//   D. `DROP SCHEMA` / `CREATE SCHEMA` / `UPDATE characters` / `INSERT INTO` trong file KHÔNG có
//      `testDatabase(` và không có guard `_test`                        → FAIL (nguy cơ chạm DB thật).
// Đối chứng dương: một chuỗi mẫu vi phạm phải bị bắt (in ra ở đầu để thấy phép kiểm "cắn").
//
//   node work/tools/db_audit.js     exit 0 = mọi tool dùng DB *_test
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const SKIP_DIRS = new Set(["reports", "node_modules", ".git"]);
const GUARD = /testDatabase\(|\/_test\$/;

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(path.join(dir, e.name), out); continue; }
    if (e.name.endsWith(".js")) out.push(path.join(dir, e.name));
  }
  return out;
}

const RULES = [
  { id: "A", re: /database:\s*(?:db)?cfg\.(?:cfg\.)?PGDATABASE\b/, why: "client pg chọn DB theo db.env (mặc định `ninja`)" },
  { id: "B", re: /"-d",\s*cfg\.PGDATABASE\b/, why: "psql -d chọn DB theo db.env (mặc định `ninja`)" },
  { id: "C", re: /PGDATABASE\s*(?::|\|\|)\s*"ninja"/, why: "trỏ cứng DB người dùng `ninja`" },
];
const WRITES = /(DROP SCHEMA|CREATE SCHEMA|UPDATE characters|INSERT INTO|DELETE FROM)/;

function scan(files) {
  const bad = [];
  for (const f of files) {
    if (path.basename(f) === "ports.js") continue;
    const src = fs.readFileSync(f, "utf8");
    const guarded = GUARD.test(src);
    const rel = path.relative(ROOT, f);
    for (const r of RULES) {
      if (r.re.test(src) && !guarded) bad.push(`${rel}: [${r.id}] ${r.why}`);
    }
    // D: file có DDL/DML trực tiếp mà không đi qua testDatabase()/_test guard
    if (WRITES.test(src) && /require\([^)]*node_modules\/pg["')]|require\([^)]*pg["')]|psql/.test(src) && !guarded) {
      bad.push(`${rel}: [D] có DDL/DML trực tiếp mà không có testDatabase()/_test guard`);
    }
  }
  return bad;
}

// Đối chứng dương: mẫu vi phạm phải khớp luật (nếu không, phép kiểm đã chết).
const CONTROL = 'const c = new Client({ database: dbcfg.cfg.PGDATABASE }); await c.query("DROP SCHEMA x");';
const controlCaught = RULES[0].re.test(CONTROL) && WRITES.test(CONTROL);

const files = walk(ROOT);
const bad = scan(files);
console.log("db_audit: " + files.length + " file trong work/tools (trừ reports/) · đối chứng dương "
  + (controlCaught ? "bắt đúng mẫu vi phạm" : "KHÔNG bắt được mẫu vi phạm"));
if (!controlCaught) { console.log("FAIL  phép kiểm không cắn — sửa db_audit.js"); process.exit(1); }
for (const b of bad) console.log("FAIL  " + b);
console.log(bad.length ? "db_audit: FAIL " + bad.length + " file"
  : "db_audit: PASS — mọi tool/test tự kết nối DB đều qua ports.testDatabase() (chỉ DB *_test)");
process.exit(bad.length ? 1 : 0);
