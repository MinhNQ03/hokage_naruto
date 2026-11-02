const WSC = require("./ws_client");
const cmds = process.argv.slice(2);
// Client dùng chung ws_client.js: reply khớp theo `func_name`, push của server tự vào `pushes`.
(async () => {
  const c = await WSC.connect(process.env.MOCK_PORT || 8899);
  for (const cmd of cmds) {
    const p = await c.ask(cmd.split(":")[0], (cmd.split(":")[1] || "").split(",").filter(Boolean).map(Number));
    console.log(JSON.stringify(p).slice(0, 300));
  }
  c.close();
})();
