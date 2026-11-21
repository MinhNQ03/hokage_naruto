// J361 — popup "Quà xếp hạng" ở 2 tỉ lệ màn (mặc định + 19.5:9 qua Emulation.setDeviceMetricsOverride)
//   node work/tools/click/scenarios/t361_popup_ratio.js --slot 30 --shots work/tools/reports/T361
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const cdp = (c, m, p) => lib.getJson("http://127.0.0.1:" + c.player + "/cdp?method=" + m + "&params=" + encodeURIComponent(JSON.stringify(p || {})));

(async () => {
  const { c, shots, result } = await common.prepare({ name: "t361_popup_ratio" });
  for (const R of [{ n: "r1", w: 0, h: 0 }, { n: "r2", w: 1386, h: 640 }]) {
    if (R.w) { await cdp(c, "Emulation.setDeviceMetricsOverride", { width: R.w, height: R.h, deviceScaleFactor: 1, mobile: false }); await lib.sleep(2000); }
    await ev(c, "(function(){if(window.__v&&window.__v.removeFromParent)window.__v.removeFromParent();var v=new LeaderboardView();cc.director.getRunningScene().addChild(v,99991);window.__v=v;return 1})()");
    await lib.sleep(1800);
    const sz = await ev(c, "JSON.stringify([cc.winSize.width,cc.winSize.height,innerWidth,innerHeight])");
    result.check("[" + R.n + "] cỡ", true, sz);
    await lib.shot(c, path.join(shots, R.n + "_0_bxh.png"));
    for (const tab of ["recharge", "power"]) {
      await ev(c, "(function(){window.__v.switchTab('" + tab + "');return 1})()");
      await lib.sleep(1300);
      await lib.shot(c, path.join(shots, R.n + "_1_bxh_" + tab + ".png"));
      const r = await act.click(c, "Quà xếp hạng", { byLabel: true, wait: 1800 });
      result.check("[" + R.n + "/" + tab + "] mở popup", !!r.ok);
      const title = tab === "power" ? "Quà Top BXH Lực Chiến" : "Quà Top BXH Nạp";
      let labs = await common.labels(c);
      result.check("[" + R.n + "/" + tab + "] có tiêu đề", labs.indexOf(title) >= 0);
      await lib.shot(c, path.join(shots, R.n + "_2_popup_" + tab + ".png"));
      // nút X: nút đóng của popup
      const mem = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent("JSON.stringify((function(){var o=[];function w(n,d){if(!n||d>9)return;(n.children||[]).forEach(function(k){w(k,d+1)});}return 0})())"));
      const XY = R.w ? [1005, 58] : [880, 68];
      await act.click(c, null, { at: XY, wait: 900 });
      labs = await common.labels(c);
      let closed = labs.indexOf(title) < 0;
      result.check("[" + R.n + "/" + tab + "] bấm nút X (" + XY + ") đóng popup", closed);
      // mở lại + chạm ngoài
      if (!closed) { /* popup còn mở */ }
      else await act.click(c, "Quà xếp hạng", { byLabel: true, wait: 1500 });
      await act.click(c, null, { at: [6, 6], wait: 900 });
      labs = await common.labels(c);
      result.check("[" + R.n + "/" + tab + "] chạm ngoài đóng", labs.indexOf(title) < 0);
      result.check("[" + R.n + "/" + tab + "] không lỗi JS", (await common.problems(c)).length === 0, (await common.problems(c)).join("|"));
    }
  }
  await cdp(c, "Emulation.clearDeviceMetricsOverride");
  process.exit(result.summary().fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
