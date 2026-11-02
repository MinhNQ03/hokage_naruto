// Giá trị kỳ vọng tính từ ConfigData.json cho các tính năng nhóm TSa (nhân vật & kinh tế).
// Mỗi hàm ở đây trả về con số mà GAME THẬT phải cho; test (oracle.test.js) và công cụ so sánh
// (delta_audit, journey) dùng nó thay vì tự viết số. Nguồn của từng công thức ghi ngay trên hàm,
// đặc tả chi tiết ở work/docs/game_spec/*.md.
const path = require("path");
const CONFIG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const GV = {};
for (const g of CONFIG.global_var) GV[g.k] = g.v_string;
const num = (k, d = 0) => {
  const n = Number(GV[k]);
  return Number.isFinite(n) ? n : d;
};
const ids = (s) => String(s || "").split(",").map(Number).filter(Boolean);

// Chỉ mục tra cứu, dựng một lần.
const index = (rows, key = "id") => {
  const m = {};
  for (const r of rows) m[r[key]] = r;
  return m;
};
const LEVEL = index(CONFIG.level, "level");
const HERO_LEVEL = index(CONFIG.hero_level, "level");
const HERO = index(CONFIG.hero);
const ITEM = index(CONFIG.item);
const EQUIP = index(CONFIG.equip);
const HERO_QUALITY = {};
for (const r of CONFIG.hero_quality) HERO_QUALITY[r.hero_id + ":" + r.quality] = r;
const HERO_QUALITY_UP = index(CONFIG.hero_quality_up, "quality");
const SKILL = index(CONFIG.skill);
const SKILL_LEVEL = {};
for (const r of CONFIG.skill_level) SKILL_LEVEL[r.level + ":" + r.quality] = r;
const SHOP = index(CONFIG.shop);
const BOX = index(CONFIG.box);
const GOODS2 = index(CONFIG.goods2);
const VIP_LEVEL = CONFIG.vip_level.slice().sort((a, b) => a.vip - b.vip);
const NINJA_TOOL = index(CONFIG.ninja_tool);
const BOX_DROP = {};
for (const r of CONFIG.box_drop) (BOX_DROP[r.box_id] = BOX_DROP[r.box_id] || []).push(r);
const BA_MEN = index(CONFIG.ba_men, "level");
const BEAST = index(CONFIG.beast);
const SKILL_POINTS_VIP = {}; // dựng ở skillPointCap

const maxTeamLevel = () => Math.max(...CONFIG.level.map((r) => r.level));

// ---------------------------------------------------------------- tài khoản mới
// KHÔNG chép hằng số từ code: loadout nằm ở work/server/data/starter.json (sinh từ bảng so ảnh
// work/tools/reports/T4a/starter_match.json bằng work/tools/spec/starter_build.py; mỗi mục ghi nguồn ô
// ảnh + điểm khớp + nguồn số lượng). Ở đây chỉ CỘNG THÊM phần config: tiền/cấp/thể lực/VIP theo
// global_var INIT_* + level[1].init_sp (work/docs/game_spec/account.md mục 1).
const STARTER_FILE = path.join(__dirname, "../../server/data/starter.json");
const STARTER = require(STARTER_FILE);
const STARTER_HEROES = STARTER.heroes.map((h) => Number(h.id));
const STARTER_ITEMS = {};
for (const it of STARTER.items) STARTER_ITEMS[Number(it.id)] = Number(it.amount);
const STARTER_ARTS = {};
for (const e of STARTER.equips) STARTER_ARTS[Number(e.id)] = Number(e.amount);
const STARTER_ART_AMOUNT = STARTER.equips.length ? Number(STARTER.equips[0].amount) : 0;
// 12 nhẫn thuật khởi đầu: đúng các id trong file dữ liệu (không suy theo "id thấp nhất").
function starterArts() {
  return Object.keys(STARTER_ARTS).map(Number);
}
function newAccountState() {
  const equips = {};
  for (const [id, n] of Object.entries(STARTER_ARTS)) equips[id] = n;
  return {
    team_lv: 1,
    team_exp: 0,
    vip_lv: num("INIT_VIP"),
    vip_exp: 0,
    gold: num("INIT_GOLD"),
    stone: num("INIT_STONE"),
    sp: LEVEL[1].init_sp,
    heroes: STARTER_HEROES.slice(),
    equips,
    items: Object.assign({}, STARTER_ITEMS),
  };
}

