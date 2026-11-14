'use strict';
// J232: independent acceptance numbers for Kabuto/Kimimaro. No browser, DB or mock.
// Run: PGDATABASE=ninja_test node work/tools/tests/t232_kabuto_kimimaro.js
// Sources: Hero.initReplaceSkill (quality > row key), applyQualityGate;
// Skill.getSkillIntro; BattleAI.getTargets; BattleActionGenerater effects 1/2/18/20.
// Knockfly 39 has the engine's fixed PUSHSTIFFTIME; 30141's 6s is STUN, not flight.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const S = require(path.join(ROOT, 'server/state'));
const SNAP = require(path.join(ROOT, 'server/hero_snapshot'));
const ENG = require(path.join(ROOT, 'server/battle/engine_node'));
const ctx = ENG.load();
let pass = 0, fail = 0;
const J = JSON.stringify;
function check(ok, name, detail) {
  if (ok) pass++;
  else { fail++; console.log('FAIL ' + name + (detail ? ' — ' + detail : '')); }
}
function eq(actual, expected, name) {
  check(actual === expected, name, 'actual=' + J(actual) + ', expected=' + J(expected));
}
// These are the requested numbers, deliberately NOT imported from balance_patch.json.
const CASES = [
  { id: 30281, hero: 10280, slot: 1, q: 13,
    high: { var_1_effect: 42, var_2_effect: 9, var_2_base: -1665, var_2_inc: 0, time: 8000, time_inc: 0 },
    below: { var_2_base: -1500, time: 7000 }, tokens: ['var_2', 'time'] },
  { id: 30282, hero: 10280, slot: 2, q: 14,
    high: { var_1_effect: 18, var_1_base: 15261, var_1_inc: 1, var_1_up: 1.05,
      var_2_up: 0, var_2_type: 1, var_2_base: 1.05, var_2_inc: 0 },
    below: { var_1_up: 0.9, var_2_base: 0.9 }, tokens: ['var_2'] },
  { id: 30283, hero: 10280, slot: 3, q: 15,
    high: { var_1_effect: 2, var_1_type: 1, var_1_base: 1.6, var_1_inc: 0.01,
      var_2_effect: 20, var_2_type: 0, var_2_base: -20, var_2_inc: 0, var_2_rat: 1 },
    below: { var_1_base: 1.4, var_1_inc: 0, var_2_base: -10 }, tokens: ['var_1', 'var_2'] },
  { id: 30284, hero: 10280, slot: 4, q: 16,
    high: { var_1_effect: 31, var_1_base: 1, var_1_rat: 0.42, var_1_rat_inc: 0 },
    below: { var_1_rat: 0.36 }, tokens: ['var_1_rat'] },
  { id: 30285, hero: 10280, slot: 5, q: 17,
    high: { var_1_effect: 2, var_1_type: 1, var_1_base: 1.8, var_1_inc: 0.01,
      var_2_effect: 42, var_2_rat: 1, time: 3500, time_inc: 0,
      var_3_effect: 20, var_3_type: 0, var_3_base: -50, var_3_inc: 0, var_3_rat: 1 },
    below: { var_1_base: 1.6, var_1_inc: 0, var_3_base: -25 }, tokens: ['var_1', 'var_3', 'time'] },
  { id: 30141, hero: 10140, slot: 1, q: 13,
    high: { var_1_effect: 1, var_1_type: 1, var_1_base: 1.2, var_1_inc: 0.005,
      var_2_effect: 5, var_3_effect: 39, time: 6000, time_inc: 0 },
    below: { time: 4000 }, tokens: ['var_1', 'time'] },
  { id: 30142, hero: 10140, slot: 2, q: 14,
    high: { var_1_effect: 1, var_1_type: 1, var_1_base: 1.8, var_1_inc: 0.01,
      var_2_effect: 5, time: 5000, time_inc: 0 },
    below: { var_1_base: 1.6, var_1_inc: 0 }, tokens: ['var_1', 'time'] },
  { id: 30143, hero: 10140, slot: 3, q: 15,
    high: { var_1_effect: 1, var_1_type: 1, var_1_base: 1.6, var_1_inc: 0.01,
      var_2_effect: 5, var_2_rat: 1, time: 1000, time_inc: 0 },
    below: { var_1_base: 1.4, var_1_inc: 0, time: 500 }, tokens: ['var_1', 'time'] },
  { id: 30144, hero: 10140, slot: 4, q: 16, noGate: true,
    high: { var_1_effect: 8, var_1_type: 0, var_1_base: 1500, var_1_inc: 0,
      var_2_effect: 3, var_2_type: 0, var_2_base: 10000, var_2_inc: 0, arng: 13 },
    below: {}, tokens: ['var_1', 'var_2'] },
  { id: 30145, hero: 10140, slot: 5, q: 17,
    high: { var_1_effect: 1, var_1_type: 1, var_1_base: 1.8, var_1_inc: 0.01,
      var_2_effect: 5, time: 5000, time_inc: 0,
      var_3_effect: 8, var_3_type: 1, var_3_base: -0.2, var_3_inc: 0, var_3_rat: 1 },
    below: { var_1_base: 1.6, var_1_inc: 0, time: 3000 }, tokens: ['var_1', 'var_3', 'time'] }
];
const FIELDS = Array.from(new Set(CASES.flatMap(c => Object.keys(c.high)).concat(
  ['var_1_type', 'var_2_type', 'var_3_type', 'var_1_rat', 'var_2_rat', 'var_3_rat',
    'var_1_inc', 'var_2_inc', 'var_3_inc', 'var_1_rat_inc', 'var_2_rat_inc', 'var_3_rat_inc'])));
