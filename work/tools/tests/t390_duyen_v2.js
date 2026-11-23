'use strict';
// J390: DUYÊN RA TRẬN v2 — các cơ chế mới (mod / ramp / drain / debuff / ult / last), engine THẬT, có đối chứng âm.
// Chạy: MOCK_PORT=53790 PGDATABASE=ninja_test node work/tools/tests/t390_duyen_v2.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const S = require(path.join(ROOT, 'server/state'));
const SNAP = require(path.join(ROOT, 'server/hero_snapshot'));
const ENG = require(path.join(ROOT, 'server/battle/engine_node'));
const ectx = ENG.load();
let pass = 0, fail = 0;
function check(ok, label) { console.log((ok ? 'PASS ' : 'FAIL ') + label); if (ok) pass++; else fail++; }
const near = (a, b, t) => Math.abs(a - b) <= (t || 1e-6) * Math.max(1, Math.abs(b));
const J = JSON.stringify;
const PATCH = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/balance_patch.json'), 'utf8')).battle_bonds;
const TV = (id, q, k) => PATCH.bonds[id].effects[k || 0].tier.filter((t) => t[0] <= q).pop()[1];
function rec(id, q) { return SNAP.snapshotTeam([S.refreshStats(S.newHero(id, 151, q || 17))], [])[0]; }
const DUMMY = [10180, 10180, 10180, 10180, 10180];   // Iruka: không thuộc nhóm nào với đội thử
function run(atk, body, def, off, raw) {
  const bm = ENG.buildBm(atk.map((a) => rec(a[0], a[1])), (def || DUMMY).map((i) => (Array.isArray(i) ? rec(i[0], i[1]) : rec(i, 17))));
  ectx.set('__bm', bm);
  return ectx.run(`(function(){
    var __sv = BALANCE_PATCH.battle_bonds; ${off ? 'BALANCE_PATCH.battle_bonds = null;' : ''}
    try { return (function(){
    var bm = __bm, m = BattleManager.shared(); m.init(); m.beginWithModle(bm, true, 390);
    ${raw ? '' : 'bm.defenceGroup.forEach(function(u){ u.setMaxHp(1e12); u.setHp(1e12); u.physicDmg = 0; u.magicDmg = 0; });'}
    var D = DuyenBattle;
    function frames(n){ for (var i = 0; i < n; i++) m.onProcess(); }
    function byId(id, g){ return (g || bm.attackGroup).filter(function(u){ return u.hero.config.id == id && !u.calledUnit; })[0]; }
    function inst(fid){ return m._duyen && m._duyen.list.filter(function(i){ return i.fid == fid; })[0]; }
    ${body}
    })(); } finally { BALANCE_PATCH.battle_bonds = __sv; }
  })()`);
}
const Q = (ids, q) => ids.map((i) => [i, q || 17]);

// ===== (1) dữ liệu: 47 nhóm, hết cảnh "chết → buff" tràn lan =====
{
  const ids = Object.keys(PATCH.bonds), effs = ids.flatMap((id) => PATCH.bonds[id].effects);
  const death = effs.filter((e) => e.on === 'death').length, kinds = new Set(effs.map((e) => e.on + '/' + e.kind));
  check(ids.length === 47, '(1) đủ 47 nhóm duyên loại 1 có hiệu ứng ra trận: ' + ids.length);
  check(death <= 2 && kinds.size >= 10, `(1) đa dạng: ${kinds.size} kiểu trigger/kind, chỉ ${death} duyên kiểu "chết truyền lại"`);
  const txt = ids.map((id) => ectx.run(`DuyenBattle.text(${id}, 9)`));
  check(txt.every((t) => t.startsWith('Ra trận: ') && t.endsWith('.') && !/undefined|NaN/.test(t)), '(1) chữ cả 47 nhóm sinh từ dữ liệu, không undefined/NaN');
}

