'use strict';
// T45: sinh GOLDEN từ engine THẬT của client trong Chrome (slot click đang chạy, mặc định 69).
// Dùng: node t45_golden_gen.js [slot=69]  → ghi work/tools/reports/T45/golden.json (result + biên bản)
const http = require('http'), fs = require('fs'), path = require('path');
const slot = Number(process.argv[2] || 69);
const port = 30000 + 100 * slot + 2;
const CASES = require('../tests/t45_cases').allCases();
function get(js) {
  return new Promise((res, rej) => {
    http.get({ host: '127.0.0.1', port, path: '/eval?js=' + encodeURIComponent(js), timeout: 300000 }, r => {
      const b = []; r.on('data', c => b.push(c)); r.on('end', () => { try { res(JSON.parse(Buffer.concat(b).toString())); } catch (e) { rej(e); } });
    }).on('error', rej);
  });
}
// Cùng công thức dựng ninja như PkTeamSet.parseFoeHeros; cố định WINSIZE = 1136x640 như engine_node.
const PRE = `window.__t45 = function(a, d, seed) {
  WINSIZE = { width: 1136, height: 640 }; BATTLE_POSITION = cc.p(-(REC_BATTLE_VIEW.width - WINSIZE.width) / 2, 250);
  function mk(rec){ var h = new Hero(Config.hero[rec.hero_id]); h.initUpdate(rec); h.status = Hero.HERO_HAD;
    var gems = []; for (var g = 1; g <= 6; g++) if (rec['gem_' + g + '_id'] > 0 && rec['gem_' + g + '_lv'] > 0) gems.push({ cfg: Hero.resolveTacticSkillConfig(rec['gem_' + g + '_id']), level: rec['gem_' + g + '_lv'] });
    if (gems.length) { var t = h._tacticSkills, at = t.length; for (var j = 0; j < t.length; j++) if (t[j].isNinjaTool) { at = j; break; } Array.prototype.splice.apply(t, [at, 0].concat(gems)); }
    return h; }
  var bm = new BattleModle(); bm.attackGroup = []; bm.defenceGroup = []; var uid = 0, ag = [], i;
  for (i = 0; i < a.length; i++) { var h = mk(a[i]); var u = new BattleUnit(h, h.maxhp, 0); u.id = ++uid; ag.push(u); }
  bm.attackGroup = ag; bm.attackGroupBackup = ag.slice(0);
  for (i = 0; i < d.length; i++) { var h2 = mk(d[i]); var m = new BattleUnit(h2, h2.maxhp, 0); m.id = ++uid; m.isMonster = false; m.isboss = false; bm.defenceGroup.push(m); }
  bm.isAttackAvatar = true; bm.arenaFoeId = 1; bm.arenaSeed = seed; bm.seed = seed;
  var mgr = BattleManager.shared(); mgr.init(); mgr.beginWithModle(bm, true, seed); mgr.ai.autoFight(true);
  var t0 = performance.now(); mgr.runOutBattle(); var ms = performance.now() - t0;
  return { json: arenaReplayJson(bm), ms: ms };
}; 1`;
(async () => {
  const r0 = await get(PRE); if (r0.error) throw new Error(JSON.stringify(r0));
  const out = [];
  for (const c of CASES) {
    const r = await get(`JSON.stringify(window.__t45(${JSON.stringify(c.atk)},${JSON.stringify(c.def)},${c.seed}))`);
    if (r.error) throw new Error(c.name + ': ' + JSON.stringify(r.error));
    const v = JSON.parse(r.value);
    out.push({ name: c.name, seed: c.seed, result: JSON.parse(v.json).result, clientMs: v.ms, json: v.json });
    console.log(c.name, 'result=' + out[out.length - 1].result, 'len=' + v.json.length, 'clientMs=' + v.ms.toFixed(0));
  }
  fs.writeFileSync(path.join(__dirname, '../reports/T45/golden.json'), JSON.stringify(out));
})().catch(e => { console.error(e); process.exit(1); });
