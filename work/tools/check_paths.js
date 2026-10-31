// For every command the client reads nested fields from, call the local mock over WebSocket
// and report which data paths are missing (undefined/null) or empty ([] / {} / "").
// usage: node check_paths.js  (mock must be running on 8899)
const WebSocket = require("/home/minhnq03/Downloads/game ninja tự làm/work/server/node_modules/ws");
const paths = require("./paths_report.json");
const cmds = Object.keys(paths);
const ws = new WebSocket("ws://127.0.0.1:" + (process.env.MOCK_PORT || 8899) + "/rpc");
const pending = new Map();
const results = [];
ws.on("message", (m) => {
  const pkg = JSON.parse(m.toString());
  const cb = pending.get(pkg.func_name);
  if (cb) { pending.delete(pkg.func_name); cb(pkg); }
});
const ask = (cmd) => new Promise((resolve) => {
  pending.set(cmd, resolve);
  ws.send(JSON.stringify({ func_name: cmd, params: [] }));
  setTimeout(() => { if (pending.has(cmd)) { pending.delete(cmd); resolve({ timeout: true }); } }, 1500);
});
const get = (obj, parts) => parts.reduce((o, k) => (o == null ? undefined : o[k]), obj);
ws.on("open", async () => {
  for (const cmd of cmds) {
    const reply = await ask(cmd);
    if (reply.timeout) { results.push({ cmd, problem: "no reply" }); continue; }
    const problems = [];
    for (const p of paths[cmd]) {
      const v = get(reply.data, p);
      if (v === undefined || v === null) problems.push({ path: p.join("."), issue: "missing" });
      else if (v === "" || (Array.isArray(v) && v.length === 0) || (typeof v === "object" && Object.keys(v).length === 0)) problems.push({ path: p.join("."), issue: "empty" });
    }
    if (problems.length) results.push({ cmd, problems });
  }
  require("fs").writeFileSync("missing_data.json", JSON.stringify(results, null, 1));
  console.log("commands checked:", cmds.length, "with problems:", results.length);
  for (const r of results.slice(0, 80)) console.log(r.cmd, JSON.stringify(r.problems || r.problem));
  ws.close();
});
