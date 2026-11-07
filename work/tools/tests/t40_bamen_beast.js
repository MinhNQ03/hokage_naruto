// T40 — Bát Môn nâng được + cộng chiến lực; số vĩ thú đã mở hiện trên ô ninja ở màn đội hình.
// Luật: bảng `ba_men` (200 bậc, giá/chỉ số tăng theo mốc 25 bậc), HeroBaMenView.js:36-66 (giá) +
// :160-178 (chỉ số cộng dồn); PkFoeDetial.js:49-54 (ô ninja: Bát Môn > 0 ⇒ biểu tượng môn, không thì
// chữ Nhất..Cửu từ `hero.beast`); Hero.js:22 `beast` = số vĩ thú đã có. Đối chứng âm: 99191182 ⇒ FAIL.
// Chạy: node work/tools/tests/t40_bamen_beast.js (không cần mock/DB).
const path = require("path");
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); ok ? passes++ : fails++; };

const S = require(path.join(__dirname, "../../server/state"));
const SNAP = require(path.join(__dirname, "../../server/hero_snapshot"));
const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
global.__player = S.attr;
const BAMEN = {};
for (const r of S.CONFIG.ba_men) BAMEN[r.level] = r;

const hid = Number(Object.keys(S.heroes)[0]);
const h = S.heroes[hid];
h.bagate_level = 0;
S.refreshStats(h);
const ITEM = Number(BAMEN[1].item_id);
S.items[ITEM] = 1000; S.attr.gold = 1e9; S.attr.stone = 1e6;

// (1) bậc 0 → 1: trừ đúng giá dòng 1, chỉ số + chiến lực tăng.
const hp0 = h.hp, atk0 = h.atk, mp0 = h.mp, pow0 = SNAP.power(h);
const g0 = S.attr.gold, st0 = S.attr.stone, it0 = S.items[ITEM];
const r1 = handlers.UpgradeBaMen([hid, 1]);
check(!r1.error && h.bagate_level === 1, "(1) nâng Bát Môn 0 → 1 thành công (" + JSON.stringify(r1).slice(0, 80) + ")");
check(g0 - S.attr.gold === BAMEN[1].gold && st0 - S.attr.stone === BAMEN[1].stone && it0 - S.items[ITEM] === BAMEN[1].item_count,
  "(1) trừ đúng giá bậc 1: " + BAMEN[1].item_count + " vật phẩm #" + ITEM + ", " + BAMEN[1].gold + " vàng, " + BAMEN[1].stone + " KC");
S.refreshStats(h);
check(h.hp - hp0 === BAMEN[1].hp && h.atk - atk0 === BAMEN[1].atk && h.mp - mp0 === BAMEN[1].chak,
  "(1) chỉ số ninja + đúng dòng ba_men bậc 1 (HP+" + BAMEN[1].hp + " ATK+" + BAMEN[1].atk + " C_ATK+" + BAMEN[1].chak + ")");
check(SNAP.power(h) > pow0, "(1) chiến lực tăng " + pow0 + " → " + SNAP.power(h));

// (2) mốc giá tăng: bậc 26 dùng dòng 26 (đắt hơn bậc 25).
h.bagate_level = 25;
const it25 = S.items[ITEM], g25 = S.attr.gold;
handlers.UpgradeBaMen([hid, 26]);
check(h.bagate_level === 26 && it25 - S.items[ITEM] === BAMEN[26].item_count && g25 - S.attr.gold === BAMEN[26].gold && BAMEN[26].gold > BAMEN[25].gold,
  "(2) bậc 26 tốn " + BAMEN[26].item_count + " vật phẩm + " + BAMEN[26].gold + " vàng (bậc 25: " + BAMEN[25].item_count + " + " + BAMEN[25].gold + ")");
S.refreshStats(h);
const sum = (k, lv) => { let t = 0; for (let i = 1; i <= lv; i++) t += BAMEN[i][k]; return t; };
check(h.hp - hp0 === sum("hp", 26), "(2) HP cộng dồn đúng 26 bậc (+" + sum("hp", 26) + ")");

// (3) thiếu vật phẩm ⇒ lỗi, không đổi gì; (4) trần bậc cuối.
S.items[ITEM] = 0;
const gBefore = S.attr.gold;
const r3 = handlers.UpgradeBaMen([hid, 27]);
check(r3.error && h.bagate_level === 26 && S.attr.gold === gBefore, "(3) thiếu vật phẩm ⇒ từ chối, không trừ vàng, bậc giữ 26");
S.items[ITEM] = 1000;
const maxLv = Math.max(...Object.keys(BAMEN).map(Number));
h.bagate_level = maxLv;
const r4 = handlers.UpgradeBaMen([hid, maxLv + 1]);
check(r4.error && h.bagate_level === maxLv, "(4) bậc " + maxLv + " là trần ⇒ từ chối");

// (5) mở vĩ thú ⇒ hero.beast = số vĩ thú đã mở; thẻ đội hình mang theo `beast` + `bagate_level`.
const hid2 = hid;
const soul = S.CONFIG.item.find((r) => r.item_type === 2 && r.merge_id === hid2);
if (soul) S.items[soul.id] = 10000;
handlers.UnlockBreast([hid2]);
handlers.UnlockBreast([hid2]);
check(S.heroes[hid2].beast === 2, "(5) mở 2 vĩ thú ⇒ hero.beast = 2 (chữ \"Nhị\" trên ô ninja), thực tế " + S.heroes[hid2].beast);
const card = SNAP.snapshotTeam([S.heroes[hid]], []);
check(card[0].bagate_level === maxLv && card[0].beast === 2, "(5) thẻ đội hình Đấu trường có bagate_level + beast");

console.log("TỔNG: " + passes + " PASS / " + fails + " FAIL");
process.exit(fails ? 1 : 0);
