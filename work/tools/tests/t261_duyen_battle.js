'use strict';
// J261: DUYÊN RA TRẬN — engine THẬT (client = vendor), có đối chứng âm.
// Chạy: MOCK_PORT=53761 PGDATABASE=ninja_test node work/tools/tests/t261_duyen_battle.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '../..');
const S = require(path.join(ROOT, 'server/state'));
const SNAP = require(path.join(ROOT, 'server/hero_snapshot'));
const ENG = require(path.join(ROOT, 'server/battle/engine_node'));
const ectx = ENG.load();
let pass = 0, fail = 0;
function check(ok, label) { console.log((ok ? 'PASS ' : 'FAIL ') + label); if (ok) pass++; else fail++; }
const near = (a, b, t) => Math.abs(a - b) <= (t || 1e-6) * Math.max(1, Math.abs(b));
const J = JSON.stringify;
function rec(id, q) { return SNAP.snapshotTeam([S.refreshStats(S.newHero(id, 151, q || 17))], [])[0]; }
const DUMMY = [10020, 10020, 10020, 10020, 10020];
// atk: [[heroId, phẩm], ...]; body chạy trong engine: bm, m (BattleManager), D = DuyenBattle, helper tank()
function run(atk, body, def, off) {
  const bm = ENG.buildBm(atk.map((a) => rec(a[0], a[1])), (def || DUMMY).map((i) => rec(i, 17)));
  ectx.set('__bm', bm);
  return ectx.run(`(function(){
    var __sv = ${off ? 'BALANCE_PATCH.battle_bonds' : 'null'}; ${off ? 'BALANCE_PATCH.battle_bonds = null;' : ''}
    try { return (function(){
    var bm = __bm, m = BattleManager.shared(); m.init(); m.beginWithModle(bm, true, 261);
    // địch bất tử + không gây sát thương: kiểm cơ chế duyên, không bị ngoại cảnh làm nhiễu
    bm.defenceGroup.forEach(function(u){ u.setMaxHp(1e12); u.setHp(1e12); u.physicDmg = 0; u.magicDmg = 0; });
    var D = DuyenBattle, gen = BattleActionGenerater.instance();
    function frames(n){ for (var i = 0; i < n; i++) m.onProcess(); }
    function byId(id){ return bm.attackGroup.filter(function(u){ return u.hero.config.id == id && !u.calledUnit; })[0]; }
    ${body}
    })(); } finally { if (__sv) BALANCE_PATCH.battle_bonds = __sv; }
  })()`);
}
const OG = [[10590, 17], [10280, 17], [10110, 17]];

// ===== (1) đủ nhóm cùng ra trận ⇒ kích hoạt; thiếu 1 ⇒ KHÔNG =====
{
  const full = run(OG, 'return { on: !!m._duyen, n: m._duyen && m._duyen.list.length };');
  check(full.on && full.n === 1, '(1) đủ Tayuya+Kabuto+Orochimaru ⇒ duyên 1029 kích hoạt');
  const miss = run([[10280, 17], [10110, 17], [10020, 17]], 'return { on: !!m._duyen };');
  check(!miss.on, '(1) đối chứng âm: thiếu Tayuya (thay Naruto) ⇒ KHÔNG kích hoạt');
  const split = run([[10280, 17], [10110, 17]], `return { on: !!m._duyen };`, [10590, 10020, 10020, 10020, 10020]);
  check(!split.on, '(1) đối chứng âm: Tayuya ở phía địch (không cùng đội) ⇒ KHÔNG kích hoạt cho phía nào');
  const foe = run([[10020, 17]], `var z = bm.defenceGroup.filter(function(u){ return u.duyenBond == 1029; }); frames(400); z = bm.defenceGroup.filter(function(u){ return u.duyenBond == 1029; }); return { on: !!m._duyen, z: z.length };`, [10590, 10280, 10110]);
  check(foe.on && foe.z === 1, '(1) đối xứng: phía địch đủ nhóm cũng kích hoạt ' + J(foe));
}

