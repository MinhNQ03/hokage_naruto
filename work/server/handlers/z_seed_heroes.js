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

// UseItem [itemId, heroId, count]: EXP books level a hero, souls summon one, chips compound, the
// gift/box items (item_type 9/12) really pay out — they used to be consumed with `items: []` (đồ mất).
// Item type 9 tặng sách EXP: `function` ghi tên sách ("Thiên Đường", "Chiến Thuật", "Động Lực") và
// số quyển trong ngoặc (không có = 1). Tra id sách theo đúng tên trong bảng item (item_type 1).
function giftFromBookItem(cfg) {
  const text = String(cfg.function || "");
  const book = S.CONFIG.item.find((r) => Number(r.item_type) === 1 && text.indexOf(String(r.name)) >= 0);
  if (!book) return null;
  const m = /\((\d+)\s*quyển\)/.exec(text);
  return { id: Number(book.id), amount: m ? Number(m[1]) : 1 };
}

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
    // Ghép mảnh (BagCompoundPopup.js:52-77): cần equip.forge_amount mảnh + item.item_com_coin vàng
    // (oracle.compoundNeed). Client gửi count 0/1 nên số mảnh phải tính theo config, không theo params.
    const eq = S.CONFIG.equip.find((r) => Number(r.id) === Number(cfg.merge_id)) || {};
    const chips = Number(eq.forge_amount) || 0;
    const gold = Number(cfg.item_com_coin) || 0;
    if (!chips) return err("Mảnh này không ghép được");
    if ((S.items[id] || 0) < chips) return err("Không đủ mảnh để ghép (" + chips + ")");
    if ((S.attr.gold || 0) < gold) return err("Không đủ vàng để ghép (" + gold + ")");
    S.addItem(id, -chips);
    if (gold) S.attr.gold -= gold;
    S.addEquip(cfg.merge_id, 1);
    return { items: [{ type: 2, item_id: cfg.merge_id, amount: 1 }], use_item_id: id, item: { item_id: id, amount: S.items[id] } };
  }
  // item_type 9 (Quyển tặng sách) / 12 (Rương nhẫn cụ): dùng là phải RA ĐỒ. item.function ghi rõ món
  // được tặng (vd "Dùng tặng Thiên Đường (10 quyển) 1 lần."), type 12 lấy box id ở cột `add_exp`
  // (docs/game_spec/bag.md mục 3, global_var box_drop 52004/52005).
  if (cfg.item_type === 9) {
    const gift = giftFromBookItem(cfg);
    if (!gift) return err("Vật phẩm này chưa có dữ liệu tặng phẩm");
    S.addItem(id, -count);
    S.addItem(gift.id, gift.amount * count);
    return {
      items: [{ type: 1, item_id: gift.id, amount: gift.amount * count }],
      use_item_id: id, item: { item_id: id, amount: S.items[id] },
    };
  }
  if (cfg.item_type === 12) {
    const box = Number(cfg.add_exp) || 0;
    if (!box) return err("Rương này chưa có dữ liệu phần thưởng");
    const draws = S.boxItemUseCount(id) * count;
    S.addItem(id, -count);
    const out = [];
    for (let i = 0; i < draws; i++) {
      const r = S.drawFrom(box);
      if (!r) break;
      S.grant(r);
      out.push(r);
    }
    if (!out.length) return err("Rương này chưa có dữ liệu phần thưởng");
    return { items: out, use_item_id: id, item: { item_id: id, amount: S.items[id] } };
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
