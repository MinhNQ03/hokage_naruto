'use strict';
// T206 — MỐC PHẨM CHO SỐ VÁ CÂN BẰNG (quality_gate trong balance_patch.json).
//
// MỤC ĐÍCH: số vá của J205 chỉ được dùng ĐÚNG mốc phẩm, không bị "vá sớm":
//   · 30026 (ulti Naruto thường) + 30751 (ulti Hokage Kakashi) → % CHỈ từ phẩm 13 (Thức Tỉnh 1);
//     dưới mốc vẫn là sát thương cố định gốc 400+19/cấp và 315+15/cấp.
//   · 30023 (Ảnh Phân Thân+) có kết liễu 5 % (SKILLEFFECT 49 KILL) CHỈ từ phẩm 15 (VQ1); dưới mốc
//     không kết liễu (địch 4 % máu vẫn sống).
//   · Tướng không có trong quality_gate (Killer Bee 10170 / 30171) không đổi.
//
// CƠ CHẾ: Hero.applyQualityGate (client + bản vendor engine dùng cho trận) đọc BALANCE_PATCH.quality_gate;
// dưới mốc thì dùng lại các trường `below` trên MỘT bản sao config của riêng tướng đó — hàng vá dùng
// chung Config.skill không bị sửa, không if theo id tướng.
//
// MỐC PHẨM bám dữ liệu, không tự đặt: Config.hero_quality_up (khoá = quality) thay ô khi
// `quality > khoá`: hàng q12 (del 1 / new 6) ⇒ 30026/30751 vào ô 1 từ phẩm 13; hàng q14 (del 3 /
// new 8) ⇒ 30023 vào ô 3 từ phẩm 15. Vì vậy đường dữ liệu TỰ NHIÊN đã đúng mốc; quality_gate là lưới
// an toàn cho bản ghi MANG SẴN kỹ năng dưới mốc (dữ liệu server/TF/replay, bản ghi cũ) — nhánh dưới
// ép đúng tình huống đó bằng cách gắn kỹ năng vào ô rồi gọi lại applyQualityGate.
//
// ĐỐI CHỨNG ÂM: trước J206 (chưa có quality_gate) test đỏ ở (b)/(c)/(d): các nhánh đó đọc ra % / 49.
// Chạy: MOCK_PORT=64000 PGDATABASE=ninja_test node work/tools/tests/t206_quality_gate.js
const path = require('path');

const ROOT = path.join(__dirname, '../..');            // work/
const SERVER = path.join(ROOT, 'server');
const PATCH = require(path.join(SERVER, 'balance_patch.json'));
const S = require(path.join(SERVER, 'state'));
const SNAP = require(path.join(SERVER, 'hero_snapshot'));
const ENG = require(path.join(SERVER, 'battle/engine_node'));

let pass = 0;
let fail = 0;
function check(ok, name, detail) {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : ''));
  if (ok) pass++; else fail++;
}
const J = (v) => JSON.stringify(v);

const ctx = ENG.load();

// Bản ghi tướng y như sim.js: state.newHero (mở ô kỹ năng theo phẩm) → refreshStats → snapshot.
function buildRec(hid, quality, level) {
  return SNAP.snapshotTeam([S.refreshStats(S.newHero(hid, level, quality))], [])[0];
}

// Đọc hàng config của ô kỹ năng số `slot` trên tướng ĐANG Ở TRONG TRẬN (buildBm = đúng đường
// zz_arena/worker dùng) — tức hàng mà BattleActionGenerater thật sự đọc khi tính đòn.
function slotSkill(hid, quality, level, slot) {
  const bm = ENG.buildBm([buildRec(hid, quality, level)], [buildRec(10010, 15, 120)]);
  ctx.set('__bm', bm);
  return ctx.run(`(function(){
    var h = __bm.attackGroup[0].hero;
    var s = h._skills[${slot}];
    if (!s) return null;
    var c = s.config;
    return { q: h.quality.quality, id: c.id, type1: c.getValByKey('var_1_type'), base1: c.getValByKey('var_1_base'),
             inc1: c.getValByKey('var_1_inc'), eff2: c.getValByKey('var_2_effect'), base2: c.getValByKey('var_2_base') };
  })()`);
}

