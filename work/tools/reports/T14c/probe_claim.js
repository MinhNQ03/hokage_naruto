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
  const up = await auth("signup", ["claim_" + st, "pw" + st]);
  const s = await connect();
  await s.ask("Login", [up[0], up[1], 1]);
  await s.ask("PlayerInfo", []);
  console.log("box1", JSON.stringify((await s.ask("BuyBox", [1, 1])).error || "ok"));
  console.log("box2", JSON.stringify((await s.ask("BuyBox", [2, 1])).error || "ok"));
  const heroes = Object.keys(D(await s.ask("GetHeros", [])).heros || {}).map(Number);
  console.log("heroes", heroes);
  const di = async () => D(await s.ask("DailyInfo", [])).dailyCount || {};
  const a0 = D(await s.ask("PlayerInfo", [])).player_attr || {};
  for (const h of heroes.slice(0, 2)) {
    const r = await s.ask("DugTreasure", [1, String(h)]);
    console.log("dig", h, r.error ? JSON.stringify(r.error) : "ok");
  }
  const d1 = await di();
  console.log("progress16", d1.PLAYER_DIALY_TASK_16, "dug", d1.DUG_COUNT);
  const c1 = await s.ask("DailyTaskAward", [16]);
  const a1 = D(await s.ask("PlayerInfo", [])).player_attr || {};
  console.log("claim", c1.error ? JSON.stringify(c1.error) : "ok", "stone", a0.stone, "->", a1.stone, "team_exp", a0.team_exp, "->", a1.team_exp, "vip_exp", a0.vip_exp, "->", a1.vip_exp, "team_lv", a0.team_lv, "->", a1.team_lv);
  const c2 = await s.ask("DailyTaskAward", [16]);
  console.log("claim 2nd", JSON.stringify(c2.error || "ok"));
  const d2 = await di();
  console.log("complete flag", d2.PLAYER_COMPLETE_DAILT_TASK_16);
  s.close(); process.exit(0);
})().catch((e) => { console.log("ERR", e.stack); process.exit(1); });
