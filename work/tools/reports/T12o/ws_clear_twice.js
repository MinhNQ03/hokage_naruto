// J40B — kiểm câu trả lời của server khi bấm "Làm mới" lần hai (qua WS, cùng server với Chrome):
// ClearArenaFightCD lúc không còn thời gian chờ ⇒ phải báo lỗi "không có chờ", KC KHÔNG đổi.
//   node work/tools/reports/T12o/ws_clear_twice.js <user> <pass>
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../../server/node_modules/ws"));

const PORT = Number(process.env.MOCK_PORT || 24701);
const [user, pass] = process.argv.slice(2);

function signin(u, p) {
  return new Promise((res, rej) => {
    const body = JSON.stringify([u, p]);
    const req = http.request(
      { host: "127.0.0.1", port: PORT, path: "/auth?api=signin", method: "POST", headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body) } },
      (r) => { let b = ""; r.on("data", (c) => (b += c)); r.on("end", () => res(JSON.parse(b))); }
    );
    req.on("error", rej);
    req.end(body);
  });
}

(async () => {
  const sg = await signin(user, pass);
  if (!Array.isArray(sg)) throw new Error("signin: " + JSON.stringify(sg));
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let waiters = [];
  let stone = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (pkg.func_name === "PlayerAttr" && pkg.data && pkg.data.stone !== undefined) stone = pkg.data.stone;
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
  await ask("Login", [sg[0], sg[1], 1]);
  await new Promise((r) => setTimeout(r, 800));
  const stoneBefore = stone;
  const r1 = await ask("ClearArenaFightCD", []);
  await new Promise((r) => setTimeout(r, 600));
  const r2 = await ask("ClearArenaFightCD", []);
  await new Promise((r) => setTimeout(r, 600));
  console.log("KC trước: " + stoneBefore);
  console.log("ClearArenaFightCD lần 1: " + JSON.stringify(r1.error || r1.data));
  console.log("ClearArenaFightCD lần 2: " + JSON.stringify(r2.error || r2.data));
  console.log("KC sau: " + stone);
  ws.close();
  setTimeout(() => process.exit(0), 1200);
})().catch((e) => { console.error("LỖI", e.message); process.exit(1); });
