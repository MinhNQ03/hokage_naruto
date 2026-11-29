// J441 — lệnh nhiều lượt (client cũ gửi như cũ vẫn ra 1 lượt):
//  1. Huấn luyện ×N: CompleteSchoolWithoutFight [ô, N] — trừ đúng N × giá, quà gộp theo món, trọn gói (thiếu tiền
//     ⇒ không chạy lượt nào), khoá cần đánh mà VIP < SCHOOL_NOT_FIGHT_VIP_LV ⇒ từ chối, sự kiện/nhiệm vụ ngày đếm N.
//  2. Tu Luyện N cấp: UpgradeBaMen [hero, cấp đích] — cộng dồn chi phí từng cấp, thiếu ⇒ từ chối cả lệnh.
//  3. Hợp thành N món: UseItem [mảnh, 0, N] (item_type 3) — trừ N × forge_amount + N × item_com_coin.
// Chạy: node work/tools/tests/t441_batch.js
const path = require("path");
const W = path.join(__dirname, "../..");
const CONF = require(W + "/decoded/res_vn/res/ConfigData.json");
const S = require(W + "/server/state");
const SE = require(W + "/server/side_effects");
let fails = 0, passes = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes++; else fails++; };
const handlers = require(W + "/server/rpc_handlers").loadHandlers();
global.__player = S.attr;
const log = console.log; const quiet = (f) => { console.log = () => {}; try { return f(); } finally { console.log = log; } };

// ---- 1. Huấn luyện ×N ----
S.attr.gold = 1000000; S.attr.vip_lv = 0;
S.misc.school = { school_1: 1101 };
const g0 = S.attr.gold;
let r = quiet(() => handlers.CompleteSchoolWithoutFight([1, 10]));
check(!r.error && g0 - S.attr.gold === 10 * 10000, "×10 khoá 1101: trừ 10 × 10.000 vàng (" + (g0 - S.attr.gold) + ")");
const total = (r.items || []).reduce((a, x) => a + x.amount, 0);
const keys = (r.items || []).map((x) => x.type + ":" + x.item_id);
check(total >= 20 && new Set(keys).size === keys.length, "quà gộp theo món: " + keys.length + " ô, tổng " + total + " (2 món/lượt × 10)");
check(r.batch === 10 && Number(r.playerSchool.school_1) === 1101 && Number(r.playerSchool.school_2) > 0, "trả batch=10, ô 1 giữ 1101, ô 2 có khoá mới");
S.attr.gold = 50000;
r = quiet(() => handlers.CompleteSchoolWithoutFight([1, 10]));
check(!!r.error && S.attr.gold === 50000, "thiếu vàng cho 10 lượt ⇒ từ chối, không trừ vàng, không chạy dở");
r = quiet(() => handlers.CompleteSchoolWithoutFight([1, 999]));
check(!!r.error, "N kẹp tối đa 50 (999 ⇒ 50 lượt = 500.000 > 50.000 vàng ⇒ từ chối)");
S.attr.gold = 1000000;
r = quiet(() => handlers.CompleteSchoolWithoutFight([1]));
check(!r.error && !r.batch && 1000000 - S.attr.gold === 10000, "client cũ (không tham số 2) ⇒ đúng 1 lượt như trước");
const fightId = CONF.school.find((x) => Number(x.need_fight) === 1).id;
S.misc.school = { school_1: 1101, school_2: fightId };
r = quiet(() => handlers.CompleteSchoolWithoutFight([2, 10]));
check(!!r.error, "khoá cần đánh " + fightId + " + VIP 0 ⇒ từ chối ×10 (luật bỏ qua trận cần VIP 3)");
S.attr.vip_lv = 3; S.attr.gold = 1e8;
r = quiet(() => handlers.CompleteSchoolWithoutFight([2, 10]));
check(!r.error && r.batch === 10, "VIP 3 ⇒ ×10 khoá cần đánh được");
const row = SE.TABLE ? SE.TABLE.find((x) => x.cmd === "CompleteSchoolWithoutFight") : null;
if (row) {
  check(row.activity[21]([1, 10]) === 10 && row.extraDaily.school([1, 10]) === 10 && row.activity[21]([1]) === 1,
    "sự kiện 'Học viện' + nhiệm vụ ngày đếm N lượt (client cũ = 1)");
} else {
  const src = require("fs").readFileSync(W + "/server/side_effects.js", "utf8");
  check(/cmd: "CompleteSchoolWithoutFight".*activity: \{ 21: SCHOOL_TIMES \}, extraDaily: \{ school: SCHOOL_TIMES \}/.test(src) &&
    /typeof n === "function" \? n\(params\) : n\);\n/.test(src.split("row.extraDaily")[1] || ""), "sự kiện + nhiệm vụ ngày đếm N lượt (SCHOOL_TIMES)");
}

