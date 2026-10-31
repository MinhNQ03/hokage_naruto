const WebSocket = require("/home/minhnq03/Downloads/game ninja tự làm/work/server/node_modules/ws");
const PORT = process.env.MOCK_PORT || 8901;
async function auth(api, params) {
  const r = await fetch(`http://127.0.0.1:${PORT}/auth?api=${api}`, { method: "POST", body: JSON.stringify(params) });
  return r.json();
}
(async () => {
  const u = "smoke_" + Date.now();
  const sg = await auth("signup", [u, "pw123456"]);
  console.log("signup:", JSON.stringify(sg).slice(0, 80));
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/rpc`);
  const wait = (n) => new Promise((r) => { const h = (m) => { const p = JSON.parse(m.toString()); if (p.func_name === n) { ws.off("message", h); r(p); } }; ws.on("message", h); });
  await new Promise((r) => ws.on("open", r));
  ws.send(JSON.stringify({ func_name: "Login", params: [sg[0], sg[1], 1] }));
  console.log("Login:", JSON.stringify(await wait("Login")));
  ws.send(JSON.stringify({ func_name: "PlayerInfo", params: [] }));
  const pi = await wait("PlayerInfo");
  console.log("PlayerInfo id/gold:", pi.data.player.id, pi.data.player_attr.gold, "guide?");
  ws.send(JSON.stringify({ func_name: "GetLastGuide", params: [] }));
  console.log("GetLastGuide:", JSON.stringify((await wait("GetLastGuide")).data));
  ws.close();
})();
