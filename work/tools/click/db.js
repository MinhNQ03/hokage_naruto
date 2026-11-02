// Chạy SQL trên DB TEST của một slot (schema riêng `c<slot>`) — công cụ nội bộ của click kit.
//
//   node work/tools/click/db.js --slot 1 --sql "SELECT count(*) FROM characters"
//   node work/tools/click/db.js --slot 1 --create            # DROP + CREATE schema của slot
//   node work/tools/click/db.js --slot 1 --query-file q.sql  # nhiều câu, in kết quả câu cuối
//
// Luật cứng (sự cố T12a): PGDATABASE phải kết thúc bằng `_test`; không bao giờ nối DB `ninja`.
// Không tự đọc db.env để lấy DATABASE — db.env của người dùng trỏ DB `ninja`, chỉ dùng nó cho
// host/port/user/password (qua work/server/db/config.js).
const fs = require("fs");
const path = require("path");

const argv = process.argv.slice(2);
const opt = {};
for (let i = 0; i < argv.length; i += 1) {
  const a = argv[i];
  if (a.startsWith("--")) {
    const k = a.slice(2);
    const v = argv[i + 1] && !String(argv[i + 1]).startsWith("--") ? argv[++i] : "1";
    opt[k] = v;
  }
}
const slot = Number(opt.slot || process.env.CLICK_SLOT || 1);
const SCHEMA = opt.schema || process.env.GAME_TEST_SCHEMA || ("c" + slot);
const DIR = __dirname;
const DB = String(opt.db || process.env.PGDATABASE || "ninja_test");
if (!/_test$/.test(DB)) {
  console.error("db.js: chỉ dùng DB *_test (PGDATABASE=" + DB + ") — đặt PGDATABASE=ninja_test");
  process.exit(2);
}
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
if (!process.env.PGAPPNAME) process.env.PGAPPNAME = "click-kit";

const { pool } = require(path.join(__dirname, "../../server/db/config"));

const sqlText = opt.sql || (opt["query-file"] ? fs.readFileSync(opt["query-file"], "utf8") : "");
let params = [];
if (opt.params) { try { params = JSON.parse(opt.params); } catch (e) { console.error("--params phải là JSON"); process.exit(2); } }

(async () => {
  try {
    if (opt.create) {
      await pool.query("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
      await pool.query("CREATE SCHEMA " + SCHEMA);
      console.log(JSON.stringify({ schema: SCHEMA, created: true }));
    } else if (sqlText) {
      const statements = sqlText.split(";\n").map((s) => s.trim()).filter(Boolean);
      let last = null;
      for (const s of statements.length ? statements : [sqlText]) {
        last = await pool.query(s, params);
      }
      console.log(JSON.stringify((last && last.rows) || [], null, 2));
    } else {
      console.error("dùng --sql / --create / --query-file");
      process.exit(2);
    }
  } catch (e) {
    console.error("LỖI SQL: " + e.message);
    process.exit(1);
  } finally {
    await pool.end().catch(() => {});
  }
})();
