'use strict';
// J374 — Haku (10190) làm lại: ô 8 = 30196, 2 thiên phú 40191 (đóng băng 2 địch đầu trận) / 40192 (toàn đội miễn
// sát thương ngắn + giải khống), icon trong atlas skill_ex_kinshiki, engine trận chạy đúng hiệu ứng, skin giới hạn
// cộng toàn đội (skin.limited_aura_*). Không cần mock/DB.  node work/tools/tests/t374_haku_rework.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../..');
const patch = JSON.parse(fs.readFileSync(path.join(root, 'server/balance_patch.json'), 'utf8'));
const base = JSON.parse(fs.readFileSync(path.join(root, 'decoded/res_vn/res/ConfigData.json'), 'utf8'));
const cfg = require(path.join(root, 'server/balance_patch')).apply(JSON.parse(JSON.stringify(base)), patch);
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
const H = {}; cfg.hero.forEach((r) => (H[r.id] = r));
const SK = {}; cfg.skill.forEach((r) => (SK[r.id] = r));

// 1) Dữ liệu
const h = H[10190];
ok(h.skill_id_8 === 30196 && h.skill_id_11 === 40191 && h.skill_id_12 === 40192, 'Haku ô 8/11/12 = 30196/40191/40192');
ok(SK[30196] && SK[30196].var_1_base === 686 && SK[30196].lauch_num === 2, '30196 Makyouhyoushou+ base 686, 2 mục tiêu');
const t1 = SK[40191], t2 = SK[40192];
ok(t1 && t1.type === 4 && t1.var_2_effect === 23 && t1.lauch_num === 2 && t1.start_rnd === 0 && t1.max_level === 6, '40191: chủ động, đóng băng (23), 2 mục tiêu, đầu trận, Lv6');
ok(t2 && t2.type === 4 && t2.var_1_effect === 13 && t2.var_2_effect === 62 && t2.arng === 10, '40192: toàn đội miễn sát thương (13) + giải khống (62)');
ok(t2.time + 5 * t2.time_inc <= 1000, '40192 Lv6 miễn sát thương ≤ 1s (đo: 1.2s = 82.5%, 2.3s = 94% thắng)');
ok([t1, t2].every((s) => /[àáạảãâăêôơưđ]/i.test(s.intro) && s.intro2.indexOf('${') >= 0), 'chữ Việt + intro2 có biến');
const se = (id) => cfg.skill_effect.find((r) => r.id === id);
ok(se(40191) && se(40191).fly_effect_id === 1037 && se(40191).hurt_id_1 === 1048, 'skill_effect 40191 dùng 1037/1048 của Haku');
ok(se(40192) && se(40192).hurt_id_1 === 1038 && se(40192).index === 3, 'skill_effect 40192 dùng 1038 (Băng Kính)');
ok(cfg.buff_effect.filter((r) => r.skill_id === 40192).length === 1, 'buff_effect 40192 đúng 1 dòng');
const beIds = cfg.buff_effect.map((r) => r.id);
ok(new Set(beIds).size === beIds.length, 'buff_effect id không trùng');
// Mặc skin ⇒ hiệu ứng tự đổi bản băng trắng (Hero.SKIN_FX gồm đúng các id thiên phú dùng).
const heroJs = fs.readFileSync(path.join(root, 'client/src/baseModel/Hero.js'), 'utf8');
ok(['1037s1', '1048s1', '1038s1'].every((k) => heroJs.indexOf('"' + k + '"') >= 0), 'SKIN_FX có 1037s1/1048s1/1038s1 ⇒ thiên phú đổi màu khi mặc skin');
['1037s1', '1048s1', '1038s1'].forEach((k) => ok(fs.existsSync(path.join(root, 'client/res/character/skeleton_effect_' + k + '.json')), 'file hiệu ứng ' + k));

