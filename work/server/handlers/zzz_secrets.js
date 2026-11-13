// Bí kíp (秘籍) — nhà Bí Kíp/Học viện, 3 tab: Huấn luyện (`PlayerSchoolInfo` ở zz_modes.js) /
// Khảm Bí Kíp / Ghép Bí Kíp. Trước J61 (#138) mock chưa có kho bí kíp nào: `GetSecrets` trả
// `{secrets: []}` nên tab Ghép hiện "0/0", danh sách chọn liệu TRỐNG; `UpgradeSecret`/`WearSecret`/
// `UnWearSecret` trả "chưa có bảng dữ liệu bí kíp". Nay kho bí kíp ở `misc.secrets` (state.js) và luật
// nằm ở `secrets_store.js` — mọi con số đọc từ config, xem chú thích trong hai file đó.
// Hợp đồng client (docs/game_spec/secret.md):
//   GetSecrets  []                       LoginLogic.js:298     reply {secrets: [record…]} → updateTactics
//   Secret      (server → client)        Player.js:139-146     {secret: record}  (MỘT bản ghi)
//   DeleteSecret(server → client)        Player.js:149-156     {secret: id}      (chính ID, xoá khỏi kho)
//   UpgradeSecret [đích, "id1,id2,…"]    CompoundView.js:643   reply chỉ đọc lỗi; dữ liệu mới qua push
//   WearSecret  [heroId, pos, secretId]  InlayView.js:162      reply chỉ đọc lỗi
//   SwapSecrets [heroA, heroB]           InlayView.js (T51)   reply chỉ đọc lỗi; bản mới qua push Secret
//   UnWearSecret[secretId]               InlayView.js:115      reply chỉ đọc lỗi
const S = require("../state");
const { E } = require("../errors");
const store = require("../secrets_store");
const TUNE = require("../tunables");

const list = () => S.secretsList();
// J170: `gems.new_enabled = 0` ⇒ 3 loại đá mới KHÔNG tồn tại với client (kho đá, push, đội địch), để
// máy chưa cập nhật nóng (thiếu `Config.equip[404xx-406xx]`) không TypeError khi mở màn Ngọc.
const shown = () => (TUNE.get("gems.new_enabled") ? list() : list().filter((r) => !store.isNewGem(r.equip_id)));

