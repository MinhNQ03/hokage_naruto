#!/usr/bin/env node
'use strict';
// T177 — GIỜ VÀNG (golden_hour.js): x rơi đồ ải khi thắng/quét trong khung giờ, trần lượt/ngày, chữ chạy, tắt được.
//   bash work/tools/click/env.sh up 5 && node work/tools/tests/t177_golden_hour.js --slot 5
// Đổi khung giờ qua API console (đúng đường admin: lưu + NOTIFY ⇒ game nạp lại không restart).
const lib = require('../click/lib.js');
const fixture = require('../click/fixture.js');
const A0 = process.argv.slice(2);
const slot = Number(A0[A0.indexOf('--slot') + 1]) || Number(process.env.CLICK_SLOT) || 5;
const c = lib.cfg(slot);
const ADMIN = 'http://127.0.0.1:' + (30000 + 100 * slot + 3);
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name + (extra ? ' :: ' + extra : '')); } };
let cookie = '';
async function adminLogin() {
  const r = await fetch(ADMIN + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'click_owner', password: 'click-owner-pass' }) });
  cookie = r.headers.getSetCookie().map((x) => x.split(';')[0]).join('; ');
}
async function tune(key, value) {
  const r = await fetch(ADMIN + '/api/tunables', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ key, value, reason: 'test T177' }) });
  if (!r.ok) throw new Error('tune ' + key + ': ' + r.status + ' ' + await r.text());
}
const CH = 50011; // ải thường đầu tiên: rơi 1–2 món/lượt (chapter.min/max_box_drop)
// LanternInfo nằm trong lib.PUSH (ask bỏ qua gói push) ⇒ nghe thẳng socket.
const lanternsOf = (conn) => new Promise((res) => {
  const on = (raw) => { let p; try { p = JSON.parse(raw.toString()); } catch (e) { return; } if (p.func_name === 'LanternInfo') { conn.ws.off('message', on); res((p.data || {}).lanterns || []); } };
  conn.ws.on('message', on); conn.ws.send(JSON.stringify({ func_name: 'LanternInfo', params: [] }));
  setTimeout(() => { conn.ws.off('message', on); res(null); }, 5000);
});

(async () => {
  await adminLogin();
  const h = new Date().getHours();
  await tune('golden_hour.w1_start', h); await tune('golden_hour.w1_end', h + 1);
  await tune('golden_hour.w2_start', 0); await tune('golden_hour.w2_end', 0);
  await tune('golden_hour.mul', 2); await tune('golden_hour.daily_cap', 2); await tune('golden_hour.enabled', 1);
  await lib.sleep(1500);
  const acc = await fixture.build({ slot, lv: 30, guide: 'done' });
  const { conn } = await lib.wsLogin(c, acc);
  const fight = async () => {
    const b = await conn.ask('BeforeFight', [CH, 1, '10070']);
    const a = await conn.ask('AfterFight', [b.data.sign, 1, 3]);
    return { before: b.data.items || [], after: (a.data || {}).items || [], err: a.error };
  };
  const bagOf = async () => Object.fromEntries((await lib.dbSql(c, 'SELECT item_id, amount FROM character_items WHERE character_id=$1', [acc.character_id])).map((r) => [Number(r.item_id), Number(r.amount)]));
  const lt = (await lanternsOf(conn)) || [];
  ok(lt.some((l) => /GIỜ VÀNG/.test(l.msg) && /x2/.test(l.msg)), 'chữ chạy báo Giờ Vàng x2 khi đang trong khung', JSON.stringify(lt.map((l) => l.msg)));
  const f1 = await fight(), f2 = await fight(), f3 = await fight();
  ok(f1.after.length > f1.before.length && f2.after.length > f2.before.length, 'trong Giờ Vàng: thắng ải ⇒ đồ nhận NHIỀU HƠN đồ bốc gốc (lượt 1, 2)', JSON.stringify([f1.before.length, f1.after.length, f2.before.length, f2.after.length]));
  ok(f3.after.length === f3.before.length, 'quá trần 2 lượt/ngày ⇒ lượt 3 không còn x', JSON.stringify([f3.before.length, f3.after.length]));
  // Hứa = nhận: túi tăng đúng bằng danh sách AfterFight trả về.
  await tune('golden_hour.daily_cap', 0); await lib.sleep(1200);
  conn.close(); await lib.sleep(2000);
  const bag0 = await bagOf();
  const s2 = await lib.wsLogin(c, acc);
  const b = await s2.conn.ask('BeforeFight', [CH, 1, '10070']);
  const a = await s2.conn.ask('AfterFight', [b.data.sign, 1, 3]);
  s2.conn.close(); await lib.sleep(2500);
  const bag1 = await bagOf();
  const want = {};
  for (const it of (a.data || {}).items || []) if (Number(it.type) === 1) want[it.item_id] = (want[it.item_id] || 0) + Number(it.amount || 1);
  const good = Object.keys(want).every((id) => (bag1[id] || 0) - (bag0[id] || 0) === want[id]);
  ok(a.data.items.length > b.data.items.length && good, 'trần 0 = không giới hạn; túi tăng ĐÚNG bằng danh sách đồ màn kết quả', JSON.stringify({ want, d: Object.keys(want).map((id) => (bag1[id] || 0) - (bag0[id] || 0)) }));
  // Tắt ⇒ như cũ, chữ chạy biến mất.
  await tune('golden_hour.enabled', 0); await lib.sleep(1200);
  const s3 = await lib.wsLogin(c, acc);
  const b3 = await s3.conn.ask('BeforeFight', [CH, 1, '10070']);
  const a3 = await s3.conn.ask('AfterFight', [b3.data.sign, 1, 3]);
  const lt3 = (await lanternsOf(s3.conn)) || [];
  ok(a3.data.items.length === b3.data.items.length && !lt3.some((l) => /GIỜ VÀNG/.test(l.msg)), 'tắt Giờ Vàng ⇒ rơi đồ như cũ, không còn chữ chạy', JSON.stringify([b3.data.items.length, a3.data.items.length]));
  // Ngoài khung giờ ⇒ không x.
  await tune('golden_hour.enabled', 1); await tune('golden_hour.w1_start', (h + 2) % 24); await tune('golden_hour.w1_end', Math.min(24, (h + 2) % 24 + 1)); await lib.sleep(1200);
  const isWeekendElite = false;
  const b4 = await s3.conn.ask('BeforeFight', [CH, 1, '10070']);
  const a4 = await s3.conn.ask('AfterFight', [b4.data.sign, 1, 3]);
  ok(isWeekendElite || a4.data.items.length === b4.data.items.length, 'ngoài khung giờ ⇒ ải thường không x', JSON.stringify([b4.data.items.length, a4.data.items.length]));
  // Thua ⇒ không nhận đồ, không tốn lượt x.
  const b5 = await s3.conn.ask('BeforeFight', [CH, 1, '10070']);
  const a5 = await s3.conn.ask('AfterFight', [b5.data.sign, 0, 0]);
  ok(((a5.data || {}).items || []).length === 0, 'thua ⇒ không có đồ', JSON.stringify(a5.data));
  s3.conn.close();
  // Trả mặc định cho slot.
  for (const [k, v] of [['golden_hour.w1_start', 12], ['golden_hour.w1_end', 13], ['golden_hour.w2_start', 20], ['golden_hour.w2_end', 22], ['golden_hour.daily_cap', 60]]) await tune(k, v);
  console.log('TỔNG: ' + pass + ' PASS / ' + fail + ' FAIL');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('LỖI', e && e.stack || e); process.exit(1); });
