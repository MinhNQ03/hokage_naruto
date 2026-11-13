// Feeding a tailed beast (Vĩ thú). Both commands were empty stubs in g4.js, so the bar and the
// diamonds never moved.
// Push `Beast` = MỘT bản ghi {hero_id, beast_id, lv, exp} (TailsUpgrade.updateTails đọc data.hero_id /
// data.beast_id); trước đây đẩy cả MẢNG vĩ thú của ninja ⇒ client báo "không khớp" (TailsUpgrade_buqipei)
// và sao/thanh exp không đổi dù đã trừ nguyên liệu. Push đi TRƯỚC reply (index.js), reply mới vẽ lại.
//   UpgradeBeastByStone [heroId, beastId]            TailsUpgrade.js:971 -> :958
//     BEAST_PER_STONE diamonds for BEAST_PER_STONE_EXP exp (:932 checks the diamond price).
//   UpgradeBeastByEquip [heroId, beastId, equips, items]  TailsUpgrade.js:912
//     exp of an equip = equip forge_coin, of an item = item add_weishou_exp (TailsEquipPopup.js:39-42);
//     paid with BEAST_EQUIP_PER_GOLD gold per exp (TailsUpgrade.js:889).
const S = require("../state");
const { E } = require("../errors");
const store = require("../beast_store");


const equipCfg = {};
for (const r of S.CONFIG.equip) equipCfg[r.id] = r;

const STONE_GOODS = 14001; // ConfigGoods2.ID_TAIL_UPGRADE: lượt nâng bằng KC / ngày theo VIP
const STONE_VIP = 7;       // TailsUpgrade.js: "VIP 7 mới mở"
const STONE_COUNTER = "BEAST_STONE_EXP"; // DailyInfo.dailyCount (TailsUpgrade.js:262)
function stoneLimit(vip) {
  const row = (S.CONFIG.goods2 || []).find((g) => Number(g.id) === STONE_GOODS && Number(g.need_vip_lv) === Number(vip));
  return row ? Number(row.value) || 0 : 0;
}
const pushBeast = (b) => S.push("Beast", { beast: { hero_id: b.hero_id, beast_id: b.beast_id, lv: b.lv, exp: b.exp } });

function beastOf(heroId, beastId) {
  const list = store.beastsByHero[heroId];
  if (!list) return null;
  return list.find((b) => b.beast_id === beastId) || null;
}

module.exports = {
  UpgradeBeastByStone: (params = []) => {
    const heroId = Number(params[0]);
    const beastId = Number(params[1]);
    const b = beastOf(heroId, beastId);
    if (!b) return E.beastMissing();
    if (store.expToMax(b) <= 0) return E.invalid("Vĩ thú đã đạt cấp tối đa");
    const vip = Number(S.attr.vip_lv) || 0;
    if (vip < STONE_VIP) return E.noVip(STONE_VIP);
    const used = S.dayCount(STONE_COUNTER);
    if (used >= stoneLimit(vip)) return E.invalid("đã hết lượt nâng Vĩ thú bằng kim cương hôm nay (" + used + "/" + stoneLimit(vip) + ")");
    const fail = S.charge(2, Number(S.GV.BEAST_PER_STONE) || 0);
    if (fail) return fail;
    S.bumpDayCount(STONE_COUNTER);
    store.addExp(b, Number(S.GV.BEAST_PER_STONE_EXP) || 0);
    pushBeast(b);
    // Vĩ thú cộng chỉ số vào ninja (state.js beastBonus): đẩy lại Hero để client thấy chỉ số + lực chiến mới.
    if (S.heroes && S.heroes[heroId]) S.pushHero(heroId);
    return {};
  },

  UpgradeBeastByEquip: (params = []) => {
    const heroId = Number(params[0]);
    const beastId = Number(params[1]);
    const b = beastOf(heroId, beastId);
    if (!b) return E.beastMissing();
    const room = store.expToMax(b);
    if (room <= 0) return E.invalid("Vĩ thú đã đạt cấp tối đa");
    const useEquips = params[2] && typeof params[2] === "object" ? params[2] : {};
    const useItems = params[3] && typeof params[3] === "object" ? params[3] : {};
    const picks = [];
    let exp = 0;
    for (const [id, n] of Object.entries(useEquips)) {
      const num = Number(n) || 0;
      const cfg = equipCfg[id];
      if (num <= 0 || !cfg) continue;
      if ((S.equips[id] || 0) < num) return E.noEquip(num);
      picks.push({ id: Number(id), num, bag: "equip" });
      exp += (Number(cfg.forge_coin) || 0) * num;
    }
    for (const [id, n] of Object.entries(useItems)) {
      const num = Number(n) || 0;
      const cfg = S.itemCfg[id];
      if (num <= 0 || !cfg) continue;
      if ((S.items[id] || 0) < num) return E.noItem("vật phẩm để nuôi Vĩ thú", num);
      picks.push({ id: Number(id), num, bag: "item" });
      exp += (Number(cfg.add_weishou_exp) || 0) * num;
    }
    if (!picks.length || exp <= 0) return E.invalid("chưa chọn nguyên liệu để nuôi Vĩ thú");
    // Vàng chỉ tính phần exp thật sự nạp vào (phần tràn quá cấp tối đa không mất vàng — đúng như client
    // tính `(_virtual_exp_all - _virtual_exp_out) * BEAST_EQUIP_PER_GOLD`).
    const gold = Math.min(exp, room) * (Number(S.GV.BEAST_EQUIP_PER_GOLD) || 0);
    if (S.attr.gold < gold) return E.gold(gold);
    for (const p of picks) {
      if (p.bag === "equip") S.addEquip(p.id, -p.num);
      else S.addItem(p.id, -p.num);
    }
    S.attr.gold -= gold;
    store.addExp(b, exp);
    pushBeast(b);
    // Vĩ thú cộng chỉ số vào ninja (state.js beastBonus): đẩy lại Hero để client thấy chỉ số + lực chiến mới.
    if (S.heroes && S.heroes[heroId]) S.pushHero(heroId);
    return {};
  },
};
