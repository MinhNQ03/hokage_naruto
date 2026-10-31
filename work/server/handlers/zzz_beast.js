// Feeding a tailed beast (Vĩ thú). Both commands were empty stubs in g4.js, so the bar and the
// diamonds never moved.
//   UpgradeBeastByStone [heroId, beastId]            TailsUpgrade.js:971 -> :958
//     BEAST_PER_STONE diamonds for BEAST_PER_STONE_EXP exp (:932 checks the diamond price).
//   UpgradeBeastByEquip [heroId, beastId, equips, items]  TailsUpgrade.js:912
//     exp of an equip = equip forge_coin, of an item = item add_weishou_exp (TailsEquipPopup.js:39-42);
//     paid with BEAST_EQUIP_PER_GOLD gold per exp (TailsUpgrade.js:889).
const S = require("../state");
const store = require("../beast_store");

const err = (msg) => ({ error: { code: 1, msg } });
const equipCfg = {};
for (const r of S.CONFIG.equip) equipCfg[r.id] = r;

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
    if (!b) return err("Vĩ thú chưa mở");
    const fail = S.charge(2, Number(S.GV.BEAST_PER_STONE) || 0);
    if (fail) return fail;
    store.addExp(b, Number(S.GV.BEAST_PER_STONE_EXP) || 0);
    S.push("Beast", { beast: store.beastsByHero[heroId] });
    return {};
  },

  UpgradeBeastByEquip: (params = []) => {
    const heroId = Number(params[0]);
    const beastId = Number(params[1]);
    const b = beastOf(heroId, beastId);
    if (!b) return err("Vĩ thú chưa mở");
    const useEquips = params[2] && typeof params[2] === "object" ? params[2] : {};
    const useItems = params[3] && typeof params[3] === "object" ? params[3] : {};
    const picks = [];
    let exp = 0;
    for (const [id, n] of Object.entries(useEquips)) {
      const num = Number(n) || 0;
      const cfg = equipCfg[id];
      if (num <= 0 || !cfg) continue;
      if ((S.equips[id] || 0) < num) return err("Không đủ trang bị để nuôi");
      picks.push({ id: Number(id), num, bag: "equip" });
      exp += (Number(cfg.forge_coin) || 0) * num;
    }
    for (const [id, n] of Object.entries(useItems)) {
      const num = Number(n) || 0;
      const cfg = S.itemCfg[id];
      if (num <= 0 || !cfg) continue;
      if ((S.items[id] || 0) < num) return err("Không đủ vật phẩm để nuôi");
      picks.push({ id: Number(id), num, bag: "item" });
      exp += (Number(cfg.add_weishou_exp) || 0) * num;
    }
    if (!picks.length || exp <= 0) return err("Chưa chọn nguyên liệu để nuôi");
    const gold = exp * (Number(S.GV.BEAST_EQUIP_PER_GOLD) || 0);
    if (S.attr.gold < gold) return err("Không đủ vàng");
    for (const p of picks) {
      if (p.bag === "equip") S.addEquip(p.id, -p.num);
      else S.addItem(p.id, -p.num);
    }
    S.attr.gold -= gold;
    store.addExp(b, exp);
    S.push("Beast", { beast: store.beastsByHero[heroId] });
    return {};
  },
};
