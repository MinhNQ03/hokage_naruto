'use strict';
// J309 — đo A/B GIỮA CÁC TIẾN TRÌNH cho bench engine trận.
//
// VÌ SAO KHÔNG dùng 2 context engine trong 1 tiến trình: engine nạp bằng `new Function` nhưng vẫn chia sẻ trạng
// thái cấp tiến trình (prototype/global của V8, hàm dựng sẵn…). Đo thử: context thứ hai trong cùng tiến trình cho
// KẾT QUẢ KHÁC context đầu (cùng seed, cùng đội) ⇒ A/B trong 1 tiến trình vừa sai byte vừa sai giờ. Vì vậy mỗi
// biến thể chạy ở tiến trình RIÊNG, các biến thể được chạy XEN KẼ theo từng loại trận để nhiễu tải máy chia đều.
//
//   node work/tools/sim/bench_ab.js [--rounds=1] [--out=/tmp/j309m] [--cats=arena,dark] [--var=tên:ENV=1,ENV2=0 ...]
//
// Mặc định 3 biến thể: gốc (BATTLE_OPT=0) · N1 (tắt N2) · tất cả (đường production).
// Kết quả: bảng p50/p95 mỗi trận + % giảm so với biến thể đầu, JSON ghi ra <out>/summary.json.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const BENCH = path.join(__dirname, 'bench_engine.js');
const CASES = JSON.parse(fs.readFileSync(path.join(__dirname, 'j309_cases.json'), 'utf8'));

const argv = process.argv.slice(2);
const arg = (k, d) => { const a = argv.find((x) => x.startsWith('--' + k + '=')); return a === undefined ? d : a.split('=')[1]; };
const args = (k) => argv.filter((x) => x.startsWith('--' + k + '=')).map((x) => x.slice(k.length + 3));
const OUT = arg('out', '/tmp/j309m');
const ROUNDS = Number(arg('rounds', 1)) || 1;
const CATS = arg('cats', '') ? arg('cats', '').split(',') : Object.keys(CASES.cats);
const VARS = (args('var').length ? args('var') : ['gốc:BATTLE_OPT=0', 'N1:BATTLE_OPT_DEBUFF=0', 'tất cả:'])
  .map((s) => { const i = s.indexOf(':'); return { ten: s.slice(0, i), env: s.slice(i + 1) }; });

const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const pct = (a, b) => Math.round(100 * (1 - b / a));

fs.mkdirSync(OUT, { recursive: true });
const ket = {};
for (const c of CATS) ket[c] = VARS.map(() => ({ ms: [], luot: [] }));

// XEN KẼ: vòng ngoài là loại trận, vòng trong là biến thể ⇒ mọi biến thể của 1 loại chạy sát nhau.
for (let r = 0; r < ROUNDS; r++) {
  for (const c of CATS) {
    VARS.forEach((v, i) => {
      const jf = path.join(OUT, 'v' + i + '_' + c + '_r' + r + '.json');
      const env = Object.assign({}, process.env);
      // ép mọi cờ BATTLE_OPT* về rỗng trước, rồi đặt cờ của biến thể này (tránh cờ thừa từ shell).
      for (const k of Object.keys(env)) if (k.startsWith('BATTLE_OPT')) delete env[k];
      for (const kv of v.env.split(',').filter(Boolean)) { const j = kv.indexOf('='); env[kv.slice(0, j)] = kv.slice(j + 1); }
      execFileSync(process.execPath, [BENCH, '--cats=' + c, '--json=' + jf], { env, stdio: ['ignore', 'ignore', 'inherit'] });
      const j = JSON.parse(fs.readFileSync(jf, 'utf8')).cats[c];
      ket[c][i].ms.push.apply(ket[c][i].ms, j.ms);
      ket[c][i].luot.push(j.luot.p50);
      console.log('  ' + c + ' · ' + v.ten + ' · vòng ' + (r + 1) + ' → p50 ' + j.van.p50 + 'ms  RSS ' + j.mem.rssMB + 'MB');
    });
  }
}

const rows = [];
console.log('\nloại        ' + VARS.map((v) => v.ten.padEnd(16)).join('') + ' giảm p50 (so biến thể đầu)');
for (const c of CATS) {
  const st = ket[c].map((x) => ({ p50: Math.round(q(x.ms, 0.5)), p95: Math.round(q(x.ms, 0.95)), luot: Math.round(q(x.luot, 0.5)), n: x.ms.length }));
  const base = st[0].p50;
  rows.push({ cat: c, label: CASES.cats[c].label, st, giam: st.map((s) => pct(base, s.p50)), giamP95: st.map((s) => pct(st[0].p95, s.p95)) });
  console.log(c.padEnd(11) + st.map((s) => (s.p50 + '/' + s.p95).padEnd(16)).join('') + ' ' +
    st.map((s, i) => (i === 0 ? '—' : pct(base, s.p50) + '%')).join(' · '));
}
fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify({ date: new Date().toISOString().slice(0, 16).replace('T', ' '), node: process.version, vars: VARS, rounds: ROUNDS, rows }, null, 1));
console.log('json ' + path.join(OUT, 'summary.json'));
