// T12t — đăng nhập bằng CLICK THẬT vào client của job (dùng loginToHome của screen_nav).
//   node work/tools/t12t_login.js [cổng player] <tài khoản> [mật khẩu]
// Cổng player suy ra từ MOCK_PORT qua work/tools/ports.js (mỗi job một cổng, không hard-code), hoặc
// truyền tay ở tham số 1 / biến T12T_PLAYER_PORT.
const path = require("path");
const fs = require("fs");
const { makeNav, loginToHome } = require("./screen_nav");
const PORTS = require("./ports");

const PORT = process.argv[2] || String(PORTS.mockPort(51, "T12T_PLAYER_PORT"));
const ACC = process.argv[3];
const PASS = process.argv[4] || "pw12345";
const DIR = path.join(__dirname, "reports", "T12t");
fs.mkdirSync(DIR, { recursive: true });
const nav = makeNav(PORT, DIR);

(async () => {
  const r = await loginToHome(nav, { acc: ACC, pass: PASS, reload: true });
  console.log("đăng nhập:", JSON.stringify(r));
  await nav.get("/shot?path=" + path.join(DIR, "00_home.png"));
  process.exit(r.ok ? 0 : 1);
})().catch((e) => { console.error("LỖI", e.message); process.exit(2); });
