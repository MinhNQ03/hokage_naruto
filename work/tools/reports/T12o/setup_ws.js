// J40B — dựng tài khoản chơi thử bằng WS (không click): /auth signup → Login → SetLastGuide(xong).
//   node work/tools/reports/T12o/setup_ws.js <user> <pass> [step=999]
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../../server/node_modules/ws"));

const PORT = Number(process.env.MOCK_PORT || 24701);
const [user, pass, stepArg] = process.argv.slice(2);
const step = Number(stepArg || 999);

function callAuth(api, u, p) {
  return new Promise((res, rej) => {
    const body = JSON.stringify([u, p]);
    const req = http.request(
      { host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST", headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body) } },
      (r) => { let b = ""; r.on("data", (c) => (b += c)); r.on("end", () => res(b)); }
    );
    req.on("error", rej);
    req.end(body);
  });
}

(async () => {
  let sg = JSON.parse(await callAuth("signup", user, pass));
  console.log("signup:", JSON.stringify(sg));
  if (!Array.isArray(sg)) {
    sg = JSON.parse(await callAuth("signin", user, pass));
    console.log("signin:", JSON.stringify(sg));
  }
  if (!Array.isArray(sg)) throw new Error("đăng nhập lỗi: " + JSON.stringify(sg));
  const accountId = sg[0], sessionKey = sg[1];
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let waiters = [];
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast", "Player"].includes(pkg.func_name)) return;
    const w = waiters.shift();
    if (w) w(pkg);
  });
  const ask = (fn, params) => new Promise((res) => {
    waiters.push(res);
    ws.send(JSON.stringify({ func_name: fn, params }));
    setTimeout(() => res({ timeout: true, func_name: fn }), 8000);
  });
  await new Promise((r) => ws.on("open", r));
  const lg = await ask("Login", [accountId, sessionKey, 1]);
  console.log("Login:", JSON.stringify(lg.error || lg.data).slice(0, 200));
  const attr = await ask("GetMainInfo", []);
  console.log("main:", JSON.stringify(attr.data || attr.error).slice(0, 200));
  const g = await ask("SetLastGuide", [step]);
  const g2 = await ask("GetLastGuide", []);
  console.log("guide:", JSON.stringify(g.data || g.error), "→", JSON.stringify(g2.data || g2.error));
  ws.close();
  setTimeout(() => process.exit(0), 1500);
})().catch((e) => { console.error("LỖI", e.message); process.exit(1); });
