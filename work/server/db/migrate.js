// Runs db/migrations/*.sql files not yet applied, each inside its own transaction,
// tracking applied files in schema_migrations. Usage: node db/migrate.js
const fs = require("fs");
const path = require("path");
const { pool, cfg } = require("./config");

const quoteIdent = (s) => '"' + String(s).replace(/"/g, '""') + '"';

// The isolated schema (first entry of search_path) must be able to resolve the `citext` type the
// migrations use. The extension itself can only be installed once per database (it lives in public),
// so an isolated schema gets an equivalent shim: case-insensitive text (ICU, deterministic = false),
// which is what citext does for equality and UNIQUE constraints.
async function ensureCitext(client, schema) {
  const here = await client.query(
    "select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname = $1 and t.typname = 'citext'",
    [schema]
  );
  if (here.rowCount) return;
  const inPublic = await client.query(
    "select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname = 'public' and t.typname = 'citext'"
  );
  if (!inPublic.rowCount) return; // 001_init.sql installs the real extension itself
  await client.query("CREATE COLLATION IF NOT EXISTS citext_ci (provider = icu, locale = 'und-u-ks-level2', deterministic = false)");
  await client.query("CREATE DOMAIN citext AS text COLLATE citext_ci");
  console.log("schema " + schema + ": tạo shim citext (extension nằm ở public)");
}

// Tables a migration declares, so the run can prove they really landed in the isolated schema.
function declaredTables(sql) {
  const out = [];
  const re = /CREATE TABLE IF NOT EXISTS\s+([a-z_][a-z0-9_]*)/gi;
  let m;
  while ((m = re.exec(sql))) out.push(m[1]);
  return out;
}

async function migrate() {
  const client = await pool.connect();
  try {
    // Print where the tables land: a worktree keeps its data in its own schema (PGOPTIONS=-c search_path=<x>).
    const sc = await client.query("select current_schema() as s, current_setting('search_path') as p");
    console.log("schema: " + sc.rows[0].s + " (search_path=" + sc.rows[0].p + ")");
    // DDL is pinned to the isolated schema. With a shared path ("j5, public") CREATE TABLE IF NOT
    // EXISTS would silently skip every table public already has and the server would then read another
    // worktree's rows; the pin + the check below make that impossible.
    const schema = sc.rows[0].s;
    if (schema && schema !== "public") {
      await client.query("SET search_path TO " + quoteIdent(schema));
      await ensureCitext(client, schema);
    }
    await client.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         version text PRIMARY KEY,
         applied_at timestamptz NOT NULL DEFAULT now()
       )`
    );
    const dir = path.join(__dirname, "migrations");
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    let applied = 0;
    for (const f of files) {
      const { rowCount } = await client.query("SELECT 1 FROM schema_migrations WHERE version = $1", [f]);
      if (rowCount) continue;
      await client.query("BEGIN");
      try {
        await client.query(fs.readFileSync(path.join(dir, f), "utf8"));
        await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [f]);
        await client.query("COMMIT");
        console.log("applied " + f);
        applied += 1;
      } catch (e) {
        await client.query("ROLLBACK");
        throw new Error(f + ": " + e.message);
      }
    }
    // Proof: every table the migration files declare exists in the isolated schema.
    if (schema && schema !== "public") {
      const want = new Set();
      for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
        for (const t of declaredTables(fs.readFileSync(path.join(dir, f), "utf8"))) want.add(t);
      }
      const have = new Set((await client.query("select table_name from information_schema.tables where table_schema = $1", [schema])).rows.map((r) => r.table_name));
      const missing = [...want].filter((t) => !have.has(t));
      if (missing.length) throw new Error("bảng không nằm trong schema " + schema + ": " + missing.join(", "));
      console.log("schema check: " + want.size + " bảng của migration đều nằm trong " + schema);
    }
    console.log("migrations up to date (" + files.length + " file(s), " + applied + " applied) on " + cfg.PGDATABASE + "." + schema);
  } finally {
    client.release();
  }
}

if (require.main === module) {
  migrate()
    .then(() => process.exit(0))
    .catch((e) => {
      console.error("migration failed: " + e.message);
      process.exit(1);
    });
}

module.exports = { migrate };