// ===== (2) Zetsu mỗi 5 giây, trần, chỉ số = hệ số × chỉ số Kabuto, hệ số đổi theo phẩm, không tính thắng/thua =====
{
  const r = run(OG, `
    var times = [], seen = 0, kab = byId(10280);
    for (var i = 0; i < 2400; i++) {   // 38.4 s
      m.onProcess();
      var z = bm.attackGroup.filter(function(u){ return u.duyenBond == 1029; });
      if (z.length > seen) { seen = z.length; times.push(z[z.length - 1].stiffpoint - 1000); }
    }
    var zs = bm.attackGroup.filter(function(u){ return u.duyenBond == 1029; });
    return { times: times, alive: zs.filter(function(u){ return u.getHp() > 0; }).length, noP: zs.every(function(u){ return u.noPowerGain; }),
             inBackup: zs.some(function(u){ return bm.attackGroupBackup.indexOf(u) >= 0; }), called: zs.every(function(u){ return u.calledUnit; }) };`);
  check(J(r.times) === J([5008, 10000, 15008]), '(2) Zetsu sinh ở giây 5/10/15 (khung 16 ms) ' + J(r.times));
  check(r.alive === 3 && r.times.length === 3, '(2) trần 3 Zetsu sống: 38 giây vẫn đúng 3 con');
  check(r.noP && r.called && !r.inBackup, '(2) Zetsu: noPowerGain, calledUnit, KHÔNG nằm trong đội gốc (không tính thắng/thua)');
  // chỉ số = hệ số × chỉ số Kabuto (gọi spawn ngay đầu trận: Kabuto chưa dính buff nào)
  const stat = (q) => run(OG.map((a) => [a[0], q]), `
    var k = byId(10280), e = BALANCE_PATCH.battle_bonds.bonds[1029].effects[0], pct = D.tierValue(e, m._duyen.list[0].minq);
    var z = D.fire(bm, m._duyen, m._duyen.list[0], e, 0) || bm.attackGroup.filter(function(u){ return u.duyenBond == 1029; })[0];
    return { pct: pct, hp: z._maxhp / k._maxhp, atk: z.physicDmg / k.physicDmg, mp: z.magicDmg / k.magicDmg, def: z.physicDef / k.physicDef, mdef: z.magicDef / k.magicDef, avgq: m._duyen.list[0].minq };`);
  const lo = stat(4), hi = stat(17);
  check(near(lo.pct, 0.25) && [lo.hp, lo.atk, lo.mp, lo.def, lo.mdef].every((x) => near(x, 0.25)), '(2) 3 Jounin (phẩm 4): Zetsu = 25% chỉ số Kabuto ' + J(lo));
  check(near(hi.pct, 0.5) && [hi.hp, hi.atk, hi.mp, hi.def, hi.mdef].every((x) => near(x, 0.5)), '(2) cả 3 phẩm 17: Zetsu = 50% chỉ số Kabuto ' + J(hi));
  const mid = run([[10590, 4], [10280, 4], [10110, 17]], 'return { minq: m._duyen.list[0].minq, pct: D.tierValue(BALANCE_PATCH.battle_bonds.bonds[1029].effects[0], m._duyen.list[0].minq) };');
  check(mid.minq === 4 && near(mid.pct, 0.25), '(2) J401 bậc trộn (4,4,17 ⇒ phẩm thấp nhất 4): hệ số 25% như cả nhóm phẩm 4 ' + J(mid));
  const keep = run(OG.map((a) => [a[0], 17]), `
    var ids = []; bm.attackGroupBackup.forEach(function(u){ u.setHp(0); });
    frames(400); var z = bm.attackGroup.filter(function(u){ return u.duyenBond == 1029; });
    // đội gốc chết hết, Zetsu (nếu có) còn sống ⇒ vẫn THUA
    m.battleModle.result = true; var ended = m.checkBattleEnd();
    return { ended: ended, result: m.battleModle.result, zs: z.length };`);
  check(keep.ended === true && keep.result === false, '(2) đội gốc chết hết ⇒ thua dù Zetsu sống (Zetsu không tính) ' + J(keep));
  // chủ chết ⇒ không gọi thêm
  const dead = run(OG, `frames(400); var n0 = bm.attackGroup.filter(function(u){ return u.duyenBond == 1029; }).length; byId(10280).setHp(0);
    frames(1200); return { n0: n0, n1: bm.attackGroup.filter(function(u){ return u.duyenBond == 1029; }).length };`);
  check(dead.n0 === 1 && dead.n1 === 1, '(2) Kabuto chết ⇒ ngừng gọi Zetsu ' + J(dead));
}

