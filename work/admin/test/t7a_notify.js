// T7a — kênh nội bộ admin -> game: admin cộng vàng cho nhân vật ĐANG ONLINE thì tiến trình game
// phải đẩy PlayerAttr (HUD đổi ngay, không cần đăng nhập lại), và khoá tài khoản thì ngắt kết nối.
// Test tự chạy một mock game riêng ở MOCK_PORT (mặc định 8895, KHÔNG dùng 8899/8901 của job khác)
// và dùng DB ninja_test.
//   ADMIN_PORT=8893 MOCK_PORT=8895 PGDATABASE=ninja_test node test/t7a_notify.js
const path = require("path");
const { spawn } = require("child_process");
const u = require("./_util");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));

const MOCK_PORT = Number(process.env.MOCK_PORT || 8895);
const MOCK = "http://127.0.0.1:" + MOCK_PORT;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function startMock() {
  const logs = [];
  const child = spawn(process.execPath, [path.join(__dirname, "../../server/index.js")], {
    env: Object.assign({}, process.env, { MOCK_PORT: String(MOCK_PORT), PGDATABASE: process.env.PGDATABASE || "ninja_test", MOCK_TEST: "1" }),
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (c) => logs.push(String(c)));
  child.stderr.on("data", (c) => logs.push(String(c)));
  for (let i = 0; i < 150; i += 1) {
    await sleep(100);
    try {
      const res = await fetch(MOCK + "/auth?api=get_server_list", { method: "POST", body: "[]" });
      if (res.ok) return { child, logs };
    } catch (e) { /* chưa lên */ }
  }
  throw new Error("mock game không lên ở cổng " + MOCK_PORT + ":\n" + logs.join("").slice(-600));
}

async function stopMock(mock) {
  if (!mock) return;
  mock.child.kill("SIGTERM");
  await new Promise((r) => {
    const t = setTimeout(() => { mock.child.kill("SIGKILL"); r(); }, 3000);
    mock.child.on("exit", () => { clearTimeout(t); r(); });
  });
}

function connect() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket("ws://127.0.0.1:" + MOCK_PORT + "/rpc");
    ws.messages = [];
    ws.closed = false;
    ws.on("message", (raw) => { try { ws.messages.push(JSON.parse(raw.toString())); } catch (e) { /* bỏ */ } });
    ws.on("close", () => { ws.closed = true; });
    ws.on("open", () => resolve(ws));
    ws.on("error", reject);
    setTimeout(() => reject(new Error("ws timeout")), 5000);
  });
}

async function waitFor(ws, pred, label, ms) {
  const end = Date.now() + (ms || 5000);
  while (Date.now() < end) {
    const hit = ws.messages.findIndex(pred);
    if (hit >= 0) return ws.messages.splice(hit, 1)[0];
    await sleep(100);
  }
  throw new Error("không nhận được " + label + " trong " + (ms || 5000) + "ms");
}

