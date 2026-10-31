// Verify handler errors reach pkg.error (what the client reads), using a purchase that must fail.
const WebSocket = require("/home/minhnq03/Downloads/game ninja tự làm/work/server/node_modules/ws");
const ws = new WebSocket("ws://127.0.0.1:" + (process.env.MOCK_PORT || 8899) + "/rpc");
ws.on("open", () => ws.send(JSON.stringify({ func_name: "BattlePassRedeem", params: ["nothing"] })));
ws.on("message", (m) => { const p = JSON.parse(m.toString()); console.log("error at top:", JSON.stringify(p.error), "| data keys:", Object.keys(p.data || {}).length); ws.close(); });
