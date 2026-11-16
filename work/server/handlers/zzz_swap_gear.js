// J277 — HOÁN ĐỔI Gem + Equip (nhẫn cụ) giữa 2 ninja trong MỘT lượt.
//
// Hợp đồng client (modules/ninjas/SwapGearView.js):
//   SwapHeroGear [heroA, heroB, gem 0/1, equip 0/1] (≥1 cờ)
//     reply { hero_a, hero_b, gem, equip, power_a, power_b } — lực chiến MỚI của 2 ninja
//     (cùng số với `hero_snapshot` = `S.heroPower`, tức số client hiện ở Hero.getPower).
//   Đẩy: Hero của CẢ 2 ninja rồi tới Secret của từng ngọc đã đổi chủ (client cập nhật sức mạnh).
//
// Luật "món sang ninja mới phải qua ĐÚNG luật mặc tay":
//   · NHẪN CỤ — WearNinjaTool (handlers/zzz_hero_growth.js:82-100) chỉ đòi: nhẫn cụ có trong
//     cấu hình (`toolCfg[toolId]`), ô 1..6, và còn ≥1 trong TÚI. Hoán đổi KHÔNG đụng túi (món đang
//     mặc không nằm trong túi) và không đổi số ô, nên mọi món đều sang được — chỉ cần kiểm lại
//     "có trong cấu hình" để bản ghi cũ trỏ tới nhẫn cụ đã bị xoá khỏi config không lọt qua.
//   · NGỌC — WearSecret (handlers/zzz_secrets.js:63-105) đòi `store.canWear(rec.equip_id, slot)` và
//     chặn ô 4-6 khi `gems.new_enabled = 0` hoặc cấp đội < `gems.slot456_open_lv`. Ô đích giữ nguyên
//     số ô nên canWear vẫn đúng như lúc khảm; riêng ô 4-6 đang KHOÁ thì cả lệnh bị TỪ CHỐI (không
//     tráo món nào) — chọn "báo lỗi rõ" thay vì "để món ở chủ cũ" để không có nửa lệnh thành công.
//
// Nguyên tử: mọi kiểm tra xong mới ghi; ghi là gán lại 6 ô + đổi chủ bản ghi ngọc (pos/cấp giữ nguyên).
const S = require("../state");
const E = require("../errors").E;
const TUNE = require("../tunables");
const BUSY = require("../hero_busy");
const SNAP = require("../hero_snapshot");
const store = require("../secrets_store");

const SLOTS = 6;
const toolCfg = {};
for (const r of S.CONFIG.ninja_tool || []) toolCfg[r.id] = r;

// Lực chiến server nhìn thấy cho ninja này — y hệt guild_store.livePower (BXH/danh sách bạn bè).
function powerOf(heroId) {
  const h = S.heroes[heroId];
  if (!h) return 0;
  const view = S.withFriendship(S.refreshStats(Object.assign({}, h)), S.getState());
  return Number((SNAP.snapshot(view, S.secretsList()) || {}).fight_value) || 0;
}
// Ngọc đang khảm ô `slot` (pos 101..106 = ô NGỌC, secrets_store.GEM_POS_START) — cùng cách
// WearSecret/UnWearSecret and hero_snapshot.wornGems xác định ô.
function gemAt(list, heroId, slot) {
  const hero = Number(heroId);
  const pos = store.GEM_POS_START + slot;
  for (const r of list) {
    if (Number(r.status) !== 1) continue;
    if (Number(r.hero_id) !== hero) continue;
    if (Number(r.pos) !== pos) continue;
    return r;
  }
  return null;
}

