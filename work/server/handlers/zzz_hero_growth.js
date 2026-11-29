// Hero growth commands that used to answer with an empty stub (g4.js), so the number on screen never
// moved: talent (TF) skill level, ninja tool slots / forge, gem forge. Loads last ("zzz_") so it
// overrides every earlier definition.
// Client contract per command:
//   UpgradeTfSkill [heroId, skillId]   SkillItemTF.js:150, reply data.skillLv (:145)
//   WearNinjaTool  [heroId, type, id]  PartnerNinjaTool.js:466, hero.ninja_tool_<type> (Hero.js:612)
//   UnWearNinjaTool [heroId, type]     PartnerNinjaTool.js:496, reply data.ninja_tool
//   UpgradeNinjaTool [toolId, "id,id"] PartnerNinjaToolUpgrade.js:173, reply data.items (popup)
//   UpgradeGem       [equipId, type]   PartnerGemCompound.js:89, bag refreshed by Equip push
//   SelectTfSkill    [heroId, skillId] SkillItemTF.js:109, hero.sel_tf_skill (Hero.js:497)
const S = require("../state");
const { E } = require("../errors");

const GV = S.GV;
const list = (s) => String(s || "").split(",").map(Number);

const toolCfg = {};
for (const r of S.CONFIG.ninja_tool) toolCfg[r.id] = r;
const BAMEN = {};
for (const r of S.CONFIG.ba_men || []) BAMEN[Number(r.level)] = r;
const equipCfg = {};
for (const r of S.CONFIG.equip) equipCfg[r.id] = r;

// Talent skill cost ladder: SkillItemTF.js:174 "Tăng cấp cần: %s hồn phách, %s vàng."
const TF_GOLD = list(GV.TF_SKILL_UPGRADE_COST_GOLD);
const TF_SOUL = list(GV.TF_SKILL_UPGRADE_COST_SOUL);
const TF_NEED = list(GV.TF_SKILL_UPGRADE_NEED_LEVEL);
// Hero soul item id (state.addHero: a duplicate hero becomes hero id + 10000).
const soulOf = (heroId) => Number(heroId) + 10000;

// Paid forge shared by ninja tools (forge_* on ninja_tool) and gems (forge_* on equip):
// take the material copies + gold + diamonds + forge_item, grant the forge_box draw (or target if no box).
function forge(cfg, take, target) {
  const need = Number(cfg.forge_amount) || 0;
  if ((S.equips[take.id] || 0) < need) return E.noEquip(need);
  const gold = Number(cfg.forge_coin) || 0;
  const stone = Number(cfg.forge_stone) || 0;
  const [itemId, itemNum] = String(cfg.forge_item || "0,0").split(",").map(Number);
  if (S.attr.gold < gold) return E.gold(gold);
  if (S.attr.stone < stone) return E.stone(stone);
  if (itemId && itemNum && (S.items[itemId] || 0) < itemNum) return E.noItem("nguyên liệu", itemNum);
  take.add(-need);
  S.attr.gold -= gold;
  S.attr.stone -= stone;
  if (itemId && itemNum) S.addItem(itemId, -itemNum);
  // J420: forge_box (nếu có) là thành phẩm, không cộng thêm target (xem UpgradeNinjaTool).
  const out = cfg.forge_box ? S.drawFrom(Number(cfg.forge_box)) : null;
  const items = [out || { type: 1, item_id: target, amount: 1 }];
  if (out) S.grant(out); else S.addEquip(target, 1);
  return { items };
}

