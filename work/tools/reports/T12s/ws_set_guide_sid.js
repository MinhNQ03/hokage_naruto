// T12s: đặt bước hướng dẫn cho ĐÚNG nhân vật (tài khoản × server) mà Chrome đang dùng — sid lấy từ
// đường dẫn /rpc?sid=<id> như client (index.js:295).
//   PGDATABASE=ninja_test MOCK_PORT=... node ws_set_guide_sid.js <user> <pass> <sid> <step>
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../../server/node_modules/ws"));
const PORT = Number(process.env.MOCK_PORT || 8899);
const [user, pass, sid, step] = process.argv.slice(2);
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
  const si = await auth("signin", [user, pass]);
  if (!si || !si[0]) { console.log("signin lỗi: " + JSON.stringify(si)); process.exit(1); }
  const ws = new WebSocket("ws://127.0.0.1:" + PORT + "/rpc?sid=" + sid);
  let waiters = [];
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast"].includes(pkg.func_name)) return;
    const w = waiters.shift();
    if (w) w(pkg);
  });
  const ask = (fn, params) => new Promise((res) => {
    waiters.push(res);
    ws.send(JSON.stringify({ func_name: fn, params }));
    setTimeout(() => res({ timeout: true, func_name: fn }), 5000);
  });
  ws.on("open", async () => {
    const lg = await ask("Login", [si[0], si[1], 1]);
    console.log("Login:", JSON.stringify(lg.data || lg.error).slice(0, 140));
    console.log("SetLastGuide:", JSON.stringify((await ask("SetLastGuide", [Number(step)])).data));
    console.log("GetLastGuide:", JSON.stringify((await ask("GetLastGuide", [])).data));
    ws.close();
    process.exit(0);
  });
})();
