// Compare fields that models read from stored rows (records_spec.json) with live mock replies.
// '*' in a path means "first element/value". Prints MISMATCH (missing fields, with near-name hints)
// and EMPTY (no row to check).
const WebSocket = require("/home/minhnq03/Downloads/game ninja tự làm/work/server/node_modules/ws");
const specs = require("./records_spec.json");
// PlayerArenaInfo cần fighter_id CÓ THẬT: từ T12 (arena_ladder.js) NPC = 900000+hạng nên 900001 chỉ
// tồn tại khi hạng 1 trống ⇒ lấy đối thủ từ MatchFighters (PkView.js:97-100) thay vì viết cứng.
const PARAMS = { Hero: [10010], Item: [10], Equip: [20001], NinjaTool: [1], DugTreasure: [], TreasureInfo: [] };
const ws = new WebSocket("ws://127.0.0.1:" + (process.env.MOCK_PORT || 8899) + "/rpc");
const pending = new Map();
ws.on("message", (m) => { const p = JSON.parse(m.toString()); const cb = pending.get(p.func_name); if (cb) { pending.delete(p.func_name); cb(p); } });
const ARENA = require("./arena_foe");
const params = async (cmd) => PARAMS[cmd] || (cmd === "PlayerArenaInfo" ? [await ARENA.foeId((c, p) => askOne(c, p))] : []);
const askOne = (cmd, prm) => new Promise((r) => { pending.set(cmd, r); ws.send(JSON.stringify({ func_name: cmd, params: prm || [] })); setTimeout(() => { if (pending.has(cmd)) { pending.delete(cmd); r({ timeout: true }); } }, 1500); });
const ask = async (cmd) => askOne(cmd, await params(cmd));
function walk(v, path) {
  for (const k of path) {
    if (v == null) return undefined;
    if (k === "*") { v = Array.isArray(v) ? v[0] : (typeof v === "object" ? Object.values(v)[0] : undefined); }
    else v = v[k];
  }
  return v;
}
const near = (f, keys) => keys.filter((k) => k !== f && (k.startsWith(f) || f.startsWith(k) || k.replace(/_/g, "") === f.replace(/_/g, "")));
ws.on("open", async () => {
  const seen = new Set();
  for (const s of specs) {
    const key = s.cmd + "|" + s.via + "|" + s.path.join("/");
    if (seen.has(key) || !s.fields.length) continue;
    seen.add(key);
    const r = await ask(s.cmd);
    if (r.timeout) { console.log("NOREPLY", s.cmd); continue; }
    if (r.error) { console.log("ERROR  ", s.cmd, s.via, r.error.msg); continue; }
    let row = walk(r.data, s.path);
    if (row == null || (typeof row === "object" && !Array.isArray(row) && Object.keys(row).length === 0)) { console.log("EMPTY  ", s.cmd, s.via, s.path.join("/") || "(data)"); continue; }
    if (typeof row !== "object") continue;
    const keys = Object.keys(row);
    const miss = s.fields.filter((f) => !(f in row));
    if (miss.length) console.log("MISMATCH", s.cmd, s.via, s.path.join("/") || "(data)", "missing:", miss.map((f) => f + (near(f, keys).length ? "(~" + near(f, keys).join("/") + ")" : "")).join(", "));
  }
  ws.close();
});
