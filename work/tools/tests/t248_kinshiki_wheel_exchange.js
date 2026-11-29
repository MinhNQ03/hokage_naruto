// T248 — Kinshiki ra mắt: (a) vòng KC thay Hồn Jigen 21050 bằng Hồn Kinshiki 21070; (b) spec Spin Exchange áp kiểu
// "append" lên bản sao events.json: 4 mục mới (id 220097..220100 < 220101 ⇒ client sắp ID tăng ⇒ đứng đầu), 54 mục cũ giữ nguyên,
// chạy lần 2 không thêm trùng; (c) đổi thật qua WebSocket (ReceivedEventAward).
// Chạy: PGDATABASE=ninja_test node work/tools/tests/t248_kinshiki_wheel_exchange.js > /tmp/t248.out; tail -3 /tmp/t248.out
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const PORTS = require('../ports');
const WSC = require('../ws_client');
const { Harness, sql } = require('../t7b_harness');
PORTS.testDatabase();
const WORK = path.join(__dirname, '../..');
const SPEC = path.join(WORK, 'deploy/events/spin_exchange.json');
const SCRIPT = path.join(WORK, 'deploy/events/set_recharge_tiers.py');
const wheel = require('../../server/data/lucky_wheels.json');
const spec = JSON.parse(fs.readFileSync(SPEC, 'utf8'));
let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + msg); if (!ok) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// (a) vòng KC (tab 2)
const cells = ((wheel.rings.find((r) => Number(r.tab) === 2)) || {}).cells || [];
const k = cells.filter((c) => Number(c.item_id) === 21070);
check(k.length === 5 && k.every((c) => Number(c.amount) === 10 && Number(c.item_type) === 1 && c.name === 'Hồn Kinshiki') && !cells.some((c) => Number(c.item_id) === 21050),
  '(a) vòng KC: 5 ô Hồn Kinshiki 21070 x10, không còn 21050');
check([31601, 31602, 31603, 31604, 31605].every((id) => cells.filter((c) => Number(c.item_id) === id).length === 1) && cells.filter((c) => Number(c.item_id) === 10430).length === 2 && cells.length === 12,
  '(a) 5 ô mảnh 31601-31605 + 2 ô chìa khóa giữ nguyên (12 ô)');

// (b) dựng bản sao: cây work/server/data + events_schema.js + symlink decoded (script tìm schema cạnh file)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 't248_'));
fs.mkdirSync(path.join(tmp, 'work/server/data'), { recursive: true });
fs.copyFileSync(path.join(WORK, 'server/events_schema.js'), path.join(tmp, 'work/server/events_schema.js'));
fs.copyFileSync(path.join(WORK, 'server/lb_ids.js'), path.join(tmp, 'work/server/lb_ids.js')); // events_schema cần (J287)
for (const f of ['config_patched.js', 'balance_patch.js', 'balance_patch.json']) fs.copyFileSync(path.join(WORK, 'server', f), path.join(tmp, 'work/server', f)); // J445c: events_schema đọc ConfigData đã vá
fs.symlinkSync(path.join(WORK, 'decoded'), path.join(tmp, 'work/decoded'));
const EV = path.join(tmp, 'work/server/data/events.json');
fs.copyFileSync(path.join(WORK, 'server/data/events.json'), EV);
const run = (specFile) => execFileSync('python3', ['-I', SCRIPT, specFile, '--file=' + EV], { encoding: 'utf8' });
const oldSpec = Object.assign({}, spec, { tiers: spec.tiers.filter((t) => t.id === undefined) });
delete oldSpec.mode;
fs.writeFileSync(path.join(tmp, 'old_spec.json'), JSON.stringify(oldSpec));
const load = () => JSON.parse(fs.readFileSync(EV, 'utf8')).events;
run(path.join(tmp, 'old_spec.json'));
const before = load().filter((e) => Number(e.kind) === 220);
check(before.length === 54 && before[0].id === 220101, '(b) nền: 54 mục cũ 220101..220154 (kiểu cũ)');
run(SPEC);
const after = load().filter((e) => Number(e.kind) === 220);
const byId = Object.fromEntries(after.map((e) => [e.id, e]));
check(after.length === 58 && before.every((e) => JSON.stringify(byId[e.id]) === JSON.stringify(e)), '(b) 54 mục cũ giữ nguyên id/nội dung/sort, tổng 58');
const want = [[220097, '99999;0;1,21070,10', '10 Kinshiki (Souls)', 20850, 10], [220098, '99999;0;1,21070,50', '50 Kinshiki (Souls)', 20850, 50],
  [220099, '99999;0;1,20850,10', '10 Shukaku Gaara (Souls)', 21050, 10], [220100, '99999;0;1,20850,50', '50 Shukaku Gaara (Souls)', 21050, 50]];
check(want.every(([id, cond, label, item, amt]) => { const e = byId[id]; return e && e.conditions === cond && e.title === 'Spin Exchange;' + label && e.types === 15
  && e.rewards.length === 1 && e.rewards[0].type === 1 && e.rewards[0].item_id === item && e.rewards[0].amount === amt; }), '(b) 4 mục mới đúng cond/rewards/label');
check(Math.min(...after.map((e) => e.id)) === 220097 && after.filter((e) => e.id < 220101).length === 4, '(b) 4 mục mới có ID nhỏ nhất kind ⇒ đứng đầu (client sắp ID tăng)');
const snap = fs.readFileSync(EV, 'utf8');
const out2 = run(SPEC);
check(fs.readFileSync(EV, 'utf8') === snap && /không có mục mới/.test(out2), '(b) chạy lần 2 idempotent, file không đổi');

