// J420 — CLICK KIỂM nút "Skip" vòng quay medal (port Shinobi r0009): đỏ = tắt, bấm ⇒ xanh;
// bật Skip ⇒ quay x1 / x10 hiện ngay cửa sổ quà (không chạy vòng ~6 s), không lỗi JS.
//   bash work/tools/click/env.sh up 69 && node work/tools/click/scenarios/j420_lottery_skip.js --slot 69 --shots <dir>
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

const LOC_JS = `(function(){ try {
  var cv = document.getElementById('gameCanvas'), r = cv.getBoundingClientRect();
  var vp = cc.view.getViewPortRect(), sx = cc.view.getScaleX(), sy = cc.view.getScaleY();
  function toS(p){ var x = p.x * sx + vp.x, y = cv.height - (p.y * sy + vp.y);
    return { x: Math.round(r.left + x * r.width / cv.width), y: Math.round(r.top + y * r.height / cv.height) }; }
  function mid(node){ var s = node.getContentSize(); return toS(node.convertToWorldSpace(cc.p(s.width / 2, s.height / 2))); }
  var out = { popup1: false, popup10: false };
  (function walk(n){ if (!n || typeof n.getChildren !== 'function') return;
    if (typeof LotteryRewardView !== 'undefined' && n instanceof LotteryRewardView) out.popup1 = true;
    if (typeof LotteryRewardViewX10 !== 'undefined' && n instanceof LotteryRewardViewX10) out.popup10 = true;
    if (n._circleCenter && n._skipButton) {
      var sk = n._skipButton, c = sk.getColor();
      out.skip = mid(sk); out.skipColor = [c.r, c.g, c.b]; out.skipOn = !!n._skipAnimation;
      out.rolling = !!n._isRollStarted;
      out.start = toS(n.convertToWorldSpace(cc.p(n._circleCenter.x, n._circleCenter.y)));
      var sib = sk.getParent().getChildren();
      for (var i = 0; i < sib.length; i++) { var ch = sib[i].getChildren ? sib[i].getChildren() : [];
        for (var j = 0; j < ch.length; j++) if (ch[j].getString && /%off/.test(ch[j].getString())) { out.x10 = mid(sib[i]);
          var a = sk.getBoundingBox(), b = sib[i].getBoundingBox(); out.overlap = cc.rectIntersectsRect(a, b); } }
    }
    var cs = n.getChildren(); for (var k = 0; k < cs.length; k++) walk(cs[k]); })(cc.director.getRunningScene());
  return out;
} catch (e) { return { error: String(e) }; } })()`;
const CLOSE_JS = `(function(){ var n = 0; (function walk(x){ if (!x || !x.getChildren) return; var cs = x.getChildren().slice();
  for (var i = 0; i < cs.length; i++) { var c = cs[i];
    if ((typeof LotteryRewardView !== 'undefined' && c instanceof LotteryRewardView) || (typeof LotteryRewardViewX10 !== 'undefined' && c instanceof LotteryRewardViewX10)) { c.removeFromParent(); n++; }
    else walk(c); } })(cc.director.getRunningScene()); return n; })()`;

(async () => {
  const { c, shots, result } = await common.prepare({
    name: "j420_lottery_skip",
    fixture: { gold: 30000000, stone: 50000, items: "10050:20000" },
  });
  const ev = async (js) => ((await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))) || {}).value;
  const opened = await openMod.open(c, "lottery", {});
  result.check("mở được màn vòng quay", opened.ok, opened.why || opened.how);
  if (!opened.ok) { result.summary(); process.exit(1); }

  let p = (await ev(LOC_JS)) || {};
  result.check("thấy nút Skip + nút x10 (%off), không chồng nhau", !!(p.skip && p.x10) && !p.overlap,
    "skip=" + JSON.stringify(p.skip) + " x10=" + JSON.stringify(p.x10) + " overlap=" + p.overlap);
  result.check("Skip mặc định TẮT = đỏ", p.skipOn === false && p.skipColor && p.skipColor[0] > 200 && p.skipColor[1] < 100,
    "color=" + JSON.stringify(p.skipColor));

  await act.click(c, null, { at: [p.skip.x, p.skip.y], label: "Skip", wait: 600, shot: path.join(shots, "skip_on.png") });
  p = (await ev(LOC_JS)) || {};
  result.check("bấm Skip ⇒ BẬT = xanh", p.skipOn === true && p.skipColor && p.skipColor[1] > 200 && p.skipColor[0] < 100,
    "color=" + JSON.stringify(p.skipColor));

  // Quay x1: chờ 1.5 s (bình thường vòng chạy ~6 s + 0.8 s mới hiện quà).
  const s1 = await act.click(c, null, { at: [p.start.x, p.start.y], label: "Bắt đầu", wait: 1500, shot: path.join(shots, "skip_x1.png") });
  const cmd1 = (s1.cmds || []).map((x) => (x && typeof x === "object" ? x.func_name || x.name : x) || "").join(",");
  let q = (await ev(LOC_JS)) || {};
  result.check("Skip x1: gửi Lucky + cửa sổ quà hiện ≤1.5 s, vòng không còn quay", /Lucky/.test(cmd1) && q.popup1 && !q.rolling,
    "cmds=" + cmd1 + " popup=" + q.popup1 + " rolling=" + q.rolling);
  await ev(CLOSE_JS);

  const s10 = await act.click(c, null, { at: [p.x10.x, p.x10.y], label: "x10", wait: 1500, shot: path.join(shots, "skip_x10.png") });
  const cmd10 = (s10.cmds || []).map((x) => (x && typeof x === "object" ? x.func_name || x.name : x) || "").join(",");
  q = (await ev(LOC_JS)) || {};
  result.check("Skip x10: gửi Lucky + cửa sổ 10 quà hiện ≤1.5 s", /Lucky/.test(cmd10) && q.popup10 && !q.rolling,
    "cmds=" + cmd10 + " popup10=" + q.popup10 + " rolling=" + q.rolling);
  await ev(CLOSE_JS);

  // Tắt Skip ⇒ đỏ, quay x1 thì 1.5 s CHƯA có quà (vòng chạy như cũ), chờ thêm thì có.
  p = (await ev(LOC_JS)) || {};
  await act.click(c, null, { at: [p.skip.x, p.skip.y], label: "Skip", wait: 600 });
  p = (await ev(LOC_JS)) || {};
  result.check("bấm lại Skip ⇒ TẮT = đỏ", p.skipOn === false && p.skipColor[0] > 200, "color=" + JSON.stringify(p.skipColor));
  await act.click(c, null, { at: [p.start.x, p.start.y], label: "Bắt đầu", wait: 1500 });
  q = (await ev(LOC_JS)) || {};
  const early = q.popup1;
  await act.click(c, null, { at: [5, 5], label: "chờ", wait: 8000, shot: path.join(shots, "noskip_x1.png") });
  q = (await ev(LOC_JS)) || {};
  result.check("tắt Skip: vòng quay chạy như cũ (1.5 s chưa có quà, ~8 s có quà)", !early && q.popup1, "early=" + early + " later=" + q.popup1);

  result.check("không lỗi JS/toast đỏ", (await common.problems(c)).length === 0, JSON.stringify((await common.problems(c)).slice(0, 2)));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
