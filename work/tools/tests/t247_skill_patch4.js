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
  30174: { var_1_base: 3, lauch_num: 2, var_2_effect: 5, time: 5000 },
  30175: { var_1_base: 1.8, var_2_base: 1.8, var_3_base: -0.6 },
  30341: { var_1_base: 1.6, var_3_effect: 39 },
  30342: { var_1_effect: 12, var_2_base: 500, time: 15000 },
  30343: { var_1_base: 1.5 }, 30344: { var_1_base: 1500, var_2_effect: 48 },
  30345: { var_1_base: 0.8, var_2_base: 0.8, var_3_effect: 21, time: 9000 },
  30481: { var_1_base: 1.8, var_2_effect: 5, time: 2000 },
  30482: { var_1_base: 1.4, var_3_base: -1500, time: 10000 },
  30483: { var_1_base: 1.6, time: 10000 },
  30484: { var_1_rat: 0.55, var_2_base: 3 }, 30485: { var_1_base: 3 },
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
console.log(`RESULT ${pass} pass, ${fail} fail`);
process.exitCode = fail ? 1 : 0;
