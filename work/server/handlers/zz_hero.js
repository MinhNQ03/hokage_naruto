// Ninja growth on the shared state. Skills (SkillView / SkillItem): points regenerate one per minute
// up to a VIP cap; UpgradeSkill [heroId, skillId] raises a skill one level for the config gold price.
// Equips (EquipView): LearnEquip [equipId, heroId, slot] moves a bag equip into the hero slot;
// UpgradeQuality [heroId] needs all six slots filled, raises quality, clears slots, opens new skills.
const S = require("../state");

const skillCfg = {};
for (const r of S.CONFIG.skill) skillCfg[r.id] = r;
const price = {};
for (const r of S.CONFIG.skill_level) price[r.level + ":" + r.quality] = r.price;

const REGEN = 60; // seconds per point (SkillView.MAX_TIME_REMAIN)
const maxPoints = () => (S.attr.vip_lv >= 5 ? 50 + S.attr.vip_lv - 5 : 10);
const pts = () => S.miscGet("skillPts", () => ({ left: maxPoints(), last: S.NOW() }));

function regen() {
  const max = maxPoints();
  if (pts().left >= max) { pts().last = S.NOW(); return; }
  const gained = Math.floor((S.NOW() - pts().last) / REGEN);
  if (gained > 0) {
    pts().left = Math.min(max, pts().left + gained);
    pts().last += gained * REGEN;
  }
}
const err = (msg) => ({ error: { code: 1, msg } });

const qualityRows = {};
for (const r of S.CONFIG.hero_quality) qualityRows[r.hero_id + ":" + r.quality] = r;

// Story dialogs already shown before a stage (EmbattlePanel compares with lastDialogId).
const dialog = () => S.miscGet("dialog", () => ({ last: 0 }));

module.exports = {
  GetLastDialog: () => ({ lastDialogId: dialog().last }),
  SetLastDialog: (params = []) => { dialog().last = Math.max(dialog().last, Number(params[0]) || 0); return { lastDialogId: dialog().last }; },
  LearnEquip: (params = []) => {
    const equipId = Number(params[0]);
    const h = S.heroes[Number(params[1])];
    const slot = Number(params[2]);
    if (!h || slot < 1 || slot > 6) return err("Ninja không tồn tại");
    if (h["equip_" + slot]) return err("Ô đã có trang bị");
    if ((S.equips[equipId] || 0) <= 0) return err("Không có trang bị này");
    S.addEquip(equipId, -1);
    h["equip_" + slot] = equipId;
    S.pushHero(h.hero_id);
    return {};
  },
  UpgradeQuality: (params = []) => {
    const h = S.heroes[Number(params[0])];
    if (!h) return err("Ninja không tồn tại");
    if (!qualityRows[h.hero_id + ":" + (h.quality + 1)]) return err("Đã đạt bậc tối đa");
    for (let e = 1; e <= 6; e++) if (!h["equip_" + e]) return err("Chưa đủ trang bị");
    const up = S.qualityUp[h.quality];
    if (up && up.new_skill && !h["skill_" + up.new_skill + "_lv"]) h["skill_" + up.new_skill + "_lv"] = 1;
    h.quality += 1;
    for (let e = 1; e <= 6; e++) h["equip_" + e] = 0;
    S.pushHero(h.hero_id);
    return {};
  },
  SkillUpgradeInfo: () => { regen(); return { leftCount: pts().left, lastTime: pts().last }; },
  // Skill points bought with diamonds (goods2 9101) go into the same pool SkillView reads.
  addSkillPoints: (n) => { regen(); pts().left += Math.max(0, Number(n) || 0); return { leftCount: pts().left, lastTime: pts().last }; },
  UpgradeSkill: (params = []) => {
    const h = S.heroes[Number(params[0])];
    const skillId = Number(params[1]);
    if (!h) return err("Ninja không tồn tại");
    const cfg = S.heroCfg[h.hero_id];
    let idx = 0;
    for (let i = 1; i <= 12; i++) if (cfg["skill_id_" + i] === skillId) idx = i;
    const sk = skillCfg[skillId];
    if (!idx || !sk) return err("Kỹ năng không tồn tại");
    const key = "skill_" + idx + "_lv";
    const lv = h[key] || 0;
    if (lv <= 0) return err("Kỹ năng chưa mở");
    const cap = h.lv - (sk.quality === 3 ? 20 : sk.quality === 4 ? 40 : 0);
    if (lv >= cap) return err("Kỹ năng đã đạt cấp tối đa");
    regen();
    if (pts().left <= 0) return err("Không đủ điểm kỹ năng");
    const cost = price[lv + ":" + sk.quality] || 0;
    const fail = S.charge(1, cost);
    if (fail) return fail;
    if (pts().left >= maxPoints()) pts().last = S.NOW();
    pts().left -= 1;
    h[key] = lv + 1;
    S.pushHero(h.hero_id);
    return { leftCount: pts().left, skillLv: h[key] };
  },
};
