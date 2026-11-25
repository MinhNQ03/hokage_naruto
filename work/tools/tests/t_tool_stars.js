'use strict';
// Nhẫn cụ: mọi tool (xanh lá/xanh dương/tím, mọi sao) phải cộng chỉ số THẬT trong engine trận.
// Chạy: node work/tools/tests/t_tool_stars.js > /tmp/tool_stars.txt; tail -5 /tmp/tool_stars.txt
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const S = require(path.join(ROOT, 'server/state'));
const SNAP = require(path.join(ROOT, 'server/hero_snapshot'));
const ENG = require(path.join(ROOT, 'server/battle/engine_node'));
const ectx = ENG.load();
const C = S.CONFIG;
const skillCfg = {}; for (const s of C.skill) skillCfg[s.id] = s;
const QN = { 2: 'green', 3: 'blue', 4: 'purple' };
const STAT = { 3: 'maxhp', 7: 'phyatk', 4: 'ckratk', 8: 'phydef', 9: 'ckrdef', 11: 'speed', 59: 'phycrit', 60: 'ckrcrit' };
let pass = 0, fail = 0; const fails = [];
function check(ok, t, info) { if (ok) pass++; else { fail++; fails.push(Object.assign({ id: t && t.id, name: t && t.name, q: t && QN[t.quality], star: t && stars[t.id] }, info)); } }
// 7% (không 1%): % công nhân vào chỉ số tại thời điểm áp, một phần cộng phẳng của tướng đến sau (lệch ~6,5%) — bất kỳ thiếu/sai bậc sao đều lệch xa hơn
const near = (a, b) => Math.abs(a - b) <= 0.07 * Math.max(1e-9, Math.abs(b));
// sao: đếm số bước từ gốc theo target_item
const toolById = {}; for (const t of C.ninja_tool) toolById[t.id] = t;
const stars = {}, hasPrev = new Set();
for (const t of C.ninja_tool) if (toolById[t.target_item]) hasPrev.add(t.target_item);
for (const t of C.ninja_tool) if (!hasPrev.has(t.id)) { let c = t, n = 0; const seen = new Set(); while (c && !seen.has(c.id)) { seen.add(c.id); stars[c.id] = n++; c = toolById[c.target_item]; } }

function rec(toolId, slot) {
  const h = S.refreshStats(S.newHero(10020, 151, 17));
  if (toolId) h['ninja_tool_' + slot] = toolId;
  return { h, r: SNAP.snapshotTeam([h], [])[0] };
}
function stats(toolId, slot) {
  const { r } = rec(toolId, slot);
  const bm = ENG.buildBm([r], [SNAP.snapshotTeam([S.refreshStats(S.newHero(10020, 151, 17))], [])[0]]);
  ectx.set('__bm', bm);
  return ectx.run(`(function(){ var bm = __bm, m = BattleManager.shared(); m.init(); m.beginWithModle(bm, true, 7);
    bm.defenceGroup.forEach(function(u){ u.setMaxHp(1e12); u.setHp(1e12); u.physicDmg = 0; u.magicDmg = 0; });
    for (var i = 0; i < 3; i++) m.onProcess();
    var u = bm.attackGroup[0];
    return { maxhp: u.getMaxHp(), phyatk: u.physicDmg, ckratk: u.magicDmg, phydef: u.physicDef, ckrdef: u.magicDef,
      speed: u.attackSpeed, phycrit: u.hasPhysicCrit() || 0, ckrcrit: u.hasMagicCrit() || 0 }; })()`);
}
const base = stats(0, 1); if (process.env.DBG) console.log('BASE', JSON.stringify(base));
const delta = {};   // id -> {eff: {exp, got}}
const tools = C.ninja_tool.filter((t) => Number(t.skill) > 0);
for (const t of tools) {
  const sk = skillCfg[t.skill]; const s = stats(t.id, t.type); delta[t.id] = {};
  for (let k = 1; k <= 3; k++) {
    const e = Number(sk['var_' + k + '_effect']); if (!STAT[e]) continue;
    const b = Number(sk['var_' + k + '_base']), key = STAT[e];
    const pct = Number(sk['var_' + k + '_type']) === 1 && ['maxhp', 'phyatk', 'ckratk', 'phydef', 'ckrdef'].includes(key);   // speed/crit: cộng phẳng
    const exp = pct ? b * base[key] : b;
    const got = s[key] - base[key];
    // một effect có thể lặp ở 2 var: cộng dồn mong đợi
    const d = delta[t.id][key] || (delta[t.id][key] = { exp: 0, got });
    d.exp += exp;
  }
  for (const key of Object.keys(delta[t.id])) { const d = delta[t.id][key];
    check(s[key] > base[key] && near(d.got, d.exp), t, { eff: key, expected: +d.exp.toFixed(4), got: +d.got.toFixed(4) }); }
  // slot trong record + snapshot
  const { r } = rec(t.id, t.type);
  check(Number(r['ninja_tool_' + t.type]) === t.id, t, { eff: 'snapshot_field', expected: t.id, got: r['ninja_tool_' + t.type] });
}
// chuỗi sao
for (const t of tools) { const n = toolById[t.target_item]; if (!n || !(n.skill > 0)) continue;
  for (const key of Object.keys(delta[t.id])) { const a = delta[t.id][key].got, b = (delta[n.id] || {})[key]; 
    check(b && b.got > a + 1e-12, n, { eff: key + ' (vs ' + t.id + ')', expected: '>' + +a.toFixed(4), got: b ? +b.got.toFixed(4) : 'n/a' }); } }
