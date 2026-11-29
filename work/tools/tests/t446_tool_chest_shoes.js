'use strict';
// J446 — Rương nhẫn cụ phải ra giày/dây chuyền để nâng sao (người dùng 29/11):
//  · 11010 tiêu chuẩn: ra giày/dây chuyền XANH LÁ (130001/160001) + bản xanh dương (130101/160101).
//  · 11030 huyền thoại: ra bản XANH DƯƠNG + vẫn ra tím (130201/160201); tỉ lệ tím giữ ~12% (luật 15/11),
//    lượt 10 của "Mở 10" vẫn toàn tím (bể bảo đảm g52003).
//  · Phôi mở ra nâng sao được (UpgradeNinjaTool 130001 → 130002).
// Chạy: node work/tools/tests/t446_tool_chest_shoes.js > /tmp/t446.txt; tail -3 /tmp/t446.txt
const path = require('path');
const S = require(path.join(__dirname, '../../server/state'));
const handlers = require(path.join(__dirname, '../../server/rpc_handlers')).loadHandlers();
global.__player = S.attr; global.__currency = S.currency;
let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + msg); if (!ok) fails++; };
const q = {}; for (const r of S.CONFIG.ninja_tool) q[r.id] = Number(r.quality);

function openMany(itemId, times) {
  const got = {}; let purple = 0, total = 0, tenthPurple = 0, tenth = 0;
  for (let i = 0; i < times; i++) {
    S.items[itemId] = 10;
    const before = Object.assign({}, S.tools);
    const r = handlers.UseItem([itemId, 0, 10]);
    if (r && r.error) { check(false, 'UseItem ' + itemId + ' lỗi ' + JSON.stringify(r.error)); return null; }
    const list = (r.items || []).filter((x) => q[x.item_id]);
    list.forEach((x, k) => {
      got[x.item_id] = (got[x.item_id] || 0) + 1; total++;
      if (q[x.item_id] === 4) purple++;
      if (k === list.length - 1) { tenth++; if (q[x.item_id] === 4) tenthPurple++; }
    });
    for (const id in S.tools) if ((S.tools[id] || 0) < (before[id] || 0)) check(false, 'mất tool ' + id);
  }
  return { got, purple, total, tenthPurple, tenth };
}
const pct = (a, b) => (100 * a / b).toFixed(2) + '%';

const std = openMany(11010, 2000);
if (std) {
  for (const id of [130001, 160001, 130101, 160101]) check((std.got[id] || 0) > 0, '11010 tiêu chuẩn ra ' + id + ' (' + pct(std.got[id] || 0, std.total) + ')');
  check(!(std.got[130201] || std.got[160201]), '11010 không ra tím');
}
const leg = openMany(11030, 2000);
if (leg) {
  for (const id of [130101, 160101, 130201, 160201]) check((leg.got[id] || 0) > 0, '11030 huyền thoại ra ' + id + ' (' + pct(leg.got[id] || 0, leg.total) + ')');
  check(!(leg.got[130001] || leg.got[160001]), '11030 không ra xanh lá');
  check(leg.tenthPurple === leg.tenth, 'lượt 10 của Mở 10 toàn tím (' + leg.tenthPurple + '/' + leg.tenth + ')');
  // 9 lượt bể chính (tím 12.3%) + 1 lượt bảo đảm (100%) ⇒ ~21.1%
  const p = leg.purple / leg.total;
  check(p > 0.19 && p < 0.23, 'tỉ lệ tím khi Mở 10 ≈21% như trước (' + pct(leg.purple, leg.total) + ')');
}
// nâng sao giày xanh lá bằng phôi mở được
S.attr.gold = 1e9; S.attr.stone = 1e6;
const have = S.tools[130001] || 0;
check(have >= 3, 'đủ 3 giày ninja 130001 từ rương (có ' + have + ')');
const r = handlers.UpgradeNinjaTool([130001, '130001,130001']);
check(!(r && r.error) && (S.tools[130002] || 0) >= 1, 'nâng sao 130001 → 130002 ' + JSON.stringify(r && r.error || ''));

// Nâng TRỌN chuỗi giày/dây chuyền bằng handler thật (29/11 người dùng hỏi bản tím có nâng sao được không):
//  xanh lá +1 → Tinh hoa (item) ; xanh dương +3 → Tinh hoa cao cấp ; tím 0→+5 tiêu Tinh hoa cao cấp.
const T = {}; for (const r of S.CONFIG.ninja_tool) T[r.id] = r;
function climb(start, label) {
  let id = start, steps = 0;
  while (T[id] && T[T[id].target_item] && Number(T[id].forge_type) === 0 || (T[id] && Number(T[id].forge_type) === 1)) {
    const c = T[id], need = Number(c.forge_amount) || 0;
    S.tools[id] = need + 1;
    const [fi, fn] = String(c.forge_item || '0,0').split(',').map(Number);
    if (fi) S.items[fi] = fn;
    S.attr.gold = 1e10; S.attr.stone = 1e7;
    const r = handlers.UpgradeNinjaTool([id, Array(need).fill(id).join(',')]);
    const out = (r && r.items || [])[0] || {};
    const ok = !(r && r.error) && S.tools[id] === 0 && (!fi || S.items[fi] === 0) &&
      (Number(c.forge_type) === 1 ? out.type === 1 && (S.items[out.item_id] || 0) >= 1 : out.item_id === c.target_item && S.tools[c.target_item] >= 1);
    check(ok, label + ' nâng ' + id + ' (' + c.name + ') → ' + JSON.stringify(out) + (r && r.error ? ' LỖI ' + JSON.stringify(r.error) : ''));
    if (Number(c.forge_type) === 1) return out.item_id;
    id = c.target_item; steps++;
  }
  return id;
}
for (const [g, b, p, e1, e2] of [[130001, 130101, 130201, 10660, 10670], [160001, 160101, 160201, 10700, 10710]]) {
  S.items[e1] = 0; S.items[e2] = 0;
  check(climb(g, 'xanh lá') === e1, 'xanh lá ' + g + ' ra Tinh hoa ' + e1);
  check(climb(b, 'xanh dương') === e2, 'xanh dương ' + b + ' ra Tinh hoa cao cấp ' + e2);
  const last = climb(p, 'tím');
  check(last === p + 5, 'tím ' + p + ' lên tới +5 = ' + last);
}
console.log(fails ? 'FAIL ' + fails : 'ALL PASS');
process.exit(fails ? 1 : 0);
