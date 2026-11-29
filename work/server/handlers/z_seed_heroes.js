// Heroes and bag, backed by the shared player state (state.js). Shapes follow the client models:
// Hero.initUpdate/updateQuality/addEquip/updateNinjaTool, Player.updateItem/updateEquip/updateNinjaTool.
const S = require("../state");
const { E } = require("../errors");
// Cờ BẬN (đang thủ mỏ / đang phái ở trại lính) — một chỗ tính: server/hero_busy.js.
const BUSY = require("../hero_busy");

const asList = (bag, key) => {
  const out = {};
  let i = 0;
  for (const id of Object.keys(bag)) if (bag[id] > 0) out[i++] = { [key]: Number(id), amount: bag[id] };
  return out;
};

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
  if (!cfg) return E.itemMissing();
  const count = Math.max(1, Number(params[2]) || 1);
  if (cfg.item_type !== 2 && (S.items[id] || 0) < count) return E.noItem("vật phẩm", count);

  if (cfg.item_type === 1) {
    if (!S.heroes[heroId]) return E.heroMissing();
    S.addItem(id, -count);
    S.addHeroExp(heroId, (cfg.add_exp || 0) * count);
    return { items: [], use_item_id: id, item: { item_id: id, amount: S.items[id] } };
  }
  if (cfg.item_type === 2) {
    const hid = heroId || id - 10000;
    if (S.heroes[hid]) return E.claimed("ninja");
    const need = (S.heroCfg[hid] && S.heroCfg[hid].sum_soul) || count;
    if ((S.items[id] || 0) < need) return E.noSoul(need);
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
    if (!chips) return E.itemMissing("Mảnh này");
    // J441: Hợp thành nhanh gửi count = số món (QtyPicker.compound); client cũ gửi 0 ⇒ 1. Trọn gói, không ghép dở.
    const k = Math.max(1, Math.min(999, Math.floor(Number(params[2]) || 1)));
    if ((S.items[id] || 0) < chips * k) return E.noItem("mảnh để ghép", chips * k);
    if ((S.attr.gold || 0) < gold * k) return E.gold(gold * k);
    S.addItem(id, -chips * k);
    if (gold) S.attr.gold -= gold * k;
    S.addEquip(cfg.merge_id, k);
    return { items: [{ type: 2, item_id: cfg.merge_id, amount: k }], use_item_id: id, item: { item_id: id, amount: S.items[id] } };
  }
  // item_type 9 (Quyển tặng sách) / 12 (Rương nhẫn cụ): dùng là phải RA ĐỒ. item.function ghi rõ món
  // được tặng (vd "Dùng tặng Thiên Đường (10 quyển) 1 lần."), type 12 lấy box id ở cột `add_exp`
  // (docs/game_spec/bag.md mục 3, global_var box_drop 52004/52005).
  if (cfg.item_type === 9) {
    const gift = giftFromBookItem(cfg);
    if (!gift) return E.unsupported("tặng phẩm của vật phẩm này");
    S.addItem(id, -count);
    S.addItem(gift.id, gift.amount * count);
    return {
      items: [{ type: 1, item_id: gift.id, amount: gift.amount * count }],
      use_item_id: id, item: { item_id: id, amount: S.items[id] },
    };
  }
  if (cfg.item_type === 12) {
    // T94/J129: mỗi rương có 2 bể — `merge_id` = bể CHÍNH (11010→52001, 11020→52002, 11030→52003),
    // `add_exp` = bể BẢO ĐẢM phẩm chất cao (11010→52004, 11020→52005; 11030 = 0 ⇒ không có). Trước đây
    // lấy `add_exp` cho MỌI lượt nên 11020 ra toàn tím còn 11030 (add_exp 0) báo boxMissing.
    const mainBox = Number(cfg.merge_id) || 0;
    // 16/11: rương không có add_exp nhưng server có bể bảo đảm riêng (11030 huyền thoại ⇒ toàn tím).
    const bonusBox = Number(cfg.add_exp) || (S.GUARANTEE_BOX && S.GUARANTEE_BOX[mainBox]) || 0;
    if (!mainBox) return E.boxMissing();
    // T92: "dùng 10" của client đã gửi count = 10 = SỐ RƯƠNG (BagItemPopup.js:244 UseItem [id,0,10]),
    // mỗi rương mở ĐÚNG 1 lượt ⇒ draws = count. Nhân thêm boxItemUseCount (10) là mở 10 rương ra 100 món.
    const draws = count;
    S.addItem(id, -count);
    const out = [];
    for (let i = 0; i < draws; i++) {
      // Như z_box.js:33 (10 lượt = 9 bể chính + 1 bể bảo đảm ở lượt thứ 10). Phần lẻ < 10 và rương
      // không có bể bảo đảm ⇒ toàn bể chính.
      const boxId = bonusBox && i % 10 === 9 ? bonusBox : mainBox;
      const r = S.drawFrom(boxId);
      if (!r) break;
      S.grant(r);
      out.push(r);
    }
    if (!out.length) return E.unsupported("phần thưởng của rương này");
    return { items: out, use_item_id: id, item: { item_id: id, amount: S.items[id] } };
  }
  S.addItem(id, -count);
  return { items: [], use_item_id: id, item: { item_id: id, amount: S.items[id] } };
}

