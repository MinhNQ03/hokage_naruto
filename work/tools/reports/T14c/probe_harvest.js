const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../../server/node_modules/ws"));
const PORTS = require(path.join(__dirname, "../../ports"));
const { Client: Pg } = require(path.join(__dirname, "../../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../../server/db/config"));
const PORT = Number(process.env.MOCK_PORT || 37701);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function pg() { const c = new Pg({ host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432, database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD, options: "-c search_path=" + (process.env.T14C_SCHEMA || "j82") + ",public" }); return c; }
async function q(text, params) { const c = pg(); await c.connect(); try { return (await c.query(text, params)).rows; } finally { await c.end(); } }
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
  const user = "harv_" + st;
  const up = await auth("signup", [user, "pw" + st]);
  let s = await connect();
  await s.ask("Login", [up[0], up[1], 1]);
  await s.ask("PlayerInfo", []);
  const me = Number(D(await s.ask("PlayerInfo", [])).player_id) || Number(up[0]);
  const heroes = Object.keys(D(await s.ask("GetHeros", [])).heros || {}).map(Number);
  const dug = await s.ask("DugTreasure", [1, String(heroes[0])]);
  console.log("dug", dug.error ? JSON.stringify(dug.error) : "ok");
  await s.close();
  // chờ persist ghi xong (online_at NULL = đã đóng)
  let rows = [];
  for (let i = 0; i < 60; i++) { await sleep(200); rows = await q("select id, account_id, online_at, data->'misc'->'treasures' as tr from characters where account_id=$1", [up[0]]); if (rows.length && !rows[0].online_at && rows[0].tr && rows[0].tr.length) break; }
  console.log("db treasures:", JSON.stringify(rows[0] && rows[0].tr));
  // tua đồng hồ: mỏ chín cách đây 5 phút (create_time lùi 4h05)
  const shift = await q(`update characters set data = jsonb_set(data, '{misc,treasures}', (
      select jsonb_agg(jsonb_set(jsonb_set(t, '{create_time}', to_jsonb((t->>'create_time')::bigint - 14700)), '{plunder_time}', to_jsonb((t->>'plunder_time')::bigint - 14700)))
      from jsonb_array_elements(data->'misc'->'treasures') t)) where account_id=$1 returning id`, [up[0]]);
  console.log("shift", shift.length);
  s = await connect();
  await s.ask("Login", [up[0], up[1], 1]);
  await s.ask("PlayerInfo", []);
  const list = D(await s.ask("PlayerTreasure", [])).treasures || [];
  console.log("after relogin mines:", list.length, "can_pick", list.map((t) => t.can_pick).join(","));
  const a0 = D(await s.ask("PlayerInfo", [])).player_attr || {};
  const rv = await s.ask("ReviceTreasure", [list[0] && list[0].id]);
  const a1 = D(await s.ask("PlayerInfo", [])).player_attr || {};
  console.log("revice", rv.error ? JSON.stringify(rv.error) : "ok", "gold", a0.gold, "->", a1.gold, "stone", a0.stone, "->", a1.stone);
  console.log("mines left", (D(await s.ask("PlayerTreasure", [])).treasures || []).length);
  const tick = await new Promise((res) => { http.get("http://127.0.0.1:" + PORT + "/__tick?now=" + (Math.floor(Date.now()/1000) + 86400), (r) => { let d=""; r.on("data",c=>d+=c); r.on("end",()=>res(d)); }); });
  console.log("tick", tick.slice(0, 120));
  const d2 = D(await s.ask("DailyInfo", [])).dailyCount || {};
  console.log("after 05:00: t16", d2.PLAYER_DIALY_TASK_16, "dug", d2.DUG_COUNT, "pl", d2.PLUNDER_COUNT);
  s.close(); process.exit(0);
})().catch((e) => { console.log("ERR", e.stack); process.exit(1); });