// ===== (2) mod ST gây ra + GST + ST nhận thêm qua đúng đường sát thương thật =====
{
  // Kazekage (Rasa 10510 + Gaara 10090): ST gây ra +v
  const v = TV(1022, 17);
  const body = `var a = byId(10510), t = bm.defenceGroup[0]; var ske = { physicDmg: 1000, magicDmg: 1000 };
    D.hitMod(a, t, ske, 'physicDmg'); D.hitMod(a, t, ske, 'magicDmg'); return { p: ske.physicDmg, mg: ske.magicDmg, on: !!inst(1022) };`;
  const r = run(Q([10510, 10090]), body), o = run(Q([10510, 10090]), body, null, true);
  check(r.on && r.p === Math.floor(1000 * (1 + v)) && r.mg === r.p && o.p === 1000, `(2) Kazekage: ST gây ra +${v * 100}% (vật lý + chakra) ${J(r)} vs tắt ${J(o)}`);
  const lo = run(Q([10510, 10090], 1), body);
  check(lo.p === Math.floor(1000 * (1 + TV(1022, 1))) && lo.p < r.p, '(2) Kazekage: phẩm thấp yếu hơn phẩm cao ' + lo.p + ' < ' + r.p);
  // Làng Mưa (Pain 10380 + Konan 10360) làm mục tiêu: GST
  const vr = TV(1008, 17);
  const rb = run(Q([10180]), `var a = bm.attackGroup[0], t = byId(10380, bm.defenceGroup); var ske = { physicDmg: 1000 }; D.hitMod(a, t, ske, 'physicDmg'); return ske.physicDmg;`, [10380, 10360, 10180], false, true);
  check(rb === Math.floor(1000 * (1 - vr)), `(2) Làng Mưa (phía địch): giảm ST nhận ${vr * 100}% ⇒ ${rb}`);
  // Hội Nghị Kage: +dmg nhưng chính mình nhận thêm 5%
  const k = run(Q([10430, 10440, 10450]), `var u = byId(10430); return u.duyenMod;`);
  check(near(k.dmg, TV(1019, 17)) && near(k.vuln, 0.05), '(2) Hội Nghị Kage: ST gây ra +' + TV(1019, 17) * 100 + '%, đổi lại nhận thêm 5% ' + J(k));
  const cap = run(Q([10510, 10090]), `var u = byId(10510); for (var i = 0; i < 20; i++) D.addMod(u, 'dmg', 0.1); return u.duyenMod.dmg;`);
  check(near(cap, ectx.run('DuyenBattle.MOD_CAP.dmg')), '(2) trần mod: cộng 20 lần vẫn tối đa ' + cap);
}

// ===== (3) hút máu + giảm hồi máu (Thầy) trong trận thật =====
{
  const ls = TV(1006, 17);
  const body = `var a = byId(10120); a.setHp(a.getMaxHp() * 0.3); var h0 = a.getHp(); var t = bm.defenceGroup[0];
    D.afterHit(a, t, 10000, 0); return { d: a.getHp() - h0, ls: a.duyenMod && a.duyenMod.lifesteal };`;
  const r = run(Q([10120, 10290]), body), o = run(Q([10120, 10290]), body, null, true);
  check(r.d === Math.floor(10000 * ls) && o.d === 0, `(3) Akatsuki: hút máu ${ls * 100}% sát thương gây ra (${r.d}) / tắt duyên 0 (${o.d})`);
  const ah = TV(1015, 17);
  const ab = `var a = byId(10400), t = bm.defenceGroup[0]; t.setMaxHp(100000); t.setHp(10000);
    D.afterHit(a, t, 500, m.battleTime()); var h0 = t.getHp(); t.healHp(1000); var d1 = t.getHp() - h0;
    bm.attackGroup.forEach(function(u){ if (u.duyenMod) u.duyenMod.antiheal = 0; });   // không cho đòn sau làm mới hạn
    frames(Math.ceil(5200 / 16)); t.setHp(10000); h0 = t.getHp(); t.healHp(1000); return { d1: d1, d2: t.getHp() - h0 };`;
  const r2 = run(Q([10050, 10400, 10180]), ab, [10180, 10180, 10180, 10180, 10180]);
  check(r2.d1 === Math.floor(1000 * (1 - ah)) && r2.d2 === 1000, `(3) Thầy: trúng đòn ⇒ hồi máu ×${1 - ah} trong 5 giây, hết hạn ⇒ bình thường ${J(r2)}`);
  // đường thật: Itachi + Kisame đánh địch bất tử 20 giây ⇒ máu hồi nhờ hút máu (móc afterHit trong BAG)
  const hb = `var h = byId(10120); h.setHp(h.getMaxHp() * 0.3); var h0 = h.getHp(); frames(1250); return h.getHp() - h0;`;
  const rh = run(Q([10120, 10290]), hb), oh = run(Q([10120, 10290]), hb, null, true);
  check(rh > oh, `(3) Akatsuki đường thật: Itachi đánh 20 giây hồi máu nhiều hơn khi tắt duyên (${rh} > ${oh})`);
}

