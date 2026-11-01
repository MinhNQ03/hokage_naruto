// Tạo vài tài khoản NHẬN hạng Đấu trường (chỉ 1 ninja Lv1) để buổi chơi thật có đối thủ YẾU thật trong
// danh sách "Đổi" — chứng minh THẮNG ⇒ đổi hạng ngay trên trình duyệt. Không sửa state bằng tay:
// mỗi tài khoản chỉ gọi ArenaInfo (đúng lệnh client gửi khi mở Đấu trường).
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../../server/node_modules/ws"));
const PORT = Number(process.env.MOCK_PORT || 10701);
const N = Number(process.argv[2] || 12);
const auth = (api, args) => new Promise((res) => {
  const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
    let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => res(JSON.parse(d)));
  });
  req.end(JSON.stringify(args));
});
function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let waiters = [];
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast"].includes(pkg.func_name)) return;
    const w = waiters.shift(); if (w) w(pkg);
  });
  const ask = (fn, params) => new Promise((res) => { waiters.push(res); ws.send(JSON.stringify({ func_name: fn, params })); setTimeout(() => res({ timeout: true }), 6000); });
  return new Promise((res) => ws.on("open", () => res({ ws, ask })));
}
(async () => {
  const out = [];
  const stamp = Date.now();
  for (let i = 0; i < N; i++) {
    const up = await auth("signup", ["t12f_weak" + i + "_" + stamp, "pw" + stamp]);
    if (!up || !up[0]) continue;
    const c = await connect();
    await c.ask("Login", [up[0], up[1], 3]);
    const ai = await c.ask("ArenaInfo", []);
    const rk = (ai.data || {}).rank || {};
    out.push({ user: up[0], pass: up[1], id: Number(rk.fighter_id) || 0, rank: Number(rk.rank) || 0, lv: Number(rk.player_lv) || 0 });
    c.ws.close();
    await new Promise((r) => setTimeout(r, 120));
  }
  console.log(JSON.stringify(out));
  process.exit(0);
})();
