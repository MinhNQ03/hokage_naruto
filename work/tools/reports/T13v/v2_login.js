// T13v V2 — đăng nhập client của job bằng CLICK THẬT (loginToHome) rồi chụp ảnh màn làng.
//   node work/tools/reports/T13v/v2_login.js <cổng player> <tài khoản> <mật khẩu> [tiền_tố_ảnh]
const path = require("path");
const fs = require("fs");
const { makeNav, loginToHome } = require("../../screen_nav");

const PORT = process.argv[2] || "9353";
const ACC = process.argv[3];
const PASS = process.argv[4] || "pw123456";
const TAG = process.argv[5] || "login";
const DIR = path.join(__dirname);
fs.mkdirSync(DIR, { recursive: true });
const nav = makeNav(PORT, DIR);

(async () => {
  const r = await loginToHome(nav, { acc: ACC, pass: PASS, reload: true });
  await nav.shot("V2_" + TAG + "_home");
  const btns = (await nav.buttons()).map((b) => b.label).filter(Boolean);
  console.log(JSON.stringify({ ok: r.ok, why: r.why, where: await nav.where(), buttons: btns }, null, 1));
  process.exit(r.ok ? 0 : 1);
})().catch((e) => { console.error("LỖI", e.message); process.exit(2); });