// ===== (4) ramp cộng dồn có trần =====
{
  const v = TV(1013, 17), mx = PATCH.bonds[1013].effects[0].max;
  const body = `var o = byId(10110), d0 = o.physicDef, md0 = o.magicDef; frames(Math.ceil(3000 * (${mx} + 4) / 16)); return { d: o.physicDef / d0, md: o.magicDef / md0, st: inst(1013) ? inst(1013).stacks[0] : 0 };`;
  const r = run(Q([10110, 10140]), body), o = run(Q([10110, 10140]), body, null, true);
  check(r.st === mx && near(r.d / o.d, 1 + v * mx, 5e-3) && near(r.md / o.md, 1 + v * mx, 5e-3), `(4) Người Kế Nhiệm: Thủ+C.Thủ +${v * 100}%/3 giây, dừng ở ${mx} lần (×${(r.d / o.d).toFixed(3)}) ${J(r)}`);
  const early = run(Q([10110, 10140]), `var o = byId(10110), d0 = o.physicDef; frames(Math.ceil(6100 / 16)); return inst(1013).stacks[0];`);
  check(early === 2, '(4) Người Kế Nhiệm: 6 giây đầu = 2 lần (cộng dần, không cộng hết ngay) ' + early);
}

// ===== (5) drain nộ địch (cần cả nhóm sống, bỏ qua boss) + debuff chỉ số địch =====
{
  const v = TV(1003, 17);
  const body = (kill) => `var foes = bm.defenceGroup; ${kill ? 'byId(10390).setHp(0);' : ''} var x = inst(1003), e = x.effects[0];
    foes.forEach(function(f){ f.setPower(50); }); foes[1].hero.isboss = true; x.next[0] = 0; D.tick(m, 1);
    return foes.map(function(f){ return f.getPower(); });`;
  const r = run(Q([10200, 10210, 10390]), body(false)), k = run(Q([10200, 10210, 10390]), body(true));
  check(r[0] === 50 - v && r[1] === 50 && k[0] === 50, `(5) Đội 10: mọi địch −${v} nộ, boss miễn; 1 người nhóm ngã ⇒ ngừng ${J(r)} / ${J(k)}`);
  const dv = TV(1002, 17);
  const db = `var t = bm.defenceGroup[0]; return { d: t.physicDef / t.duyenBase.def, md: t.magicDef / t.duyenBase.mp_def, a: bm.attackGroup[0].physicDef / bm.attackGroup[0].hero.physicDef };`;
  const r2 = run(Q([10080, 10270, 10230]), db, null, false, true);
  check(near(r2.d, 1 - dv, 1e-3) && near(r2.md, 1 - dv, 1e-3), `(5) Đội 8: địch −${dv * 100}% Thủ + C.Thủ đầu trận ${J(r2)}`);
  const cap = run(Q([10080, 10270, 10230]), `var x = inst(1002); for (var i = 0; i < 30; i++) D.fire(bm, m._duyen, x, x.effects[0], 0, 0, null); var t = bm.defenceGroup[0]; return t.physicDef / t.duyenBase.def;`, null, false, true);
  check(near(cap, 1 - ectx.run("DuyenBattle.DEBUFF_CAP"), 5e-3), '(5) trần debuff: gọi 30 lần vẫn tối đa −' + ectx.run('DuyenBattle.DEBUFF_CAP') * 100 + '% ' + cap);
}

