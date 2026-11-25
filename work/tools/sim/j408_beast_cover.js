#!/usr/bin/env node
'use strict';
// J408-A2 — KIỂM PHỦ cơ chế Vĩ thú (BeastRules.js): mỗi cơ chế có THẬT SỰ kích hoạt + làm đổi trạng thái trong trận engine thật không.
// Đội người chơi mạnh (META q17 lv151) vs bản ghi 16501 gán beast_rule lần lượt 16501/16601/16701/16801/16901 (không phụ thuộc coboss.js).
//   node work/tools/sim/j408_beast_cover.js [--n 40] [--hp 8] [--ctl]   (--ctl: in md5 trận đối chứng không beast_rule; chạy với BATTLE_VENDOR_DIR cũ/mới để so)
const crypto = require('crypto');
const ENG = require('../../server/battle/engine_node');
const B = require('../balance/sim.js');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const N = Number(opt('n', 40)), HPX = Number(opt('hp', 8)), ATKX = Number(opt('atk', 0.3));
const META = String(opt('team', '10010,10070,10460,10810,10820')).split(',').map(Number);
const clone = (x) => JSON.parse(JSON.stringify(x));
const team = B.buildTeam(META.map((id) => ({ id, quality: 17, level: 151 })), 'top');
const S = require('../../server/state');
const qs = (S.heroQualities && S.heroQualities[16501]) || [];
const boss = [S.npcHeroQ(16501, 151, Math.max(...qs))];   // bản ghi Vĩ thú NPC có sẵn (như guild_boss.rawUnit)
boss[0].cc_guard = 1; boss[0].energy_guard = 1;
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
const sim = (a, d, seed) => ENG.simulate({ atk: clone(a), def: clone(d), seed });

if (args.includes('--ctl')) {   // đối chứng: không beast_rule
  const out = [];
  for (let s = 0; s < 6; s++) { const r = sim(team, boss, 700 + s); out.push(md5(r.replayJson || '') + ':' + (r.result ? 1 : 0)); }
  console.log(out.join('\n')); process.exit(0);
}

const ctx = ENG.load();
ctx.run(`(function(){ var ri = BattleUnit.prototype.roundIncrease; BattleUnit.prototype.roundIncrease = function(){ var r = ri.apply(this, arguments); if (this.hero.beastRule) BeastRules.note('boss_round', this, 1); else if (BeastRules.__c) BeastRules.note('foe_round', this, 1); return r; };
  BeastRules.__c = {}; BeastRules.trace = function(k,u,v){ BeastRules.__c[k] = (BeastRules.__c[k]||0)+1; }; })()`);
const KINDS = {
  16501: ['kokuo_cd', 'kokuo_dodge', 'kokuo_locked_dmg', 'kokuo_slow_ctx'],
  16601: ['acid_stack', 'acid_cd', 'acid_dmg', 'acid_clear'],
  16701: ['blind_apply', 'blind_miss_roll', 'chomei_dodge', 'blind_clear'],
  16801: ['gyuki_regen', 'gyuki_regen_cut', 'gyuki_dmg_up', 'gyuki_stagger', 'gyuki_charge', 'gyuki_charge_done', 'gyuki_charge_cut', 'gyuki_bomb'],
  16901: ['kurama_cd', 'kurama_pierce', 'kurama_bomb', 'kurama_bomb_guard'],
};
let bad = 0;
for (const id of [16501, 16601, 16701, 16801, 16901]) {
  const b = clone(boss); b[0].beast_rule = id; b[0].hp = b[0].maxhp = Math.floor(b[0].hp * HPX); b[0].atk = b[0].mp = Math.floor(b[0].atk * ATKX);
  ctx.run('BeastRules.__c = {}');
  let win = 0, rep = 0;
  for (let s = 0; s < N; s++) { const r = sim(team, b, 4100 + s); if (r.result) win++; if (s === 0) rep = md5(r.replayJson); }
  const c = JSON.parse(ctx.run('JSON.stringify(BeastRules.__c)'));
  const again = md5(sim(team, (() => { const x = clone(b); return x; })(), 4100).replayJson);   // phát lại: cùng seed ⇒ cùng kết quả
  const miss = KINDS[id].filter((k) => !c[k] && k !== 'kokuo_slow_ctx' && k !== 'gyuki_regen_cut').concat([]);
  void 0; const _x = KINDS[id].filter((k) => !c[k]);
  if (id !== 16801 || true) bad += miss.length;
  console.log(JSON.stringify({ beast: id, n: N, win, deterministic: again === rep, counts: c, zero: miss, dmg_mul: c.dmg_mul || 0 }));
}
// Nhánh cần hiệu ứng đội người chơi không có sẵn (giảm hồi máu, giảm tốc đánh): kiểm bằng đơn vị giả gọi đúng hàm thật.
const inj = JSON.parse(ctx.run(`(function(){
  var healed = [], mk = function(cut){ return { alreadyDead:false, hero:{beastRule:16801}, moveSpeed:300, roundCoolDown:1000, _h:50, getMaxHp:function(){return 1000;}, getHp:function(){return 900;},
    healHp:function(n){ healed.push(n); }, hasBuff:function(){ return cut ? {ske:{buffEffVal:-0.5}} : null; }, getRound:function(){return 1;} }; };
  BeastRules.onRound(mk(false)); BeastRules.onRound(mk(true));
  var u = { hero:{beastRule:16501} };
  BeastRules.current = { target:u, slowImmune:true }; var imm = BeastRules.immune(u); BeastRules.current = null;
  return JSON.stringify({ healed: healed, slowImmune: imm, slowImmuneOff: BeastRules.immune(u) });
})()`));
const injOk = inj.healed[0] === 40 && inj.healed[1] === 12 && inj.slowImmune === true && inj.slowImmuneOff === false;
console.log(JSON.stringify({ inject: inj, ok: injOk })); if (!injOk) bad++;
console.log(bad ? 'THIẾU ' + bad + ' cơ chế = 0 lần' : 'OK mọi cơ chế đều có kích hoạt/tác động');