function rec(id, q) {
  return SNAP.snapshotTeam([S.refreshStats(S.newHero(id, 151, q))], [])[0];
}
function model(id, q, ally) {
  // Config stops at q17; q18 probes future gate behavior on the same valid hero.
  const bm = ENG.buildBm([rec(id, Math.min(q, 17))].concat(ally ? [rec(10010, 17)] : []), [rec(10020, 17)]);
  ctx.set('__bm', bm);
  if (q > 17) ctx.run(`(function(){ var h = __bm.attackGroup[0].hero;
    h.quality = Object.create(h.quality); h.quality.quality = ${q}; h.applyQualityGate(); })()`);
  return bm;
}
const readSkill = `function readSkill(s) {
  if (!s) return null;
  var r = { id: s.config.id, intro2: s.config.intro2, intro: s.getSkillIntro(), level: s.getLevel() };
  ${J(FIELDS)}.forEach(function(k) { r[k] = s.config.getValByKey(k); });
  return r;
}`;
function expected(c, q) { return Object.assign({}, c.high, q < c.q ? c.below : {}); }
function assertFields(r, e, label) {
  check(!!r, label + ' skill exists');
  if (r) for (const k of Object.keys(e)) eq(r[k], e[k], label + ' ' + k);
}
function forced(c, q, level) {
  model(c.hero, q);
  return ctx.run(`(function() {
    ${readSkill}
    var h = __bm.attackGroup[0].hero, sk = new Skill(Config.skill[${c.id}]);
    sk.setLevel(${level}); h._skills[${c.slot}] = sk;
    h.applyQualityGate();
    var once = readSkill(sk); h.applyQualityGate();
    return { once: once, twice: readSkill(sk), global: readSkill(new Skill(Config.skill[${c.id}])) };
  })()`);
}
function globals() {
  return ctx.run(`(function(){ ${readSkill} return ${J(CASES.map(c => c.id))}.map(function(id){
    return readSkill(new Skill(Config.skill[id])); }); })()`);
}
const globalBefore = J(globals());
check(fs.readFileSync(path.join(ROOT, 'client/src/mainCtrl/Config.js')).equals(
  fs.readFileSync(path.join(ROOT, 'server/battle/vendor/src/mainCtrl/Config.js'))),
'client Config.js entire file equals battle vendor');

