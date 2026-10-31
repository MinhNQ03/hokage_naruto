// Kiểm migration trên schema sạch và trên schema chỉ có 001+002 của master (review T7a, điểm b).
//   PGDATABASE=ninja_test node work/admin/test/migrate_check.js > work/tools/reports/T7a/migrate_check.log
// Không đụng bảng ở schema public của DB đang dùng: mỗi kịch bản chạy trong schema riêng rồi DROP.
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
const { Client } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../server/db/config"));
// Schema suy ra từ MOCK_PORT của job (work/tools/ports.js): nhiều job chạy song song, không hard-code.
const PORTS = require("../../tools/ports");

const MIGRATE = path.join(__dirname, "../../server/db/migrate.js");
const DIR = path.join(__dirname, "../../server/db/migrations");
const A = PORTS.schema("migrate_fresh");    // schema sạch: chạy đủ 001..
const B = PORTS.schema("migrate_master");   // đã có 001+002 của master: chỉ còn 003/004

let pass = 0;
let fail = 0;
const check = (name, cond, detail) => {
  if (cond) { pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { fail += 1; console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
  return !!cond;
};

function client(schema) {
  const cfg = {
    host: dbcfg.cfg.PGHOST || "127.0.0.1",
    port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: dbcfg.cfg.PGDATABASE,
    user: dbcfg.cfg.PGUSER,
    password: dbcfg.cfg.PGPASSWORD,
  };
  // "schema,public": bảng mới tạo trong schema riêng, còn type citext của T5a nằm ở public.
  if (schema) cfg.options = "-c search_path=" + schema + ",public";
  return new Client(cfg);
}

async function withClient(schema, fn) {
  const c = client(schema);
  await c.connect();
  try { return await fn(c); } finally { await c.end(); }
}

function migrate(schema) {
  try {
    return execFileSync(process.execPath, [MIGRATE], {
      env: Object.assign({}, process.env, { PGOPTIONS: "-c search_path=" + schema + ",public" }),
      encoding: "utf8",
      timeout: 120000,
    }).trim();
  } catch (e) {
    return "EXIT " + e.status + "\n" + String(e.stdout || "") + String(e.stderr || "");
  }
}

async function tables(schema) {
  return withClient(schema, async (c) => {
    const r = await c.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = $1 ORDER BY 1", [schema]);
    return r.rows.map((x) => x.table_name);
  });
}

async function applied(schema) {
  return withClient(schema, async (c) => {
    try {
      const r = await c.query("SELECT version FROM schema_migrations ORDER BY 1");
      return r.rows.map((x) => x.version);
    } catch (e) { return []; }
  });
}

async function resetSchema(schema) {
  await withClient(null, (c) => c.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE"));
  await withClient(null, (c) => c.query("CREATE SCHEMA " + schema));
}

(async () => {
  console.log("DB: " + dbcfg.cfg.PGDATABASE + " · migration: " + fs.readdirSync(DIR).sort().join(", "));

  // ---------- A. schema sạch ----------
  await resetSchema(A);
  console.log("\n== A. schema sạch " + A + " ==");
  const outA = migrate(A);
  console.log(outA);
  const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort();
  check("A: chạy đủ " + files.length + " migration trên schema sạch", /migrations up to date/.test(outA) && !/EXIT|failed/.test(outA), outA.split("\n").pop());
  const tA = await tables(A);
  check("A: có đủ bảng admin + ledger + characters", ["admin_users", "admin_sessions", "admin_audit_log", "admin_pending_changes", "ledger", "characters", "accounts"]
    .every((t) => tA.indexOf(t) >= 0), tA.join(" "));
  const aA = await applied(A);
  check("A: schema_migrations ghi đủ 4 file", aA.length === files.length && aA.indexOf("003_admin.sql") >= 0 && aA.indexOf("004_admin_pending.sql") >= 0, aA.join(", "));
  const colA = await withClient(A, (c) => c.query(
    "SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = 'characters' AND column_name = 'online_at'", [A]));
  check("A: characters có cột online_at", colA.rowCount === 1);
  const ledA = await withClient(A, (c) => c.query(
    "SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = 'ledger' AND column_name IN ('source','admin_id')", [A]));
  check("A: dùng bảng ledger của T5b (có source + admin_id), không tạo bảng thứ hai", ledA.rowCount === 2 &&
    tA.filter((t) => /^ledger/.test(t)).length === 1, tA.filter((t) => /^ledger/.test(t)).join(","));

  // ---------- B. schema đã có 001+002 của master ----------
  await resetSchema(B);
  console.log("\n== B. schema đã có 001+002 của master: " + B + " ==");
  for (const f of ["001_init.sql", "002_character_name_not_unique.sql"]) {
    const sql = fs.readFileSync(path.join(DIR, f), "utf8");
    await withClient(B, (c) => c.query(sql));
    await withClient(B, (c) => c.query("CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())"));
    await withClient(B, (c) => c.query("INSERT INTO schema_migrations (version) VALUES ($1)", [f]));
    console.log("đã áp " + f + " như master");
  }
  const outB = migrate(B);
  console.log(outB);
  check("B: chỉ áp 2 migration admin (003+004)", /applied 003_admin\.sql/.test(outB) && /applied 004_admin_pending\.sql/.test(outB) && !/applied 001|applied 002_character/.test(outB), outB.split("\n").filter((l) => /applied/.test(l)).join(" | "));
  const tB = await tables(B);
  check("B: bảng admin có mặt sau khi áp", ["admin_users", "admin_sessions", "admin_pending_changes"].every((t) => tB.indexOf(t) >= 0), tB.join(" "));
  const aB = await applied(B);
  check("B: schema_migrations có 001,002,003,004", aB.length === 4 && aB.indexOf("002_character_name_not_unique.sql") >= 0, aB.join(", "));

  // ---------- C. DB đang dùng (ninja_test) — phải idempotent ----------
  console.log("\n== C. DB hiện tại (public) — chạy lại phải không áp gì mới ==");
  const outC = migrate(null);
  console.log(outC);
  check("C: chạy lại không lỗi", !/EXIT|failed/.test(outC), outC.split("\n").pop());

  // dọn schema kiểm tra
  await withClient(null, (c) => c.query("DROP SCHEMA IF EXISTS " + A + " CASCADE"));
  await withClient(null, (c) => c.query("DROP SCHEMA IF EXISTS " + B + " CASCADE"));
  console.log("\nđã DROP schema kiểm tra " + A + ", " + B);
  console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
  process.exit(fail ? 1 : 0);
})().catch(async (e) => {
  console.error("LỖI: " + e.message);
  process.exit(1);
});
