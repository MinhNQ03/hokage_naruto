// J409: chụp mô hình skin đứng (tư thế "wait") trên nền đen rồi nền trắng ⇒ tách alpha chính xác bằng PIL.
// node work/tools/click/scenarios/j409_render.js --slot 9 --shots <dir> --models 11000s1,10560s1,...
const path = require("path");
const lib = require("../lib");
const common = require("./common");
(async () => {
  const { c, shots } = await common.prepare({ name: "j409_render", fixture: { lv: 30, heroes: "10020", guide: "done" } });
  const models = String(common.args().opt("models", "")).split(",").filter(Boolean);
  const ev = (s) => lib.nav(c).ev(s);
  for (const m of models) {
    const files = ["skeleton_", "texture_"].map((p) => "res/character/" + p + m + ".json").concat(["res/character/texture_" + m + ".png"]);
    await ev("(function(){window.__j409=0;cc.loader.load(" + JSON.stringify(files) + ",function(e){window.__j409=e?-1:1});return 1})()");
    await lib.waitFor(async () => (await ev("window.__j409")) !== 0, "load " + m, 15000);
    await ev(`(function(){var s=cc.director.getRunningScene();var L=cc.LayerColor.create(cc.color(0,0,0,255));L.setContentSize(cc.winSize);L.setLocalZOrder(99999);L.setTag(40909);s.addChild(L);
      var n=DragonBonesNode.create("skeleton_${m}","texture_${m}","character_${m}");n.setPosition(cc.winSize.width/2,cc.winSize.height*${common.args().opt("y",0.06)});n.setScale(${common.args().opt("scale",3.3)});L.addChild(n);n.gotoAndPlay("wait");juggler.add(n);window.__j409n=n;return 1})()`);
    await lib.sleep(900);
    await ev("(function(){juggler.remove(window.__j409n);return 1})()");
    await lib.sleep(200);
    await lib.shot(c, path.join(shots, "r_" + m + "_b.png"));
    await ev("(function(){var L=cc.director.getRunningScene().getChildByTag(40909);L.setColor(cc.color(255,255,255));return 1})()");
    await lib.sleep(300);
    await lib.shot(c, path.join(shots, "r_" + m + "_w.png"));
    await ev("(function(){var s=cc.director.getRunningScene();s.removeChildByTag(40909,true);return 1})()");
    console.log("rendered " + m + " ice=" + JSON.stringify(await ev("(function(){return [!!Hero._skinIceProgram, cc._renderType, !!window.__j409n._skinIceModel]})()")));
  }
  process.exit(0);
})().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
