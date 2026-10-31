// Test hợp đồng CLIENT cho hai lỗi đã sửa ở T3q89 (không cần đăng nhập, không chơi game):
//   1. NumUnit.fitLabelToParent — nhãn dài hơn khung thì tự thu nhỏ cho vừa (T3q9 #13/#20/#50),
//      nhãn vừa khung thì KHÔNG được đổi cỡ chữ (chống "sửa quá tay" làm nhỏ mọi chữ trong game).
//   2. gamePlayer.levelCfg(lv) — luôn trả bảng cấp có init_sp/upg_exp, kể cả khi lv = 0/undefined/không
//      có trong config (T3q8: trước đây `Config.level[0].init_sp` ném lỗi trong listener PlayerAttr làm
//      popup lên cấp không hiện + toast "Có lỗi khi hiển thị dữ liệu").
// Cách chạy: MOCK_PORT=8916 node work/tools/tests/t3q89_client_units.js
//            (tự dựng static_client + player.js/Chrome theo work/tools/ports.js)
const { spawn } = require("child_process");
const path = require("path");
const ports = require("../ports");
const { makeNav, wait } = require("../screen_nav");

const MOCK = Number(process.env.MOCK_PORT || 8899);
const CLIENT_PORT = Number(process.env.T3Q89_CLIENT_PORT || ports.mockPort(210));
const PLAYER_PORT = Number(process.env.T3Q89_PLAYER_PORT || ports.mockPort(211));
const procs = [];
const start = (args) => procs.push(spawn("node", args, { cwd: path.join(__dirname, ".."), stdio: ["ignore", "ignore", "ignore"] }));
const stopAll = () => { for (const p of procs) { try { p.kill("SIGKILL"); } catch (e) {} } };

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log("PASS " + name + (detail ? " — " + detail : "")); }
  else { fail++; console.log("FAIL " + name + (detail ? " — " + detail : "")); }
}

// Kiểm tra 1: fitLabelToParent
const FIT_JS = `(function(){
  var out = {};
  // bề rộng "tự nhiên" của chuỗi ở cỡ 20 (nhãn tạo rời, không có khung cha nên không bị thu nhỏ)
  var raw = cc.LabelTTF.create("Đấu Trường LSV", font.font_name, 20);
  out.natural = Math.round(raw.getContentSize().width);
  var box = new cc.Node(); box.setContentSize(100, 40);
  var long = NumUnit.initLabel(50, 20, box, 20, "Đấu Trường LSV", cc.color.WHITE);
  NumUnit.fitLabelToParent(long, box);
  out.longBefore = { fs: 20, w: out.natural };
  out.longAfter = { w: Math.round(long.getContentSize().width), fs: long.getFontSize() };
  var box2 = new cc.Node(); box2.setContentSize(400, 60);
  var short = NumUnit.initLabel(200, 30, box2, 20, "Ok", cc.color.WHITE);
  NumUnit.fitLabelToParent(short, box2);
  out.shortFont = short.getFontSize();
  out.shortWidth = Math.round(short.getContentSize().width);
  return out;
})()`;

// Kiểm tra 2: levelCfg với mọi đầu vào xấu
const LVL_JS = `(function(){
  var out = {};
  [0, undefined, null, 999, 18, "18"].forEach(function (lv) {
    var c = gamePlayer.levelCfg(lv);
    out[String(lv)] = { init_sp: c && c.init_sp, upg_exp: c && c.upg_exp, ok: !!(c && typeof c.init_sp === "number") };
  });
  out.real18 = Config.level[18] ? Config.level[18].init_sp : null;
  return out;
})()`;

(async () => {
  start([path.join(__dirname, "..", "static_client.js"), String(CLIENT_PORT), String(MOCK)]);
  start([path.join(__dirname, "..", "player.js"), String(PLAYER_PORT), `http://127.0.0.1:${CLIENT_PORT}/index.html`]);
  await wait(3000);
  const nav = makeNav(PLAYER_PORT, null);
  let ready = false;
  for (let i = 0; i < 90; i++) {
    const ui = await nav.ui().catch(() => []);
    if (ui.some((n) => n.type === "editbox")) { ready = true; break; }
    await wait(2000);
  }
  if (!ready) { console.log("FAIL client không tải xong"); stopAll(); process.exit(2); }

  // 1) fitLabelToParent
  const fit = await nav.ev(FIT_JS);
  if (!fit) { check("fitLabelToParent trả kết quả", false, "eval lỗi"); }
  else {
    check("nhãn dài bị thu nhỏ cho vừa khung 100px",
      fit.longAfter.w <= 94 && fit.longAfter.w < fit.natural,
      `tự nhiên ${fit.natural}px/font 20 → sau ${fit.longAfter.w}px/font ${fit.longAfter.fs} (khung 100, chừa 6)`);
    check("nhãn dài vẫn giữ cỡ chữ đọc được (>= 10)",
      fit.longAfter.fs >= 10, "font sau = " + fit.longAfter.fs);
    check("nhãn vừa khung KHÔNG bị đổi cỡ chữ",
      fit.shortFont === 20, `font = ${fit.shortFont} (rộng ${fit.shortWidth}px trong khung 400)`);
  }

  // 2) levelCfg
  const lv = await nav.ev(LVL_JS);
  if (!lv) { check("levelCfg trả kết quả", false, "eval lỗi"); }
  else {
    for (const k of ["0", "undefined", "null", "999", "18"]) {
      if (!lv[k]) continue;
      check(`levelCfg(${k}) có init_sp là số`, lv[k].ok, `init_sp=${lv[k].init_sp} upg_exp=${lv[k].upg_exp}`);
    }
    check("levelCfg(18) đúng bằng config cấp 18",
      lv.real18 === null || lv["18"].init_sp === lv.real18, `config=${lv.real18} levelCfg=${lv["18"] && lv["18"].init_sp}`);
  }

  console.log(`\nT3Q89 CLIENT UNITS: ${pass} PASS, ${fail} FAIL`);
  stopAll();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("LỖI CHẠY:", (e && e.stack) || e); stopAll(); process.exit(2); });
