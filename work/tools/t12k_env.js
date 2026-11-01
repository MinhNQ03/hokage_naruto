// T12k — dựng schema + tài khoản owner của job để CHƠI THẬT bằng click (không phải test tự động).
//   PGDATABASE=ninja_test node work/tools/t12k_env.js
// Schema lấy từ T12K_SCHEMA (mặc định j94) — mỗi job một schema, không dùng chung với job khác.
const path = require("path");
const cp = require("child_process");
const { Harness, sql } = require("./t7b_harness");

const PORTS = require("./ports");
// Schema riêng của job: đặt T12K_SCHEMA (job này dùng j94) hoặc suy ra từ MOCK_PORT như các test khác.
const SCHEMA = (process.env.T12K_SCHEMA || PORTS.schema("t12k")).toLowerCase();
const OWNER = "t12k_owner";

(async () => {
  const H = new Harness({ schema: SCHEMA, mockPort: Number(process.env.MOCK_PORT || 16701) });
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await sql("CREATE SCHEMA " + SCHEMA);
  cp.execFileSync(process.execPath, [path.join(__dirname, "../server/db/migrate.js")], { env: H.env({}), encoding: "utf8", timeout: 180000 });
  cp.execFileSync(process.execPath, [path.join(__dirname, "../admin/create_admin.js"), OWNER, "owner"], { env: H.env({ ADMIN_PASSWORD: "t12k-owner-pass" }), encoding: "utf8", timeout: 60000 });
  const id = (await sql("SELECT id FROM " + SCHEMA + ".admin_users WHERE username = $1", [OWNER]))[0].id;
  console.log("schema " + SCHEMA + " sẵn sàng, owner id " + id);
  process.exit(0);
})().catch((e) => { console.error("LỖI", e.message); process.exit(1); });