// ConfigData gốc + CHỈ phần `skill` của balance_patch.json (thứ client/server thật nạp): mỗi effect phải tăng
// nghiêm ngặt theo sao. Gốc ConfigData có Shuriken quỷ 110202-110206 Công Chakra kẹt 15% — vá J357.
{ const raw = JSON.parse(require('fs').readFileSync(path.join(ROOT, 'decoded/res_vn/res/ConfigData.json'), 'utf8')); const rs = {}; for (const x of raw.skill) rs[x.id] = x;
  const bp = JSON.parse(require('fs').readFileSync(path.join(ROOT, 'server/balance_patch.json'), 'utf8')).skill || {};
  for (const id of Object.keys(bp)) if (rs[id]) rs[id] = Object.assign({}, rs[id], bp[id]);
  const rt = {}; for (const x of raw.ninja_tool) rt[x.id] = x;
  for (const t of raw.ninja_tool) { const n = rt[t.target_item]; if (!n || !(t.skill > 0) || !(n.skill > 0)) continue;
    for (let k = 1; k <= 3; k++) { const e = rs[t.skill]['var_' + k + '_effect']; if (!STAT[e]) continue;
      const a = rs[t.skill]['var_' + k + '_base'], b = rs[n.skill]['var_' + k + '_base'];
      check(b > a, n, { eff: 'RAW_config var_' + k + ' ' + STAT[e] + ' (vs ' + t.id + ')', expected: '>' + a, got: b }); } } }
// field list: tfSelected / heroView
{ const { h } = rec(0, 1); for (let i = 1; i <= 6; i++) h['ninja_tool_' + i] = 100000 + i;
  const v = S.tfSelected(S.refreshStats(Object.assign({}, h)));
  for (let i = 1; i <= 6; i++) check(v['ninja_tool_' + i] === 100000 + i, null, { eff: 'tfSelected ninja_tool_' + i, expected: 100000 + i, got: v['ninja_tool_' + i] });
  const sn = SNAP.snapshotTeam([S.refreshStats(Object.assign({}, h))], [])[0];
  for (let i = 1; i <= 6; i++) check(sn['ninja_tool_' + i] === 100000 + i, null, { eff: 'snapshot ninja_tool_' + i, expected: 100000 + i, got: sn['ninja_tool_' + i] }); }
console.log('TOTAL PASS ' + pass + ' FAIL ' + fail + ' (tools ' + tools.length + ')');
for (const q of ['green', 'blue', 'purple', undefined]) { const f = fails.filter((x) => x.q === q); if (!f.length) continue;
  console.log('--- ' + (q || 'other') + ' FAIL ' + f.length);
  for (const x of f) console.log([x.id, x.name, x.q, '*' + x.star, x.eff, 'exp', x.expected, 'got', x.got].join(' | ')); }
if (process.env.DBG) for (const id of [110201, 110202, 110203, 110206]) console.log(id, JSON.stringify(delta[id]));
process.exitCode = fail ? 1 : 0;
// J357b: reply UpgradeNinjaTool — món mới phải là type 13 (BOXDROPTYPE_NINJA_TOOL) thì PartnerNinjaToolPopup
// mới vẽ được (type 1 ⇒ findItem null ⇒ văng lỗi, client không làm mới danh sách). Gọi thẳng handler.
{ const G = require(path.join(ROOT, 'server/handlers/zzz_hero_growth'));
  const st = S.makeState(); S.setState(st);
  st.tools[110201] = 3; st.attr.gold = 1e8; st.attr.stone = 1e6; st.items[10630] = 5;
  const r = G.UpgradeNinjaTool([110201, '110201,110201']);
  const first = r && r.items && r.items[0];
  const ok = !!first && first.type === 13 && first.item_id === 110202 && (st.tools[110202] || 0) === 1 && r.items.length === 1 && st.tools[110201] === 0;
  console.log((ok ? 'PASS' : 'FAIL') + ' UpgradeNinjaTool reply món mới type 13 + vào túi: ' + JSON.stringify(r && r.items));
  if (ok) pass++; else { fail++; process.exitCode = 1; } }
// J420: ghép 1 phải ra ĐÚNG 1 (forge_box là thành phẩm, không phải quà thêm). Prod 25/11: Bộ đồ Ninja ra 2 món +1.
{ const G = require(path.join(ROOT, 'server/handlers/zzz_hero_growth'));
  const cases = [[122001, 122002, 'tools'], [120001, 120002, 'tools'], [100002, 10600, 'items']];
  for (const [src, out, bag] of cases) {
    const st = S.makeState(); S.setState(st);
    st.tools[src] = 5; st.attr.gold = 1e8; st.attr.stone = 1e6;
    const before = st[bag][out] || 0;
    const r = G.UpgradeNinjaTool([src, src + ',' + src]);
    const got = (st[bag][out] || 0) - before;
    const ok = r && r.items && r.items.length === 1 && got === 1 && st.tools[src] === 2 && !(bag === 'items' && st.tools[150001]);
    console.log((ok ? 'PASS' : 'FAIL') + ' J420 ghép ' + src + ' ra đúng 1 ' + out + ': +' + got + ' ' + JSON.stringify(r && (r.items || r)));
    if (ok) pass++; else { fail++; process.exitCode = 1; } } }
