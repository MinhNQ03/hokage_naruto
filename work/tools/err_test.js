// Verify handler errors reach pkg.error (what the client reads), using a purchase that must fail.
const WSC = require("./ws_client");
// Client dùng chung ws_client.js: reply khớp theo `func_name`, push của server tự vào `pushes`.
(async () => {
  const c = await WSC.connect(process.env.MOCK_PORT || 8899);
  const p = await c.ask("BattlePassRedeem", ["nothing"]);
  console.log("error at top:", JSON.stringify(p.error), "| data keys:", Object.keys(p.data || {}).length);
  c.close();
})();
