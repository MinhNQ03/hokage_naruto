'use strict';
// T267: 6P Naruto (10810) + Lone Wolf Sasuke (10940) có đủ 2 skill thiên phú (ô 11/12) của bản gốc 1.0.3.74.
// Số liệu skill phải = bản gốc (chỉ chữ được dịch); hero trỏ đúng skill; skill_effect + hiệu ứng 30815 có.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../..');
const patch = JSON.parse(fs.readFileSync(path.join(root, 'server/balance_patch.json'), 'utf8'));
const base = JSON.parse(fs.readFileSync(path.join(root, 'decoded/res_vn/res/ConfigData.json'), 'utf8'));
const cfg = require(path.join(root, 'server/balance_patch')).apply(JSON.parse(JSON.stringify(base)), patch);
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
const H = {}; cfg.hero.forEach((r) => (H[r.id] = r));
const S = {}; cfg.skill.forEach((r) => (S[r.id] = r));
const want = { 10810: [40811, 40812], 10940: [40941, 40942] };
for (const id in want) {
  ok(H[id].skill_id_11 === want[id][0] && H[id].skill_id_12 === want[id][1], 'hero ' + id + ' ô 11/12 = ' + want[id]);
  want[id].forEach((s) => ok(!!S[s], 'skill ' + s + ' có trong config'));
}
const orig = process.env.ORIG_CFG || path.join(process.env.HOME, 'Downloads/kinshiki_assets/ConfigData_en_1.0.3.74.json');
if (fs.existsSync(orig)) {
  const o = JSON.parse(fs.readFileSync(orig, 'utf8')); const O = {}; o.skill.forEach((r) => (O[r.id] = r));
  [40811, 40812, 40941, 40942].forEach((s) => {
    const bad = Object.keys(O[s]).filter((k) => typeof O[s][k] === 'number' && S[s][k] !== O[s][k]);
    ok(!bad.length, 'skill ' + s + ' số liệu = bản gốc' + (bad.length ? ' (lệch: ' + bad + ')' : ''));
    ok(/[àáạảãâăêôơưđ]/i.test(S[s].intro), 'skill ' + s + ' có chữ Việt');
  });
  const se = (id, ix) => cfg.skill_effect.some((r) => r.id === id && r.index === ix);
  ok(se(40811, 3) && se(40941, 8), 'skill_effect 40811#3, 40941#8 có');
} else console.log('SKIP so bản gốc (không có ' + orig + ')');
ok(fs.existsSync(path.join(root, 'client/res/character/skeleton_effect_30815.json')), 'hiệu ứng 30815 có trong client');
console.log('PASS=' + pass + ' FAIL=' + fail); process.exit(fail ? 1 : 0);