// ===== (3) đòn Zetsu không tăng nộ địch; đối chứng: đòn thường +4 =====
{
  const r = run(OG, `
    var k = byId(10280), e = BALANCE_PATCH.battle_bonds.bonds[1029].effects[0];
    D.fire(bm, m._duyen, m._duyen.list[0], e, 0);
    var z = bm.attackGroup.filter(function(u){ return u.duyenBond == 1029; })[0], foe = bm.defenceGroup[0];
    function hit(src){ foe.setPower(0); var a = new BattleAction(); a.actor = src; a.target = foe;
      var sk = new Skill(Config.skill[Config.hero[src.hero.config.id].id]); sk.setLevel(1); a.skill = sk;
      gen.countSkillEffectByAction(a, 1, bm, 100); return foe.getPower(); }
    var pz = hit(z); z.noPowerGain = false; var pz2 = hit(z); var pk = hit(k);
    return { pz: pz, pz2: pz2, pk: pk };`);
  check(r.pz === 0, '(3) đòn Zetsu (noPowerGain) KHÔNG tăng nộ địch: ' + r.pz);
  check(r.pz2 === 4 && r.pk === 4, '(3) đối chứng: cùng đòn khi tắt cờ / đòn thường của Kabuto = +4 nộ (' + r.pz2 + ',' + r.pk + ')');
}

