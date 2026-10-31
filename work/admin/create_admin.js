// Creates a GM console account. The first one is normally an owner:
//   node work/admin/create_admin.js <tên_đăng_nhập> [viewer|gm|owner]
// Password is typed twice and never echoed, never logged and never passed on the command line.
// For scripted setups (tests, first boot) it can come from ADMIN_PASSWORD / ADMIN_ROLE instead.
const readline = require("readline");
const path = require("path");
const auth = require("./lib/auth");
const { pool } = require("./lib/db");

function ask(question, hidden) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      const write = rl._writeToOutput.bind(rl);
      rl._writeToOutput = (s) => { if (s === question) write(s); };
    }
    rl.question(question, (ans) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(ans);
    });
  });
}

async function main() {
  const username = String(process.argv[2] || process.env.ADMIN_USERNAME || "").trim();
  const role = String(process.argv[3] || process.env.ADMIN_ROLE || "owner").trim();
  if (!username) {
    console.error("Cách dùng: node work/admin/create_admin.js <tên_đăng_nhập> [viewer|gm|owner]");
    process.exit(2);
  }
  let password = process.env.ADMIN_PASSWORD || "";
  if (!password) {
    password = await ask("Mật khẩu cho " + username + ": ", true);
    const again = await ask("Nhập lại mật khẩu: ", true);
    if (password !== again) {
      console.error("Hai lần nhập mật khẩu không khớp");
      process.exit(1);
    }
  }
  const res = await auth.createAdmin(username, password, role);
  if (res.error) {
    console.error("Không tạo được tài khoản quản trị: " + res.error);
    process.exit(1);
  }
  console.log("Đã tạo tài khoản quản trị: " + res.admin.username + " (vai trò " + res.admin.role + ", id " + res.admin.id + ")");
  console.log("Đăng nhập tại http://127.0.0.1:" + (process.env.ADMIN_PORT || 8890) + "/");
}

main()
  .catch((e) => {
    if (e.code === "42P01") console.error("Thiếu bảng quản trị — chạy trước: node work/server/db/migrate.js");
    else console.error("Lỗi: " + e.message);
    process.exit(1);
  })
  .finally(() => pool.end().catch(() => {}));
