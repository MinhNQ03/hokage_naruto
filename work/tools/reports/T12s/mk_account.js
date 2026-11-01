// T12s: dựng tài khoản bằng WS (signup → Login → SetLastGuide) để click kiểm màn Battle Pass.
// usage: PGDATABASE=ninja_test MOCK_PORT=... node mk_account.js <user> <pass> [guideStep]
const path = require("path");
const http = require("http");
const SERVER = path.join(__dirname, "../../../server");
const WebSocket = require(path.join(SERVER, "node_modules/ws"));
const PORT = Number(process.env.MOCK_PORT || 8899);

function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}
(async () => {
  const user = String(process.argv[2] || "t12s_click");
  const pass = String(process.argv[3] || "123456");
  const step = Number(process.argv[4] || 9999);
  const up = await auth("signup", [user, pass]);
  if (!up || !up[0]) { console.log("signup lỗi"); process.exit(1); }
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  const ask = (fn, params) => new Promise((res) => {
    const onMsg = (m) => { const p = JSON.parse(m.toString()); if (p.func_name === fn) { ws.off("message", onMsg); res(p); } };
    ws.on("message", onMsg);
    ws.send(JSON.stringify({ func_name: fn, params }));
  });
  ws.on("open", async () => {
    const login = await ask("Login", [up[0], up[1], 1]);
    if (login && login.error) { console.log("Login lỗi: " + JSON.stringify(login.error)); process.exit(1); }
    const g = await ask("SetLastGuide", [step]);
    console.log(JSON.stringify({ user: up[0], pass: up[1], guide: g && g.data }));
    ws.close();
    process.exit(0);
  });
})();
