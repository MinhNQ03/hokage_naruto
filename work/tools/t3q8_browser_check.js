// T3q8 — bản RÚT GỌN của t3q8_button_sweep.js dùng cho regress: tự dựng client tĩnh + một Chrome
// (player.js), đăng ký tài khoản mới bằng HTTP rồi ĐĂNG NHẬP BẰNG CLICK THẬT, quét nút màn làng +
// màn bản đồ, và chạy ĐỐI CHỨNG ÂM (chèn một nút không làm gì: công cụ PHẢI báo DEAD, nếu không thì
// công cụ hỏng và mọi kết luận "không có nút chết" là giả).
//
//   MOCK_PORT=8911 node work/tools/t3q8_browser_check.js [--keep]
// Cổng tự suy từ MOCK_PORT (ports.js): client MOCK_PORT+300, player MOCK_PORT+301.
// Exit 0 = PASS (không nút chết, không lỗi listener, đối chứng âm bắt được), 1 = FAIL.
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const ports = require("./ports");
const { makeNav, wait, loginToHome } = require("./screen_nav");

const arg = (n, d) => {
  const hit = process.argv.find((a) => a.startsWith("--" + n + "="));
  return hit ? hit.split("=").slice(1).join("=") : d;
};
const MOCK = Number(process.env.MOCK_PORT || 8899);
const CLIENT_PORT = Number(arg("client", ports.mockPort(200)));
const PLAYER_PORT = Number(arg("player", ports.mockPort(201)));
const SHOTS = path.resolve(arg("shots", path.join(__dirname, "reports", "T3q8", "check")));
// Tài khoản: mặc định tạo MỚI (máy test đã reset DB). Muốn quét bằng tài khoản đã qua tutorial
// (nhiều tính năng đã mở, không phải chờ trận hướng dẫn) thì đặt T3Q8_ACC / T3Q8_PASS.
const ACC = process.env.T3Q8_ACC || "t3q8_" + String(Date.now()).slice(-7);
const PASS = process.env.T3Q8_PASS || "123456";
const NOISE = new Set(["Time"]);

