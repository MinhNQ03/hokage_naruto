// probe tạm (J338b) 5: gắn móc vào view để biết initRefreshInfo có chạy và playerInfo trả về gì.
const lib = require("../../click/lib");
const act = require("../../click/act");
const openMod = require("../../click/open");
const fixture = require("../../click/fixture");
const c = lib.cfg(18);
const ev = async (js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const FIND = "(function(){var s=cc.director.getRunningScene(),v=null;var w=function(n){if(!n||v)return;" +
  "if(n.refresh_txt)v=n;var k=n.getChildren?n.getChildren():[];for(var i=0;i<k.length;i++)w(k[i]);};w(s);return v;})()";
const HOOK = "(function(){var s=cc.director.getRunningScene(),v=null;var w=function(n){if(!n||v)return;" +
  "if(n.refresh_txt)v=n;var k=n.getChildren?n.getChildren():[];for(var i=0;i<k.length;i++)w(k[i]);};w(s);if(!v)return 'no-view';" +
  "window.__dbg={d:v._difficult,rid:(typeof Chapter!=='undefined'?Chapter.GetNoendTowerRefreshId(v._difficult):'?'),calls:0,keys:null,err:null};" +
  "var o=v.initRefreshInfo;v.initRefreshInfo=function(){window.__dbg.calls++;try{window.__dbg.stateBefore=v.left;return o.call(v);}catch(e){window.__dbg.err=String(e&&e.message);}};" +
  "try{EventDispatcher.shared().addListener(SVRCMD.ServerInfo,function(cmd,sp){try{var pi=sp.data&&sp.data.data&&sp.data.data.playerInfo;window.__dbg.keys=pi?Object.keys(pi).filter(function(k){return k.indexOf('GOODS2')>=0;}).map(function(k){return k+'='+pi[k];}):'no-pi';}catch(e){window.__dbg.keys='loi '+e.message;}},{probe:1});}catch(e){window.__dbg.err2=String(e&&e.message);}" +
  "return 'ok view d='+v._difficult+' rid='+(typeof Chapter!=='undefined'?Chapter.GetNoendTowerRefreshId(v._difficult):'?');})()";
(async () => {
  const acc = await fixture.build({ slot: 18, out: "/tmp/j338b_probe5.json", lv: 60, gold: 2000000, stone: 20000, vip: 6,
    noEnd: { 10: { layer: 5, max_layer: 7, chest: 0 }, 11: { layer: 5, max_layer: 7, chest: 0 } } });
  await openMod.ensureHome(c, acc, {});
  await openMod.open(c, "noendex11", { timeout: 20000 });
  await lib.sleep(1200);
  console.log("HOOK", JSON.stringify(await ev(HOOK)));
  console.log("rid10", JSON.stringify(await ev("(function(){var o={};for(var d=10;d<=14;d++)o[d]=Chapter.GetNoendTowerRefreshId(d);return o;})()")));
  await act.click(c, "Làm mới", { wait: 1500 });
  await act.click(c, "Mua", { wait: 4000 });
  console.log("DBG", JSON.stringify(await ev("window.__dbg")));
  console.log("AFTER", JSON.stringify(await ev("(function(){var v=(function(){var s=cc.director.getRunningScene(),r=null;var w=function(n){if(!n||r)return;if(n.refresh_txt)r=n;var k=n.getChildren?n.getChildren():[];for(var i=0;i<k.length;i++)w(k[i]);};w(s);return r;})();return v?{left:v.left,txt:v.refresh_txt.getString(),good:v._good}:null;})()")));
})().catch((e) => console.error("LỖI", e && e.stack));
