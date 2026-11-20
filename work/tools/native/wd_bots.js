// Bot WS cho test Huyết Nguyệt trên Waydroid (mock :33900, schema n39, server 3 như app test).
//   node wd_bots.js join <mãPhòng> <n> [lệchNinja]      — n bot vào phòng, chọn 1 ninja, sẵn sàng
//   node wd_bots.js host <độKhó> <open0/1> <kênh world|guild> — 1 bot lập phòng, mời lên kênh, chờ
// Bot giữ kết nối 600 s (để còn trong phòng), in "READY <tên> <cid>" từng bot. Chỉ dùng DB *_test.
"use strict";
const R = process.env.HOME + "/Downloads/ninja-worktrees/master/work/server";
process.env.PGDATABASE = "ninja_test"; process.env.PGOPTIONS = "-c search_path=n39,public";
const cfg = require(R + "/db/config.js");
const WebSocket = require(R + "/node_modules/ws");
const MOCK = "http://127.0.0.1:33900", SID = 3;
const HEROES = [10010, 10020, 10030, 10040, 10060, 10050, 10080, 10090];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const conn = () => new Promise((ok, no) => { const ws = new WebSocket("ws://127.0.0.1:33900"); ws.on("open", () => ok(ws)); ws.on("error", no); });
function rpc(ws, name, params) {
  return new Promise((ok) => {
    const on = (m) => { let p; try { p = JSON.parse(m); } catch (e) { return; } if (p.func_name === name) { ws.off("message", on); ok(p); } };
    ws.on("message", on); ws.send(JSON.stringify({ func_name: name, params: params || [] }));
    setTimeout(() => { ws.off("message", on); ok({ error: "timeout " + name }); }, 8000);
  });
}
const E = (r) => (r && r.error ? JSON.stringify(r.error).slice(0, 120) : "ok");
async function bot(i, heroOff) {
  const u = "bot" + i + Date.now().toString(36).slice(-5), pw = "pw" + i + "xyz";
  const reg = await (await fetch(MOCK + "/auth?api=signup", { method: "POST", body: JSON.stringify([u, pw]) })).json();
  let ws = await conn();
  const lg = await rpc(ws, "Login", [Number(reg[0]), reg[1], SID]);
  const cid = lg.data && lg.data.player_id;
  await rpc(ws, "PlayerInfo"); ws.close(); await sleep(2500);
  const hid = HEROES[(i + heroOff) % HEROES.length], name = "Bot" + u.slice(-4);
  await cfg.pool.query("UPDATE characters SET level=60, name=$2 WHERE id=$1", [cid, name]);
  await cfg.pool.query("INSERT INTO character_heroes(character_id, hero_id, data) SELECT $1, $2, jsonb_set(data,'{hero_id}',to_jsonb($2::int)) FROM character_heroes WHERE character_id=1 LIMIT 1 ON CONFLICT DO NOTHING", [cid, hid]);
  await cfg.pool.query("INSERT INTO character_items(character_id,item_id,amount) VALUES ($1,10410,5) ON CONFLICT (character_id,item_id) DO UPDATE SET amount=5", [cid]);
  ws = await conn(); await rpc(ws, "Login", [Number(reg[0]), reg[1], SID]); await rpc(ws, "PlayerInfo");
  return { ws, cid, hid, name };
}
(async () => {
  const [mode, a, b, c] = process.argv.slice(2);
  if (mode === "join") {
    for (let i = 0; i < Number(b || 1); i++) {
      const p = await bot(i, Number(c || 0));
      const j = await rpc(p.ws, "CoBossJoin", [String(a)]), s = await rpc(p.ws, "CoBossSelect", [p.hid]), r = await rpc(p.ws, "CoBossReady", [1]);
      console.log("READY", p.name, p.cid, "join", E(j), "select", E(s), "ready", E(r));
    }
  } else if (mode === "host") {
    const p = await bot(0, 5);
    const cr = await rpc(p.ws, "CoBossCreate", [Number(a || 1), Number(b || 1)]);
    const s = await rpc(p.ws, "CoBossSelect", [p.hid]), r = await rpc(p.ws, "CoBossReady", [1]);
    const inv = await rpc(p.ws, "CoBossInvite", [c || "world"]);
    const info = await rpc(p.ws, "CoBossInfo");
    console.log("HOST", p.name, p.cid, "create", E(cr), "select", E(s), "ready", E(r), "invite", E(inv), "code", info.data && info.data.room && info.data.room.code);
    // Chủ phòng bot: khi phòng có ≥ want người và tất cả sẵn sàng ⇒ CoBossStart (1 lần), in kết quả.
    const want = Number(process.env.WANT || 2);
    for (let k = 0; k < 120; k++) {
      await sleep(3000);
      const d = (await rpc(p.ws, "CoBossInfo")).data || {}, room = d.room || {}, ms = room.members || [];
      const ok = ms.length >= want && ms.every((m) => m.ready);
      if (k % 5 === 0) console.log("ROOM", ms.length, "người", ms.map((m) => m.name + (m.ready ? "✓" : "…")).join(" "));
      if (ok) { const st = await rpc(p.ws, "CoBossStart"); console.log("START", E(st)); break; }
    }
  }
  console.log("giữ kết nối 600 s"); await sleep(600000); process.exit(0);
})().catch((e) => { console.log("ERR", e.message); process.exit(1); });
