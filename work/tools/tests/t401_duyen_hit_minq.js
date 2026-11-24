'use strict';
// J401: DUYÊN — (a) cấp duyên = phẩm THẤP NHẤT nhóm, (b) trigger "hit" = mỗi N đòn trúng địch (attack:"normal" = chỉ đòn thường). Engine THẬT, có đối chứng âm.
// Chạy: node work/tools/tests/t401_duyen_hit_minq.js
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
    var bm = __bm, m = BattleManager.shared(); m.init(); m.beginWithModle(bm, true, 401);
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


// ===== (1) dữ liệu =====
const HIT = Object.keys(PATCH.bonds).filter((id) => PATCH.bonds[id].effects.some((e) => e.on === 'hit'));
check(HIT.length === 7, '(1) 7 nhóm dùng trigger đòn trúng: ' + HIT.join(','));
check(new Set(HIT.map((id) => PATCH.bonds[id].effects[0].kind + '/' + (PATCH.bonds[id].effects[0].who || 'members') + '/' + (PATCH.bonds[id].effects[0].stats || []).join('+'))).size === 7, '(1) 7 nhóm "hit" mỗi nhóm một kiểu khác nhau');

// ===== (2) phẩm thấp nhất =====
const mq = run([[10500, 4], [10440, 17]], 'var x = inst(1025); return { minq: x.minq, v: D.tierValue(x.effects[0], x.minq) };');
check(mq.minq === 4 && mq.v === TV(1025, 4), '(2) Raikage III phẩm 4 + IV phẩm 17 ⇒ cấp 4 (không phải TB 10) ' + J(mq));
const mq2 = run([[10500, 17], [10440, 17]], 'var x = inst(1025); return { minq: x.minq, v: D.tierValue(x.effects[0], x.minq) };');
check(mq2.minq === 17 && mq2.v === TV(1025, 17) && mq2.v > mq.v, '(2) nâng đều cả 2 lên 17 ⇒ mạnh hơn ' + J(mq2));

// ===== (3) trận thật 90s: Raikage đánh thường ⇒ cứ 3 đòn mục tiêu mất nộ =====
const FIGHT = `var c = 0, lost = 0, f = D.fire;
  D.fire = function(bm, st, inst, e, tp, x, who0, tgt){ if (e.on == 'hit') { c++; if (tgt) { var p = tgt.getPower(); var r = f.apply(this, arguments); lost += p - tgt.getPower(); return r; } } return f.apply(this, arguments); };
  try { frames(Math.ceil(90000 / 16)); } finally { D.fire = f; }
  var x = inst(1025), hits = x ? x.hits[0] || {} : {}, exp = 0; for (var k in hits) exp += Math.floor(hits[k] / x.effects[0].every);
  var hp = 0; bm.defenceGroup.forEach(function(u){ hp += u.getHp(); });
  return { fires: c, exp: exp, hits: hits, lost: lost, hp: hp };`;
const DEF = [10020, 10030, 10040, 10120, 10100];
const on = run(Q([10500, 10440, 10180, 10180, 10180]), FIGHT, DEF, false, true);
check(on.fires > 0 && on.fires === on.exp, '(3) trận thật: số lần kích hoạt = floor(đòn trúng/N) mỗi người ' + J(on));
check(on.lost > 0, '(3) mục tiêu trúng đòn thật sự mất nộ (' + on.lost + ')');
const off = run(Q([10440, 10180, 10180, 10180, 10180]), FIGHT, DEF, false, true);
check(off.fires === 0, '(3) đối chứng âm: thiếu Raikage III ⇒ không kích hoạt ' + J(off));
const on2 = run(Q([10500, 10440, 10180, 10180, 10180]), FIGHT, DEF, false, true);
check(J(on2) === J(on), '(3) tất định: đánh lại cùng trận ra y hệt');

