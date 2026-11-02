// T12s: dựng tài khoản click kiểm bằng WS — signup rồi đặt SetLastGuide cho CẢ 3 nhân vật (server 1..3)
// của tài khoản. Vì sao cả 3: client web chọn server theo danh sách server trong DB, còn SetLastGuide chỉ
// đặt cho MỘT nhân vật (account × server) — đặt nhầm server thì client vẫn chạy hướng dẫn tân thủ và bàn
// tay hướng dẫn nuốt click (bài học của lần chạy trước).
//   PGDATABASE=ninja_test MOCK_PORT=26701 node mk_account_all_servers.js <user> <pass> [guideStep]
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../../server/node_modules/ws"));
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
function session(sid, userId, key) {
  return new Promise((done) => {
    const ws = new WebSocket("ws://127.0.0.1:" + PORT + "/rpc?sid=" + sid);
    const waiters = [];
    ws.on("message", (m) => {
      const pkg = JSON.parse(m.toString());
      if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast"].includes(pkg.func_name)) return;
      const w = waiters.shift();
      if (w) w(pkg);
    });
    const ask = (fn, params) => new Promise((res) => { waiters.push(res); ws.send(JSON.stringify({ func_name: fn, params })); setTimeout(() => res({ timeout: fn }), 5000); });
    ws.on("open", async () => {
      const lg = await ask("Login", [userId, key, 1]);
      const st = await ask("SetLastGuide", [9999]);
      const gt = await ask("GetLastGuide", []);
      const pid = (await ask("GetPlayerId", [])).data;
      done({ sid, login: lg.error ? lg.error : "ok", guide: gt.data, player: pid, set: st.error || "ok" });
      ws.close();
    });
  });
}
(async () => {
  const user = String(process.argv[2] || "t12s_click");
  const pass = String(process.argv[3] || "123456");
  const up = await auth("signup", [user, pass]);
  if (!up || !up[0]) { console.log("signup lỗi: " + JSON.stringify(up)); process.exit(1); }
  const si = await auth("signin", [user, pass]);
  if (!si || !si[0]) { console.log("signin lỗi: " + JSON.stringify(si)); process.exit(1); }
  const out = [];
  for (const sid of [1, 2, 3]) out.push(await session(sid, si[0], si[1]));
  console.log(JSON.stringify({ user, pass, out }, null, 1));
  process.exit(0);
})();
