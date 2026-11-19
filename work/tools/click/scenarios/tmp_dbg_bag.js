// TẠM (chẩn đoán J339): mở Túi rồi liệt kê mọi nút đóng/thoát + thử bấm từng cái, in số màn phủ còn lại.
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DUMP_JS = "(function(){try{var cv=document.getElementById('gameCanvas'),r=cv.getBoundingClientRect(),vp=cc.view.getViewPortRect(),sx=cc.view.getScaleX(),sy=cc.view.getScaleY();" +
  "function toS(bx,by){var px=bx*sx+vp.x,py=(cv.height-(by*sy+vp.y));return {x:Math.round(r.left+px*r.width/cv.width),y:Math.round(r.top+py*r.height/cv.height)};}" +
  "var hits=[],bgs=[];(function w(n,d){if(!n||d>18)return;var vis=n.isVisible?n.isVisible():true;" +
  "if(vis&&n._bgLayer&&bgs.length<4){var bb=n.getBoundingBoxToWorld();bgs.push({cls:String(n.__classname__||n.constructor&&n.constructor.name),x:Math.round(bb.x),y:Math.round(bb.y),w:Math.round(bb.width),h:Math.round(bb.height)});}" +
  "if(vis&&n.getSpriteFrame){var sf=n.getSpriteFrame();var nm=sf&&sf.getName?String(sf.getName()):'';if(nm&&/back|close/i.test(nm)){var b2=n.getBoundingBoxToWorld();hits.push({name:nm,x:b2.x+b2.width/2,y:b2.y+b2.height/2});}}" +
  "var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i],d+1);})(cc.director.getRunningScene(),0);" +
  "return {bgs:bgs,cands:hits.slice(-8).map(function(h){var p=toS(h.x,h.y);p.name=h.name;return p;})};}catch(e){return {err:String(e)}}})()";
(async () => {
  const { c, shots } = await common.prepare({ name: "dbg_bag", fixture: { lv: 70, heroes: [10010, 10020, 10030], heroLv: 70 } });
  const ev = async (js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
  const BAG_JS = "(function(){var m=null;(function w(n){if(!n||!n.getChildren)return;if(n.drop_menu&&n.drop_menu.menu_main)m=n;var ch=n.getChildren();for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());" +
    "if(!m)return {err:'no host'};var cv=document.getElementById('gameCanvas'),r=cv.getBoundingClientRect(),vp=cc.view.getViewPortRect(),sx=cc.view.getScaleX(),sy=cc.view.getScaleY();" +
    "function S(p){var px=p.x*sx+vp.x,py=(cv.height-(p.y*sy+vp.y));return {x:Math.round(r.left+px*r.width/cv.width),y:Math.round(r.top+py*r.height/cv.height)};}" +
    "var d=m.drop_menu,it=d.menu_normal[1],a=d.menu_main.getContentSize(),b=it.getContentSize();" +
    "return {open:!!d.isOpen,main:S(d.menu_main.convertToWorldSpace(cc.p(a.width/2,a.height/2))),bag:S(it.convertToWorldSpace(cc.p(b.width/2,b.height/2)))};})()";
  let bp = await ev(BAG_JS);
  if (!bp.open) { await act.click(c, "Menu", { at: [bp.main.x, bp.main.y], label: "Menu", wait: 900 }); bp = await ev(BAG_JS); }
  await act.click(c, "Túi", { at: [bp.bag.x, bp.bag.y], label: "Túi", wait: 1600 });
  console.log("overlay sau khi mở Túi = " + (await openMod.overlayCount(c)));
  const dmp = await ev(DUMP_JS);
  console.log("BGS: " + JSON.stringify(dmp.bgs));
  console.log("CANDS: " + JSON.stringify(dmp.cands));
  const btns = (await lib.nav(c).buttons() || []).filter((b) => b.label).map((b) => (b.label + "@" + Math.round(b.x) + "," + Math.round(b.y)));
  console.log("BUTTONS(label): " + JSON.stringify(btns.slice(0, 30)));
  for (const cand of (dmp.cands || [])) {
    await lib.nav(c).click(cand.x, cand.y);
    await sleep(1000);
    console.log("  bấm " + cand.name + " @" + cand.x + "," + cand.y + " ⇒ overlay=" + (await openMod.overlayCount(c)));
  }
  await lib.shot(c, shots + "/dbg_bag.png");
  process.exit(0);
})().catch((e) => { console.log("FAIL " + e.stack); process.exit(1); });
