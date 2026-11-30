// Shops (loaded last, so these override the plain stubs). Every command here must move the numbers
// the player sees: charge the config price AND give the config reward (NGUYÊN TẮC SỐ 1).
// - BuyGoods2 [goodsId]: diamonds -> gold (2001) / stamina (1001) / skill points (9101) / arena
//   fights (3001), or a shop refresh. The price tier is the row the client shows
//   (Config.goods2[id][count+1], count from DailyGet PLAYER_GOODS2_COUNT_ID_<id>), so that counter
//   is what this handler bumps: price and purchase limit stay in sync with the client.
// - ShopInfo [shopType] / BuyShopGoods [rowId, shopType, dropId]: a shop row sells one box_drop row
//   of its box pool. ShopItem builds from the info key "<rowId>_<dropId>"; a plain row id makes the
//   client read Config.box_drop[box][NaN] -> no reward, so the key carries the drop id.
// - SellItem / SellEquip / SellManyItems: gold = sell_price / offer_pc (the prices the client shows)
//   and the bag really loses the items.
const S = require("../state");
const CRIT = require("../gold_crit");
const MINERAL = require("../mineral_state");
const TR = require("../tower_refresh");
const { E } = require("../errors");
const GIFTS = require("../recharge_gifts");
// Bang hội: số lần lễ bái hôm nay (client tự chặn ở 1 — UnionMemberItemRender.js:61-72).
const GUILD = require("../guild_store");
const CONF = S.CONFIG;
// Hàng do bản vá rows_add thêm (J169): chỉ gửi cho client có bản vá (params[1] === 1).
// J171: ô bán đá mới (box_drop là equip skill_pos ≥ 4) bị cổng gems.new_enabled — tắt ⇒ ẩn + chặn mua.
const TUNE = require("../tunables");
const SECRETS = require("../secrets_store");
const PATCH_SHOP_IDS = new Set((((require("../balance_patch.json").rows_add) || {}).shop || []).map((r) => Number(r.id)));


const goodsRows = {};
for (const r of CONF.goods2) (goodsRows[r.id] = goodsRows[r.id] || []).push(r);
const shopById = {};
for (const r of CONF.shop) shopById[r.id] = r;
const dropById = {};
for (const r of CONF.box_drop) dropById[r.id] = r;
const equipById = {};
for (const r of CONF.equip) equipById[r.id] = r;

// Goods2 rows are ordered by buy_count from 1; the client shows row[count+1], i.e. rows[count].
const goodsRow = (id) => {
  const rows = goodsRows[id] || [];
  return rows[S.goods2Count[id] || 0] || null;
};

// Type column of goods2: 1 stamina, 2 gold, 3 arena fights, 10 skill points; the shop refresh ids
// (ConfigGoods2.ID_SHOP_*) reset the entries sold in that shop. `open` = mốc cấp đội trong
// ConfigGlobalVar mà CLIENT kiểm trước khi cho mở tab đó (ShopNinja.js onTableSelect, 8 nhánh if/else);
// server phải giữ đúng điều kiện ấy, nếu không một client còn ở tab bị khoá vẫn trả tiền để làm mới
// shop chưa mở và danh sách đổi sang hàng của shop khác (#121).
const SHOP_RULE = {
  1: { refresh: 4001, open: null },
  2: { refresh: 5001, open: "MYSTERY_SHOP_OPEN_LV" },
  3: { refresh: 6001, open: "LIUDAO_SHOP_OPEN_LV" },
  4: { refresh: 7001, open: "ARENA_OPEN_LV" },
  5: { refresh: 8001, open: "NINJA_FIGHT_OPEN_LV" },
  6: { refresh: 9001, open: "GROUP_OPEN_LV" },
  7: { refresh: 13001, open: "DARK_ARENA_OPEN_LV" },
  9: { refresh: 16001, open: "CS_DARK_ARENA_OPEN_LV" },
  10: { refresh: 9051, open: "GROUP_OPEN_LV" },
};
const REFRESH_SHOP = {}; // goods2 id làm mới -> shop_type
for (const t of Object.keys(SHOP_RULE)) REFRESH_SHOP[SHOP_RULE[t].refresh] = Number(t);
const OPEN_LV = {};
for (const r of CONF.global_var) OPEN_LV[r.k] = Number(r.v_string);
// Lỗi khi shop_type còn khoá với cấp đội hiện tại; null = mở được.
function shopLevelFail(shopType) {
  const rule = SHOP_RULE[shopType];
  const need = (rule && OPEN_LV[rule.open]) || 0;
  if (!need || (Number(S.attr.team_lv) || 0) >= need) return null;
  return E.shopLevel(need);
}
const GOODS_TYPE = { 1: "sp", 2: "gold" }; // goods2 type -> currency field
// type 3 = lượt Đấu trường, 10 = điểm kỹ năng, 14 = lượt Lôi Đài (goods2 12001 "影之竞技场购买N次",
// value 3 lượt) — J63/#137: thiếu 14 nên nút "Mua" của Lôi Đài chỉ hiện "chưa hỗ trợ". type 12 =
// "Cướp tiếp N lần" của Cứ Điểm (goods2 10001) — J188: thiếu 12 nên popup "Cướp tiếp 5 lần" báo
// "Tính năng mua mục này cần máy chủ thật".
const GOODS_SUPPORTED = new Set([1, 2, 3, 10, 12, 14, 17, 20]); // stamina, gold, arena fights, skill points, plunder turns, dark fights
const sold = () => S.miscGet("shopSold", () => ({}));
const refreshed = () => S.miscGet("shopRefreshed", () => ({}));

