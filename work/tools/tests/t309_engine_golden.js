'use strict';
// J309 — GOLDEN engine: kết quả trận + biên bản phải GIỐNG TỪNG BYTE sau mỗi lần tối ưu.
// Bộ ca = đúng bộ của bench_engine.js (j309_cases.json). golden.json sinh từ code GỐC (commit mốc ĐỎ,
// xem work/tools/reports/J309/README.md) — mỗi trận một sha256 của replayJson (biên bản đầy đủ) + result.
//
//   node work/tools/tests/t309_engine_golden.js            # kiểm (exit 1 nếu lệch 1 trận)
//   node work/tools/tests/t309_engine_golden.js --gen       # sinh lại golden (CHỈ khi đổi bộ ca)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const engine = require('../../server/battle/engine_node.js');
const CASES = require('../sim/j309_cases.json');
const GOLDEN = path.join(__dirname, '../reports/J309/golden.json');
const argv = process.argv.slice(2);
const GEN = argv.includes('--gen');
const QUIET = argv.includes('--quiet');
const N = Number((argv.find((x) => x.startsWith('--n=')) || '').split('=')[1]) || 1e9;

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const cats = Object.keys(CASES.cats);
const old = GEN || !fs.existsSync(GOLDEN) ? null : JSON.parse(fs.readFileSync(GOLDEN, 'utf8'));

const gen = {};
let total = 0, bad = 0;
for (const k of cats) {
  gen[k] = [];
  for (const run of CASES.cats[k].runs.slice(0, N)) {
    for (const seed of run.seeds) {
      const r = engine.simulate({ atk: CASES.teams[run.atk], def: CASES.teams[run.def], seed });
      const row = { seed, atk: run.atk, def: run.def, result: r.result, bytes: r.fightData.length, sha: sha(r.replayJson) };
      gen[k].push(row);
      total += 1;
      if (old) {
        const g = ((old.cats || {})[k] || []).find((x) => x.seed === seed);
        const ok = g && g.sha === row.sha && g.result === row.result;
        if (!ok) { bad += 1; console.log('FAIL ' + k + ' seed=' + seed + ' result=' + row.result + ' sha=' + row.sha.slice(0, 16) + (g ? ' golden=' + g.sha.slice(0, 16) + ' result=' + g.result : ' THIẾU golden')); }
        else if (!QUIET) console.log('OK   ' + k + ' seed=' + seed + ' result=' + row.result + ' bytes=' + row.bytes + ' sha=' + row.sha.slice(0, 16));
      }
    }
  }
}
if (GEN) {
  fs.mkdirSync(path.dirname(GOLDEN), { recursive: true });
  fs.writeFileSync(GOLDEN, JSON.stringify({ meta: { cases: 'work/tools/sim/j309_cases.json', battles: total,
    note: 'sinh từ commit gốc trước mọi tối ưu J309 (mốc ĐỎ)' }, cats: gen }, null, 1));
  console.log('ĐÃ SINH golden ' + GOLDEN + ' ' + total + ' trận');
  process.exit(0);
}
const want = old ? Object.keys(old.cats).reduce((n, k) => n + old.cats[k].length, 0) : 0;
console.log(bad ? bad + '/' + total + ' trận LỆCH (golden ' + want + ')' : 'TẤT CẢ KHỚP BYTE: ' + total + ' trận = golden ' + want);
process.exit(bad || total !== want ? 1 : 0);
