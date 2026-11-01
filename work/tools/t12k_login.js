// Đăng nhập bằng click thật (dùng chung loginToHome) — chỉ để dựng trạng thái cho lần chụp ảnh T12k.
const path = require("path");
const { makeNav, loginToHome, wait } = require("./screen_nav");
const PORTS = require("./ports");
// Cổng Chrome/player.js của job, suy ra từ MOCK_PORT (work/tools/ports.js) — không hard-code cổng.
const nav = makeNav(process.argv[2] || String(PORTS.mockPort(61, "T12K_PLAYER_PORT")), path.join(__dirname, "reports", "T12k"));
(async () => {
  const r = await loginToHome(nav, { acc: process.argv[3], pass: process.argv[4] || "123456", reload: process.argv[5] === "reload" });
  console.log(JSON.stringify(r));
  process.exit(r.ok ? 0 : 1);
})();
