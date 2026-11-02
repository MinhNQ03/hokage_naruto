// World chat round trip: empty send must error, a real message must appear in history.
const WSC = require("./ws_client");
const steps = [["LsvChatSend", [" ", 0]], ["LsvChatSend", ["Xin chào làng Lá", 0]], ["LsvChatHistory", []]];
// Client dùng chung ws_client.js: reply khớp theo `func_name`, push của server tự vào `pushes`.
(async () => {
  const c = await WSC.connect(process.env.MOCK_PORT || 8899);
  for (const [fn, params] of steps) {
    const p = await c.ask(fn, params);
    console.log(p.func_name, p.error ? "error:" + p.error.msg : JSON.stringify(p.data).slice(0, 120));
  }
  c.close();
})();
