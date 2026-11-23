// J374 — Haku: 2 thiên phú (40191 Ma Kính Băng Phong / 40192 Băng Kính Hộ Chủ) hiện trong màn Kỹ năng (icon thật,
// popup Lv hiện tại/Lv sau đúng khung), nâng cấp trừ hồn + vàng, chọn thiên phú, và RA CHIÊU trong trận Đấu trường
// (Haku mặc skin ⇒ hiệu ứng 1037/1048 đổi sang bản băng trắng s1).
//   node work/tools/click/scenarios/t374_haku_talent.js --slot 41 --shots work/tools/reports/T374
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const START_BTN = [1003, 575];
const HAKU = 10190, SOUL = 20190;

const OPEN = `(function(){ try { var h = (gamePlayer.getHeros||[]).filter(function(x){return String(x.id)=='${HAKU}'})[0];
  if (!h) return 'nohero'; (function w(n){ var ch=(n.getChildren?n.getChildren():[]).slice(); for (var i=0;i<ch.length;i++){ if (ch[i] instanceof SkillView || ch[i] instanceof ConfirmNew) ch[i].removeFromParent(); else w(ch[i]); } })(cc.director.getRunningScene());
  var v = new SkillView(h); cc.director.getRunningScene().addChild(v, 20000); return 'ok'; } catch (e) { return 'ERR ' + (e && e.stack || e); } })()`;
const ITEMS = `(function(){ var items = []; (function w(n){ if (n instanceof SkillItemTF) items.push(n); (n.getChildren?n.getChildren():[]).forEach(w); })(cc.director.getRunningScene());
  return JSON.stringify(items.map(function(it){ return { id: it._skill.config.id, name: it._skill.config.name, lv: it._skill.getLevel(), img: 'skill_' + it._skill.config.img_id + '.jpg',
    frame: !!cc.spriteFrameCache.getSpriteFrame('skill_' + it._skill.config.img_id + '.jpg') }; })); })()`;
const PRESS = (idx) => `(function(){ var items = []; (function w(n){ if (n instanceof SkillItemTF) items.push(n); (n.getChildren?n.getChildren():[]).forEach(w); })(cc.director.getRunningScene());
  var it = items[${idx}]; if (!it) return 'noitem'; var m = null; it.getChildren().forEach(function(k){ if (k instanceof cc.Menu) m = k; }); m.getChildren()[0].activate(); return 'ok'; })()`;
const CONFIRM_TEXT = `(function(){ var cf = null; (function w(n){ if (n instanceof ConfirmNew) cf = n; (n.getChildren?n.getChildren():[]).forEach(w); })(cc.director.getRunningScene());
  if (!cf) return ''; var s = []; (function w(n){ if (n instanceof cc.LabelTTF || (cc.Label && n instanceof cc.Label)) s.push(String(n.getString())); (n.getChildren?n.getChildren():[]).forEach(w); })(cf); return s.join(' ¦ '); })()`;
const CLOSE = `(function(){ (function w(n){ var ch=(n.getChildren?n.getChildren():[]).slice(); for (var i=0;i<ch.length;i++){ if (ch[i] instanceof ConfirmNew || ch[i] instanceof SkillView) ch[i].removeFromParent(); else w(ch[i]); } })(cc.director.getRunningScene()); return 1; })()`;
const HERO = `(function(){ var h=(gamePlayer.getHeros||[]).filter(function(x){return String(x.id)=='${HAKU}'})[0]; if(!h)return null; var u=h.getUnzipObj?h.getUnzipObj():h;
  return { l11: h._tfSkill && h._tfSkill[0] ? h._tfSkill[0].getLevel() : null, sel: h.sel_tf_skill, tf: h._selTfSkill && h._selTfSkill.config.id, soul: (gamePlayer.getItemNum ? gamePlayer.getItemNum(${SOUL}) : null), gold: gamePlayer.gold }; })()`;

