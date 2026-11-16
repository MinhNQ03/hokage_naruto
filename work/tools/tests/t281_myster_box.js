// T281 — Rương Chiến Thuật (BoxType 3) trả "Rương này không tồn tại" (người dùng 16/11).
// Luật theo client: VIP >= 11 (TreasureBoxView.js:559-563), rương theo thứ trong tuần MYSTER_BOX_IDS[getDay()]
// (:486-490), giá box.open_price (3.000 KC). Tỉ lệ = box_drop gốc. Kiểm trực tiếp module (như t11_special).
// Chạy: node work/tools/tests/t281_myster_box.js
const path = require("path");
const S = require(path.join(__dirname, "../../server/state"));
const box = require(path.join(__dirname, "../../server/handlers/z_box"));

let fails = 0, passes = 0;
const check = (ok, msg, info) => { console.log((ok ? "PASS  " : "FAIL  ") + msg + (info !== undefined ? " — " + info : "")); ok ? passes++ : fails++; };
const errOf = (r) => (r && r.error) || null;

function fresh(vip, stone) {
  S.setPlayerId(1);
  S.setState(S.makeState());
  S.attr.team_lv = 60;
  S.attr.vip_lv = vip;
  S.attr.stone = stone;
}
const ids = String(S.GV.MYSTER_BOX_IDS).split(",").map(Number);
const today = ids[new Date().getDay()];
const pool = S.CONFIG.box_drop.filter((r) => r.box_id === today);
const inPool = (it) => pool.some((r) => Number(r.item_id) === Number(it.item_id) && Number(r.amount) === Number(it.amount));
const price = Number(S.CONFIG.box.find((b) => b.id === today).open_price);

// 1. Lỗi gốc: phải KHÔNG còn "Rương này không tồn tại"
fresh(11, 10000);
let r = box.BuyBox([3, 1]);
check(!errOf(r), "BuyBox [3,1] VIP 11 không còn báo 'Rương này không tồn tại'", JSON.stringify(errOf(r)));
check(Array.isArray(r.items) && r.items.length === 1 && inPool(r.items[0]), "ra đúng 1 món thuộc rương hôm nay " + today, JSON.stringify(r.items));
check(S.attr.stone === 10000 - price && price === 3000, "trừ đúng " + price + " KC", S.attr.stone);

// 2. Đối chứng âm: VIP 10 bị chặn, không trừ KC
fresh(10, 10000);
r = box.BuyBox([3, 1]);
check(!!errOf(r) && S.attr.stone === 10000, "VIP 10 ⇒ bị chặn (cần VIP 11), không trừ KC", JSON.stringify(errOf(r)));

// 3. Thiếu KC ⇒ lỗi, không ra đồ
fresh(11, 2999);
r = box.BuyBox([3, 1]);
check(!!errOf(r) && S.attr.stone === 2999, "thiếu KC ⇒ lỗi, không trừ", JSON.stringify(errOf(r)));

// 4. Count 10 vẫn chỉ 1 lượt (client chỉ có nút Mua 1 lần) — không trừ 10 lần
fresh(11, 100000);
r = box.BuyBox([3, 10]);
check(!errOf(r) && r.items.length === 1 && S.attr.stone === 100000 - price, "gửi count 10 vẫn tính 1 lượt", S.attr.stone);

// 5. Tỉ lệ thực tế ≈ box_drop (20.000 lượt): vàng ~1,1%, bạc ~36%, bí ~45%, kẹo ~18%
const tot = pool.reduce((s, x) => s + Number(x.weight), 0);
const want = {};
for (const x of pool) want[x.item_id] = (want[x.item_id] || 0) + Number(x.weight) / tot;
const got = {};
const N = 20000;
for (let i = 0; i < N; i++) { const d = S.drawFrom(today); got[d.item_id] = (got[d.item_id] || 0) + 1 / N; }
for (const k of Object.keys(want)) {
  check(Math.abs((got[k] || 0) - want[k]) < 0.015, "tỉ lệ món " + k + " khớp config", ((got[k] || 0) * 100).toFixed(1) + "% vs " + (want[k] * 100).toFixed(1) + "%");
}

// 6. Rương loại 1/2 vẫn chạy như cũ (không hỏng đường cũ)
fresh(0, 100000);
S.attr.gold = 1e9;
r = box.BuyBox([1, 1]);
check(!errOf(r) && r.items.length >= 1, "rương Thiên Đường (1) vẫn mua được", JSON.stringify(errOf(r)));

console.log("TỔNG: " + passes + " PASS / " + fails + " FAIL");
process.exit(fails ? 1 : 0);
