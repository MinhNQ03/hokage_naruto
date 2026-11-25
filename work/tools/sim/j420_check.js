#!/usr/bin/env node
'use strict';
// J420 — chứng minh trong trận thật: ô 10 thay ô 5 (q>16) + hệ số var_1/time engine dùng. Chỉ ĐO.
//   node work/tools/sim/j420_check.js [--n 20]
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../..');
const J = require('./j232_balance');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const N = Number(opt('n', 20));
const patch = JSON.parse(fs.readFileSync(path.join(ROOT, 'work/server/balance_patch.json'), 'utf8'));
const rt = J.runtime(patch);
const clone = (x) => JSON.parse(JSON.stringify(x));
const META = [10970, 10960, 10840, 11020];
rt.ctx.run(`(function(){var P=BattleActionGenerater.prototype;if(P.__j420)return;P.__j420=1;P.__c={};var o=P.countSkillEffectByAction;
 P.countSkillEffectByAction=function(a,i,b,t){var s=a.skill,id=s.config.id;var r=P.__c[id]=P.__c[id]||{n:0};
  if(true){if(i==1)r.n++;if(!r.f){var L=s.getLevel();var c=s.config;var g=function(k){return c.getValByKey(k)};
   r.f={lv:L,var1:g('var_1_base')+g('var_1_inc')*(L-1),var2:g('var_2_base')+g('var_2_inc')*(L-1),time:g('time')+g('time_inc')*(L-1),orig:s.orgSkillId||0};}}
  return o.call(this,a,i,b,t);};})()`);
rt.ctx.run(`(function(){var C=ConfigSkill.prototype;if(C.__j420)return;C.__j420=1;C.__g={};var o=C.getValByKey;
 C.getValByKey=function(k){var v=o.call(this,k);var id=this.id;if(k==='var_1_base'&&(id==10031||id==20036||id==30036||id==30032||id==20034||id==30034)){var r=C.__g[id]=C.__g[id]||{n:0,v:v};r.n++;}return v;};})()`);
const cases = [[10790, 17, [30795, 20795]], [10800, 17, [30805, 20805]], [10750, 17, [30755, 20755]],
  [10030, 17, [30036, 20036]], [10030, 16, [30036, 20036]]];
console.log('hero|q|skill|casts|lv|var1|var2|time|orgSkill|heroSlot10lv');
for (const [id, q, sids] of cases) {
  const AW = (o) => { if (o && typeof o === 'object') { if (o.id == 10030 || o.hero_id == 10030) o.has_awake = 1; for (const k in o) AW(o[k]); } return o; };
  const mk = (l) => AW(rt.sim.buildTeam(l.map((x) => ({ id: x, quality: q, level: 151 })), 'top'));
  const team = mk(process.env.SOLO && id === 10030 ? [id] : [id].concat(META)), meta = mk(process.env.SOLO && id === 10030 ? [10880] : [10970, 10960, 10840, 11020, 10880]);
  const s10 = team[0].skill_10_lv;
  for (let s = 1; s <= 10; s++) if (team[0]['skill_' + s + '_lv'] > 0 || s === 10) team[0]['skill_' + s + '_lv'] = 40;
  rt.ctx.run('BattleActionGenerater.prototype.__c={}');
  for (let s = 0; s < N; s++) rt.sim.runBattle(clone(team), clone(meta), 4200 + s);
  const c = JSON.parse(rt.ctx.run('JSON.stringify(BattleActionGenerater.prototype.__c)'));
  if (id === 10030) console.log('dmg reads var_1_base: ' + rt.ctx.run('JSON.stringify(ConfigSkill.prototype.__g)') + ' q=' + q), rt.ctx.run('ConfigSkill.prototype.__g={}'), id === 10030 && console.log('all ids: ' + Object.keys(c).filter((k) => /^[23]003/.test(k)).map((k) => k + 'x' + c[k].n).join(' '));
  for (const sid of sids) { const r = c[sid] || { n: 0 }, f = r.f || {};
    console.log([id, q, sid, r.n, f.lv, f.var1, f.var2, f.time, f.orig, s10].join('|')); }
}
rt.real.close && rt.real.close();
