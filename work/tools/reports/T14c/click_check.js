// T14c — CLICK KIỂM bug #131 trên client THẬT (Chrome) + mock riêng của job:
//   client tĩnh cổng 37702 → mock 37701, Chrome do player.js lái ở cổng 9352.
//
// Kịch bản: dựng tài khoản BẰNG SCRIPT (build_account.js: đăng ký → 2 rương hướng dẫn → chiếm 2 cứ
// điểm → SetLastGuide 99 → GM nâng cấp đội 30 để mở Cứ Điểm, MainScene.js:2541-2548) → đăng nhập bằng
// CLICK THẬT → ☰ (1054,41) → icon Nhiệm vụ (1065,565) → đọc trạng thái màn (MissionMain._missions:
// `reach == Honor.REACH`, `amount >= config.amount` — MissionMain.js:109-114) → bấm vào CHÍNH DÒNG
// "Chiếm cứ điểm" (khi reach == REACH, cả dòng là nút nhận: HonorItemRender.js:22-27) → ảnh trước/sau,
// đọc số kim cương trên HUD (gamePlayer.stone) + lệnh WS client gửi.
//
// Chạy: MOCK_PORT=37701 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j82,public" \
//       T14C_ACC=t14c_click2 node work/tools/reports/T14c/click_check.js
const path = require("path");
const fs = require("fs");
const { spawn, execFileSync } = require("child_process");
const { makeNav, wait, loginToHome } = require(path.join(__dirname, "../../screen_nav"));

const MOCK = Number(process.env.MOCK_PORT || 37701);
const CLIENT_PORT = Number(process.env.T14C_CLIENT_PORT || 37702);
const PLAYER_PORT = Number(process.env.T14C_PLAYER_PORT || 9352);
const ACC = process.env.T14C_ACC || "t14c_click2";
const PASS = process.env.T14C_PASS || "123456";
const SERVER = Number(process.env.T14C_SERVER || 3);
const SHOTS = path.join(__dirname);

let pass = 0, fail = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) pass += 1; else fail += 1; };
const procs = [];
const start = (args, env) => {
  const p = spawn("node", args, { cwd: path.join(__dirname, "../.."), env: { ...process.env, ...(env || {}) }, stdio: ["ignore", "ignore", "ignore"] });
  procs.push(p);
  return p;
};
const stopAll = () => { for (const p of procs) { try { p.kill("SIGKILL"); } catch (e) { /* đã chết */ } } };