// Nhánh "bản ghi mang sẵn kỹ năng dưới mốc": gắn đúng hàng vá vào ô rồi gọi applyQualityGate, đọc số
// mà engine sẽ dùng. Không có applyQualityGate (trước J206) ⇒ trả số vá thô ⇒ test đỏ.
function gated(hid, quality, level, sid, slot) {
  const bm = ENG.buildBm([buildRec(hid, quality, level)], [buildRec(10010, 15, 120)]);
  ctx.set('__bm', bm);
  return ctx.run(`(function(){
    var h = __bm.attackGroup[0].hero;
    var s = new Skill(Config.skill[${sid}]);
    s.setLevel(1);
    h._skills[${slot}] = s;
    var has = !!h.applyQualityGate;
    if (has) h.applyQualityGate();
    var c = s.config;
    return { gate: has, q: h.quality.quality, id: c.id, type1: c.getValByKey('var_1_type'),
             base1: c.getValByKey('var_1_base'), inc1: c.getValByKey('var_1_inc'),
             eff2: c.getValByKey('var_2_effect'), base2: c.getValByKey('var_2_base') };
  })()`);
}

// Cho địch còn 4 % máu rồi gọi ĐÚNG hàm engine xử lý hiệu ứng var_2 của Ảnh Phân Thân+ (effindex 2).
// sid != null ⇒ gắn kỹ năng vào ô (nhánh dữ liệu mang sẵn); sid = null ⇒ dùng kỹ năng tự nhiên của tướng.
function killAt(quality, sid, slot) {
  const bm = ENG.buildBm([buildRec(10020, quality, 151)], [buildRec(10010, 15, 120)]);
  ctx.set('__bm', bm);
  const force = sid
    ? `var sk = new Skill(Config.skill[${sid}]); sk.setLevel(1); nar.hero._skills[${slot}] = sk;
       if (nar.hero.applyQualityGate) nar.hero.applyQualityGate();`
    : `var sk = null, ss = nar.hero.getSkills();
       for (var i = 0; i < ss.length; i++) if (ss[i].config.id == 30023) sk = ss[i];`;
  return ctx.run(`(function(){
    var bm = __bm, mgr = BattleManager.shared();
    mgr.init();
    mgr.beginWithModle(bm, true, 20260);
    var nar = bm.attackGroup[0], foe = bm.defenceGroup[0];
    if (!nar || !foe || nar.hero.config.id != 10020) return { err: 'sai doi hinh' };
    ${force}
    if (!sk) return { err: 'pham ' + nar.hero.quality.quality + ' khong co 30023' };
    foe.setHp(Math.max(1, Math.floor(foe.getMaxHp() * 0.04)));
    var hp0 = foe.getHp();
    BattleActionGenerater.instance().countSkillEffectByAction({ actor: nar, skill: sk, target: foe }, 2, bm, 0);
    return { q: nar.hero.quality.quality, eff: sk.config.getValByKey('var_2_effect'), maxHp: foe.getMaxHp(),
             hp0: hp0, hp1: foe.getHp() };
  })()`);
}

// ---------------------------------------------------------------- (a) dữ liệu mốc phẩm
const gate = PATCH.quality_gate || {};
check(gate['30026'] && gate['30026'].min_q === 13 && gate['30026'].below && gate['30026'].below.var_1_base === 400,
  'a1) balance_patch.json có quality_gate 30026 min_q 13, below = 400+19/cấp', J(gate['30026']));
check(gate['30751'] && gate['30751'].min_q === 13 && gate['30751'].below && gate['30751'].below.var_1_base === 315,
  'a2) quality_gate 30751 min_q 13, below = 315+15/cấp', J(gate['30751']));
check(gate['30023'] && gate['30023'].min_q === 15 && gate['30023'].below && gate['30023'].below.var_2_effect === 0,
  'a3) quality_gate 30023 min_q 15, below không kết liễu', J(gate['30023']));
