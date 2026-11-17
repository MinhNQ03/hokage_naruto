// J293 — EXP VIP KHI NẠP/MUA GÓI (người dùng chốt 17/11, thay chỗ trước đây KHÔNG có đường nào).
//
// Trước J293: mua thẻ/gói kim cương bằng ví hay GM cấp tay đều chỉ trao `goods_drop` (KC / số ngày
// thẻ / vật phẩm) — `vip_exp` đứng im 0, thanh VIP trong màn Nạp không nhích (chỉ tăng nhờ nhiệm vụ
// ngày type 10 hoặc box type 12). Đặc tả `docs/game_spec/vip_recharge.md` vốn ghi "Nạp tăng vip_exp".
//
// LUẬT (người dùng 17/11): **1$ giá đơn = 100 exp VIP**, làm tròn số nguyên. Với bảng giá hiện tại
// (pack 2.500 KC = 24,75$ / 28$ sau J291) thì xấp xỉ "1 KC = 1 exp", nhưng tính theo TIỀN nên:
//   · phủ cả gói không có KC (vd "Siêu giảm giá" 1001–1007 chỉ trao vật phẩm),
//   · giá do admin đặt (`goods_override.price_cents`) tự quyết định exp — hạ giá không lách được VIP,
//   · thẻ tháng 120$ ⇒ +12.000 exp, gói 2.500 KC 24,75$ ⇒ +2.475 exp.
//
// Cấp VIP: `vip_level[N].upg_vip_exp` = exp cần để RỜI cấp N (client là chuẩn: ShopStone.js:721-728
// lấy mẫu số của hàng `vip_lv` đang có). Hàm dưới là nguồn DUY NHẤT của quy ước đó — state.js,
// ví (wallet.js) và admin console (cấp tay online/offline) đều gọi nó, không chép lại vòng lặp.
const EXP_PER_USD = 100;

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// {vip: upg_vip_exp} từ bảng `vip_level` của ConfigData (bảng có thể thiếu ở config cũ ⇒ {}).
function rowsOf(vipLevelRows) {
  const rows = {};
  for (const r of vipLevelRows || []) rows[Number(r.vip)] = num(r.upg_vip_exp);
  return rows;
}

// Giá đơn (USD) -> exp VIP. Không bán/không có giá ⇒ 0 (không cộng gì).
function expForUsd(usd) {
  const v = num(usd);
  if (v <= 0) return 0;
  return Math.round(v * EXP_PER_USD);
}

// Cộng `exp` vào attr ({vip_lv, vip_exp}) — SỬA TẠI CHỖ, trả số đo để handler ghi reply/ledger:
//   { gain, before:{lv,exp}, after:{lv,exp}, levelUps:[cấp mới…] }
// Chỉ cộng (exp âm ≠ hoàn tiền). Đủ mốc thì trừ mốc rồi sang cấp sau, dư chuyển tiếp; cấp cuối
// không có hàng kế tiếp thì dừng, exp giữ nguyên (đúng checkVipLevelUp cũ).
function addExp(attr, exp, rows) {
  const before = { lv: num(attr.vip_lv), exp: num(attr.vip_exp) };
  const gain = Math.max(0, Math.floor(num(exp)));
  attr.vip_exp = before.exp + gain;
  const levelUps = [];
  const table = rows || {};
  for (;;) {
    const lv = num(attr.vip_lv);
    if (!((lv + 1) in table)) break;      // đang ở cấp tối đa: dừng
    const need = num(table[lv]);          // mốc để RỜI cấp `lv`
    if (!need) break;                     // cấp chưa khai mốc: không tự nhảy cấp
    if (num(attr.vip_exp) < need) break;
    attr.vip_exp = num(attr.vip_exp) - need;
    attr.vip_lv = lv + 1;
    levelUps.push(lv + 1);
  }
  return { gain, before, after: { lv: num(attr.vip_lv), exp: num(attr.vip_exp) }, levelUps };
}

module.exports = { EXP_PER_USD, rowsOf, expForUsd, addExp };
