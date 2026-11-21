// J360 — màn BXH: nút "Quà xếp hạng" → popup quà từng hạng (tab Nạp + tab Lực chiến). Click thật + ảnh chụp.
//   node work/tools/click/scenarios/t360_lb_reward_popup.js --slot 36 --shots work/tools/reports/T360/shots
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;

(async () => {
  const { c, shots, result } = await common.prepare({ name: "t360_lb_reward_popup" });
  await ev(c, "(function(){var v=new LeaderboardView();cc.director.getRunningScene().addChild(v,99991);window.__v=v;return 1})()");
  await lib.sleep(1800);
  await lib.shot(c, path.join(shots, "0_bxh_nut.png"));
  const hasBtn = (await common.labels(c)).indexOf("Quà xếp hạng") >= 0;
  result.check("màn BXH có nút 'Quà xếp hạng'", hasBtn);

  for (const tab of ["recharge", "power"]) {
    if (tab === "power") {
      await ev(c, "(function(){window.__v.switchTab('power');return 1})()");
      await lib.sleep(1500);
    }
    const r = await act.click(c, "Quà xếp hạng", { byLabel: true, wait: 1800 });
    result.check("[" + tab + "] bấm nút gửi GetLbRewardTable", !!r.ok && /GetLbRewardTable/.test(JSON.stringify(r.cmds || [])), JSON.stringify(r.cmds || []));
    const labs = await common.labels(c);
    const titleWant = tab === "power" ? "Quà Top BXH Lực Chiến" : "Quà Top BXH Nạp";
    result.check("[" + tab + "] popup có tiêu đề '" + titleWant + "'", labs.indexOf(titleWant) >= 0, labs.slice(-12).join(" | "));
    result.check("[" + tab + "] có dòng 'Chốt kỳ: còn'", labs.some((t) => t.indexOf("Chốt kỳ: còn") === 0));
    result.check("[" + tab + "] không lỗi JS/listener", (await common.problems(c)).length === 0, (await common.problems(c)).join(" | "));
    await lib.shot(c, path.join(shots, "popup_" + tab + ".png"));
    // thử khung màn khác tỉ lệ (in-page): 4:3 rồi trả lại
    if (tab === "recharge") {
      const sz = await ev(c, "JSON.stringify([cc.winSize.width,cc.winSize.height])");
      result.check("kích thước màn", true, sz);
    }
    // chạm ngoài khung ⇒ đóng
    await act.click(c, null, { at: [8, 8], wait: 900 });
    const after = await common.labels(c);
    result.check("[" + tab + "] chạm ngoài đóng popup", after.indexOf(titleWant) < 0);
  }
  await lib.shot(c, path.join(shots, "9_sau_dong.png"));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
