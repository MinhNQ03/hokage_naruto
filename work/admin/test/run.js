// Runs every T7a admin API test against one console instance on ADMIN_PORT (default 8893) using the
// ninja_test database. Starts the service once, runs the test files in order, prints a summary and
// exits non-zero if anything failed.
//   PGDATABASE=ninja_test node work/admin/test/run.js
//   PGDATABASE=ninja_test node work/admin/test/run.js t7a_adjust      (only files matching a name)
const path = require("path");
const os = require("os");
const fs = require("fs");
// Mặc định chạy trên DB test, không bao giờ ghi vào DB chính (chỉ khi PGDATABASE trỏ DB khác).
process.env.PGDATABASE = process.env.PGDATABASE || "ninja_test";
// T31: test "tạo chuỗi mốc" phải ghi vào lịch sự kiện — luôn trỏ service vào BẢN SAO tạm của
// work/server/data/events.json, không bao giờ ghi file của game (tên theo PID: job song song không đụng).
const EVENTS_COPY = process.env.GAME_EVENTS_FILE || path.join(os.tmpdir(), "ninja_admin_events_" + process.pid + ".json");
const OWN_COPY = !process.env.GAME_EVENTS_FILE;
if (OWN_COPY) process.env.GAME_EVENTS_FILE = EVENTS_COPY;
const u = require("./_util");

const FILES = ["t7a_auth.js", "t7a_create_admin.js", "t7a_pages.js", "t7a_accounts.js", "t7a_adjust.js", "t12l_catalog.js", "t7a_contract.js", "t7a_history.js", "t12m_delete.js", "t31_cycle_chain.js", "t300_giftcode_edit.js", "t352_announce_edit.js"];

(async () => {
  const pick = process.argv.slice(2).filter((a) => !a.startsWith("-"));
  const files = pick.length ? FILES.filter((f) => pick.some((p) => f.indexOf(p) >= 0)) : FILES;
  if (!files.length) {
    console.error("Không có file test nào khớp: " + pick.join(", "));
    process.exit(2);
  }
  let svc;
  try {
    svc = await u.startService();
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }
  console.log("== GM console: " + u.BASE + " · DB " + u.DB + " ==");
  console.log("== " + files.join(" ") + " ==\n");
  const results = [];
  try {
    for (const f of files) {
      const mod = require(path.join(__dirname, f));
      console.log("---- " + mod.name + " ----");
      const before = u.summary();
      try {
        await mod.run();
      } catch (e) {
        u.check(mod.name + " chạy hết (không throw)", false, e.message);
      } finally {
        await u.cleanup();
      }
      const now = u.summary();
      results.push({ name: mod.name, pass: now.pass - before.pass, fail: now.fail - before.fail });
    }
  } finally {
    await u.stopService(svc);
    await u.pool.end();
  }
  if (OWN_COPY) { try { fs.unlinkSync(EVENTS_COPY); } catch (e) { /* chưa tạo */ } }
  const s = u.summary();
  console.log("\n================ TỔNG HỢP ================");
  for (const r of results) console.log((r.fail ? "FAIL  " : "PASS  ") + r.name.padEnd(19) + r.pass + " PASS / " + r.fail + " FAIL");
  console.log("-----------------------------------------");
  console.log("TỔNG: " + s.pass + " PASS / " + s.fail + " FAIL");
  if (s.fail) {
    console.log("\nChi tiết lỗi:");
    for (const f of s.failures) console.log(" - " + f);
  }
  process.exit(s.fail ? 1 : 0);
})();
