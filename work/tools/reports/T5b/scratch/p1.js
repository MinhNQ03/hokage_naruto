const path = require("path");
const WebSocket = require("/home/minhnq03/Downloads/game ninja tự làm/work/server/node_modules/ws");
const PORT = 8901;
const auth = async (api, args) => (await fetch(`http://127.0.0.1:${PORT}/auth?api=${api}`, { method: "POST", body: JSON.stringify(args) })).json();
function connect() {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/rpc`);
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (["PlayerAttr","Item","Equip","Hero","Hero2Soul"].includes(pkg.func_name)) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const ask = (fn, params) => new Promise((res) => { pending = res; ws.send(JSON.stringify({ func_name: fn, params })); });
  return new Promise((r) => ws.on("open", () => r({ ws, ask })));
}
(async () => {
  const nm = "p1_" + Date.now();
  const sg = await auth("signup", [nm, "pw123456"]);
  const c = await connect();
  const lg = await c.ask("Login", [sg[0], sg[1], 1]);
  const id = lg.data.player_id;
  console.log("char id", id);
  console.log("PlayerInfo gold", (await c.ask("PlayerInfo", [])).data.player_attr.gold);
  const b1 = await c.ask("BuyBox", [1, 1]);
  console.log("BuyBox gold:", JSON.stringify(b1.data).slice(0, 120));
  const b2 = await c.ask("BuyBox", [2, 1]);
  console.log("BuyBox stone:", JSON.stringify(b2.data).slice(0, 100));
  const pf = (await c.ask("PlayerInfo", [])).data.player_attr;
  console.log("gold/stone now:", pf.gold, pf.stone);
  await c.ask("SetLastGuide", [7]);
  await new Promise((r) => setTimeout(r, 800));
  c.ws.close();
  console.log("ID=" + id);
})();
