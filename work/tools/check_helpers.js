// For commands whose data is read inside helper functions (helper_paths2.json), call the mock and
// report helper-read fields that are missing. Fields read from each element of a list are checked
// on the first element when the prefixed value is an array/object of records.
const WebSocket = require("/home/minhnq03/Downloads/game ninja tự làm/work/server/node_modules/ws");
const spec = require("./helper_paths2.json");
const ws = new WebSocket("ws://127.0.0.1:" + (process.env.MOCK_PORT || 8899) + "/rpc");
const pending = new Map();
ws.on("message", (m) => { const p = JSON.parse(m.toString()); const cb = pending.get(p.func_name); if (cb) { pending.delete(p.func_name); cb(p); } });
const ask = (cmd) => new Promise((r) => { pending.set(cmd, r); ws.send(JSON.stringify({ func_name: cmd, params: [] })); setTimeout(() => { if (pending.has(cmd)) { pending.delete(cmd); r({ timeout: true }); } }, 1500); });
const get = (o, ps) => ps.reduce((x, k) => (x == null ? undefined : x[k]), o);
const results = [];
ws.on("open", async () => {
  for (const [cmd, uses] of Object.entries(spec)) {
    const reply = await ask(cmd);
    if (reply.timeout) { console.log(cmd, "NO REPLY"); results.push({ cmd, issue: "no_reply" }); continue; }
    for (const u of uses) {
      let base = get(reply.data, u.prefix);
      const prefix = u.prefix.join(".") || "(data)";
      if (base == null) { console.log(cmd, "via", u.via, "MISSING prefix", prefix); results.push({ cmd, issue: "prefix_missing", prefix }); continue; }
      const sample = Array.isArray(base) ? base[0] : (typeof base === "object" && u.fields.every((f) => !(f in base)) ? Object.values(base)[0] : base);
      if (sample == null) { console.log(cmd, "via", u.via, "EMPTY list at", prefix); results.push({ cmd, issue: "empty", prefix }); continue; }
      const miss = u.fields.filter((f) => typeof sample === "object" && !(f in sample));
      if (miss.length) { console.log(cmd, "via", u.via, "missing:", miss.join(",")); results.push({ cmd, issue: "field_missing", prefix, fields: miss }); }
    }
  }
  require("fs").writeFileSync("missing_helpers.json", JSON.stringify(results, null, 1));
  ws.close();
});
