// Postgres access for the admin console. Uses the same connection settings as the game backend
// (work/server/db/config.js reads ~/.config/ninja-game/db.env, PG* env overrides, never logs the
// password) so admin and game always talk to the same database — no second config file to drift.
const path = require("path");
const db = require(path.join(__dirname, "../../server/db/config"));

// Run fn(client) inside BEGIN/COMMIT; roll back on any throw. Every write in the admin console goes
// through this so the row change, the ledger rows and admin_audit_log land together or not at all.
async function tx(fn) {
  const client = await db.pool.connect();
  try {
    await client.query("BEGIN");
    const out = await fn(client);
    await client.query("COMMIT");
    return out;
  } catch (e) {
    try { await client.query("ROLLBACK"); } catch (_) { /* connection already gone */ }
    throw e;
  } finally {
    client.release();
  }
}

module.exports = { pool: db.pool, cfg: db.cfg, envPath: db.envPath, tx };
