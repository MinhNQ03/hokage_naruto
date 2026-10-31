const WebSocket = require("/home/minhnq03/Downloads/game ninja tự làm/work/server/node_modules/ws");
const cmds = process.argv.slice(2);
const ws = new WebSocket("ws://127.0.0.1:" + (process.env.MOCK_PORT || 8899) + "/rpc");
let i = 0;
ws.on("open", () => { const next = () => { if (i < cmds.length) { ws.send(JSON.stringify({ func_name: cmds[i].split(":")[0], params: (cmds[i].split(":")[1] || "").split(",").filter(Boolean).map(Number) })); i++; } else ws.close(); }; ws.on("message", (m) => { console.log(m.toString().slice(0, 300)); next(); }); next(); });