const procs = [];
function start(extra, env) {
  const p = spawn("node", extra, { cwd: __dirname, env: { ...process.env, ...(env || {}) }, stdio: ["ignore", "ignore", "ignore"] });
  procs.push(p);
  return p;
}
function stopAll() {
  for (const p of procs) { try { p.kill("SIGKILL"); } catch (e) {} }
}
const http = (url, opts) => fetch(url, opts);

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  // Tài khoản mới (DB test đã được reset bởi regress). Có T3Q8_ACC thì dùng tài khoản sẵn có.
  if (!process.env.T3Q8_ACC) {
    const r = await http(`http://127.0.0.1:${MOCK}/auth?api=signup`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify([ACC, PASS]) });
    if (!r.ok) { console.error("FAIL không tạo được tài khoản qua /auth"); stopAll(); process.exit(1); }
  }

  start([path.join(__dirname, "static_client.js"), String(CLIENT_PORT), String(MOCK)]);
  start([path.join(__dirname, "player.js"), String(PLAYER_PORT), `http://127.0.0.1:${CLIENT_PORT}/index.html`]);
  await wait(3000);
  const nav = makeNav(PLAYER_PORT, SHOTS);
  const login = await loginToHome(nav, { acc: ACC, pass: PASS, server: process.env.T3Q8_SERVER || "1", reload: false });
  if (!login.ok) { console.error("FAIL đăng nhập/không vào được màn làng — " + login.why); stopAll(); process.exit(1); }
  await nav.hook();
  // ---- ĐỐI CHỨNG ÂM: một nút bấm không làm gì, công cụ PHẢI phân loại DEAD ----
  // Nút "chết" = node có touch listener nhưng KHÔNG làm gì (không lệnh, không toast, không đổi màn).
  // Dùng node + eventManager.addListener để không phụ thuộc tên texture trong plist.
  const inject = `(function(){ if (window.__negDead) return 'exists';
    var n = new cc.Node();
    n.setContentSize(120, 50); n.setPosition(120, 620); n.setAnchorPoint(0.5, 0.5);
    n.__negDead = true;
    n._touchListener = cc.EventListener.create({ event: cc.EventListener.TOUCH_ONE_BY_ONE, swallowTouches: true,
      onTouchBegan: function(){ return true; } });
    cc.eventManager.addListener(n._touchListener, n);
    window.__negDead = n;
    cc.director.getRunningScene().addChild(n, 999);
    return 'injected'; })()`;
  const remove = `(function(){ if (window.__negDead) {
      cc.eventManager.removeListener(window.__negDead._touchListener);
      window.__negDead.removeFromParent(true); window.__negDead = null; return 'removed'; } return 'none'; })()`;
  await nav.ev(inject);
  await wait(600);
  const negBtn = (await nav.buttons()).find((b) => b.x === 120 && b.y === 620);
  let negOk = false;
  if (negBtn) {
    const res = await nav.press(negBtn, { wait: 900 });
    const cmds = res.cmds.filter((c) => !NOISE.has(c));
    negOk = res.reaction === "dead" || (!cmds.length && !res.toasts.length && !res.uiChanged && !res.listenerDelta);
    console.error(`ĐỐI CHỨNG ÂM (nút không làm gì): ${negOk ? "PASS" : "FAIL"} — phân loại: ${res.reaction}`);
  } else {
    console.error("ĐỐI CHỨNG ÂM: FAIL — không thấy nút chèn vào (toạ độ/touch)");
  }
  await nav.ev(remove);
  await wait(400);

  // ---- quét màn làng (tối đa 16 nút) + màn bản đồ nếu mở được ----
  const rows = [];
  const sweep = async (name, limit) => {
    const btns = (await nav.buttons()).slice(0, limit);
    let dead = 0, lerr = 0;
    for (const b of btns) {
      const before = await nav.take();
      void before;
      const res = await nav.press(b, { wait: 1100 });
      const cmds = res.cmds.filter((c) => !NOISE.has(c));
      const reaction = res.listenerDelta > 0 ? "listener-error" : cmds.length ? "cmd" : res.toasts.length ? "toast" : res.uiChanged ? "ui" : "dead";
      if (reaction === "dead") dead++;
      if (res.listenerDelta > 0) lerr++;
      rows.push({ screen: name, label: b.label, x: b.x, y: b.y, reaction, cmds, toasts: res.toasts, listenerItems: res.listenerItems });
      console.error(`  ${reaction.padEnd(14)} ${(b.label || "(" + b.kind + ")").slice(0, 24).padEnd(26)} @${b.x},${b.y}` +
        (cmds.length ? " cmd=" + cmds.join("|") : "") + (res.toasts.length ? " toast=" + res.toasts.join("|").slice(0, 40) : "") +
        (res.listenerDelta ? " LISTENER " + (res.listenerItems[0] || "").slice(0, 50) : ""));
      // đóng màn vừa mở để danh sách nút còn đúng
      if (reaction !== "dead" && (await nav.ui("Đóng")).length === 0) {
        if (!(await nav.atHome())) { await nav.backHome(); }
      }
    }
    return { dead, lerr };
  };
  console.error("\n== quét màn làng ==");
  const village = await sweep("làng", 16);
  let mapRes = { dead: 0, lerr: 0 };
  const homeAgain = await nav.backHome();
  if (homeAgain) {
    const story = (await nav.buttons()).find((b) => /Cốt Truyện/.test(b.label || "")) ||
      (await nav.ui("Cốt Truyện"))[0];
    if (story) {
      await nav.press(story, { wait: 2500 });
      if (!(await nav.atHome())) {
        console.error("\n== quét màn bản đồ ==");
        mapRes = await sweep("bản đồ", 10);
        await nav.backHome();
      }
    }
  }
  const dead = village.dead + mapRes.dead;
  const lerr = village.lerr + mapRes.lerr;
  fs.writeFileSync(path.join(SHOTS, "result.json"), JSON.stringify({ at: new Date().toISOString(), acc: ACC, negOk, dead, lerr, rows }, null, 1));
  console.error(`\nT3q8 nút chết: ${rows.length} lần bấm, ${dead} nút chết, ${lerr} lỗi listener, đối chứng âm ${negOk ? "PASS" : "FAIL"}`);
  console.error(dead === 0 && lerr === 0 && negOk ? "PASS t3q8_nut_chet" : "FAIL t3q8_nut_chet");
  stopAll();
  process.exit(dead === 0 && lerr === 0 && negOk ? 0 : 1);
})().catch((e) => { console.error("LỖI CHẠY:", (e && e.stack) || e); stopAll(); process.exit(2); });