const isNewGemRow = (row) => CONF.box_drop.some((d) => d.box_id === row.box_id && Number(d.type) === 2 && SECRETS.isNewGem(Number(d.item_id)));
// J268: nhan o ban Da Skin theo vat pham trong box_drop (cung loi voi isNewGemRow), khong ghim id o.
const SKIN_STONE_ID = 10180;
const isSkinRow = row => CONF.box_drop.some(d => d.box_id === row.box_id && Number(d.item_id) === SKIN_STONE_ID);
const skinPrice = () => TUNE.get('skin.shop_price');
const skinOpen = () => TUNE.get('skin.enabled') && skinPrice() > 0;
const shopKey = (rowId, dropId) => rowId + "_" + dropId;
// Random thật theo trọng số box_drop.weight, mỗi ô một lần bốc (lưu theo người chơi: misc.shopRoll[type][rowId] = dropId).
// Làm mới khi: (1) người chơi mua lượt làm mới; (2) tự động theo giờ VN — luật gốc ở client ShopNinja.js:167-258:
// shop 1 (Mộc Diệp) 9h/12h/18h/21h, các shop còn lại 21h. Mốc đã qua kể từ lần bốc cuối ⇒ bốc lại + xoá "đã bán".
const rolls = () => S.miscGet("shopRoll", () => ({}));
const slots = () => S.miscGet("shopSlot", () => ({}));
const REFRESH_HOURS = (type) => (Number(type) === 1 ? [9, 12, 18, 21] : [21]);
// Mốc làm mới gần nhất <= now (giây epoch). process.env.TZ đã ghim giờ VN (vn_time.js).
function lastBoundary(type, nowSec) {
  const now = new Date(nowSec * 1000);
  let best = 0;
  for (let back = 0; back <= 1; back++) {
    for (const h of REFRESH_HOURS(type)) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back, h, 0, 0, 0);
      const s = Math.floor(d.getTime() / 1000);
      if (s <= nowSec && s > best) best = s;
    }
  }
  return best;
}
function weightedPick(pool) {
  const w = pool.map((d) => Math.max(0, Number(d.weight) || 0));
  const sum = w.reduce((a, b) => a + b, 0);
  if (sum <= 0) return pool[Math.floor(Math.random() * pool.length)];
  let r = Math.random() * sum;
  for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r < 0) return pool[i]; }
  return pool[pool.length - 1];
}
function rerollShop(type) {
  const r = (rolls()[type] = {});
  for (const row of CONF.shop) {
    if (Number(row.shop_type) !== Number(type)) continue;
    const pool = CONF.box_drop.filter((d) => d.box_id === row.box_id);
    if (pool.length) r[row.id] = weightedPick(pool).id;
  }
  sold()[type] = {};
}
function ensureFresh(type) {
  const nowSec = Math.floor(Date.now() / 1000);
  const b = lastBoundary(type, nowSec);
  if (!rolls()[type] || (slots()[type] || 0) < b) { rerollShop(type); slots()[type] = Math.max(b, slots()[type] || 0); }
}
// The drop a shop row offers now.
function offeredDrop(row) {
  ensureFresh(row.shop_type);
  const id = (rolls()[row.shop_type] || {})[row.id];
  if (id === undefined) { rerollShop(row.shop_type); }
  return dropById[(rolls()[row.shop_type] || {})[row.id]] || null;
}