// ===== (4) đếm đúng: 1 act nhiều hit = 1 đòn; chiêu cũng tính; attack:"normal" thì bỏ chiêu =====
const cnt = run(Q([10500, 10440]), `var r = byId(10500), t = bm.defenceGroup[0], x = inst(1025);
  var nor = { skill: { config: { id: 10501 } } }, sk = { skill: { config: { id: 20501 } } };
  D.onHit(r, t, nor, 100); D.onHit(r, t, nor, 116); D.onHit(r, t, sk, 132); var a = x.hits[0][10500];
  x.effects[0].attack = 'normal'; var sk2 = { skill: { config: { id: 20502 } } }, nor2 = { skill: { config: { id: 10501 } } };
  D.onHit(r, t, sk2, 148); D.onHit(r, t, nor2, 164); delete x.effects[0].attack;
  D.onHit(r, r, { skill: { config: { id: 10501 } } }, 180);
  return [a, x.hits[0][10500]];`);
check(J(cnt) === J([2, 3]), '(4) act lặp = 1 đòn, chiêu tính; attack normal bỏ chiêu; tự đánh mình không tính ' + J(cnt));

// ===== (5) who:"target" chỉ trúng mục tiêu; boss miễn =====
const tg = run(Q([10480, 10380]), `var x = inst(1023), g = bm.defenceGroup; D.fire(bm, m._duyen, x, x.effects[0], 0, 0, byId(10480), g[1]);
  return g.map(function(u){ return !!(u.duyenDebuff && u.duyenDebuff.hp); });`);
check(J(tg) === J([false, true, false, false, false]), '(5) Phản bội: độc chỉ ngấm vào địch vừa trúng đòn ' + J(tg));
const cap = run(Q([10480, 10380]), `var x = inst(1023), t = bm.defenceGroup[0]; for (var i = 0; i < 80; i++) D.fire(bm, m._duyen, x, x.effects[0], 0, 0, byId(10480), t); return t.duyenDebuff.hp;`);
check(near(cap, 0.3), '(5) độc cộng dồn tối đa 30% (' + cap + ')');
const boss = run(Q([10500, 10440]), `var x = inst(1025), t = bm.defenceGroup[0]; t.isboss = true; t.setPower(50); D.fire(bm, m._duyen, x, x.effects[0], 0, 0, byId(10500), t); return t.getPower();`);
check(boss === 50, '(5) boss không bị rút nộ');

// ===== (6) who:"self" — chỉ người ra đòn =====
const self = run(Q([10570, 10370]), `var x = inst(1033), o = byId(10570), md = byId(10370);
  o.setHp(Math.floor(o.getMaxHp() / 2)); md.setHp(Math.floor(md.getMaxHp() / 2)); var a = [o.getHp(), md.getHp()];
  D.fire(bm, m._duyen, x, x.effects[0], 0, 0, o, bm.defenceGroup[0]); return [o.getHp() - a[0], md.getHp() - a[1]];`);
check(self[0] > 0 && self[1] === 0, '(6) Accomplice: chỉ Obito (người ra đòn) hồi máu ' + J(self));

// ===== (7) chữ mô tả =====
const txt = run(Q([10500, 10440]), 'return [D.text(1025, 17), D.text(1004, 4), D.text(1042, 0)];');
check(new RegExp(PATCH.bonds[1025].effects[0].every + ' đòn trúng địch').test(txt[0]) && /mục tiêu/.test(txt[0]) && /nộ/.test(txt[0]), '(7) chữ Raikage: ' + txt[0]);
check(new RegExp(PATCH.bonds[1004].effects[0].every + ' đòn trúng địch').test(txt[1]) && /người đó/.test(txt[1]), '(7) chữ Đội Gai: ' + txt[1]);
check(/cả nhóm/.test(txt[2]), '(7) chữ Kaminari: ' + txt[2]);

console.log(pass + ' PASS / ' + fail + ' FAIL');
process.exit(fail ? 1 : 0);