module.exports = {
  name: "t7a_notify",
  async run() {
    const admin = await u.makeAdmin("t7a_ntf", "owner");
    const c = new u.Client();
    await c.login(admin.username, admin.password);

    const mock = await startMock();
    let ws;
    try {
      // 1) Tài khoản thật qua /auth của mock game (đường đi thật, không chèn DB).
      const username = "t7a_notify_" + Date.now();
      const password = "pw_test_1234";
      const reg = await fetch(MOCK + "/auth?api=signup", { method: "POST", body: JSON.stringify([username, password]) });
      const regBody = await reg.json();
      u.check("mock game: đăng ký tài khoản -> có id + session", Array.isArray(regBody) && regBody[0] > 0 && !!regBody[1], JSON.stringify(regBody).slice(0, 80));
      const accountId = Number(regBody[0]);
      u.created.accounts.push(accountId);

      ws = await connect();
      ws.send(JSON.stringify({ func_name: "Login", params: [accountId, regBody[1], 1] }));
      const login = await waitFor(ws, (p) => p.func_name === "Login", "reply Login");
      u.check("vào game được (Login trả player_id)", !!(login.data && login.data.player_id), JSON.stringify(login.data || login.error));
      const charId = Number(login.data.player_id);
      u.created.characters.push(charId);

      const goldBefore = Number((await u.pool.query("SELECT gold FROM characters WHERE id = $1", [charId])).rows[0].gold);
      ws.messages.length = 0;

      // 2) Admin cộng 1.000 vàng -> game đẩy PlayerAttr cho đúng kết nối đang online.
      const adjust = await c.post("/api/characters/" + charId + "/adjust", { gold: 1000, reason: "Đền bù lỗi mất vật phẩm" });
      u.check("admin cộng 1.000 vàng -> 200", adjust.status === 200, "status=" + adjust.status + " " + (adjust.body && adjust.body.error));
      const push = await waitFor(ws, (p) => p.func_name === "PlayerAttr" && p.data && p.data.gold === goldBefore + 1000, "PlayerAttr mang vàng mới", 6000);
      u.check("người chơi online nhận PlayerAttr với vàng mới (HUD đổi ngay)", push.data.gold === goldBefore + 1000, goldBefore + " -> " + push.data.gold);
      const goldDb = Number((await u.pool.query("SELECT gold FROM characters WHERE id = $1", [charId])).rows[0].gold);
      u.check("DB và RAM khớp nhau sau khi admin cộng", goldDb === goldBefore + 1000 && push.data.gold === goldDb, "db=" + goldDb + " ram=" + push.data.gold);

      // 3) Trừ thể lực + đổi cấp cũng phải tới HUD.
      ws.messages.length = 0;
      const spBefore = Number((await u.pool.query("SELECT sp FROM characters WHERE id = $1", [charId])).rows[0].sp);
      await c.post("/api/characters/" + charId + "/adjust", { sp: -5, level: 2, reason: "Đền bù lỗi nhiệm vụ" });
      const push2 = await waitFor(ws, (p) => p.func_name === "PlayerAttr" && p.data && p.data.sp === spBefore - 5, "PlayerAttr thể lực", 6000);
      u.check("admin trừ thể lực -> PlayerAttr mang thể lực mới", push2.data.sp === spBefore - 5, spBefore + " -> " + push2.data.sp);
      u.check("admin đổi cấp -> PlayerAttr mang cấp mới", push2.data.team_lv === 3, "team_lv=" + push2.data.team_lv);

      // 4) Khoá tài khoản -> game ngắt kết nối của nhân vật đang online.
      ws.messages.length = 0;
      const ban = await c.post("/api/accounts/" + accountId + "/ban", { reason: "Gian lận nạp thẻ", days: 2 });
      u.check("admin khoá tài khoản -> 200", ban.status === 200, "status=" + ban.status);
      const kick = await waitFor(ws, (p) => p.func_name === "Login" && p.error && p.error.code === 4, "gói Login lỗi 4 khi bị khoá", 6000);
      u.check("tài khoản bị khoá: game báo lỗi code 4 cho người chơi", kick.error.msg.indexOf("khóa") >= 0 || kick.error.msg.indexOf("khoá") >= 0, kick.error.msg);
      for (let i = 0; i < 50 && !ws.closed; i += 1) await sleep(100);
      u.check("tài khoản bị khoá: kết nối bị đóng", ws.closed === true);

      // 5) Đăng nhập lại bị từ chối vì đang bị khoá (đường auth thật).
      const retry = await fetch(MOCK + "/auth?api=signin", { method: "POST", body: JSON.stringify([username, password]) });
      const retryBody = await retry.json();
      u.check("đăng nhập lại khi đang bị khoá -> lỗi", !!(retryBody && retryBody.err_code), JSON.stringify(retryBody).slice(0, 90));

      // 6) Mở khoá để dọn dẹp sạch.
      const unban = await c.post("/api/accounts/" + accountId + "/unban", { reason: "Kiểm thử xong" });
      u.check("mở khoá tài khoản -> 200", unban.status === 200, "status=" + unban.status);
    } finally {
      if (ws) { try { ws.close(); } catch (e) { /* ignore */ } }
      await stopMock(mock);
    }
  },
};

if (require.main === module) {
  (async () => {
    const svc = await u.startService();
    try { await module.exports.run(); } finally { await u.stopService(svc); await u.cleanup(); await u.pool.end(); }
    const s = u.summary();
    console.log("\n" + module.exports.name + ": " + s.pass + " PASS / " + s.fail + " FAIL");
    process.exit(s.fail ? 1 : 0);
  })();
}
