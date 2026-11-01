// J40C: kiểm "tên nhân vật được người khác đặt lại" bằng lệnh CreateRole của CHÍNH game
// (đường đặt tên mà CreateRoleView dùng) sau khi tài khoản cũ bị xoá mềm.
const path = require("path");
const ROOT = path.join(__dirname, "../../..");
const WebSocket = require(path.join(ROOT, "server/node_modules/ws"));
const MOCK = "http://127.0.0.1:" + (process.env.MOCK_PORT || 25701);
const [user, pass, name, server] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const sg = await (await fetch(MOCK + "/auth?api=signin", { method: "POST", body: JSON.stringify([user, pass]) })).json();
  if (!Array.isArray(sg)) { console.log("signin lỗi:", JSON.stringify(sg)); process.exit(1); }
  const ws = new WebSocket("ws://127.0.0.1:" + (process.env.MOCK_PORT || 25701));
  const msgs = [];
  ws.on("message", (m) => msgs.push(JSON.parse(m.toString())));
  await new Promise((r) => ws.on("open", r));
  const ask = async (fn, params) => {
    ws.send(JSON.stringify({ func_name: fn, params }));
    for (let i = 0; i < 100; i++) {
      const j = msgs.findIndex((p) => p.func_name === fn);
      if (j >= 0) return msgs.splice(j, 1)[0];
      await sleep(60);
    }
    return { timeout: true };
  };
  const lg = await ask("Login", [sg[0], sg[1], Number(server || 1)]);
  console.log("Login:", JSON.stringify(lg.error || { player_id: lg.data && lg.data.player_id }));
  const cr = await ask("CreateRole", [name]);
  console.log("CreateRole(" + name + "):", JSON.stringify(cr.error || cr.data));
  const pi = await ask("PlayerInfo", []);
  console.log("team_name hiện tại:", pi.data && pi.data.player_attr && pi.data.player_attr.team_name);
  ws.close();
  process.exit(0);
})();
