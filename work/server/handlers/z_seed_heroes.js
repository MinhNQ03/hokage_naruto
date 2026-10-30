// Heroes and bag, backed by the shared player state (state.js). Shapes follow the client models:
// Hero.initUpdate/updateQuality/addEquip/updateNinjaTool, Player.updateItem/updateEquip/updateNinjaTool.
const S = require("../state");

const asList = (bag, key) => {
  const out = {};
  let i = 0;
  for (const id of Object.keys(bag)) if (bag[id] > 0) out[i++] = { [key]: Number(id), amount: bag[id] };
  return out;
};
const err = (msg) => ({ error: { code: 1, msg } });

// UseItem [itemId, heroId, count]: EXP books level a hero, souls summon one, chips compound.
function useItem(params = []) {
  const id = Number(params[0]);
  const heroId = Number(params[1]) || 0;
  const cfg = S.itemCfg[id];
  if (!cfg) return err("Vật phẩm không tồn tại");
  const count = Math.max(1, Number(params[2]) || 1);
  if (cfg.item_type !== 2 && (S.items[id] || 0) < count) return err("Không đủ vật phẩm");

  if (cfg.item_type === 1) {
    if (!S.heroes[heroId]) return err("Ninja không tồn tại");
    S.addItem(id, -count);
    S.addHeroExp(heroId, (cfg.add_exp || 0) * count);
    return { items: [], use_item_id: id, item: { item_id: id, amount: S.items[id] } };
  }
  if (cfg.item_type === 2) {
    const hid = heroId || id - 10000;
    if (S.heroes[hid]) return err("Đã có ninja này");
    const need = (S.heroCfg[hid] && S.heroCfg[hid].sum_soul) || count;
    if ((S.items[id] || 0) < need) return err("Không đủ hồn");
    S.addItem(id, -need);
    S.addHero(hid);
    return { items: [], use_item_id: id, item: { item_id: id, amount: S.items[id] } };
  }
  if (cfg.item_type === 3 && cfg.merge_id) {
    S.addItem(id, -count);
    S.addEquip(cfg.merge_id, 1);
    return { items: [{ type: 2, item_id: cfg.merge_id, amount: 1 }], use_item_id: id, item: { item_id: id, amount: S.items[id] } };
  }
  S.addItem(id, -count);
  return { items: [], use_item_id: id, item: { item_id: id, amount: S.items[id] } };
}

module.exports = {
  GetHeros: () => ({ heros: S.heroes }),
  GetAllHeroStatus: () => ({ heros: Object.values(S.heroes).map((h) => ({ hero_id: h.hero_id, status: h.status })) }),
  Hero: (params) => {
    const h = S.heroes[Number(params && params[0])];
    return h ? { hero: h } : err("Ninja không tồn tại");
  },
  BagInfo: () => ({ items: asList(S.items, "item_id"), equip: asList(S.equips, "equip_id"), ninja_tools: asList(S.tools, "ninja_tool_id") }),
  UseItem: useItem,
  Item: (params) => {
    const id = Number(params && params[0]);
    return { item: { item_id: id, amount: S.items[id] || 0 } };
  },
  Equip: (params) => {
    const id = Number(params && params[0]);
    return { equip: { equip_id: id, amount: S.equips[id] || 0 } };
  },
  NinjaTool: (params) => {
    const id = Number(params && params[0]);
    return { ninja_tool: { ninja_tool_id: id, amount: S.tools[id] || 0 } };
  },
  GetSecrets: () => ({ secrets: [] }),
  Secret: () => ({ secret: null }),
  DeleteSecret: () => ({ secret: null }),
};