for (const c of CASES) {
  const gate = ctx.run(`(typeof BALANCE_PATCH !== 'undefined' && BALANCE_PATCH.quality_gate || {})[${c.id}]`);
  if (c.noGate) check(!gate, c.id + ' has no requested gate or extra bonus at q16');
  else {
    eq(gate && gate.min_q, c.q, c.id + ' exact gate threshold');
    for (const k of Object.keys(c.below)) eq(gate && gate.below && gate.below[k], c.below[k], c.id + ' gate below ' + k);
  }
  // Forced stored +: below/equal/above and q18, at lv1 and lv11 (growth visible).
  for (const q of Array.from(new Set([c.q - 1, c.q, c.q + 1, 18]))) {
    for (const level of [1, 11]) {
      const r = forced(c, q, level), e = expected(c, q);
      assertFields(r.once, e, c.id + ' forced q' + q + ' lv' + level);
      eq(J(r.once), J(r.twice), c.id + ' repeated gate q' + q + ' lv' + level + ' is idempotent');
      assertFields(r.global, c.high, c.id + ' shared global remains upgraded');
      check(typeof r.once.intro === 'string' && !/\$\{|undefined|NaN/.test(r.once.intro),
        c.id + ' rendered intro has no unresolved tokens q' + q + ' lv' + level, r.once.intro);
      for (const token of c.tokens) {
        check(new RegExp('\\$\\{' + token + '\\}', 'i').test(r.once.intro2), c.id + ' intro2 dynamically uses ' + token);
        let text;
        if (token === 'time') text = (e.time / 1000).toFixed(2);
        else if (token === 'var_1_rat') text = String(Math.round(e.var_1_rat * 100)) + '%';
        else {
          const n = Number(token.slice(-1));
          const value = e[token + '_base'] + (e[token + '_inc'] || 0) * (level - 1);
          const percent = e[token + '_type'] !== undefined ? e[token + '_type'] === 1 : r.once[token + '_type'] === 1;
          text = percent ? String(Math.abs(Math.round(value * 100))) + '%' : String(Math.abs(Math.round(value * 100) / 100));
        }
        // Numeric boundaries prevent '20' from accidentally matching a stale '120'.
        check(new RegExp('(^|[^\\d.,])' + text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\d.,])').test(r.once.intro),
          c.id + ' rendered ' + token + '=' + text + ' q' + q + ' lv' + level, r.once.intro);
      }
    }
  }
  // Same Hero AND same Skill object survive below -> at threshold -> below again.
  model(c.hero, c.q - 1);
  const transitions = ctx.run(`(function(){ ${readSkill}
    var h = __bm.attackGroup[0].hero, sk = new Skill(Config.skill[${c.id}]);
    sk.setLevel(11); h._skills[${c.slot}] = sk;
    h.applyQualityGate(); var low = readSkill(sk);
    h.quality = { quality: ${c.q} }; h.applyQualityGate(); var high = readSkill(sk);
    h.quality = { quality: ${c.q - 1} }; h.applyQualityGate(); var lowAgain = readSkill(sk);
    return { low: low, high: high, lowAgain: lowAgain, same: h._skills[${c.slot}] === sk,
      restored: sk.config.gateBase ? sk.config.gateBase === Config.skill[${c.id}] : sk.config === Config.skill[${c.id}] };
  })()`);
  assertFields(transitions.low, expected(c, c.q - 1), c.id + ' same hero before upgrade');
  assertFields(transitions.high, c.high, c.id + ' same hero after upgrade');
  eq(J(transitions.low), J(transitions.lowAgain), c.id + ' downgrade restores baseline without cumulative edits');
  check(transitions.same && transitions.restored, c.id + ' retains same skill and original shared base');
}

// Natural skill replacement: all five slots, every q12..17, both heroes, independent IDs.
for (const hero of [10280, 10140]) for (let q = 12; q <= 17; q++) {
  model(hero, q);
  const skills = ctx.run(`(function(){ ${readSkill} return __bm.attackGroup[0].hero._skills.slice(1, 6).map(readSkill); })()`);
  eq(skills.length, 5, hero + ' q' + q + ' has five slots');
  for (let slot = 1; slot <= 5; slot++) {
    const c = CASES.find(c => c.hero === hero && c.slot === slot);
    const id = q >= 12 + slot ? c.id : c.id - 10000;
    eq(skills[slot - 1] && skills[slot - 1].id, id, hero + ' natural q' + q + ' slot' + slot);
    if (id === c.id) assertFields(skills[slot - 1], c.high, id + ' natural q' + q);
  }
}