module.exports = {
  GetSecrets: () => ({ secrets: shown() }),

  // Ghép bí kíp: ăn bí kíp KHÁC làm liệu để lên cấp/exp cho bí kíp đích.
  UpgradeSecret: (params = []) => {
    const target = S.secretById(params[0]);
    if (!target) return E.itemMissing("Bí kíp");
    // Client KHÔNG cho "Bí Kíp Ninja" (30105) làm bí kíp ĐÍCH (bị loại khỏi danh sách đích ở
    // CompoundView.js:61,197,389 và refreshInventoryMaterials:652) — server từ chối kèm lý do.
    if (Number(target.equip_id) === store.TARGET_LOCKED) return E.invalidMsg("Bí Kíp Ninja không thể làm bí kíp đích");
    const cfg = store.equipCfg[target.equip_id] || {};
    if (Number(target.lv) >= store.maxLevel(cfg.quality)) return E.invalidMsg("Bí kíp đã đạt cấp cao nhất");
    const ids = String(params[1] == null ? "" : params[1]).split(",").map(Number).filter(Boolean);
    if (!ids.length) return E.invalidMsg("Hãy chọn bí kíp làm vật liệu");
    let gain = 0;
    const used = [];
    for (const id of ids) {
      const rec = S.secretById(id);
      if (!rec) return E.itemMissing("Bí kíp làm vật liệu");
      if (Number(rec.id) === Number(target.id)) return E.invalidMsg("Không thể dùng chính bí kíp này làm vật liệu");
      // CompoundView.js:601-606: bí kíp ĐANG KHẢM không được làm liệu.
      if (Number(rec.status) === 1 || Number(rec.hero_id)) return E.invalidMsg("Bí kíp đã khảm không thể làm vật liệu");
      gain += store.materialExp(rec);
      used.push(rec);
    }
    store.addExp(target, gain);
    // Liệu bị TIÊU: xoá khỏi kho + push DeleteSecret để client bỏ khỏi `gamePlayer.tactics`.
    for (const rec of used) {
      const i = list().indexOf(rec);
      if (i >= 0) list().splice(i, 1);
      S.pushSecretDelete(rec.id);
    }
    S.pushSecret(target);
    return {};
  },

  // Khảm vào 6 ô của ninja: pos 1..6 = ô BÍ KÍP (`InlayView.js:162`), pos 101..106 = ô NGỌC
  // (`PartnerGem.js:441` gửi `skill_pos + Tactic.gemPosStart(100)`). Hai loại dùng chung bản ghi kho
  // (`Tactic.js:287-320`) nhưng KHÁC ô: bí kíp chỉ vào 1..6, ngọc chỉ vào 101..106.
  WearSecret: (params = []) => {
    const heroId = Number(params[0]);
    if (!S.heroes[heroId]) return E.heroMissing();
    const pos = Number(params[1]) || 0;
    const rec = S.secretById(params[2]);
    const gem = pos > store.GEM_POS_START;
    if (pos <= 0) return E.invalidMsg("Ô khảm không hợp lệ");
    if (!rec) return E.itemMissing(gem ? "Ngọc" : "Bí kíp");
    if (gem !== store.isGem(rec.equip_id)) {
      return E.invalidMsg(gem ? "Vật phẩm này không phải ngọc nên không khảm vào ô ngọc được"
        : "Ngọc không khảm được vào ô bí kíp");
    }
    const slot = gem ? pos - store.GEM_POS_START : pos; // ô 1..6
    if (slot < 1 || slot > 6) return E.invalidMsg("Ô khảm " + slot + " không tồn tại");
    // J170 — đá mới ô 4/5/6: chỉ đá đúng loại mới vào ô 4/5/6 (canWear lo việc này), ô mở theo cấp ĐỘI
    // và chỉ khi quản trị đã bật `gems.new_enabled` (máy chưa cập nhật nóng không nhận được đá mới).
    if (gem && slot >= 4) {
      if (!TUNE.get("gems.new_enabled")) return E.invalidMsg("Đá mới chưa mở");
      const openLv = Number(TUNE.get("gems.slot456_open_lv")) || store.SLOT456_OPEN_LV;
      if ((Number(S.attr.team_lv) || 0) < openLv) return E.invalidMsg("Đạt cấp đội " + openLv + " để khảm đá ô này");
    }
    if (!store.canWear(rec.equip_id, slot)) {
      return E.invalidMsg((gem ? "Ngọc này" : "Bí kíp này") + " không khảm được vào ô " + slot);
    }
    // InlayView.js:133-139: 4 "cuộn EXP" 30104-30107 không được khảm.
    if (store.EXP_SCROLL_IDS.includes(Number(rec.equip_id))) return E.invalidMsg("Cuộn EXP không khảm được");
    if (Number(rec.status) === 1 || Number(rec.hero_id)) {
      return E.invalidMsg((gem ? "Ngọc này" : "Bí kíp này") + " đang được khảm");
    }
    const busy = list().find((r) => Number(r.status) === 1 && Number(r.hero_id) === heroId && Number(r.pos) === pos);
    // Game gốc (người dùng xác nhận): khảm vào ô đã có ⇒ THAY THẲNG, bản cũ về kho (status 0).
    if (busy) {
      busy.status = 0;
      busy.hero_id = 0;
      busy.pos = 0;
      S.pushSecret(busy);
    }
    rec.status = 1;
    rec.hero_id = heroId;
    rec.pos = pos;
    S.pushSecret(rec);
    return {};
  },

  // Chuyển bí kíp giữa 2 ninja (T51): mọi bí kíp ĐANG KHẢM ô 1..6 của A sang B và ngược lại, giữ pos.
  // Ngọc (pos > 100) đứng yên. Một vòng qua kho, mỗi bản đổi push đúng một lần.
  SwapSecrets: (params = []) => {
    const a = Number(params[0]);
    const b = Number(params[1]);
    if (!S.heroes[a] || !S.heroes[b]) return E.heroMissing();
    if (a === b) return E.invalidMsg("Hãy chọn hai ninja khác nhau");
    for (const r of list()) {
      if (Number(r.status) !== 1) continue;
      const pos = Number(r.pos);
      if (pos < 1 || pos > 6) continue;
      const h = Number(r.hero_id);
      if (h !== a && h !== b) continue;
      r.hero_id = h === a ? b : a;
      S.pushSecret(r);
    }
    return {};
  },

  UnWearSecret: (params = []) => {
    const rec = S.secretById(params[0]);
    if (!rec) return E.itemMissing("Bí kíp hoặc ngọc");
    const gem = store.isGem(rec.equip_id);
    if (Number(rec.status) !== 1) return E.invalidMsg((gem ? "Ngọc này" : "Bí kíp này") + " chưa khảm");
    rec.status = 0;
    rec.hero_id = 0;
    rec.pos = 0;
    S.pushSecret(rec);
    return {};
  },

  // Ghép ngọc (`宝石合成`): `PartnerGemCompound.js:89` gửi `[equipId, type]` — type 0 = ghép MỘT lần,
  // 1 = "Ghép hết" (`CompoundAll`). Luật đọc từ client + config, không tự chế:
  //  · cần `forge_amount` viên CÙNG `equip_id` CHƯA khảm — `Tactic.getGemByEquipId` chỉ đếm bản không
  //    có `hero_id` (`Tactic.js:354-368`), client chặn trước bằng `error_44008` (`PartnerGemCompound.js:67`);
  //  · phí là MỘT trong hai: `forge_coin` vàng, hoặc `forge_item_id` × `forge_item_amount` vật phẩm
  //    (client hiện vàng khi `forge_item_id == 0`, ngược lại hiện vật phẩm — `PartnerGemCompound.js:31-44`);
  //  · ra 1 viên `forge_id`; `forge_id = 0` = cấp cao nhất ⇒ client báo `Max_quality`
  //    (`PartnerGem.js:417-423`), server từ chối cùng lý do.
  // Mọi thay đổi đi qua push `Secret`/`DeleteSecret` (màn Ngọc vẽ lại từ đó).
  UpgradeGem: (params = []) => {
    const equipId = Number(params[0]);
    const cfg = store.equipCfg[equipId];
    if (!cfg) return E.itemMissing("Ngọc");
    // Đường cũ (ghép mảnh trang bị thường, test t15e ghim) giữ nguyên: mọi thứ KHÔNG phải ngọc.
    if (!store.isGem(equipId)) return require("./zzz_hero_growth").UpgradeGem(params);
    // J170: đá mới ô 4/5/6 chỉ ghép được khi quản trị đã bật; không bật thì từ chối TRƯỚC khi trừ gì.
    if (store.isNewGem(equipId) && !TUNE.get("gems.new_enabled")) return E.invalidMsg("Đá mới chưa mở");
    const target = Number(cfg.forge_id) || 0;
    const need = Number(cfg.forge_amount) || 0;
    if (!target || !store.equipCfg[target] || need < 1) return E.invalidMsg("Ngọc này đã đạt cấp cao nhất");
    const gold = Number(cfg.forge_coin) || 0;
    const itemId = Number(cfg.forge_item_id) || 0;
    const itemNum = Number(cfg.forge_item_amount) || 0;
    const pool = () => list().filter((r) => Number(r.equip_id) === equipId
      && !Number(r.hero_id) && Number(r.status) !== 1)
      .sort((a, b) => Number(a.id) - Number(b.id));
    const times = Number(params[1]) === 1 ? Infinity : 1;
    let made = 0;
    for (let k = 0; k < times; k += 1) {
      const gems = pool();
      if (gems.length < need) {
        if (!made) return E.noItem(cfg.name || "Ngọc", need);
        break;
      }
      if (gold && S.attr.gold < gold) { if (!made) return E.gold(gold); break; }
      if (itemId && itemNum && !((S.items[itemId] || 0) >= itemNum)) {
        if (!made) return E.noItem("nguyên liệu ghép ngọc", itemNum);
        break;
      }
      // Liệu bị TIÊU: xoá khỏi kho + push DeleteSecret để client bỏ khỏi `gamePlayer.tactics`.
      for (const rec of gems.slice(0, need)) {
        const i = list().indexOf(rec);
        if (i >= 0) list().splice(i, 1);
        S.pushSecretDelete(rec.id);
      }
      if (gold) S.attr.gold -= gold;
      if (itemId && itemNum) S.addItem(itemId, -itemNum);
      S.addSecret(target, 1); // bản ghi MỚI + push Secret
      made += 1;
    }
    return {};
  },
};
