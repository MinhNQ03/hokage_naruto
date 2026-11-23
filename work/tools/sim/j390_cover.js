#!/usr/bin/env node
'use strict';
// J390d — KIỂM PHỦ: mỗi hiệu ứng của 47 duyên có THẬT SỰ kích hoạt + tác động trong trận thật không.
// Đội = thành viên nhóm + lấp META, đấu META; đếm: fire theo (fid, ô hiệu ứng), hitMod đổi sát thương, hút máu hồi thật,
// antiheal cắt hồi máu thật. Chỉ ĐO.  node work/tools/sim/j390_cover.js [--n 6] [--q 17]
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../../..');
const J = require('./j232_balance');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const N = Number(opt('n', 6)), Q = Number(opt('q', 17));
const patch = JSON.parse(fs.readFileSync(path.join(ROOT, 'work/server/balance_patch.json'), 'utf8'));
const rt = J.runtime(patch);
const fr = {}; for (const r of rt.real.S.CONFIG.friendship) fr[r.id] = String(r.heros).split('/').map(Number);
const FILL = [10970, 10960, 11020, 10880], META = [10970, 10960, 10840, 11020, 10880];
const mk = (ids) => rt.sim.buildTeam(ids.map((id) => ({ id, quality: Q, level: 151 })), 'top');
const meta = mk(META), MIRROR = opt('mirror', '0') === '1', clone = (x) => JSON.parse(JSON.stringify(x));
rt.ctx.run(`(function(){var D=DuyenBattle;if(D.__w)return;D.__w=1;D.__c={};
function inc(k,v){D.__c[k]=(D.__c[k]||0)+(v||1);}
var f=D.fire;D.fire=function(bm,st,inst,e,tp,x){inc(inst.side+':'+inst.fid+':'+x+':fire');var b={};for(var k in inst.units){var u=inst.units[k];b[k]=[u.getMaxHp(),u.getHp(),u.physicDmg,u.magicDmg,u.physicDef,u.magicDef,u.getPower()].join();}
 var foes=D.enemies(bm,inst),fb=foes.map(function(u){return [u.getPower(),u.physicDef,u.magicDef,u.physicDmg,u.magicDmg,u.getMaxHp()].join();});
 var r=f.apply(this,arguments);var ch=0;for(var k2 in inst.units){var u2=inst.units[k2];if([u2.getMaxHp(),u2.getHp(),u2.physicDmg,u2.magicDmg,u2.physicDef,u2.magicDef,u2.getPower()].join()!==b[k2])ch++;}
 foes.forEach(function(u,i){if([u.getPower(),u.physicDef,u.magicDef,u.physicDmg,u.magicDmg,u.getMaxHp()].join()!==fb[i])ch++;});
 if(e.kind=='mod'){for(var k3 in inst.units)if(inst.units[k3].duyenMod)ch++;} if(e.kind=='summon')ch+=0;
 if(ch)inc(inst.side+':'+inst.fid+':'+x+':eff');return r;};
var hm=D.hitMod;D.hitMod=function(a,t,ske,key){var v0=ske[key];var r=hm.apply(this,arguments);if(ske[key]!==v0){if(a&&a.duyenMod&&(a.duyenMod.dmg))inc('mod:dmg');if(t&&t.duyenMod&&(t.duyenMod.red))inc('mod:red');if(t&&t.duyenMod&&t.duyenMod.vuln)inc('mod:vuln');}return r;};
var ah=D.afterHit;D.afterHit=function(a,t,d,tp){var h0=a&&a.getHp();var r=ah.apply(this,arguments);if(a&&a.duyenMod&&a.duyenMod.lifesteal&&a.getHp()>h0)inc('mod:lifesteal');if(a&&a.duyenMod&&a.duyenMod.antiheal&&t&&t.duyenAH)inc('mod:antiheal_mark');return r;};
var hmul=D.healMul;D.healMul=function(u,n){var r=hmul.apply(this,arguments);if(r<n)inc('mod:antiheal_cut');return r;};
var sp=BattleActionGenerater.prototype.spawnDuyenUnit;BattleActionGenerater.prototype.spawnDuyenUnit=function(){var r=sp.apply(this,arguments);if(r)inc('summon:ok');return r;};
})()`);
const out = {};
const ONLY = opt('only', '') ? opt('only').split(',') : null;
for (const fid of Object.keys(patch.battle_bonds.bonds)) {
  if (ONLY && !ONLY.includes(fid)) continue;
  const mem = fr[fid].slice(0, 5), team = mk(mem.concat(FILL.filter((x) => !mem.includes(x))).slice(0, 5));
  rt.ctx.run('DuyenBattle.__c={}');
  for (let s = 0; s < N; s++) rt.sim.runBattle(clone(team), clone(MIRROR ? team : meta), 3900 + s);
  const c = JSON.parse(rt.ctx.run('JSON.stringify(DuyenBattle.__c)'));
  const effs = patch.battle_bonds.bonds[fid].effects.map((e, x) => ({ x, k: e.on + '/' + e.kind + (e.mods ? ':' + e.mods.join(',') : ''), fire: c['0:' + fid + ':' + x + ':fire'] || 0, eff: c['0:' + fid + ':' + x + ':eff'] || 0 }));
  const mods = Object.fromEntries(Object.entries(c).filter(([k]) => k.startsWith('mod:') || k.startsWith('summon')));
  out[fid] = { effs, mods };
  console.log(JSON.stringify({ fid, effs, mods }));
}
rt.real.close && rt.real.close();
