// Creates a GM console account. The first one is normally an owner:
//   node work/admin/create_admin.js <tên_đăng_nhập> [viewer|gm|owner]
// Password is typed twice and never echoed, never logged and never passed on the command line.
// For scripted setups (tests, first boot) it can come from ADMIN_PASSWORD / ADMIN_ROLE instead.
const readline = require("readline");
const auth = require("./lib/auth");
const { pool } = require("./lib/db");

// One readline interface for both questions: when stdin is a pipe both lines can arrive at once, and
// a second interface would never see the second line (the first one already consumed it).
function makePrompt() {
  const tty = Boolean(process.stdin.isTTY);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: tty });
  const buffered = [];
  const waiters = [];
  let hide = false;
  rl.on("line", (line) => {
    const next = waiters.shift();
    if (next) next(line);
    else buffered.push(line);
  });
  if (tty) {
    // Ẩn ký tự đang gõ khi hỏi mật khẩu (chỉ khi có terminal thật).
    const write = rl._writeToOutput.bind(rl);
    rl._writeToOutput = (s) => { if (hide && s !== "\r\n" && s !== "\n") return; write(s); };
  }
  return {
    ask(question, hidden) {
      process.stdout.write(question);
      hide = !!hidden;
      return new Promise((resolve) => {
        const deliver = (line) => {
          hide = false;
          if (hidden) process.stdout.write("\n");
          resolve(String(line || ""));
        };
        if (buffered.length) deliver(buffered.shift());
        else waiters.push(deliver);
      });
    },
    close() { try { rl.close(); } catch (e) { /* đã đóng */ } },
  };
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
    const prompt = makePrompt();
    try {
      password = await prompt.ask("Mật khẩu cho " + username + ": ", true);
      const again = await prompt.ask("Nhập lại mật khẩu: ", true);
      if (password !== again) {
        console.error("Hai lần nhập mật khẩu không khớp");
        process.exit(1);
      }
    } finally {
      prompt.close();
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
