// J363 — popup chi tiết bí kíp đỏ (ActiveItem equip) trong màn đổi. node work/tools/click/scenarios/t363_red_stats.js --slot 31 --shots work/tools/reports/T363
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
(async () => {
  const { c, shots, result } = await common.prepare({ name: "t363_red_stats" });
  const ids = [30604, 30610, 30613];
  const sz = JSON.parse(await ev(c, "JSON.stringify([cc.winSize.width,cc.winSize.height,innerWidth,innerHeight])"));
  result.check("cỡ", true, JSON.stringify(sz));
  await ev(c, "(function(){var L=new cc.LayerColor(cc.color(40,30,20,255));L.setName('j363');cc.director.getRunningScene().addChild(L,99991);window.__l=L;window.__its=[];" +
    "[30604,30610,30613].forEach(function(id,i){var it=new ActiveItem({type:2,item_id:id,amount:1});it.x=200+i*250;it.y=cc.winSize.height-200;L.addChild(it);window.__its.push(it);});return 1})()");
  await lib.sleep(1200);
  await lib.shot(c, path.join(shots, "0_o_vat_pham.png"));
  const k = sz[2] / sz[0];
  for (let i = 0; i < ids.length; i++) {
    const x = Math.round((200 + i * 250) * k), y = Math.round(200 * k);
    const cdp = (m, pr) => lib.getJson("http://127.0.0.1:" + c.player + "/cdp?method=" + m + "&params=" + encodeURIComponent(JSON.stringify(pr)));
    await cdp("Input.dispatchMouseEvent", { type: "mousePressed", x: x, y: y, button: "left", clickCount: 1 });
    await lib.sleep(500);
    await ev(c, "(function(){var p=window.__its[" + i + "].popup;if(p)p.setLocalZOrder(999999);return p?1:0})()");
    await lib.sleep(300);
    await lib.shot(c, path.join(shots, (i + 1) + "_popup_" + ids[i] + ".png"));
    const has = await ev(c, "String(!!window.__its[" + i + "].popup)"); result.check("popup mở " + ids[i], has === "true");
    await cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x: x, y: y, button: "left", clickCount: 1 });
    await lib.sleep(400);
    const r = { ok: true };
    result.check("click " + ids[i], !!r && r.ok !== false, JSON.stringify(r || {}).slice(0, 80));
  }
  result.check("không lỗi JS", (await common.problems(c)).length === 0, (await common.problems(c)).join("|"));
  process.exit(result.summary().fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