module.exports = {
  BuyGoods2: (params = []) => {
    const id = Number(params[0]);
    // J338: 5 id goods2 có `reset_type` 1 = làm mới Tháp Vô Cực (17001) / Tháp Mở rộng (19001-19004),
    // 1 lượt/THÁNG mỗi tháp, bộ đếm riêng theo id (tower_refresh.js). Dòng giá chọn theo số lượt ĐÃ
    // DÙNG TRONG THÁNG (dòng 1 price 0, dòng 2 price 15000), không theo goods2Count thô — bộ đếm của
    // tháng trước còn nằm trong state nên đọc thô sẽ bán dòng 15000 cho lượt miễn phí.
    const monthly = TR.isMonthly(id);
    const used = monthly ? TR.usedInMonth(S.getState(), id) : 0;
    // J452: Tháp Vô Cực 2 lượt/tháng (miễn phí + KC), Tháp Mở rộng 1 — TR.limitOf; client chặn y hệt.
    if (monthly && used >= TR.limitOf(id)) return E.buyLimit();
    const row = monthly ? (goodsRows[id] || [])[used] : goodsRow(id);
    if (!row) return (goodsRows[id] || []).length ? E.buyLimit() : E.shopItemMissing();
    if (Number(row.need_vip_lv) > (Number(S.attr.vip_lv) || 0)) return E.noVip("VIP " + row.need_vip_lv);
    const type = Number(row.type);
    if (!GOODS_SUPPORTED.has(type) && !REFRESH_SHOP[id] && !monthly) return E.unsupported("mua mục này");
    // Làm mới tháp mà id không ứng với tháp nào ⇒ từ chối TRƯỚC khi trừ tiền.
    if (monthly && !TR.towerOf(id)) return E.unsupported("làm mới tháp này");
    // Làm mới shop: shop đó phải đã mở với cấp đội hiện tại (cùng mốc client kiểm ở tab) — nếu không thì
    // không trả tiền cho một danh sách mà người chơi không được xem (#121).
    if (REFRESH_SHOP[id]) {
      const locked = shopLevelFail(REFRESH_SHOP[id]);
      if (locked) return locked;
    }
    // J338b (người dùng 19/11): làm mới tháp KHÔNG bán theo dòng giá của ConfigData. Tháp Vô Cực (10,
    // 17001) miễn phí; Tháp Mở rộng (11-14, 19001-19004) TỐN `tower_ex.refresh_kc` Kim cương (price_type
    // 2) MỖI lần — nguồn: RuleText.js:137 "Tháp mở rộng chỉ làm mới bằng kim cương … không có lượt làm
    // mới miễn phí" + người dùng 19/11. Giá chỉ đọc từ tunable, không hardcode. Trừ tiền TRƯỚC khi trừ
    // lượt/làm mới: thiếu kim cương ⇒ E.money, KHÔNG mất lượt tháng (client chặn y hệt ở onRefresh).
    let priceType = row.price_type;
    let price = row.price;
    if (monthly) {
      priceType = 2; // kim cương (currency["stone"]) — cùng price_type của goods2 dòng 2
      price = TR.priceOf(id, used); // J452: tháp 10 lượt 1 = 0, lượt 2 = tower_vc.refresh_kc
    }
    const fail = S.charge(priceType, price);
    if (fail) return fail;
    const n = Number(row.value) || 0;
    // Mua vàng bằng kim cương (goods2 2001, màn ShopGold): có tỉ lệ BẠO KÍCH ×2 tính theo
    // `global_var.BUY_GOLD_CRIT` (rule + nguồn ở gold_crit.js, bug #124). Vàng đi qua hàm trao thưởng
    // chung (`grantActive` type 3 = vàng, như SellItem) chứ không tự ghi `attr.gold`. Push `Goods2Crit`
    // nằm trong cùng lượt mua và tới TRƯỚC reply — client đọc `_isCrit` ở listener BuyGoods2.
    if (type === 2) {
      const mult = CRIT.roll();
      S.grantActive([{ type: 3, item_id: 0, amount: n * mult }]); // 3 = vàng (ConfigActiveItem)
      if (mult > 1) S.push("Goods2Crit", { crit: mult });
    } else if (GOODS_TYPE[type]) S.attr[GOODS_TYPE[type]] += n;
    // ArenaInfo.fightCount is the number of fights ALREADY used (PkView: còn lại = DAILY_FIGHTS
    // - fightCount), so buying extra fights lowers it instead of raising it.
    // J365: mua lượt mới = bỏ thời gian chờ 10 phút của trận cuối (người dùng 21/11)
    else if (type === 3) { const used0 = Number(S.arena.fight_count) || 0; S.arena.fight_count = Math.max(0, used0 - n); require("../live_state").addBought(S.getState(), "arena", used0 - S.arena.fight_count); require("../live_state").setCd(S.getState(), "arena", 0); }
    // Lôi Đài: cùng nghĩa "số lượt ĐÃ dùng" (ShadowView còn lại = 5 - fightCount) nhưng là bộ đếm
    // RIÊNG (server/dark_arena.js) — trước đây goods2 12001 bị từ chối, và nếu gộp vào arena.fight_count
    // thì mua lượt Lôi Đài lại làm tăng lượt Đấu trường (J63/#137).
    else if (type === 14) { require("../dark_arena").addFights(n); require("../live_state").setCd(S.getState(), "dark", 0); }
    // Cứ Điểm "Cướp tiếp N lần" (goods2 type 12, id 10001, value 5): bộ đếm PLUNDER_COUNT là số lượt
    // ĐÃ dùng hôm nay nên mua = giảm bộ đếm (mineral_state.addPlunderTurns). Hạn mức = số dòng goods2
    // type 12 mở với VIP hiện tại: hết dòng ⇒ goodsRow() null ⇒ E.buyLimit; dòng cần VIP cao hơn ⇒
    // E.noVip ở trên (ConfigData goods2: 21 dòng 10001, need_vip_lv 0..18, giá 10..150 KC).
    // J322: Liên server — goods2 15001 (type 17, 7v7/3v3) và 18001 (type 20, 1v1), value 3 lượt; bộ đếm lượt
    // RIÊNG của cross_arena (dayKey), không động tới Lôi Đài/Đấu trường thường.
    else if (type === 17 || type === 20) { const CA = require("../cross_arena"); const kd = CA.buyKind(S.getState(), id); CA.addFights(S.getState(), kd, n); CA.clearBuyCd(S.getState(), kd); }
    else if (type === 12) MINERAL.addPlunderTurns(n);
    else if (type === 10) require("./zz_hero").addSkillPoints(n);
    // J338: làm mới tháp — "Trở về cấp 1 sau khi làm mới, cấp tối đa giữ nguyên"
    // (LANSTR LostTowerView_Remind_Tips) ⇒ layer/chest về tầng 1 chưa đánh, max_layer GIỮ nguyên.
    else if (monthly) TR.refreshTower(S.getState(), id);
    else { rerollShop(REFRESH_SHOP[id]); refreshed()[REFRESH_SHOP[id]] = (refreshed()[REFRESH_SHOP[id]] || 0) + 1; }
    if (monthly) {
      TR.markUsed(S.getState(), id);
      return { value: 0, count: TR.usedInMonth(S.getState(), id) };
    }
    S.goods2Count[id] = (S.goods2Count[id] || 0) + 1;
    return { value: n, count: S.goods2Count[id] };
  },
  ShopInfo: (params = []) => {
    const type = Number(params[0]) || 1;
    // Một tab shop không có trong config là lỗi thật (client gửi tab của màn đang mở), không phải
    // "shop rỗng" — nếu không người chơi thấy màn trống mà không biết vì sao.
    if (!CONF.shop.some((r) => Number(r.shop_type) === type)) return E.shopMissing();
    const info = {};
    for (const row of CONF.shop) {
      if (row.shop_type !== type) continue;
      if (PATCH_SHOP_IDS.has(Number(row.id)) && Number(params[1]) !== 1) continue;
      if (isNewGemRow(row) && !TUNE.get("gems.new_enabled")) continue;
      if (isSkinRow(row) && !skinOpen()) continue;
      const drop = offeredDrop(row);
      if (!drop) continue;
      const key = shopKey(row.id, drop.id);
      info[key] = (sold()[type] || {})[key] ? 0 : 1;
    }
    return { playerShop: { info: JSON.stringify(info), discount_info: "" } };
  },
  BuyShopGoods: (params = []) => {
    const row = shopById[Number(params[0])];
    if (!row) return E.shopItemMissing();
    if (isNewGemRow(row) && !TUNE.get("gems.new_enabled")) return E.invalidMsg("Đá mới chưa mở");
    if (isSkinRow(row) && !TUNE.get('skin.enabled')) return E.skinOff();
    if (isSkinRow(row) && skinPrice() <= 0) return E.invalidMsg('Giá Đá Skin chờ người dùng chốt');
    const drop = dropById[Number(params[2])];
    if (!drop || drop.box_id !== row.box_id) return E.shopItemMissing();
    // Chỉ bán đúng món đang được bốc cho ô này (shop có thể vừa tự làm mới lúc 9h/12h/18h/21h).
    const cur = offeredDrop(row);
    if (!cur || cur.id !== drop.id) return E.shopItemMissing();
    const key = shopKey(row.id, drop.id);
    sold()[row.shop_type] = sold()[row.shop_type] || {};
    if (sold()[row.shop_type][key]) return E.shopSold();
    const fail = S.charge(row.price_type, isSkinRow(row) ? skinPrice() : row.price);
    if (fail) return fail;
    sold()[row.shop_type][key] = 1;
    S.grant({ type: drop.type, item_id: drop.item_id, amount: drop.amount });
    return { items: [{ type: drop.type, item_id: drop.item_id, amount: drop.amount }] };
  },

  SellItem: (params = []) => {
    const id = Number(params[0]);
    const n = Math.max(1, Number(params[1]) || 1);
    const cfg = S.itemCfg[id];
    if (!cfg) return E.itemMissing();
    if ((S.items[id] || 0) < n) return E.noItem("vật phẩm", n);
    S.addItem(id, -n);
    S.grantActive([{ type: 3, item_id: 0, amount: (Number(cfg.sell_price) || 0) * n }]); // bán: vàng
    return {};
  },
  SellEquip: (params = []) => {
    const id = Number(params[0]);
    const n = Math.max(1, Number(params[1]) || 1);
    const cfg = equipById[id];
    if (!cfg) return E.itemMissing("Trang bị");
    if ((S.equips[id] || 0) < n) return E.noEquip(n);
    S.addEquip(id, -n);
    S.grantActive([{ type: 3, item_id: 0, amount: (Number(cfg.offer_pc) || 0) * n }]); // bán: vàng
    return {};
  },
  SellManyItems: (params = []) => {
    // Client báo tiền = Σ amount × sell_price (ShopSellView.js:22-27) rồi chỉ gửi danh sách id
    // (:57-62) ⇒ bán CẢ stack của từng id, không phải 1 cái mỗi id (#37).
    const ids = String((params && params[0]) || "").split(",").map(Number).filter(Boolean);
    let gold = 0;
    for (const id of ids) {
      const n = Number(S.items[id] || 0);
      if (n <= 0) continue;
      const price = Number(S.itemCfg[id] && S.itemCfg[id].sell_price) || 0;
      S.addItem(id, -n);
      gold += price * n;
    }
    if (!gold) return E.invalid("bạn không có vật phẩm nào để bán");
    S.grantActive([{ type: 3, item_id: 0, amount: gold }]); // bán: vàng
    return { gold };
  },

  // DailyGet answers the goods2 purchase counters the shop screens read (price tier + limits), the
  // Cứ Điểm daily counters (mineral_state.js) và các cờ nhận quà `FIRST_RECHARGE`/`VIP_GIFTBAG_<n>`
  // (GiftView → DropMenu.js:459-478) do recharge_gifts.js giữ — icon quà tắt đúng sau khi nhận.
  DailyGet: (params = []) => {
    const key = String((params && params[0]) || "");
    const gift = GIFTS.dailyValue(key);
    if (gift !== undefined) return { key, value: gift };
    const m = /^PLAYER_GOODS2_COUNT_ID_(\d+)$/.exec(key);
    // Bộ đếm Cứ Điểm (#61): BuyPlunderTimes.js:65,75 hỏi PLUNDER_COUNT; MineralView đọc cùng số qua DailyInfo.
    const mine = MINERAL.bag();
    if (key === "DUG_COUNT") return { key, value: Number(mine.dug) || 0 };
    if (key === "PLUNDER_COUNT") return { key, value: Number(mine.plunder) || 0 };
    // "Bắt đầu lại" Tranh Bá: client tự tính `_remainCount = 1 - value` (ExpeditionMain.js:149-163).
    if (key === "NINJA_FIGHT_RESET_COUNT") return { key, value: S.dayCount("ninjaReset") };
    // Lễ bái bang hội: `UnionMemberItemRender.chooseWay` hỏi WORSHIP_COUNT và chặn khi >= 1 ("Số lần
    // lễ bái hôm nay đã hết") ⇒ trả số lần ĐÃ lễ bái trong ngày, cùng bộ đếm với GetWorShipGold.count2.
    // Đọc KHÔNG tạo khoá (DailyGet là lệnh đọc, chạy trong audit với state khác).
    if (key === "WORSHIP_COUNT") return { key, value: GUILD.worshipCount() };
    // J338: 5 id làm mới tháp (reset_type 1) đếm THEO THÁNG — trả số lượt ĐÃ dùng TRONG THÁNG NÀY
    // (tháng cũ ⇒ 0). Đọc KHÔNG ghi state, không tạo khoá.
    if (m && TR.isMonthly(m[1])) return { key, value: TR.usedInMonth(S.getState(), Number(m[1])) };
    return { key, value: m ? S.goods2Count[Number(m[1])] || 0 : 0 };
  },
};