// ---- 2. Tu Luyện N cấp ----
const BAMEN = {}; for (const x of CONF.ba_men) BAMEN[Number(x.level)] = x;
const hid = Number(Object.keys(S.heroes)[0]) || 10010;
if (!S.heroes[hid]) S.addHero(hid);
const h = S.heroes[hid]; h.bagate_level = 0;
const itemId = Number(BAMEN[1].item_id);
let need = 0, gold = 0, stone = 0;
for (let lv = 1; lv <= 10; lv++) { need += BAMEN[lv].item_count; gold += BAMEN[lv].gold; stone += BAMEN[lv].stone; }
S.items[itemId] = need; S.attr.gold = gold; S.attr.stone = stone;
r = quiet(() => handlers.UpgradeBaMen([hid, 11]));
check(!!r.error && h.bagate_level === 0 && S.items[itemId] === need, "đích lv 11 nhưng chỉ đủ 10 cấp ⇒ từ chối cả lệnh, không trừ gì");
r = quiet(() => handlers.UpgradeBaMen([hid, 10]));
check(!r.error && h.bagate_level === 10 && S.items[itemId] === 0 && S.attr.gold === 0 && S.attr.stone === 0,
  "0 → 10 một lệnh: trừ đúng " + need + " nguyên liệu, " + gold + " vàng, " + stone + " KC");
S.items[itemId] = 999; S.attr.gold = 1e9; S.attr.stone = 1e6;
r = quiet(() => handlers.UpgradeBaMen([hid, 11]));
check(!r.error && h.bagate_level === 11, "client cũ (cấp hiện tại + 1) ⇒ 1 cấp như trước");
r = quiet(() => handlers.UpgradeBaMen([hid, 5]));
check(!r.error && h.bagate_level === 12, "cấp đích ≤ hiện tại ⇒ coi như +1 (không hạ cấp)");

// ---- 3. Hợp thành N món ----
const chip = CONF.item.find((x) => x.item_type === 3 && x.id === 31501);
const eq = CONF.equip.find((x) => x.id === chip.merge_id);
S.items[chip.id] = 700; S.attr.gold = 10 * chip.item_com_coin; const e0 = S.equips[chip.merge_id] || 0;
r = quiet(() => handlers.UseItem([chip.id, 0, 4]));
check(!r.error && S.items[chip.id] === 700 - 4 * eq.forge_amount && (S.equips[chip.merge_id] || 0) - e0 === 4 && S.attr.gold === 6 * chip.item_com_coin,
  "ghép ×4 Rasengan vô hình: -" + 4 * eq.forge_amount + " mảnh, +4 món, -4 × " + chip.item_com_coin + " vàng");
r = quiet(() => handlers.UseItem([chip.id, 0, 1]));
check(!!r.error && S.items[chip.id] === 100, "còn 100 mảnh < 150 ⇒ từ chối");
S.items[chip.id] = 150;
r = quiet(() => handlers.UseItem([chip.id, 0, 0]));
check(!r.error && S.items[chip.id] === 0 && (S.equips[chip.merge_id] || 0) - e0 === 5, "client cũ gửi count 0 ⇒ ghép 1 món như trước");

console.log("t441: " + passes + " PASS / " + fails + " FAIL");
process.exit(fails ? 1 : 0);