(async () => {
  const { opt } = common.args();
  const TF = Number(opt('tf', 40191)), FX = TF === 40191 ? '1037s1/1048s1' : '0/1038s1';
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 1));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  require("fs").mkdirSync(shots, { recursive: true });
  const schema = c.schema || "c" + c.slot;
  lib.dbSql(c, `WITH e AS (INSERT INTO server_tunables (server_id,key,value,reason,updated_at) VALUES (0,'skin.enabled',1,'J374',now())
    ON CONFLICT (server_id,key) DO UPDATE SET value=1, updated_at=now() RETURNING value) SELECT value, pg_notify($1,$2) FROM e`,
    [(process.env.TUNE_CHANNEL_BASE || "ninja_tunables") + "@" + schema, JSON.stringify({ type: "tunable_change", key: "skin.enabled", value: 1 })]);
  await sleep(800);
  const fixture = require("../fixture");
  const acc = await fixture.build(Object.assign({ slot: c.slot, out: path.join(shots, "acc.json") }, common.BASE_FIXTURE,
    { lv: 70, gold: 300000000, stone: 10000, vip: 8, heroes: HAKU + ",10020,10030,10040,10250", heroLv: 70, items: SOUL + ":1000", arena: true }));
  for (let i = 0; i < 80; i++) {
    const r = lib.dbSql(c, "SELECT online_at FROM characters WHERE id=$1", [acc.character_id]);
    if (!r.length || r[0].online_at === null) break; await sleep(200);
  }
  const rows = lib.dbSql(c, "SELECT data FROM characters WHERE id=$1", [acc.character_id]);
  const data = typeof rows[0].data === "string" ? JSON.parse(rows[0].data) : rows[0].data;
  data.misc = data.misc || {};
  data.misc.skins = { [HAKU]: { lv: 1, owned: [1], wear: 1, stars: { 1: 1 } } };
  lib.dbSql(c, "UPDATE characters SET data=$1::jsonb WHERE id=$2", [JSON.stringify(data), acc.character_id]);
  const home = await openMod.ensureHome(c, acc, {});
  const result = new lib.Result("t374_haku_talent");
  if (!home.ok) throw new Error("home: " + home.why);
  const nav = lib.nav(c);
  const ev = (js) => nav.ev(js);

  // 1) Màn Kỹ năng: 2 thiên phú + icon thật
  result.check("mở Kỹ năng Haku", (await ev(OPEN)) === "ok");
  await sleep(1500);
  const items = JSON.parse(await ev(ITEMS) || "[]");
  result.check("2 thiên phú 40191/40192", items.length === 2 && items[0].id === 40191 && items[1].id === 40192, JSON.stringify(items));
  result.check("icon skill_40191/40192 có trong spriteFrameCache", items.length === 2 && items.every((x) => x.frame), JSON.stringify(items.map((x) => x.img + ":" + x.frame)));
  await lib.shot(c, path.join(shots, "1_skillview_talents.png"));
  for (let idx = 0; idx < 2; idx++) {
    await ev(PRESS(idx)); await sleep(700);
    const txt = String(await ev(CONFIRM_TEXT));
    result.check("popup nâng thiên phú " + (idx + 1) + ": Lv hiện tại/Lv sau, không ${/NaN", /Hiện tại Lv\.1:/.test(txt) && /Lên Lv\.2:/.test(txt) && !/\$\{|undefined|NaN/.test(txt), txt.slice(0, 160));
    await lib.shot(c, path.join(shots, "2_confirm_" + (idx + 1) + ".png"));
    await ev(CLOSE); await ev(OPEN); await sleep(800);
  }
  await ev(CLOSE);

  // 2) Nâng 40191 Lv1→2 (100 hồn + 10tr vàng theo TF_SKILL_UPGRADE_*), chọn 40191.
  const before = await ev(HERO);
  await ev(`Netty.shared().sendPackage('UpgradeTfSkill',[${HAKU},40191])`); await sleep(1500);
  await ev(`Netty.shared().sendPackage('SelectTfSkill',[${HAKU},${TF}])`); await sleep(1500);
  const after = await ev(HERO);
  result.check("nâng thiên phú: Lv 1→2", after && Number(after.l11) === Number(before.l11) + 1, JSON.stringify([before, after]));
  result.check("trừ 10.000.000 vàng", after && before && Number(before.gold) - Number(after.gold) === 10000000, JSON.stringify([before && before.gold, after && after.gold]));
  result.check("chọn thiên phú " + TF, after && (Number(after.sel) === TF || Number(after.tf) === TF), JSON.stringify(after));
  const db = lib.dbSql(c, "SELECT data->'heroes'->'" + HAKU + "' AS h FROM characters WHERE id=$1", [acc.character_id]);
  const dh = db[0] && (typeof db[0].h === "string" ? JSON.parse(db[0].h) : db[0].h);
  console.log("DB hero: " + JSON.stringify(dh && { s11: dh.skill_11_lv, sel: dh.sel_tf_skill }));

  // 3) Trận Đấu trường: thiên phú 40191 ra chiêu, hiệu ứng đổi bản skin s1, không lỗi.
  await ev(`(function(){window.__tfx=[];var F=FightDataManager.prototype,o=F.getSkillEffectInfo;F.getSkillEffectInfo=function(id){if(id==40191||id==40192)window.__tfx.push('info:'+id);return o.apply(this,arguments)};
    var P=SkillHelper.prototype,s=P.skinFxInfo;P.skinFxInfo=function(i,ch){var r=s.apply(this,arguments);try{if(i&&(i.id==40191||i.id==40192))window.__tfx.push('fx:'+i.id+':'+r.fly_effect_id+'/'+r.hurt_id_1)}catch(e){}return r};return 1})()`);
  let r = await openMod.open(c, "arena", {});
  result.check("mở Đấu trường", r.ok);
  await act.click(c, "Khiêu chiến", { wait: 3000 });
  await nav.press({ x: START_BTN[0], y: START_BTN[1] }, { wait: 3000 });
  const inFight = await lib.waitFor(async () => (/FightScene/.test(String(await nav.where())) ? 1 : null), "trận", 25000, 500);
  result.check("vào trận", !!inFight);
  for (let i = 1; i <= 4; i++) { await sleep(900); await lib.shot(c, path.join(shots, "3_battle_" + i + ".png")); }
  await act.setTimeScale(c, 2);
  await sleep(8000);
  const tfx = await ev("JSON.stringify(window.__tfx||[])");
  console.log("tfx: " + tfx);
  result.check("trận: thiên phú " + TF + " được dùng (getSkillEffectInfo)", tfx.indexOf("info:" + TF) >= 0, tfx.slice(0, 200));
  result.check("trận: hiệu ứng thiên phú đổi bản skin (" + FX + ")", tfx.indexOf("fx:" + TF + ":" + FX) >= 0, tfx.slice(0, 200));
  const bad = await common.problems(c);
  result.check("không lỗi JS", bad.length === 0, bad.slice(0, 3).join(" | "));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI: " + (e && e.stack || e)); process.exit(1); });
