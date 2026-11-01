// Fixture cho buổi chơi thật: đặt bước hướng dẫn tân thủ = xong (lệnh SetLastGuide của CHÍNH game,
// mock lưu theo nhân vật) để màn làng không bị mask hướng dẫn nuốt click khi mở Đấu trường.
//   node work/tools/reports/T12f/ws_set_guide.js <player_ws_port> <user> <pass> <step>
const path = require("path");
const WebSocket = require(path.join(__dirname, "../../../server/node_modules/ws"));
const [port, user, pass, step] = process.argv.slice(2);
const ws = new WebSocket("ws://127.0.0.1:" + port);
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
  const lg = await ask("Login", [user, pass, 1]);
  console.log("Login:", JSON.stringify(lg.data || lg.error).slice(0, 120));
  const r = await ask("SetLastGuide", [Number(step)]);
  console.log("SetLastGuide:", JSON.stringify(r.data || r.error));
  const g = await ask("GetLastGuide", []);
  console.log("GetLastGuide:", JSON.stringify(g.data || g.error));
  ws.close();
  process.exit(0);
});
