// Fixture V1 (Verify mode): dựng tài khoản bằng SCRIPT, không click.
//   /auth?api=signup → WS Login [accountId, sessionKey, serverId] → SetLastGuide (xong hướng dẫn)
//   node v1_fixture.js <mock_port> <user> <pass> [guideStep]
// In ra dòng JSON {accountId, sessionKey, ...} để job sau dùng lại.
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../../server/node_modules/ws"));
const PORT = Number(process.argv[2] || 31701);
const USER = String(process.argv[3] || "v1_t13");
const PASS = String(process.argv[4] || "pw123456");
const STEP = Number(process.argv[5] || 9999);

const auth = (api, args) => new Promise((res) => {
  const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
    let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res({ raw: d }); } });
  });
  req.on("error", (e) => res({ error: String(e) }));
  req.end(JSON.stringify(args));
});

(async () => {
  const up = await auth("signup", [USER, PASS]);
  if (!up || up.error || up.raw) { console.log("signup lỗi: " + JSON.stringify(up)); process.exit(1); }
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  const ask = (fn, params) => new Promise((res) => {
    const onMsg = (m) => { const p = JSON.parse(m.toString()); if (p.func_name === fn) { ws.off("message", onMsg); res(p); } };
    ws.on("message", onMsg);
    ws.send(JSON.stringify({ func_name: fn, params }));
    setTimeout(() => { ws.off("message", onMsg); res({ timeout: fn }); }, 6000);
  });
  ws.on("open", async () => {
    const login = await ask("Login", [up[0], up[1], 1]);
    if (login && login.error) { console.log("Login lỗi: " + JSON.stringify(login.error)); process.exit(1); }
    const g = await ask("SetLastGuide", [STEP]);
    const g2 = await ask("GetLastGuide", []);
    const pi = await ask("PlayerInfo", []);
    const pa = (pi.data || {}).player_attr || {};
    console.log(JSON.stringify({ user: USER, pass: PASS, accountId: up[0], login: login.data, guide: g && g.data, guide2: g2 && (g2.data || g2.error), name: pa.name, gold: pa.gold, stone: pa.stone }, null, 1));
    ws.close();
    process.exit(0);
  });
})();
