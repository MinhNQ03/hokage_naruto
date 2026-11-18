// J315 — khung/avatar động đứng im: kiểm từng luồng (xem Player.js LbReward). Mỗi luồng lặp ≥3 lần.
//   CLICK_SLOT=13 node work/tools/click/scenarios/j315_avatar_anim.js [--only a,b] [--control]
// Đo "đứng im" bằng: frame của sprite không đổi qua 2 mẫu cách 500 ms HOẶC không có action lặp.
const lib = require("../lib");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;

// Dựng sprite thử (khung 903 và avatar 9001) trong 1 layer riêng của scene đang chạy.
const SETUP = `(function(){
  var sc=cc.director.getRunningScene(); if(window.__t){try{window.__t.removeFromParent(true)}catch(e){}}
  LbReward.ensure("frame",903);LbReward.ensure("head",9001);
  var L=new cc.Layer(); sc.addChild(L,99990); window.__t=L;
  var a=new cc.Sprite("#item_903.png"); a.setPosition(200,300); L.addChild(a); window.__a=a;
  var b=new cc.Sprite("#head_9001.jpg"); b.setPosition(400,300); L.addChild(b); window.__b=b;
  return 1})()`;
// Mẫu: tên frame + số action + cờ
const SAMPLE = (v) => `(function(){var s=window.${v};var f=s.getSpriteFrame?s.getSpriteFrame():s.displayFrame();
  return JSON.stringify({run:!!s._lbRun,acts:s.getNumberOfRunningActions(),rect:JSON.stringify(f.getRect()),x:1})})()`;
async function moving(c, v) {
  const seen = {}; let acts = 0;
  for (let i = 0; i < 8; i++) {
    const o = JSON.parse(await ev(c, SAMPLE(v))); seen[o.rect] = 1; acts = o.acts;
    await lib.sleep(250);
  }
  return { distinct: Object.keys(seen).length, acts };
}
// Mỗi luồng: JS gây sự cố trên __a (khung 903) / __b (avatar 9001); sau đó phải chạy lại (≤ 1.5 s)
const FLOWS = {
  stopAll: "window.__a.stopAllActions();window.__b.stopAllActions();",
  stopParent: "window.__t.stopAllActions();(function w(n){n.stopAllActions();n.getChildren().forEach(w)})(window.__t);",
  reparent: "var p=new cc.Layer();cc.director.getRunningScene().addChild(p,99991);window.__t2=p;[window.__a,window.__b].forEach(function(s){s.retain&&s.retain();s.removeFromParent(false);p.addChild(s);});",
  hideShow: "window.__t.setVisible(false);window.__t.setVisible(true);",
  resetFrame: "window.__a.setSpriteFrame('item_903.png');window.__b.setSpriteFrame('head_9001.jpg');",
  resetFrameObj: "window.__a.setSpriteFrame(cc.spriteFrameCache.getSpriteFrame('item_903.png'));window.__b.setSpriteFrame(cc.spriteFrameCache.getSpriteFrame('head_9001.jpg'));",
  pauseResume: "cc.director.pause();cc.director.resume();",
  hideShowGame: "cc.game.emit(cc.game.EVENT_HIDE);cc.game.emit(cc.game.EVENT_SHOW);",
  pauseTarget: "window.__a.pause();window.__b.pause();window.__a.resume();window.__b.resume();",
  unusedFrames: "cc.spriteFrameCache.removeUnusedSpriteFrames();cc.textureCache.removeUnusedTextures&&cc.textureCache.removeUnusedTextures();",
  cleanupReparent: "var p=new cc.Layer();cc.director.getRunningScene().addChild(p,99991);window.__t2=p;[window.__a,window.__b].forEach(function(s){s.removeFromParent(true);p.addChild(s);});",
};
(async () => {
  const { opt } = common.args();
  const only = opt("only", ""); const sel = only && only !== true ? String(only).split(",") : Object.keys(FLOWS);
  const { c, result } = await common.prepare({ name: "j315_avatar_anim" });
  for (const name of sel) {
    let froze = 0, runs = 3;
    for (let k = 0; k < runs; k++) {
      await ev(c, SETUP); await lib.sleep(700);
      const pre = await moving(c, "__a");
      await ev(c, "(function(){" + FLOWS[name] + ";return 1})()"); await lib.sleep(1500);
      const ma = await moving(c, "__a"), mb = await moving(c, "__b");
      const ok = pre.distinct > 1 && ma.distinct > 1 && ma.acts > 0 && mb.acts > 0;
      if (!ok) froze++;
      console.log("  [" + name + "#" + k + "] pre=" + JSON.stringify(pre) + " a=" + JSON.stringify(ma) + " b=" + JSON.stringify(mb));
    }
    result.check("luồng " + name + ": khung/avatar động vẫn chạy sau sự cố (3 lần)", froze === 0, "đứng im " + froze + "/3");
  }
  const s = result.summary(); process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
