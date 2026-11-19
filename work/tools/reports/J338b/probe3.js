// probe tạm (J338b) 3: soi lớp tháp đang mở thật (thuộc tính refresh_txt) + RuleText trên trang.
const path = require("path");
const lib = require("../../click/lib");
const c = lib.cfg(18);
const ev = async (js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const SCAN = "(function(){var s=cc.director.getRunningScene();var out=[];" +
  "var walk=function(n){if(!n)return;if(n.refresh_txt)out.push({d:n._difficult,left:n.left,good:n._good,txt:n.refresh_txt.getString&&n.refresh_txt.getString(),vis:n.isVisible&&n.isVisible()});" +
  "var k=n.getChildren?n.getChildren():[];for(var i=0;i<k.length;i++)walk(k[i]);};walk(s);" +
  "return {views:out,rt:typeof RuleText,rtFmt:typeof (window.RuleText&&RuleText.fmt),kc:Number(gamePlayer.getPrice(2))||0};})()";
(async () => {
  console.log("SCAN", JSON.stringify(await ev(SCAN)));
  console.log("FMT", JSON.stringify(await ev("(function(){try{return String(RuleText.fmt('{tower_ex_refresh_kc}'))+'/'+String(RuleText.DEFAULTS.tower_ex_refresh_kc)}catch(e){return 'ERR '+e.message}})()")));
  console.log("LABELS", JSON.stringify((await lib.labels(c)).filter((t) => /Làm mới|^Tầng \d|Mua|Cần/.test(t))));
})().catch((e) => console.error("LỖI", e && e.stack));
