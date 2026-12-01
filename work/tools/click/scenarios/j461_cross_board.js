// J461: sau j365_cross_prep — ghi bảng hạng CHUNG 7v7 (A hạng 4, B hạng 1, nhóm lv 70 + 90) rồi dựng lại mock
// (bảng chỉ nạp lúc mock khởi động). Dùng cho cross_7v7_flow (kiểm ô hạng khi quay về màn Liên SV).
//   CLICK_SLOT=7 PGDATABASE=ninja_test node work/tools/click/scenarios/j461_cross_board.js
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const lib = require("../lib");
(async () => {
  const c = lib.cfg(process.env.CLICK_SLOT);
  const dir = path.join(lib.DIR, "logs", String(c.slot));
  const A = JSON.parse(fs.readFileSync(path.join(dir, "acc.json"), "utf8"));
  const B = JSON.parse(fs.readFileSync(path.join(dir, "acc_b.json"), "utf8"));
  await fetch("http://127.0.0.1:" + c.mock + "/__shutdown").catch(() => 0);
  // Chờ tiến trình mock CŨ thoát hẳn (theo cổng), không chỉ "fetch lỗi": mock đang tắt vẫn ghi bảng hạng RAM ra DB
  // và đè bảng vừa ghi (lần chạy đầu: B mất khỏi bảng, A về 2709).
  const { execSync } = require("child_process");
  for (let i = 0; i < 120; i++) {
    const busy = execSync("ss -ltn 'sport = :" + c.mock + "' | tail -n +2 | wc -l", { encoding: "utf8" }).trim() !== "0";
    if (!busy) break;
    await lib.sleep(250);
  }
  await lib.sleep(1500);
  const g = () => ({ byRank: { 1: B.character_id, 4: A.character_id }, cards: {} });
  const row = { boards: { "7v7": { 70: g(), 90: g() }, "1v1": { 70: g(), 90: g() } }, defNotes: {} };
  lib.dbSql(c, "INSERT INTO server_state (server_id, name, data, updated_at) VALUES (0, 'crossArena', $1, now()) " +
    "ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()", [JSON.stringify(row)]);
  const out = fs.openSync(path.join(dir, "mock2.log"), "a");
  const p = spawn(process.execPath, ["index.js"], { cwd: path.join(lib.WORK, "server"), detached: true, stdio: ["ignore", out, out],
    env: Object.assign({}, process.env, { MOCK_PORT: String(c.mock), MOCK_TEST: "1", MOCK_RESET: "0", PGDATABASE: c.db || "ninja_test",
      PGOPTIONS: "-c search_path=" + (c.schema || "c" + c.slot) + ",public" }) });
  p.unref();
  for (let i = 0; i < 60; i++) { try { const r = await lib.auth(c, "get_server_list", []); if (r && r.servers) break; } catch (e) {} await lib.sleep(500); }
  const chk = lib.dbSql(c, "SELECT (data->'boards'->'7v7'->'90'->'byRank')::text AS b FROM server_state WHERE server_id=0 AND name='crossArena'", []);
  console.log("byRank 7v7/90 sau khi mock lên: " + (chk[0] && chk[0].b));
  console.log("bảng 7v7: A=" + A.character_id + " hạng 4, B=" + B.character_id + " hạng 1; mock lại pid " + p.pid);
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
