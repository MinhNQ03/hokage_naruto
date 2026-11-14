// T189 — Đổi khung: 901/902 luôn bản ĐẦY ĐỦ (không MINI), cỡ ngang khung thường, CẢ HAI chuyển động (2 ảnh cách 300ms khác pixel),
// cả ở phần "đã có" lẫn phần khoá. Ảnh: frames_list.png (+ _a/_b). CLICK_SLOT=8 node ... --fresh --shots work/tools/reports/T189
const path = require("path");
const fs = require("fs");
const lib = require("../lib");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const SC = "cc.director.getRunningScene()";
(async () => {
  const { c, shots, result } = await common.prepare({ name: "t189_lb_frames", fixture: { lv: 30, gold: 1000000, stone: 10000, vip: 8, heroes: [10010, 10020, 10030] } });
  for (const owned of [true, false]) {
    const tag = owned ? "owned" : "locked";
    await ev(c, `(function(){EventDispatcher.shared().dispatchEvent(SVRCMD.PlayerAttr,{data:{lb_owned:{frames:${owned ? "[901,902]" : "[]"},heads:[]}}});${SC}.addChild(new SelectFrameView(),99991);window.__v=${SC}.getChildren()[${SC}.getChildren().length-1];return 1})()`);
    await lib.sleep(800);
    // cuộn tới cuối để thấy khung khoá
    await ev(c, `(function(){var lv=window.__v._listView;lv.jumpToPercentVertical(${owned ? 0 : 22});return 1})()`);
    await lib.sleep(500);
    const info = JSON.parse(await ev(c, `(function(){var o=[];(function w(n){if(n._lbCfg&&n._lbCfg.kind==="frame"){var b=cc.rectApplyAffineTransform(cc.rect(0,0,n.width,n.height),n.getNodeToWorldTransform());o.push({id:n._lbCfg.id,mini:!!n._lbMini,run:!!n._lbRun,acts:n.getNumberOfRunningActions(),w:Math.round(b.width),h:Math.round(b.height)});}(n.getChildren?n.getChildren():[]).concat(n._protectedChildren||[]).forEach(w);})(window.__v);return JSON.stringify(o)})()`));
    [901, 902].forEach((id) => {
      const o = info.filter((x) => x.id === id && x.w > 0);
      result.check(tag + ": khung " + id + " có mặt", o.length > 0, JSON.stringify(info));
      o.forEach((x) => { result.check(tag + ": khung " + id + " ĐẦY ĐỦ (không mini)", !x.mini, JSON.stringify(x)); });
      result.check(tag + ": khung " + id + " đang chạy anim", o.some((x) => x.run && x.acts > 0), JSON.stringify(o));
      result.check(tag + ": khung " + id + " cỡ ≥ 140px", o.some((x) => Math.max(x.w, x.h) >= 140), JSON.stringify(o));
    });
    const a = path.join(shots, "frames_list_" + tag + "_a.png"), b = path.join(shots, "frames_list_" + tag + "_b.png");
    await lib.shot(c, a); await lib.sleep(300); await lib.shot(c, b);
    const same = fs.readFileSync(a).equals(fs.readFileSync(b));
    result.check(tag + ": 2 ảnh cách 300ms KHÁC pixel", !same, "");
    if (owned) fs.copyFileSync(a, path.join(shots, "frames_list.png"));
    await ev(c, `(function(){window.__v.removeFromParent(true);return 1})()`);
  }
  result.check("không lỗi JS/listener", (await common.problems(c)).length === 0);
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
