'use strict';
// T62: ngọc (gem_1..6) của ninja ĐỊCH phải được dựng như server (engine_node __gems) ở mọi chỗ client dựng đội thủ.
// (1) Tĩnh: 3 chỗ dựng đội thủ gọi Hero.applyFoeGems ngay sau initUpdate; Hero.js có định nghĩa hàm.
// (2) Hành vi: nạp Hero.js của client vào ngữ cảnh engine (E.load) rồi so kết quả applyFoeGems với __gems của engine.
// T62_SRC=<thư mục src client> để đối chứng âm trên bản gốc (scratchpad).
const fs = require('fs'), path = require('path');
const E = require('../../server/battle/engine_node');
const SRC = process.env.T62_SRC || path.resolve(__dirname, '../../client/src');
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const rd = (p) => fs.readFileSync(path.join(SRC, p), 'utf8');

// (1) tĩnh
const sites = ['modules/pk/PkTeamSet.js', 'modules/crossPK/CrossPKEmbattleView.js', 'modules/Shadow/ShadowEmbattleView.js'];
for (const f of sites) {
  const s = rd(f);
  const calls = [...s.matchAll(/(\w+)\.initUpdate\((\w+)\);/g)];
  const paired = calls.filter((m) => new RegExp('^\\s*' + m[1] + '\\.initUpdate\\(' + m[2] + '\\);\\n\\s*Hero\\.applyFoeGems\\(' + m[1] + ', ' + m[2] + '\\);').test(s.slice(m.index)));
  ok(calls.length > 0 && paired.length === calls.length, f + ': mọi initUpdate đều theo sau bởi Hero.applyFoeGems (' + paired.length + '/' + calls.length + ')');
}
const heroSrc = rd('baseModel/Hero.js');
ok(/Hero\.applyFoeGems\s*=\s*function/.test(heroSrc), 'baseModel/Hero.js định nghĩa Hero.applyFoeGems');

// (2) hành vi: so với __gems của engine_node
const eng = fs.readFileSync(path.join(__dirname, '../../server/battle/engine_node.js'), 'utf8');
const delegating = /function __gems\(h, rec\)\{\s*Hero\.applyFoeGems\(h, rec\);\s*\}/.test(eng);
const a = eng.indexOf('function __gems(h, rec){');
const b = delegating ? a : eng.indexOf('\n    }\n', a);
if (delegating) ok(true, 'engine_node __gems uỷ quyền Hero.applyFoeGems (một nguồn)');
else ok(a > 0 && b > a, 'engine_node có __gems (nguồn chuẩn)');
const ctx = E.load();
// Bọc Hero.js của client trong hàm để lấy lớp Hero riêng (không đụng Hero của engine).
let H = null;
try { H = ctx.run('(function(){\n' + heroSrc + '\n;return Hero;})()'); } catch (e) { console.log('  nạp Hero.js lỗi: ' + e.message); }
ok(H && typeof H.applyFoeGems === 'function', 'Hero.applyFoeGems tồn tại sau khi nạp Hero.js của client');
if (H && typeof H.applyFoeGems === 'function') {
  ctx.set('__H', H);
  const refGems = delegating ? (h, rec) => H.applyFoeGems(h, rec)
    : ctx.run('(function(){ var Hero = __H; ' + eng.slice(a, b + 7) + '\n return __gems; })()');
  const skillIds = ctx.run('Object.keys(Config.skill)').slice(0, 3);
  const heroId = ctx.run('Object.keys(Config.hero)[0]');
  const mkRec = (extra) => Object.assign({ hero_id: heroId, id: heroId, lv: 10, quality: 1, hp: 100 }, extra);
  const cases = {
    'có 2 ngọc (gem_1, gem_3)': mkRec({ gem_1_id: skillIds[0], gem_1_lv: 3, gem_3_id: skillIds[1], gem_3_lv: 5 }),
    'ngọc lv0 / id0 bị bỏ qua': mkRec({ gem_1_id: skillIds[0], gem_1_lv: 0, gem_2_id: 0, gem_2_lv: 4, gem_4_id: skillIds[2], gem_4_lv: 2 }),
    'không ngọc': mkRec({}),
    'đủ 6 ngọc': mkRec(Object.fromEntries([1, 2, 3, 4, 5, 6].flatMap((i) => [['gem_' + i + '_id', skillIds[i % 3]], ['gem_' + i + '_lv', i]]))),
  };
  const fakeTool = (ctxRun) => ({ cfg: ctxRun, level: 1, isNinjaTool: true });
  const toolCfg = ctx.run('Config.skill[Object.keys(Config.skill)[5]]');
  for (const name of Object.keys(cases)) {
    for (const withTool of [false, true]) {
      const rec = cases[name];
      const build = () => {
        const h = new H(ctx.run('Config.hero[' + heroId + ']'));
        h.initUpdate(rec);
        if (withTool) h._tacticSkills.push(fakeTool(toolCfg));
        return h;
      };
      let want, got, err = null;
      try {
        const hr = build(); ctx.run('0'); refGems(hr, rec); want = hr._tacticSkills;
        const hn = build(); H.applyFoeGems(hn, rec); got = hn._tacticSkills;
      } catch (e) { err = e.message; }
      const same = !err && got.length === want.length && got.every((t, i) => t.cfg === want[i].cfg && t.level === want[i].level && !!t.isNinjaTool === !!want[i].isNinjaTool);
      ok(same, 'ngọc [' + name + '] tool=' + withTool + ' → ' + (err ? 'LỖI ' + err : 'len=' + got.length + '/ref=' + want.length));
    }
  }
}
console.log(fail ? 'TỔNG: ' + fail + ' FAIL' : 'TỔNG: tất cả PASS');
process.exit(fail ? 1 : 0);
