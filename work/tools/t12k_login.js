// Đăng nhập bằng click thật (dùng chung loginToHome) — chỉ để dựng trạng thái cho lần chụp ảnh T12k.
const path = require("path");
const { makeNav, loginToHome, wait } = require("./screen_nav");
const nav = makeNav(process.argv[2] || "9344", path.join(__dirname, "reports", "T12k"));
(async () => {
  const r = await loginToHome(nav, { acc: process.argv[3], pass: process.argv[4] || "123456", reload: process.argv[5] === "reload" });
  console.log(JSON.stringify(r));
  process.exit(r.ok ? 0 : 1);
})();
