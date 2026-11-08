'use strict';
// T45: engine trận client chạy trong Node thuần — kết quả + biên bản phải TRÙNG golden sinh từ client thật
// (tools/battle/t45_golden_gen.js). Chạy: node work/tools/tests/t45_engine_node.js [--bench]
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const engine = require('../../server/battle/engine_node.js');
const CASES = require('./t45_cases').allCases();
const golden = JSON.parse(fs.readFileSync(path.join(__dirname, '../reports/T45/golden.json'), 'utf8'));
const sha = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);
let fail = 0;
for (let i = 0; i < CASES.length; i++) {
  const c = CASES[i], g = golden[i];
  const t = process.cpuUsage(); const r = engine.simulate({ atk: c.atk, def: c.def, seed: c.seed });
  const cpu = (process.cpuUsage(t).user + process.cpuUsage(t).system) / 1000;
  const same = r.replayJson === g.json && r.result === g.result;
  if (!same) fail++;
  console.log((same ? 'OK  ' : 'FAIL') + ' ' + c.name + ' result=' + r.result + ' hash=' + sha(r.replayJson) + (same ? '' : ' golden=' + sha(g.json)) + ' cpu=' + cpu.toFixed(0) + 'ms');
}
console.log(fail ? fail + ' lệch' : 'TẤT CẢ KHỚP (' + CASES.length + ' trận, thắng+thua)');
process.exit(fail ? 1 : 0);
