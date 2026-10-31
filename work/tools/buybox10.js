// Check BuyBox reply shape from the local mock backend.
const WebSocket = require("/home/minhnq03/Downloads/game ninja tự làm/work/server/node_modules/ws");
const ws = new WebSocket("ws://127.0.0.1:" + (process.env.MOCK_PORT || 8899) + "/rpc");
ws.on("open", () => ws.send(JSON.stringify({ func_name: "BuyBox", params: [1, 10] })));
ws.on("message", (m) => { console.log(m.toString().slice(0, 400)); ws.close(); });
