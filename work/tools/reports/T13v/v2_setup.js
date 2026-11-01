// T13v V2 — dựng tài khoản bằng SCRIPT (Verify mode: state by script, click only the behaviour under test).
//   node work/tools/reports/T13v/v2_setup.js <tên_tài_khoản> [mật_khẩu]
// Việc: /auth signup → WS Login (tạo nhân vật) → SetLastGuide 12 (xong hướng dẫn tân thủ) → in
// username/password/character_id/server_id để bước sau gọi admin API (adjust / recharge bằng curl).
const path = require("path");
const http = require("http");

const SERVER = path.join(__dirname, "../../../server");
const WebSocket = require(path.join(SERVER, "node_modules/ws"));
const PORT = Number(process.env.MOCK_PORT || 32701);
const SCHEMA = process.env.T13V_SCHEMA || "j81";

const auth = (api, args) => new Promise((res) => {
  const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
    let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
  });
  req.on("error", () => res(null));
  req.end(JSON.stringify(args));
});

(async () => {
  const user = process.argv[2] || ("v2_" + Date.now());
  const pass = process.argv[3] || "pw123456";
  const up = await auth("signup", [user, pass]);
  if (!Array.isArray(up)) throw new Error("signup lỗi: " + JSON.stringify(up));
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast", "LanternInfo", "Mail"].includes(pkg.func_name)) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const ask = (fn, params) => new Promise((res) => {
    const t = setTimeout(() => { pending = null; res({ timeout: true, func_name: fn }); }, 6000);
    pending = (pkg) => { clearTimeout(t); res(pkg); };
    ws.send(JSON.stringify({ func_name: fn, params }));
  });
  await new Promise((r) => ws.on("open", r));
  const lg = await ask("Login", [up[0], up[1], 1]);
  const g = await ask("SetLastGuide", [12]);
  const lgg = await ask("GetLastGuide", []);
  // Nhân vật vừa tạo: đọc id/server từ danh bạ game (cùng tiến trình mock) qua console API là bước sau;
  // ở đây in player_id mà CHÍNH game trả cho client.
  const id = await ask("GetPlayerId", []);
  console.log(JSON.stringify({
    username: up[0], password: up[1], schema: SCHEMA, mock_port: PORT,
    login: lg.data || lg.error, set_guide: g.data || g.error, last_guide: lgg.data || lgg.error,
    player_id: id.data || id.error,
  }, null, 1));
  ws.close();
  setTimeout(() => process.exit(0), 300);
})().catch((e) => { console.error("LỖI", e.message); process.exit(1); });
