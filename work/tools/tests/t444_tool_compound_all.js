'use strict';
// J444 — Hợp thành tất cả trang bị (ninja tool) như ghép Đá: UpgradeNinjaTool [id, list, N].
// Chạy: node work/tools/tests/t444_tool_compound_all.js
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const S = require(path.join(ROOT, 'server/state'));
const G = require(path.join(ROOT, 'server/handlers/zzz_hero_growth'));
const cfg = {}; for (const t of S.CONFIG.ninja_tool) cfg[t.id] = t;
let pass = 0, fail = 0;
const check = (n, ok, info) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(info))); ok ? pass++ : fail++; };
const fresh = (src, n, gold, stone, extra) => { const st = S.makeState(); S.setState(st); st.tools[src] = n; st.attr.gold = gold; st.attr.stone = stone; Object.assign(st.items, extra || {}); return st; };
const L = (id) => id + ',' + id;
{ // 1. client cũ (2 tham số) ⇒ đúng 1 lần
  const src = 122001, c = cfg[src], per = c.forge_amount + 1;
  const st = fresh(src, per * 4, 1e9, 1e7); const r = G.UpgradeNinjaTool([src, L(src)]);
  check('client cũ ghép 1 lần', r.items.length === 1 && r.items[0].amount === 1 && st.tools[src] === per * 3 && r.count === 1, r); }
{ // 2. N=99, đủ 4 lần ⇒ 4, gộp 1 dòng amount 4, trừ vàng/KC ×4
  const src = 122001, c = cfg[src], per = c.forge_amount + 1;
  const st = fresh(src, per * 4 + 1, 1e9, 1e7); const out = Number(c.target_item);
  const r = G.UpgradeNinjaTool([src, L(src), 99]);
  check('N=99 ghép 4 lần, gộp quà', r.count === 4 && r.items.length === 1 && r.items[0].amount === 4 && st.tools[src] === 1 && (st.tools[out] || 0) >= 4
    && st.attr.gold === 1e9 - 4 * c.forge_coin && st.attr.stone === 1e7 - 4 * c.forge_stone, { r, left: st.tools[src], gold: st.attr.gold }); }
{ // 3. hết vàng giữa chừng ⇒ dừng, giữ lần đã ghép
  const src = 122001, c = cfg[src], per = c.forge_amount + 1;
  const st = fresh(src, per * 5, c.forge_coin * 2 + 1, 1e7); const r = G.UpgradeNinjaTool([src, L(src), 5]);
  check('hết vàng dừng ở 2 lần', r.count === 2 && st.tools[src] === per * 3 && st.attr.gold === 1, r); }
{ // 4. hết KC giữa chừng
  const src = 122001, c = cfg[src], per = c.forge_amount + 1;
  const st = fresh(src, per * 5, 1e9, c.forge_stone * 3); const r = G.UpgradeNinjaTool([src, L(src), 5]);
  check('hết KC dừng ở 3 lần', c.forge_stone > 0 && r.count === 3 && st.attr.stone === 0, r); }
{ // 5. lần đầu thiếu ⇒ lỗi như cũ, không trừ gì
  const src = 122001, c = cfg[src];
  const st = fresh(src, c.forge_amount, 1e9, 1e7); const r = G.UpgradeNinjaTool([src, L(src), 5]);
  check('thiếu món ⇒ lỗi, không trừ', !r.items && st.tools[src] === c.forge_amount && st.attr.gold === 1e9, r); }
{ // 6. món có forge_item (nguyên liệu phụ) ⇒ giới hạn theo nguyên liệu
  const t = S.CONFIG.ninja_tool.find((x) => String(x.forge_item) !== '0' && cfg[x.target_item] && x.forge_amount > 0);
  const [iid, inum] = String(t.forge_item).split(',').map(Number), per = t.forge_amount + 1;
  const st = fresh(t.id, per * 6, 1e10, 1e8, { [iid]: inum * 2 }); const r = G.UpgradeNinjaTool([t.id, L(t.id), 6]);
  check('nguyên liệu phụ giới hạn 2 lần (' + t.id + ')', r.count === 2 && st.items[iid] === 0 && st.tools[t.id] === per * 4, r); }
{ // 7. forge_box ra item (100002 → Tinh chất 10600) ⇒ gộp
  const src = 100002, c = cfg[src], per = c.forge_amount + 1;
  const st = fresh(src, per * 3, 1e9, 1e7); const before = st.items[10600] || 0; const r = G.UpgradeNinjaTool([src, L(src), 3]);
  check('forge_box ra item gộp ×3', r.count === 3 && r.items.length === 1 && r.items[0].amount === 3 && (st.items[10600] || 0) - before === 3, r); }
{ // 8. trần 999 + N rác
  const src = 122001; const st = fresh(src, 9, 1e9, 1e7); const r = G.UpgradeNinjaTool([src, L(src), 'abc']);
  check('N rác ⇒ 1 lần', r.count === 1, r); }
console.log('TOTAL PASS ' + pass + ' FAIL ' + fail);
process.exitCode = fail ? 1 : 0;