module.exports = {
  UpgradeTfSkill: (params = []) => {
    const h = S.heroes[Number(params[0])];
    if (!h) return E.heroMissing();
    const skillId = Number(params[1]);
    const cfg = S.heroCfg[h.hero_id] || {};
    let slot = 0;
    for (let i = 11; i <= 12; i++) if (cfg["skill_id_" + i] === skillId) slot = i;
    if (!slot) return E.skillMissing();
    const key = "skill_" + slot + "_lv";
    const lv = h[key] || 0;
    // #159 (chủ game 2/11): talent mặc định Lv 1 (state.newHero + chuẩn hoá lúc nạp nhân vật), nên Lv 0
    // chỉ còn khi dữ liệu cũ chưa qua chuẩn hoá — "chưa mở" 13006 chỉ còn khi ninja KHÔNG có ô đó
    // (nhánh `!slot` ở trên trả E.skillMissing).
    if (lv <= 0) return E.skillLocked();
    // Trần Lv 6: TF_SKILL_UPGRADE_* có 5 bậc (Lv 1 → 6).
    if (lv > TF_GOLD.length) return E.skillMax();
    if (h.lv < TF_NEED[lv - 1]) return E.heroLevel(TF_NEED[lv - 1]);
    const soul = soulOf(h.hero_id);
    const needSoul = TF_SOUL[lv - 1] || 0;
    if (needSoul && (S.items[soul] || 0) < needSoul) return E.noSoul(needSoul);
    const fail = S.charge(1, TF_GOLD[lv - 1]);
    if (fail) return fail;
    if (needSoul) S.addItem(soul, -needSoul);
    h[key] = lv + 1;
    S.pushHero(h.hero_id);
    return { skillLv: h[key] };
  },

  WearNinjaTool: (params = []) => {
    const h = S.heroes[Number(params[0])];
    const slot = Number(params[1]);
    const toolId = Number(params[2]);
    if (!h) return E.heroMissing();
    if (!(slot >= 1 && slot <= 6)) return E.invalid("ô ninja tool phải từ 1 đến 6");
    if (!toolCfg[toolId]) return E.itemMissing("Ninja tool");
    if (h["ninja_tool_" + slot] === toolId) return E.invalid("ninja tool này đã ở ô " + slot);
    if ((S.tools[toolId] || 0) <= 0) return E.noItem("ninja tool", 1);
    const old = h["ninja_tool_" + slot] || 0;
    h["ninja_tool_" + slot] = toolId;
    S.pushHero(h.hero_id); // gói Hero TRƯỚC NinjaTool: client dựng hiệu ứng cuộn từ ô mới
    S.addTool(toolId, -1);
    if (old) S.addTool(old, 1); // tháo cái đang mặc về túi
    // Reply kèm số lượng cuối (như UnWear): client áp chắc chắn dù gói NinjaTool đến sớm/muộn (T263).
    const nt = [{ ninja_tool_id: toolId, amount: S.tools[toolId] || 0 }];
    if (old && old !== toolId) nt.push({ ninja_tool_id: old, amount: S.tools[old] || 0 });
    return { ninja_tool: nt };
  },

  UnWearNinjaTool: (params = []) => {
    const h = S.heroes[Number(params[0])];
    const slot = Number(params[1]);
    if (!h) return E.heroMissing();
    if (!(slot >= 1 && slot <= 6)) return E.invalid("ô ninja tool phải từ 1 đến 6");
    const toolId = h["ninja_tool_" + slot] || 0;
    if (!toolId) return E.invalid("ô " + slot + " không có ninja tool");
    h["ninja_tool_" + slot] = 0;
    S.pushHero(h.hero_id); // gói Hero TRƯỚC NinjaTool (xem WearNinjaTool)
    S.addTool(toolId, 1);
    return { ninja_tool: { ninja_tool_id: toolId, amount: S.tools[toolId] } };
  },

  UpgradeNinjaTool: (params = []) => {
    const toolId = Number(params[0]);
    const cfg = toolCfg[toolId];
    if (!cfg) return E.itemMissing("Ninja tool");
    const target = Number(cfg.target_item) || 0;
    if (!toolCfg[target]) return E.itemMissing("Ninja tool nâng cấp");
    // The partner view sends the copies it will eat (PartnerNinjaToolUpgrade.getNinjaTools).
    const used = String(Array.isArray(params[1]) ? params[1].join(",") : params[1] || "").split(",").map(Number).filter(Boolean);
    // getNinjaTools sends forge_amount material copies; the tool being upgraded is consumed on top.
    const need = Number(cfg.forge_amount) || 0;
    if (!used.length || used.length < need) return E.noItem("nguyên liệu để nâng cấp", need);
    if (used.some((id) => id !== toolId)) return E.invalid("nguyên liệu nâng cấp phải là chính ninja tool đó");
    if ((S.tools[toolId] || 0) < need + 1) return E.noItem("ninja tool", need + 1);
    const gold = Number(cfg.forge_coin) || 0;
    const stone = Number(cfg.forge_stone) || 0;
    const [itemId, itemNum] = String(cfg.forge_item || "0,0").split(",").map(Number);
    if (S.attr.gold < gold) return E.gold(gold);
    if (S.attr.stone < stone) return E.stone(stone);
    if (itemId && itemNum && (S.items[itemId] || 0) < itemNum) return E.noItem("nguyên liệu", itemNum);
    // J444: params[2] = số lần ghép (nút "Hợp thành tất cả" như ghép Đá — PartnerGemCompound/UpgradeGem type 1).
    // Client cũ chỉ gửi 2 tham số ⇒ 1 lần như trước. Lần 1 thiếu đã báo lỗi ở trên; các lần sau thiếu ⇒ dừng,
    // giữ những lần đã ghép (giống UpgradeGem). Trần 999 lần/lệnh.
    const times = Math.max(1, Math.min(999, Math.floor(Number(params[2]) || 1)));
    const merged = new Map();
    let made = 0;
    while (made < times) {
      if ((S.tools[toolId] || 0) < need + 1 || S.attr.gold < gold || S.attr.stone < stone) break;
      if (itemId && itemNum && (S.items[itemId] || 0) < itemNum) break;
      S.addTool(toolId, -(need + 1));
      S.attr.gold -= gold;
      S.attr.stone -= stone;
      if (itemId && itemNum) S.addItem(itemId, -itemNum);
      // J357: popup PartnerNinjaToolPopup vẽ theo `type` (ConfigBoxDrop.js): 13 = BOXDROPTYPE_NINJA_TOOL đọc
      // Config.ninja_tool. Trả 1 (vật phẩm) ⇒ findItem(110202) = null ⇒ văng lỗi :48, client bỏ dở cập nhật danh
      // sách + đóng cửa sổ ⇒ người chơi tưởng "lên sao không ăn" (prod 20/11: 7 lần lerr key=UpgradeNinjaTool).
      // J420: `forge_box` LÀ thành phẩm (box_drop 152001 = 100% món +1 122002; bậc Tinh chất forge_type=1 rơi item
      // Tinh chất 10600…), không phải quà thêm. Trước đây cộng target RỒI mở hộp ⇒ ghép 1 ra 2 (prod 25/11).
      const out = cfg.forge_box ? S.drawFrom(Number(cfg.forge_box)) : null;
      const it = out || { type: 13, item_id: target, amount: 1 };
      if (out) S.grant(out); else S.addTool(target, 1);
      const key = it.type + ":" + it.item_id;
      const prev = merged.get(key);
      if (prev) prev.amount = (Number(prev.amount) || 0) + (Number(it.amount) || 0);
      else merged.set(key, Object.assign({}, it));
      made += 1;
    }
    if (made > 1) console.log("[ninjatool] pid=" + S.currentPlayerId() + " tool=" + toolId + " x" + made + " gold=" + gold * made + " kc=" + stone * made);
    return { items: [...merged.values()], count: made };
  },

  SelectTfSkill: (params = []) => {
    const h = S.heroes[Number(params[0])];
    if (!h) return E.heroMissing();
    const skillId = Number(params[1]);
    const cfg = S.heroCfg[h.hero_id] || {};
    if (skillId !== Number(cfg.skill_id_11) && skillId !== Number(cfg.skill_id_12)) return E.skillMissing();
    h.sel_tf_skill = skillId;
    S.pushHero(h.hero_id);
    return { selTfSkill: skillId };
  },

  UpgradeGem: (params = []) => {
    const equipId = Number(params[0]);
    const cfg = equipCfg[equipId];
    if (!cfg) return E.itemMissing("Ngọc");
    const target = Number(cfg.forge_id) || 0;
    if (!equipCfg[target]) return E.itemMissing("Ngọc nâng cấp");
    return forge(cfg, { id: equipId, add: (n) => S.addEquip(equipId, n) }, target);
  },

  // Bí kíp (UpgradeSecret/WearSecret/UnWearSecret) nay ở `handlers/zzz_secrets.js` (J61 #138): kho bí
  // kíp thật + luật lấy từ `secrets_store.js` (config `equip`/`equip_level`, docs/game_spec/secret.md).
  // Bát Môn [heroId, bậc kế] (HeroBaMenView.js:226). Giá bậc kế = dòng `ba_men` của bậc đó (màn hiện
  // item_count × item_id, gold, stone — :36-66; giá tăng theo mốc 25 bậc ngay trong config). Trần = bậc
  // cuối của bảng. Chỉ số cộng vào ninja qua state.refreshStats ⇒ chiến lực tăng theo (Hero.getPower).
  // J441: params[1] = cấp ĐÍCH (client cũ luôn gửi cấp hiện tại + 1 ⇒ 1 cấp như trước). Tu Luyện nhanh gửi cấp đích
  // xa hơn: cộng dồn nguyên liệu/vàng/KC từng cấp, thiếu bất kỳ thứ gì ⇒ từ chối cả lệnh (không lên dở).
  UpgradeBaMen: (params = []) => {
    const h = S.heroes[Number(params[0])];
    if (!h) return E.heroMissing();
    const cur = Number(h.bagate_level) || 0;
    const next = cur + 1;
    if (!BAMEN[next]) return E.maxLevel();
    let target = Math.floor(Number(params[1]) || next);
    if (target < next) target = next;
    if (target > cur + 200) target = cur + 200;
    while (target > next && !BAMEN[target]) target -= 1;
    const need = {}; let gold = 0, stone = 0;
    for (let lv = next; lv <= target; lv += 1) {
      const row = BAMEN[lv];
      const itemId = Number(row.item_id) || 0, itemNum = Number(row.item_count) || 0;
      if (itemId && itemNum) need[itemId] = (need[itemId] || 0) + itemNum;
      gold += Number(row.gold) || 0; stone += Number(row.stone) || 0;
    }
    for (const id of Object.keys(need)) if ((S.items[id] || 0) < need[id]) return E.noItem((S.itemCfg && S.itemCfg[id] && S.itemCfg[id].name) || "nguyên liệu", need[id]);
    if (S.attr.gold < gold) return E.gold(gold);
    if (S.attr.stone < stone) return E.stone(stone);
    S.attr.gold -= gold;
    S.attr.stone -= stone;
    for (const id of Object.keys(need)) S.addItem(Number(id), -need[id]);
    h.bagate_level = target;
    S.pushHero(h.hero_id);
    if (target > next) console.log("[bamen] pid=" + S.currentPlayerId() + " hero=" + h.hero_id + " " + cur + "→" + target + " gold=" + gold + " kc=" + stone);
    return { hero_id: h.hero_id, bagate_level: target };
  },
};