// ===== (6) ult: tung tuyệt kỹ ⇒ đồng đội nhận nộ (móc BattleUnit lúc trừ nộ về 0) =====
{
  const v = TV(1001, 17);
  const r = run(Q([10020, 10030, 10040]), `var n = byId(10020), s = byId(10030), k = byId(10040); [n, s, k].forEach(function(u){ u.setPower(0); });
    D.onUlt(m, n, 100); var p1 = [n.getPower(), s.getPower(), k.getPower()]; D.onUlt(m, n, 1200); return { p1: p1, p2: [n.getPower(), s.getPower(), k.getPower()] };`);
  check(J(r.p1) === J([0, v, v]) && J(r.p2) === J([0, 2 * v, 2 * v]), `(6) Đội 7: Naruto ulti ⇒ Sasuke + Sakura +${v} nộ, người tung không nhận; ulti lần 2 cộng tiếp ${J(r)}`);
  const cc = run(Q([10010, 10020]), `var n = byId(10020), h = byId(10010); n.setPower(0); D.onUlt(m, n, 100); var a = n.getPower(); D.onUlt(m, h, 116); return [a, n.getPower()];`);
  check(cc[0] === 0 && cc[1] === TV(1012, 17), '(6) Cha Con: chỉ ulti của Hokage IV mới tiếp nộ cho Naruto ' + J(cc));
  // trận thật 40 giây: trigger ult phải nổ (trước J390b nó dựa castingBigSkill nên không bao giờ chạy)
  const live = run(Q([10020, 10030, 10040, 10970, 10960]), `var c = 0, f = D.fire; D.fire = function(bm, st, inst, e){ if (e.on == 'ult') c++; return f.apply(this, arguments); };
    try { frames(Math.ceil(90000 / 16)); } finally { D.fire = f; } return c;`, [10180, 10180, 10180, 10180, 10180], false, true);
  check(live > 0, '(6) trận thật 90 giây: duyên ulti Đội 7 kích hoạt ' + live + ' lần');
}

// ===== (7) last: chỉ còn 1 người đứng ⇒ người đó bùng nổ (1 lần) =====
{
  const v = TV(1009, 17);
  const body = (die) => `var z = byId(10060), h = byId(10190), s = ${die} == 10190 ? z : h; var a0 = s.physicDmg; s.setPower(0);
    byId(${die}).setHp(0); D.tick(m, 100); var a1 = s.physicDmg, p1 = s.getPower(); D.tick(m, 116); return { r: a1 / a0, p: p1, r2: s.physicDmg / a0 };`;
  const r = run(Q([10060, 10190]), body(10190)), r2 = run(Q([10060, 10190]), body(10060));
  check(near(r.r, 1 + v, 2e-3) && r.p === 40 && near(r.r2, r.r, 1e-9), `(7) Sương Mù: Haku ngã ⇒ Zabuza +${v * 100}% Công +40 nộ, chỉ 1 lần ${J(r)}`);
  check(near(r2.r, 1 + v, 2e-3), '(7) Sương Mù: chiều ngược lại (Zabuza ngã ⇒ Haku) cũng chạy ' + J(r2));
  const none = run(Q([10060, 10190]), `var z = byId(10060), a0 = z.physicDmg; D.tick(m, 100); return z.physicDmg / a0;`);
  check(none === 1, '(7) Sương Mù: đối chứng âm — cả 2 còn sống ⇒ không buff');
}

// ===== (8) crit + nhiều nhóm cùng đội + client == vendor + tất định =====
{
  const c = run(Q([10280, 10300]), `var u = byId(10280); return { p: u.physicCirt - u.hero.physicCirt, m: u.magicCirt - u.hero.magicCirt };`);
  check(near(c.p, TV(1017, 17)) && near(c.m, TV(1017, 17)), '(8) ANBU: tỷ lệ chí mạng vật lý + chakra +' + TV(1017, 17) * 100 + '% ' + J(c));
  const crypto = require('crypto');
  const same = ['BattleManager', 'BattleActionGenerater', 'BattleUnit'].every((f) => {
    const h = (p) => crypto.createHash('md5').update(fs.readFileSync(path.join(ROOT, p, 'modules/battle', f + '.js'))).digest('hex');
    return h('client/src') === h('server/battle/vendor/src');
  });
  check(same, '(8) 3 file engine client == vendor (md5)');
  const team = Q([10020, 10030, 10040, 10010, 10050]);   // Đội 7 + Cha Con + 1 người thường: nhiều duyên cùng lúc
  const fight = `frames(Math.ceil(60000 / 16)); return { n: m._duyen ? m._duyen.list.length : 0, hp: bm.attackGroup.map(function(u){ return u.getHp(); }).join(','), ehp: bm.defenceGroup.map(function(u){ return u.getHp(); }).join(',') };`;
  const a = run(team, fight, [10120, 10290, 10380, 10360, 10180], false, true), b = run(team, fight, [10120, 10290, 10380, 10360, 10180], false, true);
  check(a.n >= 2 && a.hp === b.hp && a.ehp === b.ehp, `(8) trận thật 60 giây có ${a.n} duyên (2 phía): chạy 2 lần ra cùng kết quả`);
}

console.log(pass + ' PASS / ' + fail + ' FAIL');
process.exit(fail ? 1 : 0);
