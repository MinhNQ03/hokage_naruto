#!/usr/bin/env node
'use strict';
// T174 — ĐIỂM DANH BÙ (zz_events.js SignInMakeup + tunables signin.makeup_*), chạy trên slot click:
//   bash work/tools/click/env.sh up 5 && node work/tools/tests/t174_signin_makeup.js --slot 5
// Luật (meta_classic_premium.md §3.5, người dùng giao chốt 13/11): chỉ bù ngày lỡ của tháng này từ ngày tạo nhân vật,
// phải điểm danh hôm nay trước, ≤ makeup_per_week lần/tuần, lần 1 miễn phí rồi vàng ×2 từ makeup_gold, mỗi lần bù
// nhận dòng count+1 (nhân đôi VIP như SignIn). Kiểm bằng DB: hứa = nhận (vàng/KC/túi đúng delta).
const lib = require('../click/lib.js');
const CONF = require('../../decoded/res_vn/res/ConfigData.json');
const A = process.argv.slice(2);
const slot = Number(A[A.indexOf('--slot') + 1]) || Number(process.env.CLICK_SLOT) || 5;
const c = lib.cfg(slot);
let pass = 0, fail = 0;
const ok = (cond, name, extra) => { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name + (extra ? ' :: ' + extra : '')); } };
const fixture = require('../click/fixture.js');

(async () => {
  const acc = await fixture.build({ slot, lv: 30, gold: 1000000, guide: 'done' });
  const id = acc.character_id;
  const today = new Date().getDate();
  // Nhân vật "tạo từ đầu tháng" ⇒ lỡ (today-1) ngày. Ghi DB rồi đăng nhập lại để state nạp created_at mới.
  await lib.dbSql(c, "UPDATE characters SET created_at = date_trunc('month', now()) WHERE id=$1", [id]);
  await lib.sleep(1500);
  const snap = async () => {
    const a = (await lib.dbSql(c, 'SELECT gold, stone FROM characters WHERE id=$1', [id]))[0];
    const it = await lib.dbSql(c, 'SELECT item_id, amount FROM character_items WHERE character_id=$1', [id]);
    return { gold: Number(a.gold), stone: Number(a.stone), items: Object.fromEntries(it.map((r) => [Number(r.item_id), Number(r.amount)])) };
  };
  let { conn } = await lib.wsLogin(c, acc);
  const info0 = (await conn.ask('SignInInfo', [])).data || {};
  const m0 = info0.makeup || {};
  ok(m0.per_week === 3 && m0.missed === today - 1 && m0.cost === 0 && m0.signed_today === false,
    'SignInInfo.makeup: lỡ ' + (today - 1) + ' ngày, 3 lượt/tuần, lần đầu miễn phí', JSON.stringify(m0));
  const early = await conn.ask('SignInMakeup', []);
  ok(!!early.error && /điểm danh hôm nay/.test(early.error.msg || ''), 'chưa điểm danh hôm nay ⇒ từ chối', JSON.stringify(early.error || early.data));
  ok((await conn.ask('SignIn', [])).data, 'điểm danh hôm nay');
  conn.close(); await lib.sleep(2500);
  const month = new Date().getMonth() + 1;
  const row = (k) => CONF.sign_in.find((r) => r.month === month && r.day === k);
  const expectCost = [0, 50000, 100000];
  for (let i = 0; i < 3; i++) {
    const before = await snap();
    ({ conn } = await lib.wsLogin(c, acc));
    const r = await conn.ask('SignInMakeup', []);
    conn.close(); await lib.sleep(2500);
    const after = await snap();
    const d = r.data || {};
    const want = row(2 + i);
    ok(!r.error && d.day === 1 + i && d.row === 2 + i && d.cost === expectCost[i], 'bù lần ' + (i + 1) + ': ngày ' + (1 + i) + ', dòng ' + (2 + i) + ', giá ' + expectCost[i], JSON.stringify(r.error || d));
    let dGold = after.gold - before.gold, dStone = after.stone - before.stone, good;
    if (want.item_type === 1) good = (after.items[want.item_id] || 0) - (before.items[want.item_id] || 0) === want.amount && dStone === 0;
    else if (want.item_type === 5) good = dStone === want.amount;
    else good = true;
    ok(dGold === -expectCost[i] && good, 'bù lần ' + (i + 1) + ': vàng ' + (-expectCost[i]) + ' + quà dòng ' + (2 + i) + ' về túi', JSON.stringify({ dGold, dStone, want }));
  }
  ({ conn } = await lib.wsLogin(c, acc));
  const over = await conn.ask('SignInMakeup', []);
  ok(!!over.error && /đủ 3 lần/.test(over.error.msg || ''), 'lần 4 trong tuần ⇒ từ chối, không trừ gì', JSON.stringify(over.error || over.data));
  const info1 = (await conn.ask('SignInInfo', [])).data || {};
  ok((info1.days || []).length === 4 && info1.makeup.used === 3 && info1.makeup.left === 0 && info1.makeup.missed === today - 4,
    'đăng nhập lại: 4 ngày đã điểm danh, lượt tuần 3/3 lưu bền', JSON.stringify(info1));
  conn.close();
  // Nhân vật mới tạo hôm nay: không có ngày lỡ (không bù được ngày trước khi tạo).
  const fresh = await fixture.build({ slot, lv: 10, guide: 'done' });
  const f = await lib.wsLogin(c, fresh);
  const fi = (await f.conn.ask('SignInInfo', [])).data || {};
  ok(fi.makeup && fi.makeup.missed === 0, 'nhân vật tạo hôm nay: 0 ngày lỡ', JSON.stringify(fi.makeup));
  f.conn.close();
  console.log('TỔNG: ' + pass + ' PASS / ' + fail + ' FAIL');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('LỖI', e && e.stack || e); process.exit(1); });
