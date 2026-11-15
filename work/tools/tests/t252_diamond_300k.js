// T252 — Diamond Spent: thêm mốc 300k KC (append, id tường minh). Chạy: node work/tools/tests/t252_diamond_300k.js | tail -15
// Biến T252_SPEC = đường dẫn spec thay thế (đối chứng âm với spec master).
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const WORK = path.join(__dirname, '../..');
const SPEC = process.env.T252_SPEC || path.join(WORK, 'deploy/events/diamond_spent.json');
const SCRIPT = path.join(WORK, 'deploy/events/set_recharge_tiers.py');
const spec = JSON.parse(fs.readFileSync(SPEC, 'utf8'));
let fails = 0;
const check = (ok, m) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + m); if (!ok) fails++; };
const T = spec.tiers, qty = (t, id) => { const r = t.rewards.find((x) => x.item_id === id); return r ? r.amount : 0; };
check(T.length === 10 && spec.mode === 'append', 'spec: 10 mốc, mode append');
check(T.every((t, i) => t.id === 1060101 + i), 'spec: id tường minh liên tục 1060101..1060110');
check(T.every((t, i) => i === 0 || t.value > T[i - 1].value), 'spec: mốc tăng dần');
const t3 = T[9] || {};
check(t3.value === 300000 && qty(t3, 10430) === 30 && [40106, 40206, 40306].every((i) => qty(t3, i) === 5) && t3.rewards.length === 4, 'spec: 300k = 30 chìa + 5x(40106,40206,40306)');
const t2 = T[8] || {};
check(t2.value === 200000 && qty(t2, 10430) === 20 && [40106, 40206, 40306].every((i) => qty(t2, i) === 3) && t2.rewards.length === 4, 'spec: 200k giữ nguyên 20 chìa + 3 bộ');
check(T.slice(6).every((t) => qty(t, 10430) === t.value / 10000 && [40106, 40206, 40306].every((i) => qty(t, i) === t.value / 50000 - 1)), 'spec: quy luật chìa=KC/10k, bộ=KC/50k-1 (100k..300k)');
// kịch bản trên bản sao
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 't252_'));
fs.mkdirSync(path.join(tmp, 'work/server/data'), { recursive: true });
fs.copyFileSync(path.join(WORK, 'server/events_schema.js'), path.join(tmp, 'work/server/events_schema.js'));
fs.symlinkSync(path.join(WORK, 'decoded'), path.join(tmp, 'work/decoded'));
const EV = path.join(tmp, 'work/server/data/events.json');
const base = JSON.parse(fs.readFileSync(path.join(WORK, 'server/data/events.json'), 'utf8'));
base.events = base.events.filter((e) => Number(e.kind) === 1060 || true);
const run = (sp, ...x) => execFileSync('python3', ['-I', SCRIPT, sp, '--file=' + EV, ...x], { encoding: 'utf8' });
const load = () => JSON.parse(fs.readFileSync(EV, 'utf8')).events.filter((e) => Number(e.kind) === 1060);
const reset = () => fs.writeFileSync(EV, JSON.stringify(base));
const prefix = (n) => { const o = Object.assign({}, spec, { tiers: T.slice(0, n) }); const f = path.join(tmp, 'p' + n + '.json'); fs.writeFileSync(f, JSON.stringify(o)); return f; };
const oldFull = (n) => { const o = Object.assign({}, spec, { tiers: T.slice(0, n).map((t) => { const c = Object.assign({}, t); delete c.id; return c; }) }); delete o.mode; const f = path.join(tmp, 'o' + n + '.json'); fs.writeFileSync(f, JSON.stringify(o)); return f; };
const tmpl = base.events.find((e) => Number(e.kind) === 1060);
check(!!tmpl, 'nền: có dòng tạm kind 1060 trong events.json');
for (const [name, n] of [['A', 9], ['C', 8]]) {
  reset(); run(oldFull(n)); // VPS dựng từ spec cũ (chế độ thay)
  const before = load(), snap = JSON.stringify(before);
  check(before.length === n && before[0].id === 1060101, name + ': nền ' + n + ' mốc cũ');
  const dry = run(SPEC, '--dry-run');
  check(load().length === n && new RegExp('giữ nguyên ' + n + ' dòng cũ, thêm ' + (10 - n) + ' mốc').test(dry), name + ': dry-run báo thêm ' + (10 - n) + ' mốc, không ghi');
  run(SPEC);
  const after = load(), by = Object.fromEntries(after.map((e) => [e.id, e]));
  check(after.length === 10 && before.every((e) => JSON.stringify(by[e.id]) === JSON.stringify(e)), name + ': các dòng cũ giữ nguyên, tổng 10');
  check(by[1060110] && by[1060110].conditions === '300000' && by[1060110].rewards[0].amount === 30 && (n === 8 ? by[1060109] && by[1060109].conditions === '200000' : true), name + ': 300k id 1060110' + (n === 8 ? ', 200k id 1060109' : ''));
  const s2 = fs.readFileSync(EV, 'utf8');
  check(/không có mục mới/.test(run(SPEC)) && fs.readFileSync(EV, 'utf8') === s2, name + ': lần 2 idempotent');
}
// B: chỉ có dòng tạm 1060001 (điều kiện "200")
reset();
const dryB = run(SPEC, '--dry-run');
check(/giữ nguyên 1 dòng cũ, thêm 10 mốc/.test(dryB), 'B: dry-run thêm 10 mốc');
run(SPEC);
const b = load();
check(b.length === 11 && b.some((e) => e.id === tmpl.id), 'B: dòng tạm ' + tmpl.id + ' KHÔNG bị xoá (còn lại cạnh 10 mốc) ⇒ xoá tay (xem T252.md)');
console.log(fails ? 'T252 FAIL ' + fails : 'T252 PASS');
process.exit(fails ? 1 : 0);
