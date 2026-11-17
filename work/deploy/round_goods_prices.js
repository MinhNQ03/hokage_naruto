#!/usr/bin/env node
'use strict';
// J291 — LÀM TRÒN GIÁ gói nạp (USD) LÊN SỐ NGUYÊN ĐÔ cho dễ tính.
//
// Người dùng 17/11: "pack kim cương đang giá lẻ quá, làm tròn lên cho dễ tính — 2.500 KC đang 24.75$ =
// 6.188 VND thì làm tròn lên 7k = 28$; gói $124,75 = 31.188 VND thì lên 32k = $128; các gói KC lẻ khác
// cũng vậy". ⇒ LÀM TRÒN VND LÊN BẬC 1.000 (1.000 VND = 4$ theo tỉ lệ ví) nên giá vừa tròn nghìn VND vừa
// tròn đô (28$ / 128$ / 252$…).
//
// CÁCH LÀM (không cần build lại app, không sửa client): giá hiển thị + giá THU của gói đều đọc chung
// `goods_override.price_cents` (J162: server/wallet.priceOf + client Config.applyGoodsOverride nhận gói
// `GoodsOverride` lúc Login). Script này chỉ GHI `price_cents` = giá cũ LÀM TRÒN LÊN (mặc định mỗi bậc 1$),
// giữ nguyên tên + quà của gói. VND hiện trên màn nạp tự ra số chẵn vì ví đổi 4$ = 1.000 VND
// (wallet.js RATE_USD/RATE_VND) ⇒ 28$ = 7.000 VND.
//
// ĐIỀU KIỆN SỐNG CÒN: dòng `goods_override` mà có `drops` RỖNG thì `goods_override.dropsOf()` trả []
// ⇒ mua gói KHÔNG nhận gì (wallet.dropRows dùng bản ghi đè). Vì vậy khi tạo dòng mới, script CHÉP quà
// đúng như ConfigData `goods_drop` (type/target_id/amount + first_buy_extra_stone) — quà không đổi.
//
// Chạy trên VPS (đọc DB qua ~/.config/ninja-game/db.env):
//   sudo -u ninja bash -lc 'cd /opt/ninja/work/server && node ../deploy/round_goods_prices.js --dry-run'
//   sudo -u ninja bash -lc 'cd /opt/ninja/work/server && node ../deploy/round_goods_prices.js --apply'
// Trên máy dev: PGDATABASE=ninja_test PGOPTIONS="-c search_path=<schema>,public" node ... (xem t291).
//
// Tuỳ chọn:
//   --apply              ghi DB (mặc định CHỈ in, không đổi gì)
//   --ids 3001,3002      chỉ các gói này (mặc định: NHÓM KIM CƯƠNG, `category = 114` — đúng "pack KC")
//   --all                làm tròn MỌI gói trả bằng USD (thêm cả "Siêu giảm giá"…), trừ thẻ 3101..3105
//   --mode vnd|usd       vnd (mặc định) = làm tròn VND LÊN bậc 1.000 (6.188 → 7.000 = 28$ — đúng ví dụ
//                        người dùng); usd = làm tròn USD lên đô nguyên (6.188 → 6.250 = 25$)
//   --vnd-step 1000      bậc VND khi --mode vnd; --step 1 = bậc USD khi --mode usd
//   --include-cards      làm tròn CẢ thẻ (mặc định bỏ: thẻ bán bằng VND cố định trong wallet.js CARD_VND)
const fs = require('fs');
const path = require('path');

