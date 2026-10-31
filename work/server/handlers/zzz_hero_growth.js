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

const GV = S.GV;
const list = (s) => String(s || "").split(",").map(Number);
const err = (msg) => ({ error: { code: 1, msg } });
const toolCfg = {};
for (const r of S.CONFIG.ninja_tool) toolCfg[r.id] = r;
const equipCfg = {};
for (const r of S.CONFIG.equip) equipCfg[r.id] = r;

// Talent skill cost ladder: SkillItemTF.js:174 "Tăng cấp cần: %s hồn phách, %s vàng."
const TF_GOLD = list(GV.TF_SKILL_UPGRADE_COST_GOLD);
const TF_SOUL = list(GV.TF_SKILL_UPGRADE_COST_SOUL);
const TF_NEED = list(GV.TF_SKILL_UPGRADE_NEED_LEVEL);
// Hero soul item id (state.addHero: a duplicate hero becomes hero id + 10000).
const soulOf = (heroId) => Number(heroId) + 10000;

// Paid forge shared by ninja tools (forge_* on ninja_tool) and gems (forge_* on equip):
// take the material copies + gold + diamonds + forge_item, grant target + a draw from forge_box.
function forge(cfg, take, target) {
  const need = Number(cfg.forge_amount) || 0;
  if ((S.equips[take.id] || 0) < need) return err("Không đủ nguyên liệu để nâng cấp");
  const gold = Number(cfg.forge_coin) || 0;
  const stone = Number(cfg.forge_stone) || 0;
  const [itemId, itemNum] = String(cfg.forge_item || "0,0").split(",").map(Number);
  if (S.attr.gold < gold) return err("Không đủ vàng");
  if (S.attr.stone < stone) return err("Không đủ kim cương");
  if (itemId && itemNum && (S.items[itemId] || 0) < itemNum) return err("Không đủ nguyên liệu");
  take.add(-need);
  S.addEquip(target, 1);
  S.attr.gold -= gold;
  S.attr.stone -= stone;
  if (itemId && itemNum) S.addItem(itemId, -itemNum);
  const items = [{ type: 1, item_id: target, amount: 1 }];
  const bonus = cfg.forge_box ? S.drawFrom(Number(cfg.forge_box)) : null;
  if (bonus) { S.grant(bonus); items.push(bonus); }
  return { items };
}

