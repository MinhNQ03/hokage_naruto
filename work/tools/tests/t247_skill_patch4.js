'use strict';
// J247: balance patch values, server application, client/vendor synchronization, and visible descriptions.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const root = path.join(__dirname, '../..');
const patchPath = path.join(root, 'server/balance_patch.json');
const patch = process.argv[2] === '--baseline'
  ? JSON.parse(execFileSync('git', ['show', process.argv[3] + ':work/server/balance_patch.json'], { encoding: 'utf8' }))
  : JSON.parse(fs.readFileSync(patchPath, 'utf8'));
const base = JSON.parse(fs.readFileSync(path.join(root, 'decoded/res_vn/res/ConfigData.json'), 'utf8'));
const applied = require(path.join(root, 'server/balance_patch')).apply(JSON.parse(JSON.stringify(base)), patch);
let pass = 0, fail = 0;
function check(ok, label) { console.log((ok ? 'PASS ' : 'FAIL ') + label); if (ok) pass++; else fail++; }
const expected = {
  30171: { var_1_type: 1, var_1_base: 1.8, var_2_effect: 65, time: 3000 },
  30172: { var_1_base: 95, var_2_base: 500 },
  30173: { var_1_base: 1.6, var_2_base: -0.15, lauch_num: 5 },
  30174: { var_1_base: 3.1, var_3_effect: 0, lauch_num: 2, var_2_effect: 5, time: 5000 },
  30175: { var_1_base: 1.8, var_2_base: 1.8, var_3_base: -0.6 },
  30341: { var_1_base: 1.6, var_3_effect: 39 },
  30342: { var_1_effect: 12, var_2_base: 500, time: 15000 },
  30343: { var_1_base: 1.5 }, 30344: { var_1_base: 1500, var_2_effect: 48 },
  30345: { var_1_base: 0.8, var_2_base: 0.8, var_3_effect: 21, time: 9000 },
  30481: { var_1_base: 1.8, var_2_effect: 5, time: 2000 },
  30482: { var_1_base: 1.4, var_3_base: -1500, time: 10000 },
  30483: { var_1_base: 1.6, time: 10000 },
  30484: { var_1_rat: 0.55, var_2_base: 3 }, 30485: { var_1_base: 3.05, var_1_inc: 0.05 },
  20072: { var_2_effect: 5, time: 3000 }, 30072: { var_2_effect: 5, time: 4000 },
};
for (const [id, fields] of Object.entries(expected)) {
  const row = (applied.skill || []).find((r) => Number(r.id) === Number(id)) || {};
  const want = patch.skill && patch.skill[id] || {};
  check(Object.keys(fields).every((k) => Number(row[k]) === Number(fields[k]) && Number(want[k]) === Number(fields[k])),
    `skill ${id} client/server patch fields`);
  check(typeof want.intro2 === 'string' && want.intro2.length > 0, `skill ${id} localized intro2`);
}
let sync = '', syncOk = true;
try { sync = execFileSync(process.execPath, [path.join(root, 'tools/balance/sync_patch.js'), '--check'], { encoding: 'utf8' }); }
catch (e) { sync = String(e.stdout || '') + String(e.stderr || ''); syncOk = false; }
check(syncOk && sync.split('\n').filter(Boolean).every((line) => line.startsWith('OK ')), 'client and battle vendor sync');
// ===== J257 engine thật (client vendor chạy headless); mỗi cơ chế có đối chứng âm =====
const S = require(path.join(root, 'server/state'));
const SNAP = require(path.join(root, 'server/hero_snapshot'));
const ENG = require(path.join(root, 'server/battle/engine_node'));
const ectx = ENG.load();
const J = JSON.stringify;
function rec(id, q) { return SNAP.snapshotTeam([S.refreshStats(S.newHero(id, 151, q || 17))], [])[0]; }
// atk/def: mảng hero id; body chạy trong engine với bm, actor (attackGroup[0]), foes (defenceGroup), eff(skillId, slot, index, target)
function engine(atk, def, body) {
  const bm = ENG.buildBm(atk.map((i) => rec(i)), def.map((i) => rec(i)));
  ectx.set('__bm', bm);
  return ectx.run(`(function(){
    var bm = __bm, mgr = BattleManager.shared(); mgr.init(); mgr.beginWithModle(bm, true, 247);
    var actor = bm.attackGroup[0], foes = bm.defenceGroup, gen = BattleActionGenerater.instance();
    function mk(id, slot) { var sk = new Skill(Config.skill[id]); sk.setLevel(11); actor.hero._skills[slot] = sk; return sk; }
    function eff(sk, index, t) { var a = new BattleAction(); a.actor = actor; a.target = t; a.skill = sk; return gen.countSkillEffectByAction(a, index, bm, 100); }
    ${body}
  })()`);
}
const near = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b));
// (a) Hanzo giảm thủ cộng dồn
{
  const r = engine([10480], [10020, 10010], `
    var out = {}, f = foes[0], g = foes[1], sk = mk(30481, 1), neg = mk(30482, 2);
    out.base = [f.hero.physicDef, f.hero.magicDef];
    eff(neg, 1, f); out.neg = [f.physicDef, f.j247DefStacks];
    eff(sk, 1, f); out.one = [f.physicDef, f.magicDef];
    eff(sk, 1, f); out.two = [f.physicDef, f.magicDef, f.j247DefStacks];
    out.other = g.physicDef === g.hero.physicDef;
    for (var i = 0; i < 20; i++) eff(mk(30483, 3), 1, f);
    out.cap = [f.physicDef, f.magicDef, f.j247DefStacks];
    return out;`);
  check(r.neg[0] === r.base[0] && r.neg[1] === 0, '(a) đối chứng âm: skill 30482 không giảm thủ cộng dồn');
  check(near(r.one[0], r.base[0] * 0.95) && near(r.one[1], r.base[1] * 0.95), '(a) 30481 lần 1: thủ vật lý+chakra -5%');
  check(near(r.two[0], r.base[0] * 0.90) && near(r.two[1], r.base[1] * 0.90) && r.two[2] === 2, '(a) 30481 lần 2: thủ -10% (cộng dồn, không phải 5%)');
  check(r.other === true, '(a) cộng dồn theo từng mục tiêu (mục tiêu khác không đổi)');
  check(r.cap[2] === 10 && near(r.cap[0], r.base[0] * 0.5) && near(r.cap[1], r.base[1] * 0.5), '(a) trần 10 tầng = -50% thủ gốc (không âm)');
}
// (b) Thuật Thuấn Thân+ 30484: địch tên Jiraiya/Orochimaru/Tsunade vào trận còn 75% máu
function start(atk, def, forceSkill) {
  const bm = ENG.buildBm(atk.map((i) => rec(i)), def.map((i) => rec(i)));
  ectx.set('__bm', bm);
  return ectx.run(`(function(){ var bm = __bm;
    ${forceSkill || ''}
    var m = BattleManager.shared(); m.init(); m.beginWithModle(bm, true, 247);
    return [bm.attackGroup, bm.defenceGroup].map(function(g){ return g.map(function(u){ return [u.hero.config.name, u.getHp() / u.getMaxHp()]; }); });
  })()`);
}
{
  const force = (side) => `var sk = new Skill(Config.skill[30484]); sk.setLevel(11); bm.${side}[0].hero._skills[4] = sk;`;
  const ratios = (g) => g.map((x) => x[0] + ':' + x[1].toFixed(4)).join(',');
  const r1a = start([10480, 10020], [10100, 10110, 10130, 10740, 10020], force('attackGroup'));
  const r1b = start([10480, 10020], [10790, 10800, 10020], force('attackGroup'));
  const r1 = [r1a[0], r1a[1].concat(r1b[1])];
  check(r1[1].filter((x) => x[0] !== 'Naruto').every((x) => near(x[1], 0.75)) && r1[1].filter((x) => x[0] !== 'Naruto').length === 6,
    '(b) có Hanzo: cả 6 bản Jiraiya/Orochimaru/Tsunade địch còn 75% máu ' + ratios(r1[1]));
  check(near(r1[1].find((x) => x[0] === 'Naruto')[1], 1) && r1[0].every((x) => near(x[1], 1)), '(b) tướng khác và đội mình giữ 100%');
  const r2 = start([10020], [10100, 10110, 10130]);
  check(r2[1].every((x) => near(x[1], 1)), '(b) đối chứng âm: không có Hanzo ⇒ không đổi');
  const r3 = start([10100, 10130], [10480, 10020], force('defenceGroup'));
  check(r3[0].every((x) => near(x[1], 0.75)) && near(r3[1][1][1], 1), '(b) Hanzo bên địch ⇒ áp lên đội mình (đối xứng)');
}
// (c) Konoha Senpuu: choáng đủ 5 địch (thường 3s / + 4s) và không thể bị ngắt chiêu. Chạy trận thật từng nhịp (onProcess).
function senpuu(skillId, defIds, interrupt) {
  const bm = ENG.buildBm([rec(10070)], defIds.map((i) => rec(i)));
  ectx.set('__bm', bm);
  return ectx.run(`(function(){
    var bm = __bm, m = BattleManager.shared(); m.init(); m.beginWithModle(bm, true, 247);
    var lee = bm.attackGroup[0], gen = BattleActionGenerater.instance();
    var sk = new Skill(Config.skill[${skillId}]); sk.setLevel(11); lee.hero._skills[4] = sk; m.ai.autoFight(true);
    var launched = false, i, hp0 = bm.defenceGroup.map(function(u){ return u.getHp(); });
    for (i = 0; i < 3000 && !launched; i++) {
      m.onProcess();
      bm.defenceGroup.forEach(function(u){ u.actions.forEach(function(a){ if (a.actor === lee && a.skill.config.id == ${skillId}) launched = true; }); });
    }
    var T = m.battleTime(), interrupted = false;
    if (${interrupt ? 'true' : 'false'}) {
      // địch tung choáng thật (Hanzo 30481, effect 2 = STUN) lên Lee đúng lúc Lee đang tung chiêu, rồi đẩy/gián đoạn trực tiếp
      var foe = bm.defenceGroup[0], hz = new Skill(Config.skill[30481]); hz.setLevel(11);
      var a = new BattleAction(); a.actor = foe; a.target = lee; a.skill = hz; gen.countSkillEffectByAction(a, 2, bm, T);
      gen.breakCast(bm, lee, T, null); interrupted = true;
    }
    // chỉ tính đòn thứ 2 (dam_times 2) còn CHƯA nổ lúc bị ngắt: đó mới là phần có thể bị huỷ
    var st = bm.defenceGroup.map(function(){ return null; }), pend = 0;
    bm.defenceGroup.forEach(function(u){ u.actions.forEach(function(x){ if (x.actor === lee && x.skill.config.id == ${skillId} && x.skill.effects[1].startCountPoint > T) pend++; }); });
    for (var k = 0; k < 120; k++) {
      m.onProcess();
      bm.defenceGroup.forEach(function(u, ix){ u.actions.forEach(function(x){ if (x.actor === lee && x.skill.config.id == ${skillId} && x.skill.effects[1].startCountPoint > T) {
        var e = x.skill.effects[1]; if (e.doEffStarted && e.buffStatus == 5 && st[ix] === null) st[ix] = e.removePoint - e.startCountPoint; } }); });
    }
    return { launched: launched, interrupted: interrupted, pend: pend, stun: st, lostHp: bm.defenceGroup.map(function(u, ix){ return u.getHp() < hp0[ix]; }) };
  })()`);
}
{
  const five = [10020, 10020, 10020, 10020, 10020];
  for (const [id, sec] of [[20072, 3000], [30072, 4000]]) {
    const r = senpuu(id, five, true);
    check(r.launched && r.interrupted && r.pend === 5 && r.stun.every((x) => x === sec) && r.lostHp.every(Boolean),
      `(c) ${id}: bị choáng+ngắt giữa chiêu vẫn hoàn thành, đủ 5 địch choáng đúng ${sec / 1000}s và trúng đòn ${J(r.stun)}`);
  }
  // đối chứng âm: cùng kịch bản nhưng skill KHÔNG thuộc danh sách (Rasengan Naruto 30026 đặt vào ô Lee) ⇒ bị ngắt, không có hiệu ứng
  const neg = ectx.run(`(function(){ return Config.skill[30026] ? 1 : 0; })()`);
  if (neg) {
    const bm = ENG.buildBm([rec(10070)], five.map((i) => rec(i)));
    ectx.set('__bm', bm);
    const r = ectx.run(`(function(){
      var bm = __bm, m = BattleManager.shared(); m.init(); m.beginWithModle(bm, true, 247);
      var lee = bm.attackGroup[0], gen = BattleActionGenerater.instance();
      var sk = new Skill(Config.skill[30072]); sk.setLevel(11);
      var cfgId = sk.config.id; var saved = Config.skill[30072];
      saved.id = 99072; var sk2 = new Skill(saved); sk2.setLevel(11);
      lee.hero._skills[4] = sk2; m.ai.autoFight(true);
      var launched = false, hp0 = bm.defenceGroup.map(function(u){ return u.getHp(); });
      for (var i = 0; i < 3000 && !launched; i++) { m.onProcess();
        bm.defenceGroup.forEach(function(u){ u.actions.forEach(function(a){ if (a.actor === lee && a.skill.config.id == 99072) launched = true; }); }); }
      var T = m.battleTime(), before = 0;
      bm.defenceGroup.forEach(function(u){ u.actions.forEach(function(a){ if (a.actor === lee && a.skill.config.id == 99072 && a.skill.effects[1].startCountPoint > T) before++; }); });
      gen.breakCast(bm, lee, T, null);
      var pending = 0; bm.defenceGroup.forEach(function(u){ u.actions.forEach(function(a){ if (a.actor === lee && a.skill.config.id == 99072 && a.skill.effects[1].startCountPoint > T) pending++; }); });
      saved.id = 30072;
      return { launched: launched, before: before, pending: pending };
    })()`);
    check(r.launched && r.before === 5 && r.pending === 0, '(c) đối chứng âm: cùng chiêu nhưng id ngoài danh sách bị ngắt ⇒ 5 đòn chờ bị huỷ hết ' + J(r));
  }
}
// (d) Bijudama+ 30175: kết liễu dưới 15% máu (thủ địch đặt rất cao để sát thương thường không thể tự giết)
{
  const r = engine([10170], [10020, 10020, 10020, 10020], `
    var out = {}, sk = mk(30175, 5), ctl = mk(30174, 4);
    foes.forEach(function(f){ f.physicDef = 1e7; f.magicDef = 1e7; });
    function at(f, ratio) { f.setHp(Math.floor(f.getMaxHp() * ratio)); }
    at(foes[0], 0.14); eff(sk, 1, foes[0]); out.low = foes[0].getHp();
    at(foes[1], 0.16); eff(sk, 1, foes[1]); out.mid = foes[1].getHp() > 0;
    at(foes[2], 0.14); eff(ctl, 1, foes[2]); out.ctl = foes[2].getHp() > 0;
    at(foes[3], 1); eff(sk, 1, foes[3]); out.full = foes[3].getHp() > 0;
    return out;`);
  check(r.low === 0, '(d) 30175: mục tiêu 14% máu bị kết liễu');
  check(r.mid && r.full, '(d) 30175: mục tiêu 16% và 100% máu không bị kết liễu (ngưỡng 15%)');
  check(r.ctl, '(d) đối chứng âm: skill 30174 cùng mục tiêu 14% máu không bị kết liễu');
}
// (e1) Kẻ Sưu Tập Nhẫn Đao+ 30344: có sẵn 1 tầng, mỗi lần hạ 1 địch +1500 công vật lý & +5% chí mạng, cộng dồn
function collector(passiveId) {
  const bm = ENG.buildBm([rec(10340), rec(10020)], [rec(10020), rec(10020), rec(10020)]);
  ectx.set('__bm', bm);
  return ectx.run(`(function(){
    var bm = __bm, su = bm.attackGroup[0];
    var ps = new Skill(Config.skill[${passiveId}]); ps.setLevel(11); su.hero._skills[4] = ps;
    var m = BattleManager.shared(); m.init(); m.beginWithModle(bm, true, 247);
    var gen = BattleActionGenerater.instance(), atk = new Skill(Config.skill[30343]); atk.setLevel(11);
    function kill(f) { f.setHp(1); var a = new BattleAction(); a.actor = su; a.target = f; a.skill = atk; gen.countSkillEffectByAction(a, 1, bm, 100); return f.getHp() <= 0; }
    var o = { crit0: su.hasPhysicCrit(), atk0: su.physicDmgAppendOnlyABattle }, ally = bm.attackGroup[1];
    o.k1 = kill(bm.defenceGroup[0]); o.crit1 = su.hasPhysicCrit(); o.atk1 = su.physicDmgAppendOnlyABattle;
    o.k2 = kill(bm.defenceGroup[1]); o.crit2 = su.hasPhysicCrit(); o.atk2 = su.physicDmgAppendOnlyABattle;
    o.allyCrit = ally.hasPhysicCrit();
    return o;
  })()`);
}
{
  const r = collector(30344);
  check(r.k1 && r.k2, '(e1) mô phỏng hạ địch thật (hp về 0 qua sát thương engine)');
  check(near(r.crit1 - r.crit0, 0.05) && near(r.crit2 - r.crit1, 0.05), '(e1) mỗi lần hạ địch +5% chí mạng, cộng dồn ' + J([r.crit0, r.crit1, r.crit2]));
  check(near(r.atk1 - r.atk0, 1500) && near(r.atk2 - r.atk1, 1500), '(e1) mỗi lần hạ địch +1500 công vật lý, cộng dồn ' + J([r.atk0, r.atk1, r.atk2]));
  check(r.crit0 > 0 && r.atk0 === 0, '(e1) ban đầu có sẵn 1 tầng chí mạng từ nội tại ' + r.crit0);
  const n = collector(20344);
  check(near(n.crit2, n.crit0), '(e1) đối chứng âm: bản thường 20344 (không phải 30344) hạ địch không cộng chí mạng');
}
// (e2) Di Chuyển Chakra+ 30172: mỗi lần dùng +95 chakra & +500 công chakra, cộng dồn đến hết trận. Trận thật chạy từng nhịp.
function chakraMove(swapId) {
  const bm = ENG.buildBm([rec(10170)], [rec(10020), rec(10020)]);
  ectx.set('__bm', bm);
  return ectx.run(`(function(){
    var bm = __bm, m = BattleManager.shared(); m.init(); m.beginWithModle(bm, true, 247);
    var bee = bm.attackGroup[0], base = bee.magicDmg, cfg = Config.skill[30172], id = ${swapId || 30172};
    cfg.id = id; var sk = new Skill(cfg); sk.setLevel(11); bee.hero._skills[2] = sk; m.ai.autoFight(true);
    var casts = 0, seen = [], afterTwo = null, ticksAfter = 0, dmgs = [];
    for (var i = 0; i < 6000 && ticksAfter < 300; i++) {
      m.onProcess();
      bee.actions.forEach(function(a){ if (a.skill.config.id == id && seen.indexOf(a) < 0) { seen.push(a); casts++; } });
      if (casts >= 2) { ticksAfter++; if (ticksAfter == 300) afterTwo = bee.magicDmg - base; }
      if (m.battleModle.result !== undefined && m.battleModle.result !== null && casts < 2 && bee.getHp() <= 0) break;
    }
    cfg.id = 30172;
    return { casts: casts, afterTwo: afterTwo, ended: bee.getHp() <= 0 };
  })()`);
}
{
  const r = chakraMove(0);
  check(r.casts >= 2 && r.afterTwo === 1000, '(e2) dùng 2 lần ⇒ +1000 công chakra, vẫn còn sau ~5s (cộng dồn đến hết trận) ' + J(r));
  const n = chakraMove(99172);
  check(n.casts >= 2 && n.afterTwo === 0, '(e2) đối chứng âm: không có cơ chế (id ngoài danh sách) ⇒ buff hết hạn, công chakra về gốc ' + J(n));
  const pw = engine([10170], [10020], `var sk = mk(30172, 2), p0 = actor.getPower(); eff(sk, 1, actor); var p1 = actor.getPower(); return [p1 - p0];`);
  check(pw[0] === 95, '(e2) mỗi lần dùng +95 chakra ' + J(pw));
}
// (e3) Suika+ 30342 chỉ buff chính Suigetsu; đối chứng âm: Suiton 30345 (arng 10) buff cả đội. Tung chiêu thật qua generate().
{
  const r = engine([10340, 10020, 10020], [10020], `
    var res = {};
    [[30342, 2], [30345, 5]].forEach(function(p){
      var sk = mk(p[0], p[1]), t = BattleAI.shared().getTargets(bm, actor, sk);
      var idea = { skill: sk, target: t.t, appendTargets: t.ta };
      gen.generate(actor, idea, bm.attackGroup, bm.defenceGroup, 100);
      res[p[0]] = bm.attackGroup.map(function(u){ return u.actions.filter(function(a){ return a.skill.config.id == p[0]; }).length; });
    });
    return res;`);
  check(r[30342][0] > 0 && r[30342][1] === 0 && r[30342][2] === 0, '(e3) Suika+ chỉ Suigetsu nhận buff, 2 đồng đội không ' + J(r[30342]));
  check(r[30345][0] > 0 && r[30345][1] > 0 && r[30345][2] > 0, '(e3) đối chứng âm: Suiton 30345 buff cả đội ' + J(r[30345]));
}
console.log(`RESULT ${pass} pass, ${fail} fail`);
process.exitCode = fail ? 1 : 0;