const globalType = ctx.run("Config.skill[30026].getValByKey('var_1_type')");
check(Number(globalType) === 1, 'a4) hàng vá dùng chung vẫn là % (gate chỉ lọc theo từng tướng)', 'var_1_type=' + globalType);

// ---------------------------------------------------------------- (b) Naruto 10020 — ulti ô 1
const nar12 = slotSkill(10020, 12, 151, 1);
check(nar12 && nar12.type1 === 0,
  'b0) Naruto q12 tự nhiên: ulti ô 1 là sát thương cố định (không bị % sớm)', J(nar12));
const nar12g = gated(10020, 12, 151, 30026, 1);
check(nar12g && nar12g.gate && nar12g.type1 === 0 && nar12g.base1 === 400 && nar12g.inc1 === 19,
  'b) Naruto q12 mang sẵn 30026: gate trả sát thương cố định 400+19/cấp', J(nar12g));
const nar13g = gated(10020, 13, 151, 30026, 1);
check(nar13g && nar13g.type1 === 1 && nar13g.base1 === 1.11 && nar13g.inc1 === 0.01,
  'b2) Naruto q13 (Thức Tỉnh 1): 30026 = % 1,11+0,01/cấp', J(nar13g));
const nar17 = slotSkill(10020, 17, 270, 1);
check(nar17 && nar17.id === 30026 && nar17.type1 === 1 && nar17.base1 === 1.11,
  'b3) Naruto q17 tự nhiên: 30026 vẫn là % (mốc chỉ chặn phía dưới)', J(nar17));

// ---------------------------------------------------------------- (c) Kakashi 10750 — ulti ô 1
const kak12 = slotSkill(10750, 12, 151, 1);
check(kak12 && kak12.type1 === 0, 'c0) Kakashi q12 tự nhiên: ulti ô 1 là sát thương cố định', J(kak12));
const kak12g = gated(10750, 12, 151, 30751, 1);
check(kak12g && kak12g.gate && kak12g.type1 === 0 && kak12g.base1 === 315 && kak12g.inc1 === 15,
  'c) Kakashi q12 mang sẵn 30751: gate trả sát thương cố định 315+15/cấp', J(kak12g));
const kak13g = gated(10750, 13, 151, 30751, 1);
check(kak13g && kak13g.type1 === 1 && kak13g.base1 === 1.11 && kak13g.inc1 === 0.01,
  'c2) Kakashi q13: 30751 = sát thương theo %', J(kak13g));

// ---------------------------------------------------------------- (d) Ảnh Phân Thân+ 30023 — kết liễu từ q15
const nar14 = slotSkill(10020, 14, 151, 3);
check(nar14 && nar14.id !== 30023 && nar14.eff2 !== 49,
  'd0) Naruto q14 tự nhiên: ô 3 chưa phải 30023 nên không có kết liễu', J(nar14));
const k14 = killAt(14, 30023, 3);
check(k14 && !k14.err && k14.eff === 0 && k14.hp1 === k14.hp0 && k14.hp1 > 0,
  'd) Naruto q14 mang sẵn 30023: KHÔNG kết liễu (địch 4 % máu còn sống)', J(k14));
const k15 = killAt(15, null, 0);
check(k15 && !k15.err && k15.eff === 49 && k15.hp1 === 0,
  'd2) Naruto q15 (VQ1) tự nhiên: 30023 kết liễu địch 4 % máu', J(k15));

// ---------------------------------------------------------------- (e) tướng ngoài gate không đổi
const bee12 = gated(10170, 12, 151, 30171, 1);
const bee17 = slotSkill(10170, 17, 270, 1);
check(bee12 && bee12.eff2 === 65 && bee17 && bee17.id === 30171 && bee17.eff2 === 65,
  'e) Killer Bee 30171 giữ nguyên STUN_EXT (65) ở q12 và q17', J([bee12, bee17]));

console.log((fail ? 'FAIL' : 'PASS') + ' t206: ' + pass + ' PASS / ' + fail + ' FAIL');
process.exit(fail ? 1 : 0);
