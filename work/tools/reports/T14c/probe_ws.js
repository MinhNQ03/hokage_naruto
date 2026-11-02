// Thăm dò nhanh (không phải test chính thức) — in bộ đếm Cứ Điểm sau từng hành động.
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
  const up = await auth("signup", ["probe_" + st, "pw" + st]);
  const s = await connect();
  await s.ask("Login", [up[0], up[1], 1]);
  await s.ask("PlayerInfo", []);
  const di = async () => D(await s.ask("DailyInfo", [])).dailyCount || {};
  const procs = async () => (D(await s.ask("GetAllEventsProcess", [])).process_list || []).filter((p) => p.process > 0 || p.event_id === 1000004);
  const heroes = Object.keys(D(await s.ask("GetHeros", [])).heros || {}).map(Number);
  console.log("heroes", heroes);
  console.log("before", JSON.stringify({ t16: (await di()).PLAYER_DIALY_TASK_16, dug: (await di()).DUG_COUNT, pl: (await di()).PLUNDER_COUNT }), "procs", JSON.stringify(await procs()));
  const dug = await s.ask("DugTreasure", [1, String(heroes[0])]);
  console.log("dug reply err:", JSON.stringify(dug.error || null), "treasure", JSON.stringify(dug.data && dug.data.treasure).slice(0, 120));
  const d2 = await di();
  console.log("after dig", JSON.stringify({ t16: d2.PLAYER_DIALY_TASK_16, dug: d2.DUG_COUNT }));
  const r = await s.ask("DailyTaskAward", [16]);
  console.log("claim daily 16:", JSON.stringify(r.error || r.data));
  // plunder
  const se = await s.ask("SearchTreasure", []);
  const tr = D(se).treasure || {};
  console.log("search:", JSON.stringify(se.error || null), tr.id, tr.player_id, tr.types);
  const bf = await s.ask("BeforePlunderTreasure", [tr.player_id, tr.id, String(heroes[0])]);
  console.log("before plunder:", JSON.stringify(bf.error || null), JSON.stringify(D(bf)).slice(0, 100));
  if (!bf.error) {
    const af = await s.ask("AfterPlunderTreasure", [D(bf).sign, 1, ""]);
    console.log("after plunder:", JSON.stringify(af.error || null), JSON.stringify(D(af)).slice(0, 140));
  }
  const d3 = await di();
  console.log("after plunder", JSON.stringify({ t16: d3.PLAYER_DIALY_TASK_16, dug: d3.DUG_COUNT, pl: d3.PLUNDER_COUNT }), "procs", JSON.stringify(await procs()));
  const ra = await s.ask("ReceivedEventAward", [0, 1000004]);
  console.log("claim activity 1000004:", JSON.stringify(ra.error || D(ra).process_list && "ok process_list"));
  s.close();
  process.exit(0);
})().catch((e) => { console.log("ERR", e.stack); process.exit(1); });