// ===== (4) từng duyên thêm =====
const TIER2 = (id, q) => { const e = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/balance_patch.json'), 'utf8')).battle_bonds.bonds[id].effects[1]; return e.tier.filter((t) => t[0] <= q).pop()[1]; };
const TIER = (id, q) => { const e = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/balance_patch.json'), 'utf8')).battle_bonds.bonds[id].effects.find((x) => x.tier); return e.tier.filter((t) => t[0] <= q).pop()[1]; };
// kiểu "khi X chết": mem = nhóm đủ; ctl = nhóm thiếu 1 (thay bằng Naruto); dieId; target; stats
function deathCase(name, fid, mem, dieId, target, power, tol) {
  const q = 17, v = TIER(fid, q), T = tol || 2e-3;   // tol rộng cho Sasuke: passive riêng của Sasuke phản ứng khi Itachi chết (nhân/cộng thêm)
  // So với CHÍNH đội đó khi tắt duyên (off): các passive riêng của tướng (vd Sasuke khi Itachi chết) không làm nhiễu
  const body = (die) => `
    var t = byId(${target}), b0 = [t.physicDmg, t.magicDmg], p0 = t.getPower();
    byId(${die}).setHp(0); frames(3);
    var b1 = [t.physicDmg, t.magicDmg], p1 = t.getPower(); frames(300);
    return { a: b1[0] / b0[0], mp: b1[1] / b0[1], dp: p1 - p0, a2: t.physicDmg / b0[0], on: !!m._duyen };`;
  const on = run(mem.map((i) => [i, q]), body(dieId)), off = run(mem.map((i) => [i, q]), body(dieId), null, true);
  check(on.on && !off.on, `(4) ${name}: bật/tắt đúng`);
  check(near(on.a / off.a, 1 + v, T) && near(on.mp / off.mp, 1 + v, T) && on.dp - off.dp === power, `(4) ${name}: ${dieId} ngã xuống ⇒ ${target} +${v * 100}% công/C.công, +${power} nộ (tỉ số vs tắt duyên ${(on.a / off.a).toFixed(4)}/${(on.mp / off.mp).toFixed(4)}, +${on.dp - off.dp} nộ)`);
  check(near(on.a2 / off.a2, 1 + v, 2e-2), `(4) ${name}: chỉ kích hoạt 1 lần (không cộng chồng)`);
  const swap = mem.find((i) => i !== dieId && i !== target) || dieId, kill = swap === dieId ? 10020 : dieId;
  const cb = `var t = byId(${target}), b0 = t.physicDmg; byId(${kill}).setHp(0); frames(3); return { on: !!m._duyen, a: t.physicDmg / b0 };`;
  const team = mem.map((i) => [i === swap ? 10020 : i, q]);
  const ctl = run(team, cb), ctlOff = run(team, cb, null, true);
  check(!ctl.on && near(ctl.a, ctlOff.a, 1e-9), `(4) ${name}: đối chứng âm — thiếu thành viên ⇒ không buff`);
  if (mem.length > 2) {
    const wb = `var t = byId(${target}), b0 = t.physicDmg; var other = byId(${swap}); other.setHp(0); frames(3); return { a: t.physicDmg / b0 };`;
    const w = run(mem.map((i) => [i, q]), wb), wo = run(mem.map((i) => [i, q]), wb, null, true);
    check(near(w.a, wo.a, 1e-9), `(4) ${name}: đối chứng âm — người khác trong nhóm ngã xuống ⇒ không buff`);
  }
  const lb = `var t = byId(${target}), b0 = t.physicDmg; byId(${dieId}).setHp(0); frames(3); return { a: t.physicDmg / b0 };`;
  const lo = run(mem.map((i) => [i, 1]), lb), loOff = run(mem.map((i) => [i, 1]), lb, null, true);
  check(near(lo.a / loOff.a, 1 + TIER(fid, 1), T) && TIER(fid, 1) < v, `(4) ${name}: phẩm thấp (+${TIER(fid, 1) * 100}%) < phẩm cao (+${v * 100}%)`);
}
// J390: Người Kế Nhiệm 1013 đổi sang cộng dồn Thủ (t390), không còn kiểu chết
deathCase('Gia tộc Uchiha 1024', 1024, [10370, 10120, 10030], 10120, 10030, 50, 5e-2);
deathCase('Ông Cháu 1018', 1018, [10410, 10420], 10410, 10420, 50);
// Người Nhà 1021: đầu trận Naruto +máu; Kushina/Hokage IV chết ⇒ Naruto +30 nộ
{
  const mem = [10490, 10010, 10020], v = TIER(1021, 17);
  const r = run(mem.map((i) => [i, 17]), `
    var n = byId(10020), h = n.hero.maxhp, base = n.getMaxHp();
    var res = { hpRatio: n.getHp() / n.getMaxHp(), maxFromHero: n.getMaxHp() / h };
    var inst = m._duyen.list.filter(function(i){ return i.fid == 1021; })[0];   // đội này còn kích hoạt Cha Con 1012
    n.setPower(0); D.tick(m, 0); inst.next[1] = 0; D.tick(m, 0); res.d1 = n.getPower();
    byId(10490).setHp(0); n.setPower(0); inst.next[1] = 0; D.tick(m, 0); res.d2 = n.getPower(); return res;`);
  check(near(r.maxFromHero, 1 + v, 1e-3) && near(r.hpRatio, 1), `(4) Người Nhà: đầu trận Naruto +${v * 100}% máu tối đa (đầy máu) ${J(r)}`);
  check(r.d1 === TIER2(1021, 17) && r.d2 === 0, '(4) Người Nhà (J390): Kushina sống ⇒ Naruto +' + TIER2(1021, 17) + ' nộ mỗi nhịp; Kushina ngã ⇒ hết ' + J(r));
  const ctl = run([[10490, 17], [10010, 17], [10030, 17]], `var n = byId(10030); return { r: n.getMaxHp() / n.hero.maxhp, on: !!m._duyen };`);
  check(!ctl.on && near(ctl.r, 1), '(4) Người Nhà: đối chứng âm — thiếu Naruto ⇒ không buff máu');
  const lo = run(mem.map((i) => [i, 1]), 'var n = byId(10020); return n.getMaxHp() / n.hero.maxhp;');
  check(near(lo, 1 + TIER(1021, 1), 1e-3), '(4) Người Nhà: phẩm thấp +10% máu');
}
// SanHoku 1005: mỗi 6 giây, Kakuzu còn sống ⇒ Hidan hồi 6% (phẩm 17)
{
  const v = TIER(1005, 17);
  const sb = `var h = byId(10320); h.setHp(h.getMaxHp() * 0.5); var h0 = h.getHp(), mx = h.getMaxHp(), ev = [];
    for (var i = 0; i < 1100; i++) { var before = h.getHp(); m.onProcess(); if (h.getHp() - before > mx * 0.05) ev.push(m.battleTime()); }
    return { ev: ev, gain: (h.getHp() - h0) / mx };`;
  const r = run([[10320, 17], [10330, 17]], sb), r0 = run([[10320, 17], [10330, 17]], sb, null, true);
  check(r.ev.length - r0.ev.length === 2 && r.ev.some((x) => Math.abs(x - 6000) <= 32) && r.ev.some((x) => Math.abs(x - 12000) <= 32), `(4) SanHoku: Hidan hồi ${v * 100}% máu tối đa mỗi 6 giây (mốc 6s, 12s) ${J(r.ev)} vs tắt ${J(r0.ev)}`);
  check(near(r.gain - r0.gain, 2 * v, 0.02), `(4) SanHoku: tổng hồi thêm = 2 x ${v * 100}% (${(r.gain - r0.gain).toFixed(3)})`);
  const cb = `var h = byId(10320), mx = h.getMaxHp(), ev = 0; h.setHp(mx * 0.5); byId(10330).setHp(0); for (var i = 0; i < 1100; i++) { var b = h.getHp(); m.onProcess(); if (h.getHp() - b > mx * 0.05) ev++; } return { d: ev };`;   // J390: Hidan có hút máu ⇒ đếm lần hồi lớn (Kakuzu) thay vì tổng máu
  const ctl = run([[10320, 17], [10330, 17]], cb), ctl0 = run([[10320, 17], [10330, 17]], cb, null, true);
  check(near(ctl.d, ctl0.d, 1e-9), '(4) SanHoku: đối chứng âm — Kakuzu chết ⇒ Hidan không được hồi thêm');
  const miss = run([[10320, 17], [10020, 17]], `return { on: !!m._duyen };`);
  check(!miss.on, '(4) SanHoku: đối chứng âm — thiếu Kakuzu ⇒ không kích hoạt');
}
// Jinchuuriki 1036: mỗi 5 giây +2 nộ x số ninja nhóm còn sống
{
  const mem = [[10680, 17], [10170, 17], [10020, 17]];
  const r = run(mem, `
    var all = [byId(10680), byId(10170), byId(10020)], inst = m._duyen.list[0], e = inst.effects[0];
    all.forEach(function(u){ u.setPower(0); }); D.fire(bm, m._duyen, inst, e, 0); var three = all.map(function(u){ return u.getPower(); });
    all.forEach(function(u){ u.setPower(0); }); all[1].setHp(0); D.fire(bm, m._duyen, inst, e, 0); var two = all.map(function(u){ return u.getPower(); });
    var nxt0 = inst.next[0]; frames(330); return { three: three, two: two, nxt0: nxt0, nxt1: inst.next[0] };`);
  check(r.three.every((x) => x === 6), '(4) Jinchuuriki: 3 người sống ⇒ mỗi người +6 nộ (2 x 3) ' + J(r.three));
  check(r.two[0] === 4 && r.two[2] === 4 && r.two[1] === 0, '(4) Jinchuuriki: 1 người chết ⇒ 2 người còn lại +4, người chết không nhận ' + J(r.two));
  check(r.nxt0 === 5000 && r.nxt1 === 10000, '(4) Jinchuuriki: nhịp 5 giây (mốc kế 5000 → 10000)');
  const miss = run([[10680, 17], [10170, 17], [10030, 17]], 'return { on: !!m._duyen };');
  check(!miss.on, '(4) Jinchuuriki: đối chứng âm — thiếu Naruto ⇒ không kích hoạt');
}
// trần tổng + hai duyên cùng lúc cùng tướng không vỡ + hoãn khi ulti
{
  const r = run([[10590, 17], [10280, 17], [10110, 17], [10140, 17]], `
    var o = byId(10110), b = o.physicDmg, n = m._duyen.list.length;
    var inst = m._duyen.list.filter(function(i){ return i.fid == 1013; })[0], e = { kind: 'buff', who: [10110], stats: ['atk'], v: 0.1 };   // J390: 1013 là ramp ⇒ thử trần bằng buff tổng hợp
    for (var i = 0; i < 20; i++) D.fire(bm, m._duyen, inst, e, 0);
    var capr = o.physicDmg / b; var z = 0; for (i = 0; i < 400; i++) { m.onProcess(); } z = bm.attackGroup.filter(function(u){ return u.duyenBond == 1029; }).length;
    return { n: n, cap: capr, z: z, capTotal: m._duyen.capTotal };`);
  check(r.n === 2 && r.z === 1, '(4) hai duyên cùng lúc (Orochimaru ở 1029 và 1013): cả hai chạy ' + J(r));
  check(near(r.cap, 1 + r.capTotal, 1e-3), '(4) trần tổng: gọi buff 20 lần vẫn tối đa +' + r.capTotal * 100 + '% chỉ số gốc');
  const u = run(OG, `m.castingBigSkill.push({}); m.castingBigSkillRemoveOnPoint.push(99999999); m.castingBigSkillIds.push(0);
    var n0 = 0; frames(400); n0 = bm.attackGroup.filter(function(u){ return u.duyenBond == 1029; }).length;
    m.castingBigSkill.length = 0; m.castingBigSkillRemoveOnPoint.length = 0; m.castingBigSkillIds.length = 0; frames(2); return { n0: n0, n1: bm.attackGroup.filter(function(u){ return u.duyenBond == 1029; }).length };`);
  check(u.n0 === 0 && u.n1 === 1, '(4) đang ulti ⇒ hoãn timer; hết ulti ⇒ gọi bù ngay ' + J(u));
}

// ===== (5) chữ xanh sinh đúng số =====
{
  const t = ectx.run('DuyenBattle.text(1029, 4)'), t17 = ectx.run('DuyenBattle.text(1029, 17)'), t0 = ectx.run('DuyenBattle.text(1029, 0)');
  check(/^Ra trận: Kabuto gọi Zetsu mỗi 5 giây \(25% chỉ số Kabuto, tối đa 3 con\)/.test(t) && /tối đa 50%/.test(t) && /không tăng nộ địch/.test(t), '(5) chữ 1029 phẩm 4: ' + t);
  check(/\(50% chỉ số Kabuto/.test(t17) && /đã tối đa/.test(t17) && /\(20% chỉ số Kabuto/.test(t0), '(5) chữ đổi theo bậc: phẩm 17 = 50%, chưa đủ người = mốc đầu 20%');
  ectx.run('BALANCE_PATCH.battle_bonds.bonds[1029].effects[0].tier[1][1] = 0.31; BALANCE_PATCH.battle_bonds.bonds[1029].effects[0].every_ms = 7000; BALANCE_PATCH.battle_bonds.bonds[1029].effects[0].cap = 2;');
  const t2 = ectx.run('DuyenBattle.text(1029, 4)');
  ectx.run('BALANCE_PATCH.battle_bonds.bonds[1029].effects[0].tier[1][1] = 0.25; BALANCE_PATCH.battle_bonds.bonds[1029].effects[0].every_ms = 5000; BALANCE_PATCH.battle_bonds.bonds[1029].effects[0].cap = 3;');
  check(/mỗi 7 giây \(31% chỉ số Kabuto, tối đa 2 con\)/.test(t2), '(5) đổi số trong dữ liệu ⇒ chữ đổi theo (không viết cứng): ' + t2.slice(0, 80));
  const all = [1029, 1013, 1024, 1021, 1005, 1036, 1018].map((id) => ectx.run(`DuyenBattle.text(${id}, 17)`));
  check(all.every((x) => x.startsWith('Ra trận: ') && x.endsWith('.')) && /cả nhóm \+4% Thủ\+C\.Thủ \(cộng dồn tối đa 8 lần\)/.test(all[1]) && /Naruto \+25% Máu/.test(all[3]) && /Hidan hồi 6% máu tối đa/.test(all[4]), '(5) chữ 6 duyên còn lại đúng số: ' + all.slice(1).map((x) => x.slice(9, 60)).join(' | '));
  check(ectx.run('DuyenBattle.text(2001, 4)') === '', '(5) duyên không có hiệu ứng ra trận ⇒ chữ rỗng (giữ nguyên popup)');
  const pop = fs.readFileSync(path.join(ROOT, 'client/src/modules/friendship/FriendshipLookPopup.js'), 'utf8');
  check(/DuyenBattle\.text\(/.test(pop) && /cc\.color\(\s*120\s*,\s*230\s*,\s*90\s*\)/.test(pop) && /Sưu tập: /.test(pop), '(5) popup duyên gọi DuyenBattle.text, vẽ màu xanh lá, có "Sưu tập: "');
}

// ===== (6) client = vendor, cùng seed ra cùng kết quả =====
{
  const md5 = (f) => crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex');
  const same = ['BattleManager', 'BattleActionGenerater', 'BattleUnit'].every((f) => md5(path.join(ROOT, 'client/src/modules/battle', f + '.js')) === md5(path.join(ROOT, 'server/battle/vendor/src/modules/battle', f + '.js')));
  check(same, '(6) 3 file engine client == vendor (md5)');
  const team = [10590, 10280, 10110, 10140, 10020].map((i) => rec(i, 17)), foe = [10120, 10030, 10370, 10320, 10330].map((i) => rec(i, 17));
  const a = ENG.simulate({ atk: team, def: foe, seed: 261 }), b = ENG.simulate({ atk: team, def: foe, seed: 261 });
  check(a.replayJson && a.replayJson === b.replayJson, '(6) cùng seed 261 chạy 2 lần ⇒ biên bản trận y hệt (' + (a.replayJson || '').length + ' byte)');
  const c = ENG.simulate({ atk: team, def: foe, seed: 262 });
  check(c.replayJson !== a.replayJson, '(6) đối chứng: seed khác ⇒ biên bản khác');
}
console.log(`\n${pass} PASS / ${fail} FAIL`);
process.exit(fail ? 1 : 0);
