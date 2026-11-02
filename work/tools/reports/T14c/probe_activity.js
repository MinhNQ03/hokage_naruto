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
    close: () => ws.close(),
  })));
}
const D = (r) => (r && r.data) || {};
(async () => {
  const st = Date.now();
  const up = await auth("signup", ["act_" + st, "pw" + st]);
  const s = await connect();
  await s.ask("Login", [up[0], up[1], 1]);
  await s.ask("PlayerInfo", []);
  const heroes = Object.keys(D(await s.ask("GetHeros", [])).heros || {}).map(Number);
  const proc = async () => ((D(await s.ask("GetAllEventsProcess", [])).process_list || []).find((p) => p.event_id === 1000004) || {});
  const di = async () => D(await s.ask("DailyInfo", [])).dailyCount || {};
  const a0 = D(await s.ask("PlayerInfo", [])).player_attr || {};
  await s.ask("SearchTreasure", []);
  const found = D(await s.ask("SearchTreasure", [])).treasure || {};
  console.log("found", found.id, found.player_id);
  const bf = await s.ask("BeforePlunderTreasure", [found.player_id, found.id, String(heroes[0])]);
  console.log("before", bf.error ? JSON.stringify(bf.error) : "ok");
  const af = await s.ask("AfterPlunderTreasure", [D(bf).sign, 0, ""]);   // THUA
  console.log("after(loss)", af.error ? JSON.stringify(af.error) : "ok", JSON.stringify(D(af)).slice(0,80));
  console.log("activity process", JSON.stringify(await proc()), "daily16", (await di()).PLAYER_DIALY_TASK_16, "PLUNDER_COUNT", (await di()).PLUNDER_COUNT);
  const c1 = await s.ask("ReceivedEventAward", [0, 1000004]);
  const a1 = D(await s.ask("PlayerInfo", [])).player_attr || {};
  console.log("claim act", c1.error ? JSON.stringify(c1.error) : "ok", "gold", a0.gold, "->", a1.gold);
  const c2 = await s.ask("ReceivedEventAward", [0, 1000004]);
  console.log("claim act 2nd", JSON.stringify(c2.error || "ok"));
  s.close(); process.exit(0);
})().catch((e) => { console.log("ERR", e.stack); process.exit(1); });
