// J369 — ĐỔI NHANH sự kiện Đổi thưởng (types 15): ReceivedEventAward [15, id, N] đổi N lượt trong MỘT lệnh.
// Kiểm: trừ/trao đúng × N (vật phẩm + KC), cộng N lượt; quá lượt còn lại / thiếu đồ ⇒ lỗi và KHÔNG đổi dở dang;
// client cũ (không gửi N) vẫn đổi 1; reply có `exchanged`.
// Chạy: PGDATABASE=ninja_test node work/tools/tests/t369_exchange_quick.js
const fs = require('fs'), os = require('os'), path = require('path');
const PORTS = require('../ports');
const WSC = require('../ws_client');
const { Harness, sql } = require('../t7b_harness');
PORTS.testDatabase();
const WORK = path.join(__dirname, '../..');
let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + msg); if (!ok) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 't369-'));
const EV = path.join(tmp, 'events.json');
const base = JSON.parse(fs.readFileSync(path.join(WORK, 'server/data/events.json'), 'utf8'));
const mk = (id, cond, reward) => ({ id, kind: 240, types: 15, sort: 1, cycle: 'forever', from: 1704038400, to: 1924963140,
  title: 'Equip Exchange;T369 ' + id, content: 'T369', conditions: cond, rewards: [reward] });
base.events.push(mk(369001, '5;0;1,10430,3-4,0,10', { type: 1, item_id: 11010, amount: 2 }));   // 5 lượt, mỗi lượt 3 chìa + 10 KC
base.events.push(mk(369002, '99999;0;1,10430,3', { type: 1, item_id: 11010, amount: 1 }));
fs.writeFileSync(EV, JSON.stringify(base));

const H = new Harness({ schema: PORTS.schema('t369'), mockPort: PORTS.mockPort(69) });
const pg = (q, p) => sql(q, p, H.schema);
let sock;
const login = async (a) => { sock = await WSC.connect(H.mockPort); const r = await sock.ask('Login', [a[0], a[1], 1], 15000);
  if (!r.data || !r.data.player_id) throw Error('Login: ' + JSON.stringify(r)); return Number(r.data.player_id); };
const bag = async () => { const r = await sock.ask('BagInfo', [], 15000); const s = {};
  for (const row of Object.values((r.data || {}).items || {})) s[row.item_id] = (s[row.item_id] || 0) + Number(row.amount); return s; };
const stone = async () => Number((((await sock.ask('PlayerInfo', [], 8000)).data || {}).player_attr || {}).stone) || 0;
const used = async (id) => { const r = await sock.ask('GetAllEventsProcess', [], 8000);
  const row = (((r.data || {}).process_list) || []).find((x) => Number(x.event_id) === id); return row ? Number(row.process) || 0 : 0; };
const claim = (id, n) => sock.ask('ReceivedEventAward', n === undefined ? [15, id] : [15, id, n], 15000);
const snap = async (id) => { const b = await bag(); return { k: b[10430] || 0, r: b[11010] || 0, s: await stone(), u: await used(id) }; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

(async () => {
  try {
    await H.prepare(); await H.startMock({ GAME_EVENTS_FILE: EV });
    const u = 't369_' + Date.now();
    const a = await (await fetch(H.mock + '/auth?api=signup', { method: 'POST', body: JSON.stringify([u, 'pw_t369']) })).json();
    if (!Array.isArray(a) || !a[0]) throw Error('signup ' + JSON.stringify(a));
    const cid = await login(a); sock.close(); await sleep(1500);
    await pg('DELETE FROM character_items WHERE character_id=$1 AND item_id IN (10430,11010)', [cid]);
    await pg('INSERT INTO character_items(character_id,item_id,amount) VALUES ($1,10430,20)', [cid]);
    await pg('UPDATE characters SET stone=100 WHERE id=$1', [cid]);
    await login(a);
    let s0 = await snap(369001);
    check(s0.k === 20 && s0.r === 0 && s0.s === 100 && s0.u === 0, '(a) đầu: 20 chìa, 100 KC, 0 lượt — ' + JSON.stringify(s0));

    let r = await claim(369001, 4), s1 = await snap(369001);
    check(!r.error && !r.timeout && (r.data || {}).exchanged === 4, '(b) đổi nhanh ×4 thành công, reply exchanged=4 — ' + JSON.stringify(r.error || (r.data || {}).exchanged));
    check(s1.k === 8 && s1.s === 60 && s1.r === 8 && s1.u === 4, '(b) ×4: -12 chìa, -40 KC, +8 rương, lượt 4 — ' + JSON.stringify(s1));

    r = await claim(369001, 2); let s2 = await snap(369001);
    check(!!(r.error || r.timeout) && /còn 1 lượt/.test(String((r.error || {}).msg || '')), '(c) xin ×2 khi còn 1 lượt ⇒ lỗi nêu số lượt — ' + JSON.stringify(r.error));
    check(same(s2, s1), '(c) lỗi ⇒ KHÔNG đổi dở dang (túi/KC/lượt giữ nguyên)');

    r = await claim(369001); let s3 = await snap(369001);
    check(!r.error && !r.timeout && s3.k === 5 && s3.s === 50 && s3.r === 10 && s3.u === 5, '(d) client cũ (không gửi N) ⇒ đổi đúng 1 lượt — ' + JSON.stringify(s3));
    r = await claim(369001, 1);
    check(!!(r.error || r.timeout), '(d) hết lượt ⇒ lỗi');

    // Thiếu đồ cho N lượt: có 5 chìa, mỗi lượt 3 ⇒ ×2 cần 6.
    let t0 = await snap(369002);
    r = await claim(369002, 2); let t1 = await snap(369002);
    check(!!(r.error || r.timeout) && /6/.test(String((r.error || {}).msg || '')), '(e) ×2 cần 6 chìa khi có 5 ⇒ lỗi báo đúng số cần cho N lượt — ' + JSON.stringify(r.error));
    check(same(t1, t0), '(e) thiếu đồ ⇒ không trừ gì');
    r = await claim(369002, 1); let t2 = await snap(369002);
    check(!r.error && t2.k === 2 && t2.r === t0.r + 1 && t2.u === 1, '(e) ×1 vẫn đổi được — ' + JSON.stringify(t2));

    r = await claim(369002, 99999); let t3 = await snap(369002);
    check(!!(r.error || r.timeout) && same(t3, t2), '(f) số lượng vô lý (99999 ⇒ kẹp 999) thiếu đồ ⇒ lỗi, không đổi');
    r = await claim(369002, -5); let t4 = await snap(369002);
    check(!!(r.error || r.timeout) && same(t4, t3), '(f) N âm ⇒ coi là 1, thiếu đồ (2 chìa < 3) ⇒ lỗi, không đổi');
  } catch (e) { console.log('FAIL  ngoại lệ: ' + (e && e.stack || e)); fails++; }
  finally {
    try { if (sock) sock.close(); await H.stopMock(); await H.stopAdmin(); await sql('DROP SCHEMA IF EXISTS ' + H.schema + ' CASCADE'); } catch (e) { console.log('dọn lỗi: ' + e.message); }
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* bỏ qua */ }
  }
  console.log((fails ? 'FAIL' : 'OK') + ' t369_exchange_quick: ' + fails + ' phép kiểm đỏ');
  process.exit(fails ? 1 : 0);
})();