// Đổi tên: miễn phí khi chưa có tên, sau đó CHANGE_NAME_COST_STONE kim cương
// (CreateRoleView.js:78-84, global_var.CHANGE_NAME_COST_STONE).
function renameCost(currentName) {
  return currentName ? num("CHANGE_NAME_COST_STONE") : 0;
}

// Hai rương miễn phí đầu tiên của tutorial: mỗi rương đúng 1 dòng box_drop type 3 (hero).
// Nguồn: global_var FIRST_BRONZE_BOX_ID=50013, FIRST_GOLD_BOX_ID=50023, bảng box_drop.
function firstBoxHeroes() {
  const out = [];
  for (const key of ["FIRST_BRONZE_BOX_ID", "FIRST_GOLD_BOX_ID"]) {
    const pool = BOX_DROP[num(key)] || [];
    for (const r of pool) if (Number(r.type) === 3) out.push(Number(r.item_id));
  }
  return out;
}

// ---------------------------------------------------------------- cấp đội / thể lực
// Nguồn: bảng level (upg_exp, init_sp), global_var INTERVAL_SP/PER_SP_ADD (team_level.md).
function teamLevelRow(lv) {
  return LEVEL[lv] || null;
}
function staminaCap(teamLv) {
  return LEVEL[teamLv] ? LEVEL[teamLv].init_sp : 0;
}
function teamExpToNext(teamLv) {
  return LEVEL[teamLv] ? LEVEL[teamLv].upg_exp : 0;
}
// Mô phỏng cộng exp đội: lên cấp khi exp >= level[cấp].upg_exp, dừng ở cấp trần 270.
function afterTeamExp(teamLv, teamExp, add) {
  let lv = Number(teamLv) || 1;
  let exp = (Number(teamExp) || 0) + (Number(add) || 0);
  while (LEVEL[lv + 1] && exp >= LEVEL[lv].upg_exp) {
    exp -= LEVEL[lv].upg_exp;
    lv += 1;
  }
  if (lv >= maxTeamLevel()) exp = 0;
  return { team_lv: lv, team_exp: exp };
}
// Thể lực hồi INTERVAL_SP giây được PER_SP_ADD điểm, trần = level[cấp].init_sp.
function staminaAt(sp, spTime, now, teamLv) {
  const cap = staminaCap(teamLv);
  const interval = num("INTERVAL_SP");
  const per = num("PER_SP_ADD", 1);
  const cur = Number(sp) || 0;
  if (!interval || cur >= cap) return Math.min(cur, cap);
  const elapsed = Math.max(0, Math.floor((Number(now) - Number(spTime)) / interval));
  return Math.min(cap, cur + elapsed * per);
}
// Bảng mở khoá theo cấp đội: mọi khoá *_OPEN_LV trong global_var.
function teamLevelUnlocks(teamLv) {
  const out = {};
  for (const k of Object.keys(GV)) {
    if (!/_OPEN_LV$/.test(k)) continue;
    out[k] = { need: num(k), open: Number(teamLv) >= num(k) };
  }
  return out;
}

// ---------------------------------------------------------------- ninja lên cấp
// Trần cấp ninja = max(HERO_UPGRADE_LIMIT, cấp đội) (UpgradeView.js:380-386, TeamLevelUpView.js:62-70).
function heroLevelCap(teamLv) {
  return Math.max(num("HERO_UPGRADE_LIMIT"), Number(teamLv) || 1);
}
// Nguồn: bảng hero_level.upg_exp + trần cấp ở trên (ninja_level.md). Ở trần cấp, client đổ exp tới đúng
// maxExp (`UpgradeView.js:418-424`: `this._hero.exp = Config.heroLevel[level].upg_exp`) vì điều kiện
// "EXP đã đầy" của client là `exp >= maxExp` (`UpgradeView.js:382, 467`).
function expectedHeroLevelAfterExp(heroId, lv, exp, add, teamLv) {
  const cap = heroLevelCap(teamLv);
  let level = Number(lv) || 1;
  let rest = (Number(exp) || 0) + (Number(add) || 0);
  while (level < cap && HERO_LEVEL[level] && rest >= HERO_LEVEL[level].upg_exp) {
    rest -= HERO_LEVEL[level].upg_exp;
    level += 1;
  }
  if (level >= cap && HERO_LEVEL[level]) rest = Math.min(rest, HERO_LEVEL[level].upg_exp);
  return { lv: level, exp: rest };
}
// Chỉ số ninja theo quality/cấp: base + (lv-1)*inc (MonsterUnitGenerater.js:29-31; server phải gửi sẵn).
function heroStats(heroId, quality, lv) {
  const q = HERO_QUALITY[heroId + ":" + quality];
  if (!q) return null;
  const n = (Number(lv) || 1) - 1;
  return {
    hp: q.hp + n * q.hp_inc,
    atk: q.atk + n * q.atk_inc,
    def: q.def + n * q.def_inc,
    mp: q.mp + n * q.mp_inc,
    mp_def: q.mpdef + n * q.mpdef_inc,
    cri: q.cri,
    mp_cri: q.mp_cri,
  };
}
// Số sách EXP cần để có thêm missingExp (làm tròn lên), nguồn item.add_exp.
function booksNeeded(bookId, missingExp) {
  const it = ITEM[bookId];
  if (!it || !it.add_exp) return Infinity;
  return Math.ceil(Math.max(0, Number(missingExp) || 0) / it.add_exp);
}

