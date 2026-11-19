// probe tạm (J338b): chạy đúng luồng thật rồi in nhãn theo từng bước, để biết chữ lượt đổi lúc nào.
const path = require("path");
const lib = require("../../click/lib");
const act = require("../../click/act");
const openMod = require("../../click/open");
const fixture = require("../../click/fixture");
const c = lib.cfg(18);
const keep = (ls) => ls.filter((t) => /Làm mới|^Tầng \d|Mua|5000|Cần|miễn phí/.test(t));
(async () => {
  const acc = await fixture.build({ slot: 18, out: "/tmp/j338b_probe_acc.json", lv: 60, gold: 2000000, stone: 20000, vip: 6,
    noEnd: { 10: { layer: 5, max_layer: 7, chest: 0 }, 11: { layer: 5, max_layer: 7, chest: 0 } } });
  const home = await openMod.ensureHome(c, acc, {});
  console.log("home ok", home.ok);
  const o = await openMod.open(c, "noendex11", { timeout: 20000 });
  console.log("open", o.ok, o.how);
  await lib.sleep(1500);
  console.log("A", JSON.stringify(keep(await lib.labels(c))));
  const r1 = await act.click(c, "Làm mới", { wait: 1500 });
  console.log("click Làm mới", r1.ok, r1.clicked && r1.clicked.label);
  console.log("B", JSON.stringify(keep(await lib.labels(c))));
  const r2 = await act.click(c, "Mua", { wait: 1000 });
  console.log("click Mua", r2.ok, r2.clicked && r2.clicked.label, "toasts", JSON.stringify(r2.toasts || []));
  for (let i = 0; i < 8; i++) {
    await lib.sleep(700);
    console.log("C" + i, JSON.stringify(keep(await lib.labels(c))));
  }
  console.log("EVAL", JSON.stringify(await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" +
    encodeURIComponent("(function(){var s=cc.director.getRunningScene();var out=[];var walk=function(n){if(!n)return;" +
      "var cn=String(n.__classname__||n.constructor.name);if(cn.indexOf('NOEndTower')>=0)out.push(cn+' d='+n._difficult+' left='+n.left+' good='+JSON.stringify(n._good)+' txt=['+(n.refresh_txt?n.refresh_txt.getString():'-')+']');" +
      "var k=n.getChildren?n.getChildren():[];for(var i=0;i<k.length;i++)walk(k[i]);};walk(s);return out;})()"))));
})().catch((e) => console.error("LỖI", e && e.stack));
