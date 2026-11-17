// J293 — EXP VIP KHI NẠP/MUA GÓI (người dùng chốt 17/11, thay chỗ trước đây KHÔNG có đường nào).
//
// Trước J293: mua thẻ/gói kim cương bằng ví hay GM cấp tay đều chỉ trao `goods_drop` (KC / số ngày
// thẻ / vật phẩm) — `vip_exp` đứng im 0, thanh VIP trong màn Nạp không nhích (chỉ tăng nhờ nhiệm vụ
// ngày type 10 hoặc box type 12). Đặc tả `docs/game_spec/vip_recharge.md` vốn ghi "Nạp tăng vip_exp".
//
// LUẬT (người dùng chốt 17/11, sau khi so giá): **1$ giá đơn = 25 exp VIP** (≈ 1 KC = ¼ exp), làm
// tròn số nguyên. Tính theo TIỀN nên:
//   · phủ cả gói không có KC (vd "Siêu giảm giá" 1001–1007 chỉ trao vật phẩm),
//   · giá do admin đặt (`goods_override.price_cents`) tự quyết định exp — hạ giá không lách được VIP,
//   · gói 2.500 KC 24,75$ (28$ sau J291) ⇒ +619 (+700) exp, thẻ tháng 120$ ⇒ +3.000 exp.
//
// Vì sao không phải 1$ = 100 exp (quy ước "1 KC = 1 exp" gốc): giá bán ở đây rẻ hơn giá SDK gốc ~100
// lần (1.000 VND = 4$ ví), nên 1$=100 cho VIP15 chỉ ~1,66tr VND — quá nhanh ở mốc cao. Với 1$=25:
// VIP9 ~5.000đ · VIP10 ~20.000đ · VIP11 ~50.000đ · VIP12 ~150.000đ · VIP13 ~650.000đ · VIP14 ~1,65tr ·
// VIP15 ~6,65tr (gói nhỏ nhất 7.000đ ⇒ +700 exp; nhiệm vụ ngày cho 1.480 exp/ngày nên mốc 8–11 vẫn
// lên được free trong vài ngày — tỉ lệ này quyết định chủ yếu VIP12+).
//
// Cấp VIP: `vip_level[N].upg_vip_exp` = exp cần để RỜI cấp N (client là chuẩn: ShopStone.js:721-728
// lấy mẫu số của hàng `vip_lv` đang có). Hàm dưới là nguồn DUY NHẤT của quy ước đó — state.js,
// ví (wallet.js) và admin console (cấp tay online/offline) đều gọi nó, không chép lại vòng lặp.
const EXP_PER_USD = 25;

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