(async () => {
  // ---- 1. Tài khoản dựng bằng SCRIPT (không click qua hướng dẫn) ----
  const build = execFileSync(process.execPath, [path.join(__dirname, "build_account.js")], {
    env: { ...process.env, T14C_ACC: ACC, T14C_PASS: PASS, T14C_SERVER: String(SERVER) },
    encoding: "utf8", timeout: 180000,
  });
  const built = /progress #16 = (\d+)\/2/.exec(build);
  check(!!built && Number(built[1]) >= 2, "SCRIPT dựng tài khoản " + ACC + ": nhiệm vụ #16 = " + (built && built[1]) + "/2, đội Lv30 (GM)");

  // ---- 2. Client tĩnh + Chrome mới (xoá hồ sơ để chắc chắn đứng ở màn đăng nhập) ----
  fs.rmSync("/tmp/player-chrome-" + PLAYER_PORT, { recursive: true, force: true });
  start([path.join(__dirname, "../../static_client.js"), String(CLIENT_PORT), String(MOCK)]);
  start([path.join(__dirname, "../../player.js"), String(PLAYER_PORT), "http://127.0.0.1:" + CLIENT_PORT + "/index.html"]);
  await wait(5000);
  const nav = makeNav(PLAYER_PORT, SHOTS);
  const login = await loginToHome(nav, { acc: ACC, pass: PASS, server: String(SERVER), reload: false });
  check(login.ok, "ĐĂNG NHẬP BẰNG CLICK THẬT → màn làng (" + login.why + ")");
  if (!login.ok) { stopAll(); process.exit(1); }
  await nav.hook();

  const evalJs = async (js) => (await nav.get("/eval?js=" + encodeURIComponent(js))).value;
  const labels = async () => (await nav.ui()).filter((n) => n.type === "label").map((n) => n.text);
  const has = async (t) => (await labels()).some((x) => x === t);
  const mission = () => evalJs(`(function(){var out=null;(function w(n){if(!n||out)return;if(n._missions){out=n._missions;return;}var k=n.getChildren?n.getChildren():[];for(var i=0;i<k.length;i++)w(k[i]);})(cc.director.getRunningScene());if(!out)return null;for(var id in out)if(Number(out[id].id)===16)return JSON.stringify({reach:out[id].reach,amount:out[id].amount,target:out[id].config.amount});return null;})()`);
  const stone = () => evalJs("(function(){return gamePlayer.stone;})()");

  // Popup hồ sơ (Đổi avatar/tên/khung) che làng sau lần đăng nhập đầu → đóng bằng nút X của nó.
  if (await has("Đổi avatar")) { await nav.click(902, 144); await wait(900); }

  // ---- 3. Mở thẳng màn Nhiệm vụ: ☰ → icon Nhiệm vụ ----
  await nav.click(1054, 41); await wait(1200);
  await nav.click(1065, 565); await wait(3000);
  const m0 = JSON.parse((await mission()) || "null") || {};
  check(Number(m0.reach) === 1 && Number(m0.amount) >= Number(m0.target) && Number(m0.target) > 0,
    "MÀN NHIỆM VỤ đọc thấy ĐẠT: Chiếm cứ điểm reach=" + m0.reach + " (REACH=1), " + m0.amount + "/" + m0.target);
  check((await labels()).indexOf("Chiếm cứ điểm") >= 0, "dòng \"Chiếm cứ điểm\" hiện trên màn nhiệm vụ");
  const s0 = await stone();
  await nav.shot("01_nhiem_vu_truoc_khi_bam_nhan");
  console.log("ảnh: 01_nhiem_vu_truoc_khi_bam_nhan.png (kim cương HUD = " + s0 + ")");

  // ---- 4. BẤM NHẬN THẬT vào chính dòng (reach == REACH ⇒ cả dòng là nút nhận) ----
  await nav.click(568, 212);
  await wait(2800);
  const d = await nav.take();
  const s1 = await stone();
  await nav.shot("02_sau_khi_bam_nhan");
  check(d.cmds.indexOf("DailyTaskAward") >= 0, "click gửi DailyTaskAward (lệnh client gửi: " + d.cmds.filter((c) => /Daily/.test(c)).join(",") + ")");
  check(Number(s1) - Number(s0) === 500, "quà về túi qua UI: kim cương HUD " + s0 + " → " + s1 + " (+" + (Number(s1) - Number(s0)) + " = config 500)");
  check(d.toasts.length === 0 && Number(d.listener.count || 0) === 0, "không toast lỗi, không lỗi listener (" + JSON.stringify(d.toasts) + ", listener=" + d.listener.count + ")");

  // ---- 5. Nhận lần 2: dòng biến khỏi màn (đã nhận) — không còn nút để bấm ----
  await wait(800);
  const gone = (await labels()).indexOf("Chiếm cứ điểm") < 0;
  check(gone, "sau khi nhận, dòng \"Chiếm cứ điểm\" biến khỏi màn nhiệm vụ (Honor.COMPLETE bị initScroll bỏ — MissionMain.js:150-157)");
  const s2 = await stone();
  await nav.click(568, 212); await wait(1500);          // bấm lại chỗ cũ: không còn nút nhận
  const s3 = await stone();
  check(Number(s3) === Number(s2), "bấm lại chỗ cũ không nhận thêm (kim cương " + s2 + " → " + s3 + ")");
  await nav.shot("03_man_nhiem_vu_sau_khi_nhan");

  check(true, "ảnh lưu: 01_nhiem_vu_truoc_khi_bam_nhan.png · 02_sau_khi_bam_nhan.png · 03_man_nhiem_vu_sau_khi_nhan.png");
  console.log("---------------------------------------------");
  console.log("T14c CLICK: " + pass + " PASS / " + fail + " FAIL");
  stopAll();
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.log("LỖI CLICK TEST: " + (e && e.stack || e));
  console.log("T14c CLICK: " + pass + " PASS / " + (fail + 1) + " FAIL");
  stopAll();
  process.exit(1);
});
