// J471 E2E: Login cùng tài khoản ở socket thứ 2 ⇒ socket 1 nhận push Kickout + bị đóng 4001; socket 2 chơi tiếp.
//   MOCK_PORT=8947 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j43,public" node work/tools/tests/t471_kick_dup_ws.js
const http = require("http"), WSC = require("../ws_client");
const PORT = Number(process.env.MOCK_PORT || 8899);
let fail = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fail++; };
const auth = (api, args) => new Promise((res) => { const q = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => { let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } }); }); q.on("error", () => res(null)); q.end(JSON.stringify(args)); });
(async () => {
  const u = "t471_" + Date.now(), up = await auth("signup", [u, "pw1234"]);
  const a = await WSC.connect(PORT, { defaultTimeoutMs: 5000 });
  let kick = null, code = null; a.ws.on("close", (c) => { code = c; });
  a.ws.on("message", (raw) => { const p = JSON.parse(raw); if (p.func_name === "Kickout") kick = p; });
  ok(!(await a.ask("Login", [up[0], up[1], 1])).error, "máy A đăng nhập");
  await a.ask("PlayerInfo", []);
  const inn = await auth("signin", [u, "pw1234"]);
  const b = await WSC.connect(PORT, { defaultTimeoutMs: 5000 });
  ok(!(await b.ask("Login", [inn[0], inn[1], 1])).error, "máy B đăng nhập cùng tài khoản");
  await new Promise((r) => setTimeout(r, 900));
  ok(kick && !kick.error, "máy A nhận Kickout: " + JSON.stringify(kick));
  ok(code === 4001, "máy A bị đóng mã 4001 (=" + code + ")");
  const pi = await b.ask("PlayerInfo", []);
  ok(pi && !pi.error && pi.data, "máy B vẫn chơi bình thường sau khi A bị đá");
  b.close(); console.log(fail ? "FAIL " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);
})();