// ---------------------------------------------------------------- túi
// Nguồn: item.item_type/sell_price, equip.offer_pc (bag.md).
function itemType(itemId) {
  return ITEM[itemId] ? ITEM[itemId].item_type : 0;
}
function sellGold(itemId, n = 1) {
  const it = ITEM[itemId];
  return it ? (Number(it.sell_price) || 0) * (Number(n) || 1) : 0;
}
function sellEquipGold(equipId, n = 1) {
  const eq = EQUIP[equipId];
  return eq ? (Number(eq.offer_pc) || 0) * (Number(n) || 1) : 0;
}
// Ghép mảnh: cần equip.forge_amount mảnh + item.item_com_coin vàng → 1 nhẫn thuật merge_id.
function compoundNeed(chipId) {
  const it = ITEM[chipId];
  if (!it || !it.merge_id) return null;
  const eq = EQUIP[it.merge_id];
  return {
    chips: eq ? Number(eq.forge_amount) || 0 : 0,
    gold: Number(it.item_com_coin) || 0,
    out: Number(it.merge_id),
  };
}
// Nút "dùng 10" chỉ có ở hộp BOX_SINGLE (BagItemPopup.js:244); còn lại dùng 1.
function boxItemUseCount(itemId) {
  return itemType(itemId) === 12 ? 10 : 1;
}

// ---------------------------------------------------------------- shop / goods2 (shop.md)
// shop.price * discount, làm tròn xuống (ShopItem.js:30). Tiền theo shop.price_type.
const SHOP_CURRENCY = { 1: "gold", 2: "stone", 10: "arena_point", 11: "ninja_point", 12: "group_point",
  13: "dark_arena_point", 14: "cs_dark_arena_point", 15: "cs_group_point", 50: "sp" };
function shopPrice(rowId, discount) {
  const r = SHOP[rowId];
  return r ? Math.floor(r.price * (discount || 1)) : null;
}
function shopCurrency(rowId) {
  const r = SHOP[rowId];
  return r ? SHOP_CURRENCY[r.price_type] || "price_type_" + r.price_type : null;
}
// Dòng goods2 cho lần mua kế tiếp khi đã mua `count` lần: buy_count === count + 1 (Config.js:861).
function goods2Row(id, count) {
  const r = CONFIG.goods2.find((g) => g.id === Number(id) && g.buy_count === (Number(count) || 0) + 1);
  return r ? { price: r.price, price_type: r.price_type, value: r.value, type: r.type, need_vip_lv: r.need_vip_lv } : null;
}
// MUA VÀNG bằng kim cương có BẠO KÍCH (bug #124, `server/gold_crit.js`): tỉ lệ `global_var.BUY_GOLD_CRIT`
// = 20 (trên 100), hệ số ×2 (client `modules/shop/ShopGold.js:162` vẽ "x2"). Vì có yếu tố NGẪU NHIÊN,
// kỳ vọng KHÔNG được lấy `goods2.value` trần (20% lượt nhận gấp đôi) và cũng KHÔNG được nới thành
// "khoảng": hệ số THẬT của từng lượt do chính server công bố qua push `Goods2Crit {crit}` (chỉ đẩy khi
// hệ số > 1, tới TRƯỚC reply `BuyGoods2`) ⇒ kỳ vọng vàng = `goods2Gold(row.value, crit)`. Lệch một
// đồng vẫn FAIL.
function goods2CritRate() {
  return Math.max(0, Math.min(100, num("BUY_GOLD_CRIT")));
}
function goods2Gold(value, crit) {
  const m = Number(crit);
  return Number(value) * (Number.isFinite(m) && m > 1 ? m : 1);
}
// Số lượt mua tối đa/ngày (ShopSp.js:41 dùng vip*2+1 cho id 1001; còn lại max buy_count mở theo VIP).
function goods2MaxCount(id, vipLv) {
  if (Number(id) === 1001) return (Number(vipLv) || 0) * 2 + 1;
  let m = 0;
  for (const g of CONFIG.goods2) if (g.id === Number(id) && g.need_vip_lv <= vipLv && g.buy_count > m) m = g.buy_count;
  return m;
}

