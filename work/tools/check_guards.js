// Call each command with guarded fields and report guards the mock reply would fail (silent no-op).
const WebSocket = require("/home/minhnq03/Downloads/game ninja tự làm/work/server/node_modules/ws");
const spec = require("./guard_fields.json");
const ws = new WebSocket("ws://127.0.0.1:8899/rpc");
const pending = new Map();
ws.on("message", (m) => { const p = JSON.parse(m.toString()); const cb = pending.get(p.func_name); if (cb) { pending.delete(p.func_name); cb(p); } });
const ask = (cmd) => new Promise((r) => { pending.set(cmd, r); ws.send(JSON.stringify({ func_name: cmd, params: [] })); setTimeout(() => { if (pending.has(cmd)) { pending.delete(cmd); r({ timeout: true }); } }, 1500); });
ws.on("open", async () => {
  let bad = 0;
  for (const [cmd, fields] of Object.entries(spec)) {
    if (cmd.startsWith("?")) { console.log(cmd, "(dynamic cmd) guards:", fields.join(",")); continue; }
    const r = await ask(cmd);
    if (r.timeout) { console.log(cmd, "NO REPLY"); bad++; continue; }
    const miss = fields.filter((f) => !r.data || r.data[f] === undefined || r.data[f] === null || r.data[f] === 0 || r.data[f] === "");
    if (miss.length) { bad++; console.log(cmd, "guard fields missing/falsy:", miss.join(","), r.error ? "(error: " + r.error.msg + ")" : ""); }
  }
  console.log("commands with failing guards:", bad);
  ws.close();
});
