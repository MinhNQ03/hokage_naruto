// Thăm dò: chiếm mỏ → đóng socket → Login lại → còn mỏ để thu hoạch không?
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../../server/node_modules/ws"));
const PORT = Number(process.env.MOCK_PORT || 37701);
const auth = (api, args) => new Promise((res) => {
  const r = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (x) => {
    let d = ""; x.on("data", (c) => (d += c)); x.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
  }); r.on("error", () => res(null)); r.end(JSON.stringify(args));
});
const PUSH = ["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast"];
function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let pending = null;
  ws.on("message", (m) => { const p = JSON.parse(m.toString()); if (PUSH.indexOf(p.func_name) >= 0) return; if (pending) { const f = pending; pending = null; f(p); } });
  return new Promise((res) => ws.on("open", () => res({
    ask: (fn, params) => new Promise((r2) => { const t = setTimeout(() => { pending = null; r2({ timeout: true }); }, 8000); pending = (p) => { clearTimeout(t); r2(p); }; ws.send(JSON.stringify({ func_name: fn, params })); }),
    close: () => new Promise((r) => { ws.on("close", r); ws.close(); }),
  })));
}
const D = (r) => (r && r.data) || {};
(async () => {
  const st = Date.now();
  const up = await auth("signup", ["probeoff_" + st, "pw" + st]);
  let s = await connect();
  await s.ask("Login", [up[0], up[1], 1]);
  await s.ask("PlayerInfo", []);
  const heroes = Object.keys(D(await s.ask("GetHeros", [])).heros || {}).map(Number);
  const dug = await s.ask("DugTreasure", [1, String(heroes[0])]);
  console.log("dug ok:", !dug.error, "id", D(dug).treasure && D(dug).treasure.id);
  console.log("mines before logout:", (D(await s.ask("PlayerTreasure", [])).treasures || []).length);
  await s.close();
  await new Promise((r) => setTimeout(r, 1200));
  s = await connect();
  const lg = await s.ask("Login", [up[0], up[1], 1]);
  await s.ask("PlayerInfo", []);
  console.log("login ok:", !lg.error);
  console.log("mines after relogin:", (D(await s.ask("PlayerTreasure", [])).treasures || []).length);
  const di = D(await s.ask("DailyInfo", [])).dailyCount || {};
  console.log("dug counter day:", di.DUG_COUNT, "task16:", di.PLAYER_DIALY_TASK_16);
  s.close();
  process.exit(0);
})().catch((e) => { console.log("ERR", e.stack); process.exit(1); });
