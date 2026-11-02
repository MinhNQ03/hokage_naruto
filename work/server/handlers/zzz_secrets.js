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
//   UnWearSecret[secretId]               InlayView.js:115      reply chỉ đọc lỗi
const S = require("../state");
const { E } = require("../errors");
const store = require("../secrets_store");

const list = () => S.secretsList();

module.exports = {
  GetSecrets: () => ({ secrets: list() }),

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

  // Khảm bí kíp vào 6 ô của ninja (pos 1..6). Pos 101..106 là ô NGỌC của `PartnerGem.js` — ngọc vẫn
  // nằm trong túi nhẫn ở mock này (xem báo cáo J61 mục "Chưa làm") nên trả lỗi rõ như trước.
  WearSecret: (params = []) => {
    const heroId = Number(params[0]);
    if (!S.heroes[heroId]) return E.heroMissing();
    const pos = Number(params[1]) || 0;
    if (pos > 100) return E.unsupported("khảm ngọc (ngọc chưa nằm trong kho bí kíp)");
    const rec = S.secretById(params[2]);
    if (!rec) return E.itemMissing("Bí kíp");
    // InlayView.js:133-139: 4 "cuộn EXP" 30104-30107 không được khảm.
    if (store.EXP_SCROLL_IDS.includes(Number(rec.equip_id))) return E.invalidMsg("Cuộn EXP không khảm được");
    if (!store.canWear(rec.equip_id, pos)) return E.invalidMsg("Bí kíp này không khảm được vào ô " + pos);
    if (Number(rec.status) === 1 || Number(rec.hero_id)) return E.invalidMsg("Bí kíp này đang được khảm");
    const busy = list().find((r) => Number(r.status) === 1 && Number(r.hero_id) === heroId && Number(r.pos) === pos);
    if (busy) return E.invalidMsg("Ô này đã có bí kíp, hãy tháo trước");
    rec.status = 1;
    rec.hero_id = heroId;
    rec.pos = pos;
    S.pushSecret(rec);
    return {};
  },

  UnWearSecret: (params = []) => {
    const rec = S.secretById(params[0]);
    if (!rec) return E.itemMissing("Bí kíp");
    if (Number(rec.status) !== 1) return E.invalidMsg("Bí kíp này chưa khảm");
    rec.status = 0;
    rec.hero_id = 0;
    rec.pos = 0;
    S.pushSecret(rec);
    return {};
  },
};
