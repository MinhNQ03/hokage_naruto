// J400 — NỢ MẢNH SR: còn misc.srDebt ⇒ đổi mảnh SR 150→100/lượt, nợ -50; hết nợ về 150; dòng khác không đổi.
// (khung từ t369) ĐỔI NHANH sự kiện Đổi thưởng (types 15): ReceivedEventAward [15, id, N] đổi N lượt trong MỘT lệnh.
// Kiểm: trừ/trao đúng × N (vật phẩm + KC), cộng N lượt; quá lượt còn lại / thiếu đồ ⇒ lỗi và KHÔNG đổi dở dang;
// client cũ (không gửi N) vẫn đổi 1; reply có `exchanged`.
// Chạy: PGDATABASE=ninja_test node work/tools/tests/t400_exchange_quick.js
const fs = require('fs'), os = require('os'), path = require('path');
const PORTS = require('../ports');
const WSC = require('../ws_client');
const { Harness, sql } = require('../t7b_harness');
PORTS.testDatabase();
const WORK = path.join(__dirname, '../..');
let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + msg); if (!ok) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 't400-'));
const EV = path.join(tmp, 'events.json');
const base = JSON.parse(fs.readFileSync(path.join(WORK, 'server/data/events.json'), 'utf8'));
const mk = (id, cond, reward) => ({ id, kind: 240, types: 15, sort: 1, cycle: 'forever', from: 1704038400, to: 1924963140,
  title: 'Equip Exchange;T369 ' + id, content: 'T369', conditions: cond, rewards: [reward] });
base.events.push(mk(400001, '99999;0;1,10430,100', { type: 1, item_id: 31701, amount: 150 }));   // mảnh SR
base.events.push(mk(400002, '99999;0;1,10430,100', { type: 1, item_id: 11010, amount: 2 }));     // không phải mảnh SR
fs.writeFileSync(EV, JSON.stringify(base));

const H = new Harness({ schema: PORTS.schema('t400'), mockPort: PORTS.mockPort(40) });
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
const snap = async () => { const b = await bag(); return { k: b[10430] || 0, f: b[31701] || 0, r: b[11010] || 0 }; };
const shown = async (id) => { const r = await sock.ask('GetAllEvents', [], 8000);
  for (const rows of Object.values((r.data || {}).events || {})) for (const e of rows) if (Number(e.id) === id) return e.items; return null; };
const debt = async (cid) => Number((await pg("SELECT data->'misc'->>'srDebt' AS d FROM characters WHERE id=$1", [cid]))[0].d) || 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

(async () => {
  try {
    await H.prepare(); await H.startMock({ GAME_EVENTS_FILE: EV });
    const u = 't400_' + Date.now();
    const a = await (await fetch(H.mock + '/auth?api=signup', { method: 'POST', body: JSON.stringify([u, 'pw_t400']) })).json();
    if (!Array.isArray(a) || !a[0]) throw Error('signup ' + JSON.stringify(a));
    const cid = await login(a);
    check((await shown(400001)) === '1,31701,150', '(a) không nợ: thấy 150 mảnh — ' + await shown(400001));
    sock.close(); await sleep(1500);
    await pg('DELETE FROM character_items WHERE character_id=$1 AND item_id IN (10430,31701,11010)', [cid]);
    await pg('INSERT INTO character_items(character_id,item_id,amount) VALUES ($1,10430,1000)', [cid]);
    await pg(`UPDATE characters SET data=jsonb_set(data,'{misc,srDebt}','120'::jsonb,true) WHERE id=$1`, [cid]);
    await login(a);
    check((await shown(400001)) === '1,31701,100', '(b) còn nợ: thấy 100 mảnh — ' + await shown(400001));
    check((await shown(400002)) === '1,11010,2', '(b) dòng không phải mảnh SR giữ nguyên — ' + await shown(400002));
    let r = await claim(400001, 1), s = await snap();
    check(!r.error && s.f === 100 && s.k === 900, '(c) đổi ×1 khi nợ 120 ⇒ +100 mảnh — ' + JSON.stringify(s));
    r = await claim(400002, 1); s = await snap();
    check(!r.error && s.r === 2, '(c) dòng khác vẫn đủ quà — ' + JSON.stringify(s));
    r = await claim(400001, 2); s = await snap();
    check(!r.error && s.f === 100 + 230, '(d) ×2 khi nợ 70 ⇒ 300-70 = +230 mảnh — ' + JSON.stringify(s));
    check((await shown(400001)) === '1,31701,150', '(e) hết nợ: thấy lại 150 — ' + await shown(400001));
    r = await claim(400001, 1); s = await snap();
    check(!r.error && s.f === 330 + 150, '(e) hết nợ ⇒ +150 mảnh — ' + JSON.stringify(s));
    sock.close(); await sleep(1500);
    check((await debt(cid)) === 0, '(f) nợ lưu DB = 0');
  } catch (e) { console.log('FAIL  ngoại lệ: ' + (e && e.stack || e)); fails++; }
  finally {
    try { if (sock) sock.close(); await H.stopMock(); await H.stopAdmin(); await sql('DROP SCHEMA IF EXISTS ' + H.schema + ' CASCADE'); } catch (e) { console.log('dọn lỗi: ' + e.message); }
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* bỏ qua */ }
  }
  console.log((fails ? 'FAIL' : 'OK') + ' t400_sr_debt: ' + fails + ' phép kiểm đỏ');
  process.exit(fails ? 1 : 0);
})();
