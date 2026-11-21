'use strict';
// J361 — sim engine server: Oonoki (10430) skill 2 (20432) cd_rnd mới (3) vs cũ (99, đặt tạm trong bộ nhớ ctx, không sửa file).
// Đếm số lần cast 20432 và attackSpeed đồng đội theo thời gian. Chạy: nice -n 19 node work/tools/tests/t361_oonoki_sim.js [--q=N] [--lv=N]
const path = require('path');
const engine = require('../../server/battle/engine_node.js');
const cases = require('./t45_cases');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? Number(a.split('=')[1]) : d; };
const LV = arg('lv', 50), Q = arg('q', 2), SK = arg('sk', 20432);
function rec(id, lv, q, k) {
  return { hero_id: id, lv, quality: q, hp: Math.round(3000 * k * (1 + lv / 20)), atk: Math.round(200 * k + lv * 8), def: 60 + lv * 3,
    mp: Math.round(200 * k + lv * 8), mp_def: 60 + lv * 3, cri: 5, mp_cri: 5, has_awake: 0,
    skill_1_lv: 5, skill_2_lv: 5, skill_3_lv: 3, skill_4_lv: 1, skill_5_lv: 1 };
}
const IDS = [10430, 10010, 10020, 10030, 10040];
const ENEMY = [10250, 10350, 10380, 10640, 10810];
const mkTeam = (ids, k, atkK) => ids.map((id, i) => { const r = rec(id, LV + (i % 2), Q, k); if (atkK) { r.atk = Math.round(r.atk * atkK); r.mp = Math.round(r.mp * atkK); } return r; });
function run(cdRnd, seed, hpK) {
  const ctx = engine.load({});
  ctx.run('(function(){ if(!window.__oo){ window.__oo=1; var P=BattleActionGenerater.prototype, o=P.countSkillEffectByAction;' +
    'P.countSkillEffectByAction=function(act,ei,bm,tp){ var r=o.apply(this,arguments); if(window.__log && act.skill.config.id==' + SK + ' && ei==1){' +
    'window.__log.push([tp, act.actor.id, act.target.id, act.target.attackSpeed]);} return r;}; } })()');
  ctx.run('window.__log = []');
  ctx.run('(function(){ var s = Config.skill[' + SK + ']; if (!s.__orig) { s.__orig = s.getValByKey; } var orig = s.__orig; var CD = ' + cdRnd + ';' +
    's.getValByKey = function(k){ return k === "cd_rnd" ? CD : orig.call(this, k); }; if (s.discryptObj) { s.discryptObj = null; } })()');
  const chk = ctx.run('Config.skill[' + SK + '].getValByKey("cd_rnd")');
  ctx.run('window.__ids = {}; window.__log = []; (function(){ var P=BattleActionGenerater.prototype; if(!window.__o2){ window.__o2=1; var o=P.countSkillEffectByAction; P.countSkillEffectByAction=function(act,ei){ var r=o.apply(this,arguments); var id=act.skill.config.id; if(id==' + SK + ' && window.__log){ window.__log.push([arguments[3], act.actor.id, act.target.id, act.target.attackSpeed, ei]); } return r;} } })()');
  const r = engine.simulate({ atk: mkTeam(IDS, 12), def: mkTeam(ENEMY, hpK, hpK > 1 ? 0.05 : 0), seed });
  const log = JSON.parse(ctx.run('JSON.stringify(window.__log)'));
  return { chk, result: r.result, log };
}
const out = [];
for (const seed of [11, 222]) for (const hpK of [1, 20]) {
  const res = { seed, hpK };
  for (const [name, cd] of [['moi', 3], ['cu', 99]]) {
    const o = run(cd, seed, hpK);
    const casts = new Set(o.log.filter((x) => x[4] === 2).map((x) => x[0] + ':' + x[1])).size;
    const bySp = {}; o.log.filter((x) => x[4] === 2).forEach((x) => { bySp[x[2]] = Math.max(bySp[x[2]] || 0, x[3]); });
    const maxSp = Math.max(0, ...Object.values(bySp));
    res[name] = { cd, chk: o.chk, thang: o.result, casts, hits: o.log.length, maxSpeed: Math.round(maxSp * 1000) / 1000 };
    res[name].timeline = o.log.filter((x) => x[4] === 2).slice(0, 60).map((x) => x.map((v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)).join('/')).join(' ');
  }
  out.push(res);
  console.log(JSON.stringify(res));
}