// ---------------------------------------------------------------- rương (box.md)
// boxType 1 = Thiên Đường (vàng), 2 = Động Lực (kim cương), 3 = Chiến Thuật (kim cương).
// drawn = số lượt đã mở trước đó (0 → rương đầu miễn phí khi count = 1; 1 → rương trả tiền đầu).
function boxPrice(boxType, count, drawn) {
  const n = Number(count) === 10 ? 10 : 1;
  const t = Number(boxType);
  if (t === 3) return { currency: "stone", amount: BOX[50031].open_price * n };
  const normal = BOX[num(t === 1 ? "NORMAL_BRONZE_ID" : "NORMAL_GOLD_ID")];
  const currency = normal.price_type === 1 ? "gold" : "stone";
  if (n === 1) {
    if (drawn === 0) return { currency, amount: BOX[num(t === 1 ? "FIRST_BRONZE_BOX_ID" : "FIRST_GOLD_BOX_ID")].open_price };
    if (drawn === 1) return { currency, amount: BOX[num(t === 1 ? "FIRST_NONE_FREE_BRONZE_BOX_ID" : "FIRST_NONE_FREE_GOLD_BOX_ID")].open_price };
    return { currency, amount: normal.open_price };
  }
  const disc = Number(GV[t === 1 ? "BRONZE_TEN_DISCOUNT" : "GOLD_TEN_DISCOUNT"]);
  return { currency, amount: Math.round(normal.open_price * 10 * disc) };
}
// Xác suất mỗi dòng box_drop = weight / Σ weight (cùng box_id).
function boxDropProbability(boxId) {
  const rows = BOX_DROP[boxId] || [];
  const total = rows.reduce((a, r) => a + r.weight, 0);
  return rows.map((r) => ({ type: r.type, item_id: r.item_id, amount: r.amount, p: total ? r.weight / total : 0 }));
}

// ---------------------------------------------------------------- VIP / nạp (vip_recharge.md)
// exp cần để lên khỏi cấp `vip` (client đọc hàng vip hiện tại: ShopStone.js:701-709).
function vipUpgradeExp(vip) {
  const r = VIP_LEVEL.find((x) => x.vip === Number(vip));
  return r ? r.upg_vip_exp : null;
}
const dropOf = (boxId) => (BOX_DROP[boxId] || []).map((r) => ({ type: r.type, item_id: r.item_id, amount: r.amount }));
function firstRechargeReward() { return dropOf(num("FIRST_RECHARGE_ID")); }
function vipGiftReward(n) { return dropOf(num("VIP_" + n + "_BOX")); }
function rechargeGoods(id) {
  const g = CONFIG.goods.find((x) => x.id === Number(id));
  const d = CONFIG.goods_drop.find((x) => x.goods_id === Number(id));
  return g && d ? { price_cent: g.price, amount: d.amount, first_buy_extra_stone: d.first_buy_extra_stone, type: d.type, target_id: d.target_id } : null;
}