// Cờ "bận" của ninja (hero.idle phía client) phải trả ở MỌI lệnh có `status`, không chỉ GetAllHeroStatus:
//   · GetHeros — LoginLogic.js:432 gán `hero.idle = data.data.heros[id].status` ngay sau khi Login, nên
//     nếu đây là `status` lưu trong DB (luôn 0) thì SAU KHI ĐĂNG NHẬP LẠI mọi ninja đang thủ mỏ/đang ở
//     trại lính đều "rảnh" và chọn được cho việc khác (#136).
//   · Hero — Player.js:195 và MineralTeamItem.js:91-99 gán lại idle từ push này.
// Bản gốc `h` không bị sửa (status 0 vẫn là giá trị lưu DB), chỉ bản trả về có cờ đúng.
// `has_awake` cũng là cờ dẫn xuất từ `quality` (state.js `awakeFlag`): bản ghi cũ lưu 0 với ninja đã
// thức tỉnh vẫn phải trả 1 ngay sau đăng nhập, không cần migration.
// `sel_tf_skill` đi qua CÙNG một chỗ dẫn xuất `S.tfSelected` (state.js): thiếu trường này client hụt
// 1 dòng danh sách kỹ năng và ô kỹ năng thức tỉnh (quality 5) bị vẽ ngoài khung (bug #172).
// #163b: cùng cách state.js pushHero (refreshStats + duyên của CHÍNH chủ) — thiếu thì GetHeros ghi đè
// Hero đã có duyên (login push) bằng chỉ số gốc.
const heroView = (h, sets) => S.tfSelected(S.withFriendship(Object.assign({}, S.refreshStats(Object.assign({}, h)), {
  status: BUSY.statusOf(h.hero_id, sets), has_awake: S.awakeFlag(h.quality),
}), S.getState()));

module.exports = {
  GetHeros: () => {
    const sets = BUSY.busySets();
    const out = {};
    for (const key of Object.keys(S.heroes)) out[key] = heroView(S.heroes[key], sets);
    return { heros: out };
  },
  GetAllHeroStatus: () => {
    const sets = BUSY.busySets();
    return { heros: Object.values(S.heroes).map((h) => ({ hero_id: h.hero_id, status: BUSY.statusOf(h.hero_id, sets) })) };
  },
  Hero: (params) => {
    const h = S.heroes[Number(params && params[0])];
    return h ? { hero: heroView(h, BUSY.busySets()) } : E.heroMissing();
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
