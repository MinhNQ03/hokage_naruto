// J448t: bot đứng TRÊN chủ server (DimSum) hoặc chủ không có trong bảng ⇒ mục tiêu top 5; dưới chủ ⇒ giữ mục tiêu người theo.
// Stub pool, không cần DB. node work/tools/tests/t448t_top5.js
const { pool } = require('../../server/db/config');
let board = {};
pool.query = async (sql) => /bot_owner/.test(sql) ? { rows: [{ id: 189 }, { id: 188 }] } : { rows: [{ b: board }] };
const R = require('../../server/bots/runner.js');
let ok = true; const check = (c, m) => { ok = ok && c; console.log(c ? 'PASS' : 'FAIL', m); };
(async () => {
  board = { 1: 500, 3: 189, 8: 190 };
  check(await R.top5Goal('arena', 8, 6) === 6, 'bot hạng 8 dưới DimSum hạng 3 ⇒ giữ mục tiêu người theo 6');
  check(await R.top5Goal('arena', 2, 0) === 5, 'bot hạng 2 trên DimSum ⇒ mục tiêu top 5 (người theo 0)');
  board = { 1: 500, 12: 189 };
  check(await R.top5Goal('arena', 9, 7) === 5, 'bot hạng 9 trên DimSum hạng 12, mục tiêu người theo 7 ⇒ 5');
  check(await R.top5Goal('arena', 9, 2) === 2, 'mục tiêu người theo đã cao hơn (2) ⇒ giữ 2');
  board = { 1: 500 };
  check(await R.top5Goal('dark', 40, 0) === 5, 'DimSum không có trong bảng Lôi Đài ⇒ cố top 5');
  check(await R.top5Goal('limited', 1e9, 3) === 3, 'bot chưa có hạng ⇒ giữ mục tiêu');
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error('LỖI', e.stack); process.exit(1); });