// 2) Icon
const plist = fs.readFileSync(path.join(root, 'client/res/skill_ex_kinshiki.plist'), 'utf8');
ok(['skill_40191.jpg', 'skill_40192.jpg', 'skill_40941.jpg', 'skill_21071.jpg'].every((k) => plist.indexOf('<key>' + k + '</key>') >= 0), 'atlas có icon thiên phú Haku + giữ khung cũ');
const size = /<key>size<\/key><string>\{(\d+),(\d+)\}/.exec(plist);
const png = fs.readFileSync(path.join(root, 'client/res/skill_ex_kinshiki.png'));
ok(size && png.readUInt32BE(16) === +size[1] && png.readUInt32BE(20) === +size[2], 'kích thước png = metadata plist (' + (size && size.slice(1).join('x')) + ')');
const rects = [...plist.matchAll(/textureRect<\/key><string>\{\{(\d+),(\d+)\},\{(\d+),(\d+)\}\}/g)].map((m) => m.slice(1).map(Number));
ok(rects.every(([x, y, w, hh]) => x + w <= +size[1] && y + hh <= +size[2]), 'mọi khung nằm trong ảnh');
ok(fs.readFileSync(path.join(root, 'tools/hotfix/make.js'), 'utf8').indexOf('"skill_ex_kinshiki.png"') >= 0, 'atlas nằm trong danh sách cập nhật nóng');

// 3) Engine trận (đúng engine server, patch hiện tại): thiên phú chạy, hiệu ứng áp lên mục tiêu.
const sim = require(path.join(root, 'tools/balance/sim'));
function rec(id, sel) { const r = sim.buildTeam([{ id, quality: 17, level: 151 }], 'top')[0]; r.skill_11_lv = 6; r.skill_12_lv = 6; r.sel_tf_skill = sel; return r; }
const ENG = require(path.join(root, 'server/battle/engine_node'));
const ctx = ENG.load();
ctx.run(`(function(){var P=BattleActionGenerater.prototype;if(P.__t374)return;P.__t374=1;var o=P.countSkillEffectByAction;
  P.countSkillEffectByAction=function(a,i,b,t){var id=a.skill.config.id,r=o.call(this,a,i,b,t);if((id==40191||id==40192)&&a.target&&a.target.id!==-1){
  var e=a.skill.config.getValByKey('var_'+i+'_effect'),st=0;for(var j=0;j<a.skill.effects.length;j++)if(a.skill.effects[j].buffStatus==e&&a.skill.effects[j].isactive)st=1;
  var k=id+'/'+e+(st?':on':':off');(P.__c=P.__c||{})[k]=(P.__c[k]||0)+1;}return r;};})()`);
for (const [sel, want] of [[40191, ['40191/23:on', '40191/2']], [40192, ['40192/13:on']]]) {
  ctx.run('BattleActionGenerater.prototype.__c={}');
  let wins = 0;
  for (let s = 1; s <= 4; s++) { const r = sim.runBattle([rec(10190, sel), rec(10610, 40611)], [rec(10880, 40881), rec(10710, 40711)], 1000 + s); if (r && r.win) wins++; }
  const c = JSON.parse(ctx.run('JSON.stringify(BattleActionGenerater.prototype.__c)'));
  ok(want.every((w) => Object.keys(c).some((k) => k.indexOf(w) === 0)), 'engine: ' + sel + ' chạy ' + want.join(',') + ' — ' + JSON.stringify(c));
}

// 4) Skin giới hạn cộng toàn đội (server/skin_store): sở hữu skin Haku ⇒ ninja KHÁC cũng +limited_aura_pct.
const T = require(path.join(root, 'server/tunables'));
const K = require(path.join(root, 'server/skin_store'));
const orig = T.get; T.get = (k) => (k === 'skin.enabled' ? 1 : orig(k));
try {
  const own = { heroes: { 10190: { hero_id: 10190, lv: 50, quality: 7 }, 10010: { hero_id: 10010, lv: 50, quality: 7 } }, misc: { skins: {} } };
  const before = K.bonus(10010, own, { atk: 1 });
  own.misc.skins[10190] = { lv: 0, owned: [1], wear: 0, stars: { 1: 1 } };
  const c = K.collection(own), after = K.bonus(10010, own, { atk: 1 });
  ok(c.limited_aura === Number(orig('skin.limited_aura_pct')), 'collection.limited_aura = ' + c.limited_aura);
  ok(Math.abs(after.hp - before.hp - c.limited_aura - (c.rank_bonus || 0)) < 1e-9 && after.atk > before.atk, 'ninja khác (10010) được +HP/công từ skin Haku');
  T.get = (k) => (k === 'skin.enabled' ? 1 : k === 'skin.limited_aura_pct' ? 10 : orig(k));
  ok(K.collection(own).limited_aura === Number(orig('skin.limited_aura_cap')), 'trần limited_aura_cap (1 skin × 10% ⇒ ' + K.collection(own).limited_aura + ')');
} finally { T.get = orig; }

console.log('PASS=' + pass + ' FAIL=' + fail); process.exit(fail ? 1 : 0);
