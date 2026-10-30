// Sends the login chain over WebSocket to the mock backend and checks each reply.
const WebSocket = require("/home/minhnq03/Downloads/game ninja tự làm/work/server/node_modules/ws");
const chain = ["Login", "GetLastGuide", "PlayerInfo", "BagInfo", "GetSecrets", "ChapterInfo", "Time"];
const ws = new WebSocket("ws://127.0.0.1:8899");
let i = 0;
ws.on("open", () => ws.send(JSON.stringify({ func_name: chain[0], params: [1, "local-session", 1] })));
ws.on("message", (raw) => {
  const pkg = JSON.parse(raw.toString());
  const ok = pkg.func_name === chain[i] && pkg.data !== undefined;
  console.log((ok ? "OK   " : "FAIL ") + pkg.func_name + " " + JSON.stringify(pkg.data).slice(0, 110));
  if (++i < chain.length) ws.send(JSON.stringify({ func_name: chain[i], params: [] }));
  else { console.log("chain complete"); ws.close(); process.exit(0); }
});
ws.on("error", (e) => { console.log("ERR " + e.message); process.exit(1); });
setTimeout(() => { console.log("timeout at " + chain[i]); process.exit(1); }, 5000);