// (c) đổi thật
const H = new Harness({ schema: PORTS.schema('t248'), mockPort: PORTS.mockPort(48) });
const pg = (q, p) => sql(q, p, H.schema);
let sock;
const login = async (a) => { sock = await WSC.connect(H.mockPort); const r = await sock.ask('Login', [a[0], a[1], 1], 15000);
  if (!r.data || !r.data.player_id) throw Error('Login: ' + JSON.stringify(r)); return Number(r.data.player_id); };
const bag = async () => { const r = await sock.ask('BagInfo', [], 15000); const s = {};
  for (const row of Object.values((r.data || {}).items || {})) s[row.item_id] = (s[row.item_id] || 0) + Number(row.amount); return s; };
const claim = (id) => sock.ask('ReceivedEventAward', [15, id], 15000);
const used = async (id) => { const r = await sock.ask('GetAllEventsProcess', [], 8000); const row = (((r.data || {}).process_list) || []).find((x) => Number(x.event_id) === id);
  return row ? JSON.stringify(row) : ''; };
(async () => {
  try {
    await H.prepare(); await H.startMock({ GAME_EVENTS_FILE: EV });
    const u = 't248_' + Date.now();
    const a = await (await fetch(H.mock + '/auth?api=signup', { method: 'POST', body: JSON.stringify([u, 'pw_t248']) })).json();
    if (!Array.isArray(a) || !a[0]) throw Error('signup ' + JSON.stringify(a));
    const cid = await login(a); sock.close(); await sleep(1500);
    await pg('DELETE FROM character_items WHERE character_id=$1 AND item_id IN (21070,20850,21050,21030)', [cid]);
    await pg('INSERT INTO character_items(character_id,item_id,amount) VALUES ($1,21070,10),($1,21030,10)', [cid]);
    await login(a);
    const b0 = await bag();
    check(b0[21070] === 10 && !b0[20850], '(c) túi đầu: 10 Kinshiki, 0 Gaara');
    const evRaw = ((await sock.ask('GetAllEvents', [], 8000)).data || {}).events || [];
    const ev = Array.isArray(evRaw) ? evRaw : [].concat(...Object.values(evRaw).map((v) => (Array.isArray(v) ? v : [])));
    check([220097, 220098, 220099, 220100].every((id) => ev.some((e) => Number(e.id) === id)), '(c) GetAllEvents gửi cả 4 mục mới');
    let r = await claim(220098);
    check(!!(r.error || r.timeout), '(c) mục 50 Kinshiki khi chỉ có 10 ⇒ lỗi');
    let b = await bag();
    check(b[21070] === 10 && !b[20850], '(c) đổi lỗi không đổi túi');
    const oldBefore = await used(220102);
    r = await claim(220097); b = await bag();
    check(!r.error && !r.timeout && !b[21070] && b[20850] === 10, '(c) mục (a): -10 Kinshiki +10 Gaara (túi: K=' + b[21070] + ' G=' + b[20850] + ')');
    r = await claim(220097);
    check(!!(r.error || r.timeout), '(c) đổi lại khi hết Kinshiki ⇒ lỗi');
    r = await claim(220099); b = await bag();
    check(!r.error && !r.timeout && !b[20850] && b[21050] === 10, '(c) mục (c): -10 Gaara +10 Jigen (túi: G=' + b[20850] + ' J=' + b[21050] + ')');
    check(b[21030] === 10 && (await used(220102)) === oldBefore, '(c) mục cũ 220102 và đồ khác không bị ảnh hưởng');
    // (d) tỉ lệ vòng KC tính từ trọng số (J338 19/11): hồn 20 / mảnh 72 / chìa 8; tab 1,3 đều
    { const sh = (t) => { const cs = wheel.rings.find((r) => Number(r.tab) === t).cells; const tot = cs.reduce((a, c) => a + c.weight, 0);
        const g = (f) => 100 * cs.filter(f).reduce((a, c) => a + c.weight, 0) / tot; return { cs, g }; };
      const k = sh(2);
      const hon = k.g((c) => c.item_id === 21070), manh = k.g((c) => c.item_id >= 31601 && c.item_id <= 31605), chia = k.g((c) => c.item_id === 10430);
      check(hon >= 19.5 && hon <= 20.5 && manh >= 71.5 && manh <= 72.5 && chia >= 7.5 && chia <= 8.5, '(d) tỉ lệ KC hồn/mảnh/chìa = ' + hon.toFixed(1) + '/' + manh.toFixed(1) + '/' + chia.toFixed(1));
      { const k1 = k.cs.find((c) => c.item_id === 10430 && c.amount === 1), k2 = k.cs.find((c) => c.item_id === 10430 && c.amount === 2), tot = k.cs.reduce((x, c) => x + c.weight, 0);
        check(k1 && k2 && k2.weight / tot < k1.weight / tot && (k1.weight + k2.weight) / tot === 8 / 100 && tot === 100, '(d) chìa x2 (' + (k2 && k2.weight) + '/' + tot + ') < chìa x1 (' + (k1 && k1.weight) + '/' + tot + '), tổng 8/100'); }
      check([1, 3].every((t) => sh(t).cs.every((c) => c.weight === 1)), '(d) tab 1 và 3 vẫn chia đều'); }
  } catch (e) { console.log('FAIL  ngoại lệ: ' + (e && e.stack || e)); fails++; }
  finally {
    try { if (sock) sock.close(); await H.stopMock(); await H.stopAdmin(); await sql('DROP SCHEMA IF EXISTS ' + H.schema + ' CASCADE'); } catch (e) { console.log('dọn lỗi: ' + e.message); }
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* bỏ qua */ }
  }
  console.log((fails ? 'FAIL' : 'OK') + ' t248_kinshiki_wheel_exchange: ' + fails + ' phép kiểm đỏ');
  process.exit(fails ? 1 : 0);
})();
