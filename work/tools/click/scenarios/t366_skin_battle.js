// J366 — Haku skin 1 "Đêm Tuyết" trong trận: áo trắng + hiệu ứng bạc. Đấu trường, đội có Haku mặc skin.
//   node work/tools/click/scenarios/t366_skin_battle.js --slot 41 --shots work/tools/reports/T366/shots
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const START_BTN = [1003, 575];

(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 1));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  require("fs").mkdirSync(shots, { recursive: true });
  const schema = c.schema || "c" + c.slot;
  lib.dbSql(c, `WITH e AS (INSERT INTO server_tunables (server_id,key,value,reason,updated_at) VALUES (0,'skin.enabled',1,'J366',now())
    ON CONFLICT (server_id,key) DO UPDATE SET value=1, updated_at=now() RETURNING value) SELECT value, pg_notify($1,$2) FROM e`,
    [(process.env.TUNE_CHANNEL_BASE || "ninja_tunables") + "@" + schema, JSON.stringify({ type: "tunable_change", key: "skin.enabled", value: 1 })]);
  await sleep(800);
  const fixture = require("../fixture");
  const acc = await fixture.build(Object.assign({ slot: c.slot, out: path.join(shots, "acc.json") }, common.BASE_FIXTURE,
    { lv: 30, gold: 1000000, stone: 10000, vip: 8, heroes: "10190,10020,10030,10040,10250", arena: true }));
  // ghi skin sở hữu + đang mặc vào dữ liệu nhân vật SAU khi phiên fixture đóng
  for (let i = 0; i < 80; i++) {
    const r = lib.dbSql(c, "SELECT online_at FROM characters WHERE id=$1", [acc.character_id]);
    if (!r.length || r[0].online_at === null) break; await sleep(200);
  }
  const cid = acc.character_id;
  const rows = lib.dbSql(c, "SELECT data FROM characters WHERE id=$1", [cid]);
  const data = typeof rows[0].data === "string" ? JSON.parse(rows[0].data) : rows[0].data;
  data.misc = data.misc || {};
  data.misc.skins = { 10190: { lv: 1, owned: [1], wear: 1, stars: { 1: 1 } } };
  lib.dbSql(c, "UPDATE characters SET data=$1::jsonb WHERE id=$2", [JSON.stringify(data), cid]);
  const home = await openMod.ensureHome(c, acc, {});
  const result = new lib.Result("t366_skin_battle");
  if (!home.ok) throw new Error("home: " + home.why);
  const nav = lib.nav(c);
  const ev = (js) => nav.ev(js);
  const hk = await ev(`(function(){var h=(gamePlayer.getHeros||[]).filter(function(x){return String(x.id)=='10190'})[0];
    return h?{skin:h.skinWear,model:Hero.getModelId(h)}:null})()`);
  result.check("Haku có skinWear=1, getModelId=10190s1/10191s1", !!hk && hk.skin === 1 && /^1019[01]s1$/.test(hk.model), JSON.stringify(hk));

  await ev(`(function(){window.__fx=[];var P=SkillHelper.prototype,o=P.skinFxInfo;P.skinFxInfo=function(i,ch){var r=o.apply(this,arguments);try{var h=ch&&ch.data&&ch.data.hero;window.__fx.push(JSON.stringify(i)+"=>"+JSON.stringify(r)+"@"+(h?h.id+"/"+h.skinWear:"nohero"))}catch(e){}return r};return 1})()`);
  let r = await openMod.open(c, "arena", {});
  result.check("mở Đấu trường", r.ok);
  await act.click(c, "Khiêu chiến", { wait: 3000 });
  await nav.press({ x: START_BTN[0], y: START_BTN[1] }, { wait: 4000 });
  const inFight = await lib.waitFor(async () => (/FightScene/.test(String(await nav.where())) ? 1 : null), "trận", 25000, 500);
  result.check("vào trận", !!inFight);
  // J366 tuyết trúng đòn: ép 1 lượt lên mục tiêu rồi chụp 3 ảnh cách ~0.3s; đếm bông sống không vượt 40
  const snow = await ev(`(function(){try{var arr=cc.director.getRunningScene().layer._characterLayer.getAllCharacters()||[],hk=null,tg=null;
    arr.forEach(function(c){var h=c&&c.data&&c.data.hero;if(h&&String(h.id)=='10190')hk=c});
    if(!hk)return 'nohk';arr.forEach(function(c){if(!tg&&c!==hk&&c.data.id!==hk.data.id&&!(c.data.hero&&String(c.data.hero.id)=='10190'))tg=c});tg=tg||arr[0];
    window.__snowMax=0;window.__snowT=setInterval(function(){window.__snowMax=Math.max(window.__snowMax,SkinHitSnow.aliveCount())},50);
    for(var i=0;i<6;i++)SkinHitSnow.burst(hk,tg,tg.getCurPosition?tg.getCurPosition():tg.getPosition());
    return 'alive='+SkinHitSnow.aliveCount()}catch(e){return 'ERR '+e}})()`);
  result.check("tuyết: burst ép được", /^alive=([1-9]|[1-3]\d|40)$/.test(String(snow)), String(snow));
  for (let i = 1; i <= 3; i++) { await sleep(300); await lib.shot(c, path.join(shots, "snow_" + i + ".png")); }
  await sleep(1800);
  const sm = await ev("(function(){clearInterval(window.__snowT);return [window.__snowMax,SkinHitSnow.aliveCount()]})()");
  result.check("tuyết: sống tối đa <=40", sm && sm[0] <= 40 && sm[1] <= 40, JSON.stringify(sm));
  await act.setTimeScale(c, 2);
  for (let i = 1; i <= 6; i++) {
    await sleep(2500);
    await lib.shot(c, path.join(shots, "skin_battle_" + i + ".png"));
  }
  const info = await ev(`(function(){var o={arm:[],fx:[]};
    try{var db=dragonBones.CCFactory.getInstance?dragonBones.CCFactory.getInstance():null;
    var d=(db&&db._dragonBonesDataMap)||{};o.arm=Object.keys(d).filter(function(k){return /s1/.test(k)});
    var da=(db&&db._dragonBonesData)||{};}catch(e){o.err=String(e)}
    try{var t=cc.textureCache._textures||cc.textureCache._cacheTextures||{};o.tex=Object.keys(t).filter(function(k){return /s1/.test(k)}).slice(0,40)}catch(e){o.terr=String(e)}
    return o})()`);
  result.check("DragonBones/texture s1 đã nạp", info && ((info.arm || []).length || (info.tex || []).length), JSON.stringify(info).slice(0, 400));
  const fxl = await ev("(function(){var f=window.__fx;return {n:f.length,swapped:f.filter(function(x){return /s1/.test(x.split('=>')[1].split('@')[0])}).slice(0,3),sample:f.filter(function(x){return /@1019/.test(x)}).slice(0,3),hk:f.filter(function(x){return /@1019/.test(x)}).length}})()");
  // Trận ngắn thường chỉ có ĐÁNH THƯỜNG của Haku (hiệu ứng 1059/1047 — vốn trắng băng, không đổi màu) ⇒ chỉ ghi nhận, không bắt buộc.
  console.log("info fx đã chơi: " + JSON.stringify(fxl).slice(0, 300));
  const unit = await ev(`(function(){try{var H=(gamePlayer.getHeros||[]).filter(function(x){return String(x.id)=='10190'})[0];
    var P=SkillHelper.prototype,o=P.skinFxInfo.call({}, {hurt_id_1:1036,fly_effect_id:1048,caster_effect_id:1037,hurt_id_2:1038}, {data:{hero:H}});
    var sh=Object.create(SkillHelper.prototype),sc=cc.director.getRunningScene(),res=[o.hurt_id_1,o.fly_effect_id,o.caster_effect_id,o.hurt_id_2];
    var ids=["1036s1","1037s1","1038s1","1048s1","1036","1037","1038","1048"];ids.forEach(function(id,i){var n=SkillHelper.prototype.getArmatureAnimation.call(sh,id,"effect");res.push(id+":"+(n?"ok":"null"));
      if(n){n.setPosition(110+i*130,330);sc.addChild(n,9999);var a=n.getAnimation?n.getAnimation():null;try{n.playAnimation?n.playAnimation(0):null}catch(e){}}});return res.join(",")}catch(e){return "ERR "+e+e.stack}})()`);
  result.check("unit: skinFxInfo đổi + 4 armature effect s1 tạo được (bản gốc nạp khi cần)", /^1036s1,1048s1,1037s1,1038s1/.test(unit) && /1036s1:ok,1037s1:ok,1038s1:ok,1048s1:ok/.test(unit) && !/ERR/.test(unit), String(unit).slice(0, 300));
  await sleep(500);
  await lib.shot(c, path.join(shots, "skin_fx_row.png"));
  const bad = await common.problems(c);
  result.check("không lỗi JS", bad.length === 0, bad.slice(0, 3).join(" | "));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI: " + (e && e.stack || e)); process.exit(1); });