// Runtime uses genuine BattleAction, targeting, generator and deterministic engine seed.
function runtime(c, q, level, body, ally) {
  model(c.hero, q, ally);
  return ctx.run(`(function(){
    var bm = __bm, mgr = BattleManager.shared(); mgr.init(); mgr.beginWithModle(bm, true, 232);
    var actor = bm.attackGroup[0], foe = bm.defenceGroup[0], sk = new Skill(Config.skill[${c.id}]);
    sk.setLevel(${level}); actor.hero._skills[${c.slot}] = sk; actor.hero.applyQualityGate();
    var gen = BattleActionGenerater.instance();
    function effect(index, target) {
      var act = new BattleAction(); act.actor = actor; act.target = target; act.skill = sk;
      return gen.countSkillEffectByAction(act, index, bm, 100);
    }
    ${body}
  })()`);
}
const byId = id => CASES.find(c => c.id === id);
for (const id of [30283, 30285]) for (const q of [byId(id).q - 1, byId(id).q, 18]) {
  const index = id === 30283 ? 2 : 3;
  const drain = q < byId(id).q ? (id === 30283 ? 10 : 25) : (id === 30283 ? 20 : 50);
  const r = runtime(byId(id), q, 11, `
    foe.setPower(100); actor.setPower(50); var before = foe.getPower(), own = actor.getPower();
    effect(${index}, foe); return { before: before, after: foe.getPower(), own: own, ownAfter: actor.getPower() };`);
  eq(r.before - r.after, drain, id + ' runtime drains exact chakra q' + q);
  eq(r.ownAfter, r.own, id + ' drain does not give caster chakra');
}
for (const c of CASES.filter(c => [1, 2].includes(c.high.var_1_effect))) {
  const r = runtime(c, c.q, 11, `
    actor.physicDmg = 10000; actor.magicDmg = 20000;
    actor.physicCirt = 0; actor.magicCirt = 0; foe.physicDef = 0; foe.magicDef = 0;
    effect(1, foe); return { physical: sk.effects[0].physicDmg, magical: sk.effects[0].magicDmg };`);
  check(c.hero === 10140 ? r.physical > 0 && r.magical === 0 : r.magical > 0 && r.physical === 0,
    c.id + ' runtime uses ' + (c.hero === 10140 ? 'physical' : 'magical') + ' damage channel', J(r));
}
for (const q of [13, 14, 18]) for (const level of [1, 11]) {
  const r = runtime(byId(30282), q, level, `
    actor._maxhp = 100000; actor.physicDmg = 11000; actor.magicDmg = 13000;
    actor.physicDef = 17000; actor.magicDef = 19000;
    var original = MonsterUnitGenerater.gen(15261, 1, ${level}, false);
    var keys = ['_maxhp','physicDmg','magicDmg','physicDef','magicDef'], before = {};
    keys.forEach(function(k){ before[k] = original[k]; }); effect(1, actor);
    var monster = sk.effects[0].newUnit;
    return { id: monster.hero.config.id, level: monster.hero.level, called: monster.calledUnit,
      rows: keys.map(function(k){return [k, monster[k] - before[k], actor[k]];}) };`);
  eq(r.id, 15261, 'summon Zetsu exact hero q' + q + ' lv' + level);
  check(r.called, 'summon marked as called unit');
  for (const row of r.rows) check(Math.abs(row[1] - row[2] * (q < 14 ? 0.9 : 1.05)) < 0.001,
    'summon adds base + caster inheritance ' + row[0] + ' q' + q + ' lv' + level, J(row));
}
for (const q of [15, 16, 17]) {
  const r = runtime(byId(30144), q, 11, `
    var friend = bm.attackGroup[1];
    var targets = mgr.ai.getTargets(bm, actor, sk), all = [targets.t].concat(targets.ta || []);
    var before = [actor.physicDef, actor.getMaxHp(), friend.physicDef, friend.getMaxHp(), foe.physicDef, foe.getMaxHp()];
    all.forEach(function(t){ effect(1, t); effect(2, t); });
    var after = [actor.physicDef, actor.getMaxHp(), friend.physicDef, friend.getMaxHp(), foe.physicDef, foe.getMaxHp()];
    return { self: targets.t === actor, extra: (targets.ta || []).length,
      delta: after.map(function(v,i){return v-before[i];}) };`, true);
  check(r.self && r.extra === 0, '30144 runtime targets only SELF q' + q, J(r));
  eq(J(r.delta), J([1500, 10000, 0, 0, 0, 0]), '30144 actual SELF def/HP bonus leaves ally and enemy unchanged q' + q);
}
for (const q of [15, 16, 18]) {
  const r = runtime(byId(30284), q, 11, `
    var targets = mgr.ai.getTargets(bm, actor, sk);
    actor.actions = []; actor.addPassiveActionByList([sk]);
    var passive = actor.hasDmgToHeal();
    return { self: targets.t === actor, status: passive && passive.buffStatus,
      value: passive && passive.buffEffVal, chance: passive && passive.buffEffVal2 };`);
  check(r.self && r.status === 31 && r.value === 1 && Math.abs(r.chance - (q < 16 ? 36 : 42)) < 0.001,
    '30284 runtime SELF full damage-to-heal with correct probability q' + q, J(r));
}
eq(J(globals()), globalBefore, 'all ten global skill configs remain unchanged after gates, upgrades and runtime');
// Negative control changes only this engine closure and restores it before exit.
const savedGate = ctx.run('BALANCE_PATCH.quality_gate');
try {
  ctx.run('BALANCE_PATCH.quality_gate = {}');
  const ungatedDamage = forced(byId(30283), 14, 1).once;
  const ungatedHeal = forced(byId(30284), 15, 1).once;
  check(ungatedDamage.var_1_base !== 1.4 && ungatedDamage.var_2_base !== -10,
    'negative control: gate-off 30283 q14 violates fixed below expectations', J(ungatedDamage));
  check(ungatedHeal.var_1_rat !== 0.36,
    'negative control: gate-off 30284 q15 violates fixed below expectation', J(ungatedHeal));
} finally { ctx.set('__a', savedGate); ctx.run('BALANCE_PATCH.quality_gate = __a'); }
console.log((fail ? 'FAIL' : 'PASS') + ' t232: ' + pass + ' PASS / ' + fail + ' FAIL');
process.exitCode = fail ? 1 : 0;