module.exports = {
  UpgradeTfSkill: (params = []) => {
    const h = S.heroes[Number(params[0])];
    if (!h) return err("Ninja không tồn tại");
    const skillId = Number(params[1]);
    const cfg = S.heroCfg[h.hero_id] || {};
    let slot = 0;
    for (let i = 11; i <= 12; i++) if (cfg["skill_id_" + i] === skillId) slot = i;
    if (!slot) return err("Kỹ năng thiên phú không tồn tại");
    const key = "skill_" + slot + "_lv";
    const lv = h[key] || 0;
    if (lv <= 0) return err("Kỹ năng thiên phú chưa mở");
    if (lv > TF_GOLD.length) return err("Kỹ năng thiên phú đã đạt cấp tối đa");
    if (h.lv < TF_NEED[lv - 1]) return err("Ninja chưa đủ cấp để nâng kỹ năng thiên phú");
    const soul = soulOf(h.hero_id);
    const needSoul = TF_SOUL[lv - 1] || 0;
    if (needSoul && (S.items[soul] || 0) < needSoul) return err("Không đủ hồn phách");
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
    if (!h) return err("Ninja không tồn tại");
    if (!(slot >= 1 && slot <= 6)) return err("Ô ninja tool không hợp lệ");
    if (!toolCfg[toolId]) return err("Ninja tool không tồn tại");
    if (h["ninja_tool_" + slot] === toolId) return err("Ninja tool đã ở ô này");
    if ((S.tools[toolId] || 0) <= 0) return err("Không có ninja tool này");
    S.addTool(toolId, -1);
    const old = h["ninja_tool_" + slot] || 0;
    if (old) S.addTool(old, 1); // tháo cái đang mặc về túi
    h["ninja_tool_" + slot] = toolId;
    S.pushHero(h.hero_id);
    return {};
  },

  UnWearNinjaTool: (params = []) => {
    const h = S.heroes[Number(params[0])];
    const slot = Number(params[1]);
    if (!h) return err("Ninja không tồn tại");
    if (!(slot >= 1 && slot <= 6)) return err("Ô ninja tool không hợp lệ");
    const toolId = h["ninja_tool_" + slot] || 0;
    if (!toolId) return err("Ô này không có ninja tool");
    h["ninja_tool_" + slot] = 0;
    S.addTool(toolId, 1);
    S.pushHero(h.hero_id);
    return { ninja_tool: { ninja_tool_id: toolId, amount: S.tools[toolId] } };
  },

  UpgradeNinjaTool: (params = []) => {
    const toolId = Number(params[0]);
    const cfg = toolCfg[toolId];
    if (!cfg) return err("Ninja tool không tồn tại");
    const target = Number(cfg.target_item) || 0;
    if (!toolCfg[target]) return err("Ninja tool này không nâng cấp được");
    // The partner view sends the copies it will eat (PartnerNinjaToolUpgrade.getNinjaTools).
    const used = String(Array.isArray(params[1]) ? params[1].join(",") : params[1] || "").split(",").map(Number).filter(Boolean);
    // getNinjaTools sends forge_amount material copies; the tool being upgraded is consumed on top.
    const need = Number(cfg.forge_amount) || 0;
    if (!used.length || used.length < need) return err("Không đủ nguyên liệu để nâng cấp");
    if (used.some((id) => id !== toolId)) return err("Nguyên liệu không đúng");
    if ((S.tools[toolId] || 0) < need + 1) return err("Không đủ ninja tool");
    const gold = Number(cfg.forge_coin) || 0;
    const stone = Number(cfg.forge_stone) || 0;
    const [itemId, itemNum] = String(cfg.forge_item || "0,0").split(",").map(Number);
    if (S.attr.gold < gold) return err("Không đủ vàng");
    if (S.attr.stone < stone) return err("Không đủ kim cương");
    if (itemId && itemNum && (S.items[itemId] || 0) < itemNum) return err("Không đủ nguyên liệu");
    S.addTool(toolId, -(need + 1));
    S.attr.gold -= gold;
    S.attr.stone -= stone;
    if (itemId && itemNum) S.addItem(itemId, -itemNum);
    const items = [{ type: 1, item_id: target, amount: 1 }];
    S.addTool(target, 1);
    const bonus = cfg.forge_box ? S.drawFrom(Number(cfg.forge_box)) : null;
    if (bonus) { S.grant(bonus); items.push(bonus); }
    return { items };
  },

  SelectTfSkill: (params = []) => {
    const h = S.heroes[Number(params[0])];
    if (!h) return err("Ninja không tồn tại");
    const skillId = Number(params[1]);
    const cfg = S.heroCfg[h.hero_id] || {};
    if (skillId !== Number(cfg.skill_id_11) && skillId !== Number(cfg.skill_id_12)) return err("Kỹ năng thiên phú không tồn tại");
    h.sel_tf_skill = skillId;
    S.pushHero(h.hero_id);
    return { selTfSkill: skillId };
  },

  UpgradeGem: (params = []) => {
    const equipId = Number(params[0]);
    const cfg = equipCfg[equipId];
    if (!cfg) return err("Ngọc không tồn tại");
    const target = Number(cfg.forge_id) || 0;
    if (!equipCfg[target]) return err("Ngọc này không nâng cấp được");
    return forge(cfg, { id: equipId, add: (n) => S.addEquip(equipId, n) }, target);
  },

  // Secrets (bí kíp) live in the school/tactics inventory the mock does not model yet: answer with a
  // clear error instead of a silent success that leaves the hero slot empty.
  UpgradeSecret: () => err("Chưa có dữ liệu bí kíp trên máy chủ test"),
  WearSecret: () => err("Chưa có dữ liệu bí kíp trên máy chủ test"),
  UnWearSecret: () => err("Chưa có dữ liệu bí kíp trên máy chủ test"),
  UpgradeBaMen: () => err("Chưa có dữ liệu bát môn trên máy chủ test"),
};
