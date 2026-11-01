// Kiểm biên bản replay đã lưu: GetChatFightData [noteId] trả `history.fight_data` (PkNotesItemRender.onVideo).
const path = require("path");
const WebSocket = require(path.join(__dirname, "../../../server/node_modules/ws"));
const [port, accId, key, sid, noteId] = process.argv.slice(2);
const ws = new WebSocket("ws://127.0.0.1:" + port + "/rpc?sid=" + Number(sid));
let waiters = [];
ws.on("message", (m) => {
  const pkg = JSON.parse(m.toString());
  if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast"].includes(pkg.func_name)) return;
  const w = waiters.shift(); if (w) w(pkg);
});
const ask = (fn, params) => new Promise((res) => { waiters.push(res); ws.send(JSON.stringify({ func_name: fn, params })); setTimeout(() => res({ timeout: true }), 8000); });
ws.on("open", async () => {
  await ask("Login", [Number(accId), key, 0]);
  const r = await ask("GetChatFightData", [Number(noteId)]);
  const h = (r.data || {}).history;
  if (!h || typeof h === "string") { console.log("KHÔNG có biên bản (history=" + JSON.stringify(h) + ")"); process.exit(1); }
  const fd = h.fight_data || "";
  console.log("def_name=" + h.def_name + " is_atk_win=" + h.is_atk_win + " fight_data=" + fd.length + " ký tự");
  const rec = JSON.parse(fd);
  console.log("result=" + rec.result + " seed=" + rec.seed + " arena_protocol=" + rec.arena_protocol +
    " maxframetime=" + rec.maxframetime + " bm=" + String(rec.bm).slice(0, 20) + "… frames=" +
    Object.keys(rec).filter((k) => /^\d+$/.test(k)).length);
  ws.close(); process.exit(0);
});