const A = process.argv.slice(2);
const opt = {};
for (let i = 0; i < A.length; i += 1) {
  if (!A[i].startsWith('--')) continue;
  const k = A[i].slice(2);
  opt[k] = A[i + 1] && !A[i + 1].startsWith('--') ? (i += 1, A[i]) : true;
}
const APPLY = opt.apply === true;
const MODE = String(opt.mode || 'vnd');
const STEP = Math.max(1, Math.floor(Number(opt.step) || 1));
const STEP_VND = Math.max(1, Math.floor(Number(opt['vnd-step']) || 1000));
const ONLY = opt.ids ? String(opt.ids).split(',').map((x) => Number(x.trim())).filter((x) => x > 0) : null;
const INCLUDE_CARDS = opt['include-cards'] === true;
const ALL_GOODS = opt.all === true;
// Nhóm 114 = "pack kim cương" (ConfigData goods: 2.500 Kim cương, 12.500 Kim cương…). Mặc định CHỈ nhóm
// này: các gói "Siêu giảm giá" giá rất lẻ (4.95$) mà làm tròn VND sẽ nhảy rất mạnh (→ 8.00$).
const DIAMOND_CATEGORY = 114;

const ROOT = path.join(__dirname, '..');
const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, 'decoded/res_vn/res/ConfigData.json'), 'utf8'));
const { pool } = require(path.join(ROOT, 'server/db/config'));
// Thẻ bán bằng VND cố định (wallet.js CARD_VND) — giá USD của thẻ không dùng để thu tiền, đừng đụng.
const CARD_IDS = new Set([3101, 3102, 3103, 3104, 3105]);

const goodsRows = CONFIG.goods || [];
const dropRows = (goodsId) => (CONFIG.goods_drop || [])
  .filter((r) => Number(r.goods_id) === Number(goodsId))
  .map((r) => ({
    type: Number(r.type) || 0,
    item_id: Number(r.target_id) || 0,
    amount: Number(r.amount) || 0,
    first_buy_extra_stone: Number(r.first_buy_extra_stone) || 0,
  }));

const cents = (usd) => Math.round((Number(usd) || 0) * 100);
// VND hiện trên màn nạp: ví đổi 4$ = 1.000 VND (wallet.js needVndOf: ceil(usd*100*1000/(4*100))).
const vndOf = (usdCents) => Math.ceil((Number(usdCents) * 1000) / 400);
const usdText = (c) => (c / 100).toFixed(2) + '$';
const numText = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

// LÀM TRÒN LÊN.
//  · mode vnd (mặc định): VND làm tròn lên bậc 1.000 rồi quy lại USD theo đúng tỉ lệ ví (1.000 VND = 4$):
//    6.188 VND ($24.75) → 7.000 VND = 2.800 cent = $28.00 — đúng ví dụ người dùng 17/11.
//  · mode usd: cent USD làm tròn lên đô nguyên (6.188 → 6.250 = $25.00) — bước tăng nhỏ hơn.
const roundUp = (c) => {
  if (MODE === 'usd') return Math.ceil(Number(c) / (STEP * 100)) * STEP * 100;
  const vnd = Math.ceil(vndOf(c) / STEP_VND) * STEP_VND;
  return Math.round((vnd * 4) / 10);          // 1.000 VND = 4$ (wallet.js RATE_USD/RATE_VND)
};

