// khởi động lại mock của slot (graceful) — dùng sau khi ghi bảng hạng Liên server vào DB
const path = require("path"), fs = require("fs"), { spawn } = require("child_process"); const lib = require("../lib");
(async () => { const c = lib.cfg(process.env.CLICK_SLOT);
  await fetch("http://127.0.0.1:" + c.mock + "/__shutdown").catch(() => 0);
  for (let i = 0; i < 40; i++) { try { await fetch("http://127.0.0.1:" + c.mock + "/x", { signal: AbortSignal.timeout(500) }); await lib.sleep(250); } catch (e) { break; } }
  const out = fs.openSync(path.join(lib.DIR, "logs", String(c.slot), "mock2.log"), "a");
  const p = spawn(process.execPath, ["index.js"], { cwd: path.join(lib.WORK, "server"), detached: true, stdio: ["ignore", out, out], env: Object.assign({}, process.env, { MOCK_PORT: String(c.mock), MOCK_TEST: "1", MOCK_RESET: "0", PGDATABASE: c.db || "ninja_test", PGOPTIONS: "-c search_path=" + (c.schema || "c" + c.slot) + ",public" }) });
  p.unref(); for (let i = 0; i < 60; i++) { try { const r = await lib.auth(c, "get_server_list", []); if (r && r.servers) break; } catch (e) {} await lib.sleep(500); } console.log("mock lại"); })();
