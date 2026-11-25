// J415: chân dung theo skin đang mặc — danh sách ninja + thanh đội trong trận (FightHudPanel).
const path = require("path"), lib = require("../lib"), common = require("./common");
(async () => {
  const { c, shots } = await common.prepare({ name: "j415_heads", fixture: { lv: 81, heroes: "10190,10710,11000", guide: "done" } });
  const ev = (s) => lib.nav(c).ev(s);
  const r = await ev(`(function(){var o=[];(gamePlayer.getHeros||[]).forEach(function(h){h.skinWear=0;var a=Hero.getHeroAwakenIconId(h);h.skinWear=1;var b=Hero.getHeroAwakenIconId(h);o.push([h.id,a,b,Hero.getModelId(h)])});return o})()`);
  console.log("ids " + JSON.stringify(r));
  await require("../open").open(c, "home", {});
  await ev(`(function(){var s=cc.director.getRunningScene();var v=new NinjaMainView();s.addChild(v,9999);return 1})()`);
  await lib.sleep(3000); await lib.shot(c, path.join(shots, "j415_ninja_list.png"));
  // thanh đầu kiểu trận: BattleAvatar dùng "#head_"+Hero.getHeroAwakenIconId (FightHudPanel:39)
  await ev(`(function(){var s=cc.director.getRunningScene(),L=cc.LayerColor.create(cc.color(40,40,60,255),420,130);L.setPosition(300,260);L.setLocalZOrder(99999);s.addChild(L);
   var x=60;(gamePlayer.getHeros||[]).forEach(function(h){var sp=cc.Sprite.create("#head_"+Hero.getHeroAwakenIconId(h)+".jpg");if(sp){sp.setPosition(x,65);L.addChild(sp);x+=100}});return 1})()`);
  await lib.sleep(800); await lib.shot(c, path.join(shots, "j415_hud_heads.png"));
  console.log("err " + JSON.stringify(await ev("(function(){return window.__err||0})()")));
  process.exit(0);
})().catch((e) => { console.error(String(e && e.stack || e).slice(0, 400)); process.exit(1); });