(async () => {
  // Giá gốc + dòng ghi đè hiện có.
  const ov = new Map();
  const r = await pool.query(
    'SELECT goods_id, name, price_cents, drops FROM goods_override');
  for (const row of r.rows) ov.set(Number(row.goods_id), row);
  let pkgName = new Map();
  try {
    const p = await pool.query('SELECT id, name FROM recharge_packages');
    for (const row of p.rows) pkgName.set(Number(row.id), String(row.name || ''));
  } catch (e) { /* DB chưa có bảng (máy dev) — dùng tên ConfigData */ }

  const targets = [];
  for (const g of goodsRows) {
    const id = Number(g.id);
    if (ONLY && ONLY.indexOf(id) < 0) continue;
    if (!ONLY && CARD_IDS.has(id) && !INCLUDE_CARDS) continue;
    if (!ONLY && !ALL_GOODS && Number(g.category) !== DIAMOND_CATEGORY) continue;
    const cur = ov.has(id) && ov.get(id).price_cents !== null && ov.get(id).price_cents !== undefined
      ? Number(ov.get(id).price_cents)
      : (Number(g.price) || 0);
    const next = roundUp(cur);
    targets.push({
      id, name: (ov.has(id) && ov.get(id).name) || pkgName.get(id) || String(g.name || ''),
      cur, next, hasOv: ov.has(id),
      drops: (ov.has(id) && Array.isArray(ov.get(id).drops) && ov.get(id).drops.length)
        ? ov.get(id).drops : dropRows(id),
    });
  }
  targets.sort((a, b) => a.id - b.id);

  console.log('[J291] làm tròn LÊN theo ' + (MODE === 'usd' ? STEP + '$ (đô nguyên)' : numText(STEP_VND) + ' VND')
    + ' · ' + (APPLY ? 'GHI DB' : 'CHỈ XEM (thêm --apply để ghi)'));
  let changes = 0;
  for (const t of targets) {
    const tag = t.next === t.cur ? 'giữ nguyên' : (t.hasOv ? 'SỬA' : 'TẠO MỚI');
    console.log('  #' + t.id + ' ' + t.name.slice(0, 34).padEnd(34)
      + ' ' + usdText(t.cur).padStart(9) + ' = ' + numText(vndOf(t.cur)).padStart(9) + ' VND'
      + '  →  ' + usdText(t.next).padStart(9) + ' = ' + numText(vndOf(t.next)).padStart(9) + ' VND   [' + tag + ']'
      + (t.drops.length ? '' : '   ⚠ KHÔNG CÓ QUÀ trong ConfigData'));
    if (t.next === t.cur && t.hasOv) continue;
    if (t.next === t.cur && !t.hasOv) continue;      // giá đã chẵn + chưa có ghi đè ⇒ không cần dòng
    changes += 1;
    if (!APPLY) continue;
    if (t.hasOv) {
      // Dòng đã có (admin sửa tên/quà trước đó) ⇒ CHỈ đổi giá, không đụng tên/quà.
      await pool.query('UPDATE goods_override SET price_cents = $2, updated_at = now() WHERE goods_id = $1',
        [t.id, t.next]);
    } else {
      // Tạo dòng ghi đè: chép ĐÚNG quà ConfigData (drops rỗng ⇒ mua gói không nhận gì, xem đầu file).
      const drops = t.drops.map((d) => ({ type: d.type, item_id: d.item_id, amount: d.amount }));
      const first = t.drops.length ? Number(t.drops[0].first_buy_extra_stone) || 0 : 0;
      await pool.query(
        `INSERT INTO goods_override (goods_id, name, drops, first_buy_stone, daily, price_cents, updated_at)
         VALUES ($1, $2, $3::jsonb, $4, '[]'::jsonb, $5, now())`,
        [t.id, t.name, JSON.stringify(drops), first, t.next]
      );
    }
    // Bảng `recharge_packages` giữ giá cho màn admin + thư "cấp tay" (ghi "x.xx USD") ⇒ cập nhật luôn.
    await pool.query('UPDATE recharge_packages SET price_cents = $2 WHERE id = $1', [t.id, t.next]).catch(() => null);
  }
  console.log('[J291] ' + (changes ? changes + ' gói cần đổi giá' : 'không có gói nào cần đổi')
    + (APPLY ? ' — ĐÃ GHI DB' : ' — chưa ghi (--apply để ghi)'));
  if (APPLY && changes) {
    console.log('[J291] Người chơi PHẢI đăng nhập lại (hoặc mở lại game) mới thấy giá mới: server gửi gói');
    console.log('       GoodsOverride ở mỗi lần Login (server/index.js:806-813). Không cần hotfix client.');
  }
  await pool.end().catch(() => {});
})().catch(async (e) => {
  console.error('[J291] LỖI: ' + (e && e.message));
  try { await pool.end(); } catch (x) { /* bỏ */ }
  process.exit(1);
});