module.exports = {
  SwapHeroGear: (params = []) => {
    const idA = Number(params[0]) || 0;
    const idB = Number(params[1]) || 0;
    const wantGem = Number(params[2]) ? 1 : 0;
    const wantEquip = Number(params[3]) ? 1 : 0;
    if (!wantGem && !wantEquip) return E.invalid("chưa chọn đổi Gem hay Equip");
    if (!idA || !idB) return E.invalid("chưa chọn đủ 2 ninja để hoán đổi");
    const a = S.heroes[idA];
    const b = S.heroes[idB];
    if (!a || !b) return E.heroMissing();
    if (idA === idB) return E.invalidMsg("Phải chọn 2 ninja khác nhau để hoán đổi");
    // Ninja đang bận (trấn giữ cứ điểm / ở trại lính bang) thì không được đổi đồ — cùng tập bận
    // mà DugTreasure/SetHire dùng (server/hero_busy.js).
    const sets = BUSY.busySets();
    for (const id of [idA, idB]) {
      if (BUSY.statusOf(id, sets) !== BUSY.IDLE) return E.heroBusy("Ninja " + BUSY.label(id, sets));
    }
    // Phí: tunable `gear_swap.cost_stone` (mặc định 0 = miễn phí, đúng yêu cầu J277).
    const cost = Math.max(0, Number(TUNE.get("gear_swap.cost_stone")) || 0);
    if (cost > 0 && Number(S.attr.stone) < cost) return E.stone(cost);

    // ---- KIỂM TRA (chưa ghi gì) ----
    if (wantEquip) {
      for (const h of [a, b]) {
        for (let i = 1; i <= SLOTS; i += 1) {
          const toolId = Number(h["ninja_tool_" + i]) || 0;
          if (toolId && !toolCfg[toolId]) return E.itemMissing("Nhẫn cụ #" + toolId);
        }
      }
    }
    const moves = []; // { rec, to } — ngọc đổi chủ, giữ nguyên pos (ô) và lv
    if (wantGem) {
      const list = S.secretsList();
      const newOn = !!TUNE.get("gems.new_enabled");
      const openLv = Number(TUNE.get("gems.slot456_open_lv")) || 0;
      const teamLv = Number(S.attr.team_lv) || 0;
      for (const [from, to] of [[a, b], [b, a]]) {
        for (let slot = 1; slot <= SLOTS; slot += 1) {
          const rec = gemAt(list, from.hero_id, slot);
          if (!rec) continue;
          if (slot >= 4 && (!newOn || teamLv < openLv)) {
            return E.invalidMsg("Ô ngọc " + slot + " đang khoá nên chưa hoán đổi được (mở ở cấp đội " + openLv + ")");
          }
          if (!store.canWear(Number(rec.equip_id), slot)) return E.invalidMsg("Ngọc #" + rec.equip_id + " không khảm được vào ô " + slot);
          moves.push({ rec, to });
        }
      }
      if (!moves.length) return E.invalidMsg("Cả 2 ninja đều không khảm ngọc nào để hoán đổi");
    }

    // ---- GHI ----
    if (wantEquip) {
      const ta = [];
      const tb = [];
      for (let i = 1; i <= SLOTS; i += 1) {
        ta.push(Number(a["ninja_tool_" + i]) || 0);
        tb.push(Number(b["ninja_tool_" + i]) || 0);
      }
      for (let i = 1; i <= SLOTS; i += 1) {
        a["ninja_tool_" + i] = tb[i - 1];
        b["ninja_tool_" + i] = ta[i - 1];
      }
    }
    for (const m of moves) m.rec.hero_id = Number(m.to.hero_id);
    if (cost > 0) S.attr.stone = Number(S.attr.stone) - cost;

    // Đẩy Hero CẢ 2 TRƯỚC (client tính lại lực chiến), rồi Secret của từng ngọc đã đổi chủ.
    S.pushHero(idA);
    S.pushHero(idB);
    for (const m of moves) S.pushSecret(m.rec);
    return {
      hero_a: idA,
      hero_b: idB,
      gem: wantGem,
      equip: wantEquip,
      power_a: powerOf(idA),
      power_b: powerOf(idB),
    };
  },
};
