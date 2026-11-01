// Hỏi nhanh mock bằng ĐÚNG tài khoản đang chơi (buổi chơi thật): đăng nhập /auth như client rồi Login
// [accountId, sessionKey] trên ws "?sid=<server>" (index.js:294-300).
//   node work/tools/reports/T12f/ws_ask.js <mockPort> <accountId> <sessionKey> <sid> <cmd>[:params-json] ...
const path = require("path");
const WebSocket = require(path.join(__dirname, "../../../server/node_modules/ws"));
const [port, accId, key, sid, ...cmds] = process.argv.slice(2);
const ws = new WebSocket("ws://127.0.0.1:" + port + "/rpc?sid=" + Number(sid || 1));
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
  setTimeout(() => res({ timeout: true, func_name: fn }), 6000);
});
ws.on("open", async () => {
  const lg = await ask("Login", [Number(accId), key, 0]);
  console.log("Login -> " + JSON.stringify(lg.error || (lg.data || {}).player_id || lg.data));
  for (const c of cmds) {
    const i = c.indexOf(":");
    const fn = i < 0 ? c : c.slice(0, i);
    const params = i < 0 ? [] : JSON.parse(c.slice(i + 1));
    const r = await ask(fn, params);
    console.log(fn + " -> " + JSON.stringify(r.error || r.data).slice(0, 800));
  }
  ws.close();
  process.exit(0);
});
