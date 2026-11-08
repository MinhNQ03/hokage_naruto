// Bạo kích khi MUA VÀNG bằng kim cương (goods2 `2001` — màn ShopGold, bug #124).
//
// Nguồn luật (không đoán số nào):
//   - Tỉ lệ: `ConfigData.global_var` dòng `BUY_GOLD_CRIT` = 20, remark "购买金币暴击几率 100以内数值"
//     = xác suất TÍNH TRÊN 100 ⇒ 20%.
//   - Hệ số: client `modules/shop/ShopGold.js:162` vẽ đúng chuỗi "x2" cạnh số vàng bạo kích ⇒ ×2.
//   - Thứ tự lệnh: client KHÔNG gửi lệnh nào trước khi mua. Nó nghe push `Goods2Crit` từ lúc mở màn
//     (`ShopGold.js:80-87`, đặt `_isCrit = true`) rồi listener `BuyGoods2` mới đọc `_isCrit`
//     (`ShopGold.js:103`) để chọn hiệu ứng thường/bạo kích ⇒ push phải tới TRƯỚC reply `BuyGoods2`
//     (`index.js` đẩy push trước reply, đúng thứ tự client cần).
const S = require("./state");

const MULT = 2; // ShopGold.js:162 "x2"

// Tỉ lệ phần trăm đọc từ config mỗi lượt (config có thể là 0..100; giá trị lạ ⇒ 0 = không bạo kích).
function ratePct() {
  const n = Number(S.GV.BUY_GOLD_CRIT);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0;
}

// Nguồn ngẫu nhiên GHIM SEED được: triệu chứng "không bao giờ bạo kích" chỉ hiện ra khi mua nhiều
// lượt, nên test phải kiểm được phân phối. `MOCK_SEED=<số nguyên>` ⇒ dãy xác định (mulberry32);
// không đặt ⇒ `Math.random()` như mọi chỗ khác của mock.
let seed = null;
if (process.env.MOCK_SEED !== undefined && process.env.MOCK_SEED !== "" && Number.isFinite(Number(process.env.MOCK_SEED))) {
  seed = Number(process.env.MOCK_SEED) >>> 0;
}
function rand() {
  if (seed === null) return Math.random();
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// Một lượt mua vàng: trả HỆ SỐ áp vào số vàng gốc (1 = không bạo kích, MULT = bạo kích).
// Một lượt mua gọi đúng một lần ⇒ không bao giờ nhân đôi hai lần cho cùng một lượt.
function roll() {
  return rand() * 100 < ratePct() ? MULT : 1;
}

// Test dùng để ghim dãy; `setSeed(null)` trả về Math.random().
function setSeed(v) {
  seed = v === null || v === undefined ? null : Number(v) >>> 0;
}

module.exports = { MULT, ratePct, roll, setSeed, _rand: rand };
