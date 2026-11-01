// T12t — dựng schema + tài khoản owner của job để CHƠI THẬT bằng click (không phải test tự động).
//   PGDATABASE=ninja_test node work/tools/t12t_env.js
// Schema riêng của job (j84) — đặt T12T_SCHEMA nếu cần đổi; KHÔNG dùng chung với job khác.
const path = require("path");
const cp = require("child_process");
const PORTS = require("./ports");

const SCHEMA = (process.env.T12T_SCHEMA || "j84").toLowerCase();
process.env.PGDATABASE = PORTS.testDatabase();
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { sql } = require("./t7b_harness");

const OWNER = "t12t_owner";

(async () => {
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await sql("CREATE SCHEMA " + SCHEMA);
  cp.execFileSync(process.execPath, [path.join(__dirname, "../server/db/migrate.js")], { env: process.env, encoding: "utf8", timeout: 180000 });
  cp.execFileSync(process.execPath, [path.join(__dirname, "../admin/create_admin.js"), OWNER, "owner"],
    { env: Object.assign({}, process.env, { ADMIN_PASSWORD: "t12t-owner-pass" }), encoding: "utf8", timeout: 60000 });
  const id = (await sql("SELECT id FROM " + SCHEMA + ".admin_users WHERE username = $1", [OWNER]))[0].id;
  console.log("schema " + SCHEMA + " sẵn sàng, owner id " + id);
  process.exit(0);
})().catch((e) => { console.error("LỖI", e.message); process.exit(1); });