// ---------------------------------------------------------------- kỹ năng / tiến giai (hero_growth.md)
function skillUpgradeCost(level, quality) {
  const r = SKILL_LEVEL[level + ":" + quality];
  return r ? r.price : null;
}
// SkillView.js:10,37-38
function skillPointCap(vip) { return vip >= 5 ? 50 + vip - 5 : 10; }
// Trần cấp kỹ năng theo client (SkillItem.js:174-182): trả cấp tối đa đạt được, null = client không chặn.
function skillLevelCap(skillQuality, heroLv) {
  if (skillQuality === 1 || skillQuality === 2) return heroLv;
  if (skillQuality === 3) return heroLv - 20;
  if (skillQuality === 4) return heroLv - 40;
  return null;
}
function qualityUpNeed(quality) {
  const r = HERO_QUALITY_UP[quality];
  return r ? { is_open: r.is_open, need_soul: r.need_soul, need_fruit: r.need_fruit, fruit_level: r.fruit_level,
    need_item: r.need_item, new_skill: r.new_skill, del_skill: r.del_skill } : null;
}
// 6 nhẫn thuật ô j phải đúng hero_quality.equip_j (Hero.js:641-646).
function qualitySlots(heroId, quality) {
  const q = HERO_QUALITY[heroId + ":" + quality];
  return q ? [1, 2, 3, 4, 5, 6].map((j) => q["equip_" + j]) : null;
}
// Thiên phú nâng từ cấp lv (1..5) lên lv+1 (global_var TF_SKILL_UPGRADE_*).
function tfUpgradeCost(lv) {
  return { gold: ids(GV.TF_SKILL_UPGRADE_COST_GOLD)[lv - 1], soul: ids(GV.TF_SKILL_UPGRADE_COST_SOUL)[lv - 1],
    need_level: ids(GV.TF_SKILL_UPGRADE_NEED_LEVEL)[lv - 1] };
}

// ---------------------------------------------------------------- Bát Môn / Vĩ thú / ninja tool
function baMenCost(level) {
  const r = BA_MEN[level];
  return r ? { item_id: r.item_id, item_count: r.item_count, gold: r.gold, stone: r.stone } : null;
}
function baMenTotal(level) {
  const t = { item_count: 0, gold: 0, stone: 0 };
  for (let l = 1; l <= level; l++) { t.item_count += BA_MEN[l].item_count; t.gold += BA_MEN[l].gold; t.stone += BA_MEN[l].stone; }
  return t;
}
// Exp để một vĩ thú đi từ cấp 1 tới cấp tối đa (tổng upg_exp các cấp trước cấp cuối).
function beastExpToMax(beastId) {
  const rows = CONFIG.beast.filter((b) => b.id === Number(beastId)).sort((a, b) => a.level - b.level);
  return rows.slice(0, -1).reduce((a, r) => a + r.upg_exp, 0);
}
function beastFeed() { return { stone: num("BEAST_PER_STONE"), exp: num("BEAST_PER_STONE_EXP"), gold_per_exp: num("BEAST_EQUIP_PER_GOLD") }; }
function ninjaToolForge(id) {
  const t = NINJA_TOOL[id];
  if (!t) return null;
  return { copies: t.forge_amount + 1, gold: t.forge_coin, stone: t.forge_stone, item: t.forge_item, target: t.target_item,
    box: t.forge_box, max: t.forge_id === 0 };
}

module.exports = {
  CONFIG, GV,
  newAccountState, renameCost, firstBoxHeroes, STARTER, STARTER_FILE, STARTER_HEROES, STARTER_ITEMS, STARTER_ARTS, STARTER_ART_AMOUNT, starterArts,
  teamLevelRow, staminaCap, teamExpToNext, afterTeamExp, staminaAt, teamLevelUnlocks, maxTeamLevel,
  heroLevelCap, expectedHeroLevelAfterExp, heroStats, booksNeeded,
  itemType, sellGold, sellEquipGold, compoundNeed, boxItemUseCount,
  shopPrice, shopCurrency, goods2Row, goods2CritRate, goods2Gold, goods2MaxCount, boxPrice, boxDropProbability,
  vipUpgradeExp, firstRechargeReward, vipGiftReward, rechargeGoods,
  skillUpgradeCost, skillPointCap, skillLevelCap, qualityUpNeed, qualitySlots, tfUpgradeCost,
  baMenCost, baMenTotal, beastExpToMax, beastFeed, ninjaToolForge,
  LEVEL, HERO_LEVEL, HERO, ITEM, EQUIP, HERO_QUALITY, HERO_QUALITY_UP, SKILL, SKILL_LEVEL, SHOP, BOX, GOODS2,
  VIP_LEVEL, NINJA_TOOL, BOX_DROP, BA_MEN, BEAST, SKILL_POINTS_VIP,
};
