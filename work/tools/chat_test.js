// World chat round trip: empty send must error, a real message must appear in history.
const WebSocket = require("/home/minhnq03/Downloads/game ninja tự làm/work/server/node_modules/ws");
const ws = new WebSocket("ws://127.0.0.1:" + (process.env.MOCK_PORT || 8899) + "/rpc");
const steps = [["LsvChatSend", [" ", 0]], ["LsvChatSend", ["Xin chào làng Lá", 0]], ["LsvChatHistory", []]];
let i = 0;
const next = () => { if (i < steps.length) ws.send(JSON.stringify({ func_name: steps[i][0], params: steps[i++][1] })); else ws.close(); };
ws.on("open", next);
ws.on("message", (m) => { const p = JSON.parse(m.toString()); console.log(p.func_name, p.error ? "error:" + p.error.msg : JSON.stringify(p.data).slice(0, 120)); next(); });
