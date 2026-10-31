// Runs db/migrations/*.sql files not yet applied, each inside its own transaction,
// tracking applied files in schema_migrations. Usage: node db/migrate.js
const fs = require("fs");
const path = require("path");
const { pool, cfg } = require("./config");

async function migrate() {
  const client = await pool.connect();
  try {
    // Print where the tables land: a worktree keeps its data in its own schema (PGOPTIONS=-c search_path=<x>).
    const sc = await client.query("select current_schema() as s, current_setting('search_path') as p");
    console.log("schema: " + sc.rows[0].s + " (search_path=" + sc.rows[0].p + ")");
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
    console.log("migrations up to date (" + files.length + " file(s), " + applied + " applied) on " + cfg.PGDATABASE + "." + sc.rows[0].s);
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
