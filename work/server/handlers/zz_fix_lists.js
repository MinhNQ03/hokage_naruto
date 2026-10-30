// Fixes for data read inside client helper functions (found by tools/check_helpers.js).
// Loads after every z_seed_* file, so these override earlier handlers.
const CONFIG = require("../../decoded/res_vn/res/ConfigData.json");

// --- Soul shop (ShopBoRen.initItems): heroIds (buyable), buyedHeroIds, boxIds slot -> box_drop row id.
// heroIds must have a soul item (item_type 2, merge_id = hero id) or gamePlayer.findSoul returns null.
const SOUL_HERO_IDS = CONFIG.item.filter((r) => r.item_type === 2).map((r) => r.merge_id).slice(0, 12);
const SOUL_BOX_IDS = { 1: 4204, 2: 4205, 3: 4206 }; // box_drop rows; Config.box_drop_item is keyed by row id
const soulShop = { bought: [] };

// --- Beasts (tailed beasts). BeastInfo/UnlockBreast: Beasts = { heroId: [{beast_id, hero_id, lv, exp}] }.
// Beast (server push): beast = [{beast_id, hero_id, lv, exp}] (Player.updateTails).
const BEAST_IDS = CONFIG.beast.filter((b) => b.level === 1).map((b) => b.id);
const beastsByHero = {};
function unlockBeasts(heroId) {
  if (!beastsByHero[heroId]) {
    beastsByHero[heroId] = BEAST_IDS.map((id) => ({ beast_id: id, hero_id: heroId, lv: 1, exp: 0 }));
  }
  return beastsByHero[heroId];
}
unlockBeasts(10020); // Naruto starts with his beasts unlocked on the admin account

// --- Guild war opponent (UnionWarView / CrossUnionWarView init_prepare read data.group.name, server_id).
function opponentGroup(cross) {
  return {
    group: {
      id: cross ? 9002 : 9001,
      name: cross ? "Làng Sương Mù" : "Làng Cát",
      level: 5,
      member_count: 20,
      power: 1500000,
      leader_name: cross ? "Mizukage" : "Kazekage",
      server_id: cross ? 2 : 1,
    },
  };
}

module.exports = {
  GetSoulShopInfo: () => ({
    heroIds: SOUL_HERO_IDS.filter((id) => !soulShop.bought.includes(id)),
    buyedHeroIds: soulShop.bought.slice(),
    boxIds: SOUL_BOX_IDS,
    items: [],
    extraItems: [],
    refresh_time: Math.floor(Date.now() / 1000),
  }),
  // params: [heroId, slotIndex, playerId]. The UI shows no price; each hero soul can be bought once.
  BuySoulShopItem: (params = []) => {
    const heroId = Number(params[0]);
    if (!SOUL_HERO_IDS.includes(heroId)) return { error: { code: 2, msg: "Vật phẩm không tồn tại" } };
    if (soulShop.bought.includes(heroId)) return { error: { code: 1, msg: "Đã mua rồi" } };
    soulShop.bought.push(heroId);
    return { extraItems: [] };
  },

  BeastInfo: () => ({ Beasts: beastsByHero }),
  UnlockBreast: (params = []) => {
    const heroId = Number(params[0]);
    if (!heroId) return { error: { code: 1, msg: "Không tìm thấy ninja" } };
    unlockBeasts(heroId);
    return { Beasts: beastsByHero };
  },
  Beast: (params = []) => {
    const heroId = Number(params[0]) || 10020;
    return { beast: unlockBeasts(heroId) };
  },

  OpponentInfo: () => opponentGroup(false),
  CsOpponentInfo: () => opponentGroup(true),
};
