// Shop and daily/event data, seeded from the real config (decoded ConfigData.json).
const path = require("path");
const CONFIG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const NOW = () => Math.floor(Date.now() / 1000);

// Shop rows of one shop_type; onSell is the number left for sale (1 = available).
const shopRows = (type) => CONFIG.shop.filter((r) => r.shop_type === Number(type || 1));

// Charge a shop purchase against the shared player currency. Returns an error object if short.
function charge(priceType, price) {
  const field = global.__currency && global.__currency[priceType];
  if (!field || !global.__player) return null;
  if (global.__player[field] < price) return E.money(priceType, price);
  global.__player[field] -= price;
  return null;
}
const CONF = require("../../decoded/res_vn/res/ConfigData.json");
const S = require("../state"); // staminaNow(): hồi thể lực thật theo INTERVAL_SP (#40)
const CARD = require("../cards"); // J151: khoá thẻ cho ServerInfo.playerInfo
const { E } = require("../errors");

module.exports = {
  BuyGoods2: (params) => {
    const row = CONF.goods2.find((r) => r.id === Number(params && params[0]));
    if (!row) return E.shopItemMissing();
    return charge(row.price_type, row.price) || {};
  },
  BuyShopGoods: (params) => {
    const row = CONF.shop.find((r) => r.id === Number(params && params[0]));
    if (!row) return E.shopItemMissing();
    return charge(row.price_type, row.price) || {};
  },
  ShopInfo: (params) => {
    const rows = shopRows(params && params[0]);
    const info = {};
    rows.forEach((r) => { info[r.id] = 1; });
    return { playerShop: { info: JSON.stringify(info), discount_info: "" } };
  },

  GetSoulShopInfo: () => ({ items: [], extraItems: [], refresh_time: NOW() }),
  BuySoulShopItem: () => ({ extraItems: [] }),

  DailyInfo: () => ({ dailyCount: {} }),
  SignInInfo: () => ({ days: [] }),
  LanternInfo: () => ({ lanterns: [] }),
  // `spTime` = mốc chu kỳ hồi hiện tại, KHÔNG phải now (client tự đếm ngược, MainScene.js:1520);
  // đồng thời hồi thể lực thật theo INTERVAL_SP/PER_SP_ADD tới trần level[team_lv].init_sp (#40).
  SpInfo: () => S.staminaNow(),
  MessageInfo: () => ({ messages: [] }),

  GetAllEvents: () => ({ events: [], key: "", process_list: [], value: "" }),
  GetAllEventsProcess: () => ({ key: "", process_list: [], value: "" }),

  // J151: `playerInfo` phải có khoá THẺ + PLAYER_GOODS_COUNT_ID_<id> — Shop/DropMenu đọc thẳng
  // (ShopStone.js:107-163, DropMenu.js:419-446), trước đây rỗng nên thẻ đã mua không có hạn và gói
  // đã mua vẫn hiện bonus lần đầu.
  ServerInfo: () => {
    const st = S.getState();
    return {
      playerInfo: CARD.serverInfoKeys(st, Math.floor(Date.now() / 1000)),
      serverInfo: { id: 1, name: "S1 Làng Lá" },
    };
  },

  BeastInfo: () => ({
    Beasts: CONFIG.beast.filter((b) => b.level === 1).reduce((acc, b) => {
      acc[b.id] = { id: b.id, level: 1, exp: 0 };
      return acc;
    }, {}),
  }),
  UnlockBreast: () => ({ Beasts: {} }),
  Beast: (params) => ({ beast: { id: params && params[0], level: 1, exp: 0 } }),
};
