// T137 — Công cụ đo cân bằng work/tools/balance/sim.js chạy bằng CHÍNH engine trận server.
// Không cần mock, không cần DB: engine nằm ở work/server/battle/vendor (bản sao client) và được
// engine_node nạp thẳng trong tiến trình.
//
// Chạy: node work/tools/tests/t137_balance_sim.js
const path = require('path');
const { execFileSync } = require('child_process');

const SIM = path.join(__dirname, '../balance/sim.js');
let pass = 0, fail = 0;
const check = (ok, msg) => {
  console.log((ok ? 'PASS  ' : 'FAIL  ') + msg);
  if (ok) pass += 1; else fail += 1;
};
// Chạy CLI thật (đúng đường người dùng gõ) và đọc dòng JSON.
const run = (args) => {
  const out = execFileSync(process.execPath, [SIM].concat(args), { encoding: 'utf8' });
  const line = out.trim().split('\n').filter(Boolean).pop();
  return JSON.parse(line);
};
const keys = ['winA', 'winB', 'draw', 'n', 'avgRounds', 'avgHpLeftA', 'avgHpLeftB', 'ms'];

// (a) gương 5×10460:17 vs chính nó, --swap, n=100 ⇒ winA trong 35..65% + mỗi trận < 200 ms.
{
  const r = run(['--a', '10460:17', '--b', '10460:17', '--n', '100', '--swap']);
  check(keys.every((k) => k in r) && r.winA + r.winB + r.draw === 100, 'a0 1 dòng JSON đủ trường, tổng trận = 100: ' + JSON.stringify(r));
  const pct = (r.winA / r.n) * 100;
  check(pct >= 35 && pct <= 65, 'a1 gương --swap winA = ' + pct.toFixed(1) + '% trong 35..65%');
  const avgMs = r.ms / r.n;
  check(avgMs < 200, 'a2 mỗi trận trung bình ' + avgMs.toFixed(1) + ' ms < 200 ms (tổng ' + r.ms + ' ms / ' + r.n + ')');
}

// (b) 5×10460:17 vs 5×10010:11 ⇒ winA ≥ 90%.
{
  const r = run(['--a', '10460:17', '--b', '10010:11', '--n', '40']);
  const pct = (r.winA / r.n) * 100;
  check(pct >= 90, 'b1 winA = ' + pct.toFixed(1) + '% ≥ 90% khi đối thủ phẩm bậc thấp hơn');
}

// (c) cùng seed chạy 2 lần ⇒ kết quả y hệt (trừ ms).
{
  const args = ['--a', '10460:17', '--b', '10010:11', '--n', '5', '--seed', '7'];
  const x = run(args), y = run(args);
  const strip = (r) => { const o = Object.assign({}, r); delete o.ms; return JSON.stringify(o); };
  check(strip(x) === strip(y), 'c1 cùng seed cho kết quả y hệt: ' + strip(x) + ' == ' + strip(y));
}

// (d) --scale 10010:atk=3 làm TĂNG tỉ lệ thắng của đội 10010 (đội B).
{
  const base = run(['--a', '10460:17', '--b', '10010:17', '--n', '40']);
  const scaled = run(['--a', '10460:17', '--b', '10010:17', '--n', '40', '--scale', '10010:atk=3']);
  const b0 = (base.winB / base.n) * 100, b1 = (scaled.winB / scaled.n) * 100;
  check(b1 > b0, 'd1 winB ' + b0.toFixed(1) + '% → ' + b1.toFixed(1) + '% khi 10010 atk×3');
}

console.log((fail ? 'FAIL' : 'PASS') + '  t137: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
