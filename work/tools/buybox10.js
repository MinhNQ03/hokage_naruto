// Check BuyBox reply shape from the local mock backend.
const WSC = require("./ws_client");
// Client dùng chung ws_client.js: reply khớp theo `func_name`, push của server tự vào `pushes`.
(async () => {
  const c = await WSC.connect(process.env.MOCK_PORT || 8899);
  const p = await c.ask("BuyBox", [1, 10]);
  console.log(JSON.stringify(p).slice(0, 400));
  c.close();
})();
