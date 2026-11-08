// Fixes for data read inside client helper functions (found by tools/check_helpers.js).
// Loads after every z_seed_* file, so these override earlier handlers.
const S = require("../state");
const { E } = require("../errors");
const CONFIG = require("../../decoded/res_vn/res/ConfigData.json");

// --- Soul shop (ShopBoRen.initItems): heroIds (buyable), buyedHeroIds, boxIds slot -> box_drop row id.
// heroIds must have a soul item (item_type 2, merge_id = hero id) or gamePlayer.findSoul returns null.
const SOUL_HERO_IDS = CONFIG.item.filter((r) => r.item_type === 2).map((r) => r.merge_id).slice(0, 12);
const SOUL_BOX_IDS = { 1: 4204, 2: 4205, 3: 4206 }; // box_drop rows; Config.box_drop_item is keyed by row id
const soulShop = () => S.miscGet("soulShop", () => ({ bought: [] }));
const SOUL_AMOUNT = 20; // "×20" in ShopBoRen.addItems

// --- Beasts (tailed beasts). BeastInfo/UnlockBreast: Beasts = { heroId: [{beast_id, hero_id, lv, exp}] }.
// Beast (server push): beast = [{beast_id, hero_id, lv, exp}] (Player.updateTails). The records live in
// server/beast_store.js because the feeding commands (handlers/zzz_beast.js) change their lv/exp.
const store = require("../beast_store");

// --- Guild war opponent (UnionWarView / CrossUnionWarView init_prepare read data.group.name, server_id).
// #182 (listener_shape_audit): listener JoinWarView.js:427 / CrossJoinWarView.js:431 đọc
// `_opponentData.opponent.length` KHÔNG guard trước khi dựng đội hình, nên dù chưa có đối thủ thật
// thì phải trả MẢNG RỖNG (dạng rỗng client chịu được, không bịa thành viên nào), thiếu `opponent` là văng.
function opponentGroup(cross) {
  return {
    opponent: [],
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
    heroIds: SOUL_HERO_IDS.filter((id) => !soulShop().bought.includes(id)),
    buyedHeroIds: soulShop().bought.slice(),
    boxIds: SOUL_BOX_IDS,
    items: [],
    extraItems: [],
    refresh_time: Math.floor(Date.now() / 1000),
  }),
  // params: [heroId, slotIndex, playerId]. ShopBoRen.addItems shows "×20" souls per hero (:169) and its
  // popup adds Config.box_drop_item[drop_id]; the item has to land in the bag, not only in the popup.
  BuySoulShopItem: (params = []) => {
    const heroId = Number(params[0]);
    if (!SOUL_HERO_IDS.includes(heroId)) return E.itemMissing();
    if (soulShop().bought.includes(heroId)) return E.claimed("mảnh ninja này");
    const soul = CONFIG.item.find((r) => r.item_type === 2 && r.merge_id === heroId);
    if (!soul) return E.itemMissing();
    const extra = [];
    const drop = CONFIG.box_drop.find((r) => r.id === Number(SOUL_BOX_IDS[Number(params[1]) || 1]));
    if (drop) { S.grant(drop); extra.push(drop); }
    S.addItem(soul.id, SOUL_AMOUNT);
    soulShop().bought.push(heroId);
    return { extraItems: extra };
  },

  BeastInfo: () => ({ Beasts: store.beastsByHero }),
  // Mở khoá Vĩ thú KẾ TIẾP của một ninja (TailsUpgrade.js:440-475 gửi [heroId]): cần đủ hồn của chính
  // ninja đó — BEAST_UNLOCK_NEED_SOUL = 20,40,…,180 cho con thứ 1..9 (docs/game_spec/beast.md). Hồn là
  // vật phẩm item_type 2 có merge_id = hero id (gamePlayer.findSoulNum). Tài khoản mới chưa có hồn nên
  // không mở được con nào.
  UnlockBreast: (params = []) => {
    const heroId = Number(params[0]);
    if (!heroId || !S.heroes[heroId]) return E.heroMissing();
    const owned = (store.beastsByHero[heroId] || []).length;
    if (owned >= store.BEAST_IDS.length) return E.invalidMsg("Bạn đã mở toàn bộ 9 Vĩ thú rồi");
    const need = store.soulNeeded(owned);
    const soul = CONFIG.item.find((r) => r.item_type === 2 && r.merge_id === heroId);
    const have = soul ? Number(S.items[soul.id]) || 0 : 0;
    if (have < need) return E.noSoul(need);
    // Hồn BỊ TIÊU (giá của lần mở, KHÔNG phải ngưỡng): LANSTR `TailsUpgrade_beastnone` — bản gốc
    // `res/language/zh.json` = "请先消耗伙伴魂魄来解锁尾兽" ("hãy TIÊU HAO hồn của ninja để mở khoá Vĩ
    // thú"; bản việt: "Dùng Hồn mở khoá Vĩ Thú"), và màn Vĩ thú ĐỌC LẠI `findSoulNum()` ngay sau khi mở
    // (`TailsUpgrade.js:509-511`) nên số hồn hiện ra phải GIẢM. Hồn của ninja cũng là tiền tệ bị trừ ở
    // các đường khác (triệu hồi `z_seed_heroes.js:42-44`, tiến giai `zz_hero.js:108`). Trừ qua
    // `S.addItem` để push `Item` trước reply (HUD + màn Vĩ thú cập nhật) và ledger ghi đúng dòng.
    if (need > 0) S.addItem(soul.id, -need);
    store.unlockBeasts(heroId);
    // Số vĩ thú đã mở hiện trên ô ninja ở màn đội hình (Nhất..Cửu) — xem db/characters.js.
    if (S.heroes[heroId]) { S.heroes[heroId].beast = (store.beastsByHero[heroId] || []).length; S.pushHero(heroId); }
    // KHÔNG push `Beast` ở đây: listener của màn Vĩ thú đọc push đó như MỘT bản ghi (TailsUpgrade.updateTails)
    // và reply `Beasts` đã đủ để client dựng lại danh sách (TailsUpgrade.js:449-455).
    return { Beasts: store.beastsByHero };
  },
  // Trùng tên với push `Beast` (Player.updateTails): chỉ ĐỌC vĩ thú của ninja, không mở khoá.
  Beast: (params = []) => ({ beast: store.beastsByHero[Number(params[0])] || [] }),

  OpponentInfo: () => opponentGroup(false),
  CsOpponentInfo: () => opponentGroup(true),
};
