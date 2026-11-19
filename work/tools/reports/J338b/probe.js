// probe tạm (J338b): in trạng thái các lớp tháp đang có trên màn để tìm chỗ lệch.
const lib = require("../../click/lib");
const c = lib.cfg(18);
const ev = async (js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js)));
const SCAN = "(function(){var s=cc.director.getRunningScene();var out=[];" +
  "var walk=function(n){if(!n)return;var cn=String(n.__classname__||n.constructor.name);" +
  "if(cn.indexOf('NOEndTower')>=0||cn.indexOf('LostTower')>=0)out.push(cn+' left='+n.left+' good='+JSON.stringify(n._good)+' txt='+(n.refresh_txt?n.refresh_txt.getString():'-'));" +
  "var k=n.getChildren?n.getChildren():[];for(var i=0;i<k.length;i++)walk(k[i]);};walk(s);return out;})()";
(async () => {
  const step = process.argv[2] || "scan";
  if (step === "open") {
    const openMod = require("../../click/open");
    console.log("home", JSON.stringify(await openMod.open(c, "home", {})));
    const r = await openMod.open(c, process.argv[3] || "noendex11", { timeout: 20000 });
    console.log("open", JSON.stringify(r).slice(0, 300));
    await lib.sleep(1500);
  }
  console.log("SCAN", JSON.stringify(await ev(SCAN)));
  console.log("LABELS", JSON.stringify(await lib.labels(c)));
})().catch((e) => console.error("LỖI", e && e.message));
