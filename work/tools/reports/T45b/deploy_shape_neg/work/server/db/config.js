// Postgres config + shared connection pool for the game backend.
// Reads ~/.config/ninja-game/db.env (written once by db/bootstrap.sh), shared by every worktree.
// Any PG* environment variable overrides the file; NINJA_DB_ENV points at an alternate file.
// Never logs the password.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { Pool } = require("pg");

function readEnvFile(file) {
  const out = {};
  if (!file || !fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

const envPath = process.env.NINJA_DB_ENV || path.join(os.homedir(), ".config", "ninja-game", "db.env");
const fileEnv = readEnvFile(envPath);

// PGOPTIONS (libpq semantics, e.g. "-c search_path=j5") lets a worktree point the backend at its
// own schema; node-postgres does not read it by itself, so it is passed as the startup "options".
// PGAPPNAME: tên chương trình trong pg_stat_activity (script/test tự đánh dấu để phép đếm kết nối
// của mock không tính nhầm kết nối của chính nó).
const KEYS = ["PGHOST", "PGPORT", "PGDATABASE", "PGUSER", "PGPASSWORD", "PGSSLMODE", "PGOPTIONS", "PGAPPNAME"];
const cfg = {};
for (const k of KEYS) cfg[k] = process.env[k] !== undefined ? process.env[k] : fileEnv[k];

const pool = new Pool({
  host: cfg.PGHOST || "127.0.0.1",
  port: Number(cfg.PGPORT) || 5432,
  database: cfg.PGDATABASE || "ninja",
  user: cfg.PGUSER || "ninja",
  password: cfg.PGPASSWORD,
  ssl: cfg.PGSSLMODE ? { rejectUnauthorized: false } : undefined,
  options: cfg.PGOPTIONS || undefined,
  application_name: cfg.PGAPPNAME || undefined,
  max: 20,
});

// connectionString for scripts that only need to shell out (e.g. psql-less checks).
module.exports = { pool, cfg, envPath, readEnvFile };
