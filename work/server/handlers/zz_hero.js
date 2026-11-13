// Ninja growth on the shared state. Skills (SkillView / SkillItem): points regenerate one per minute
// up to a VIP cap; UpgradeSkill [heroId, skillId] raises a skill one level for the config gold price.
// Equips (EquipView): LearnEquip [equipId, heroId, slot] moves a bag equip into the hero slot;
// UpgradeQuality [heroId] needs all six slots filled, raises quality, clears slots, opens new skills.
const S = require("../state");
const { E } = require("../errors");
// Vĩ thú đã mở của ninja (điều kiện need_fruit của tiến giai bậc >= 10).
const BEASTS = require("../beast_store");

// Trần cấp kỹ năng thường: min(trần theo cấp ninja, cột max_level của config) — MỘT chỗ dùng chung (#148).
const skillRules = require("../skill_rules");

const skillCfg = {};
for (const r of S.CONFIG.skill) skillCfg[r.id] = r;
const price = {};
for (const r of S.CONFIG.skill_level) price[r.level + ":" + r.quality] = r.price;

// #160: hình dạng mặc định + luật cộng/bớt điểm kỹ năng nằm ở server/skill_points.js — console GM
// sửa CÙNG pool này (`misc.skillPts`) nên hai bên dùng chung một luật, không lệch nhau.
const SKILL = require("../skill_points");
const REGEN = SKILL.REGEN;
const maxPoints = SKILL.maxPoints;
const pts = SKILL.pts;
const regen = SKILL.regen;


const qualityRows = {};
for (const r of S.CONFIG.hero_quality) qualityRows[r.hero_id + ":" + r.quality] = r;
// Bảng giá/điều kiện tiến giai theo BẬC HIỆN TẠI (`hero_quality_up`, hero_growth.md mục 3).
const qualityUpRows = {};
for (const r of S.CONFIG.hero_quality_up) qualityUpRows[Number(r.quality)] = r;
const equipCfg = {};
for (const r of S.CONFIG.equip) equipCfg[r.id] = r;

// Ô nhẫn của ninja ở bậc hiện tại: ô j phải là `hero_quality[hero, bậc].equip_j`. Đây là luật client
// vẽ ra màn trang bị (Hero.js:633-647 dựng mỗi ô bằng đúng id đó, EquipView.js:124-137 chỉ gửi id của
// chính ô được bấm) — trước T11b server nhận mọi nhẫn vào mọi ô nên mặc/tiến giai sai ngay từ ải đầu.
function slotEquip(hero, slot) {
  const q = qualityRows[hero.hero_id + ":" + Number(hero.quality || 1)];
  return q ? Number(q["equip_" + slot]) || 0 : 0;
}
const soulOf = (heroId) => S.items[Number(heroId) + 10000] || 0; // hồn = item item_type 2 merge_id = hero

// Story dialogs already shown before a stage (EmbattlePanel compares with lastDialogId).
const dialog = () => S.miscGet("dialog", () => ({ last: 0 }));

module.exports = {
  GetLastDialog: () => ({ lastDialogId: dialog().last }),
  SetLastDialog: (params = []) => { dialog().last = Math.max(dialog().last, Number(params[0]) || 0); return { lastDialogId: dialog().last }; },
  LearnEquip: (params = []) => {
    const equipId = Number(params[0]);
    const h = S.heroes[Number(params[1])];
    const slot = Number(params[2]);
    if (!h || slot < 1 || slot > 6) return E.heroMissing();
    if (!equipCfg[equipId]) return E.noEquip();
    if (h["equip_" + slot]) return E.invalid("ô " + slot + " đã có trang bị, hãy tháo ra trước");
    // Ô j của ninja ở bậc hiện tại chỉ nhận đúng `hero_quality[hero, bậc].equip_j`.
    const want = slotEquip(h, slot);
    if (want && want !== equipId) return E.invalid("ô " + slot + " của ninja này cần nhẫn \"" + (equipCfg[want] ? equipCfg[want].name : want) + "\"");
    // Hai điều kiện client kiểm trước khi gửi lệnh (EquipView.js:110-118): cấp ninja >= cấp nhẫn và
    // phẩm chất ninja >= phẩm chất nhẫn.
    const cfgE = equipCfg[equipId];
    if (Number(cfgE.level) > Number(h.lv)) return E.heroLevel(cfgE.level);
    if (Number(cfgE.quality) > Number(h.quality || 1)) return E.heroLevel(cfgE.quality);
    if ((S.equips[equipId] || 0) <= 0) return E.noEquip();
    S.addEquip(equipId, -1);
    h["equip_" + slot] = equipId;
    S.pushHero(h.hero_id);
    return {};
  },
  UpgradeQuality: (params = []) => {
    const h = S.heroes[Number(params[0])];
    if (!h) return E.heroMissing();
    if (!qualityRows[h.hero_id + ":" + (h.quality + 1)]) return E.maxLevel();
    // 6 ô phải mang ĐÚNG nhẫn của bậc hiện tại (hero_quality.equip_1..6).
    for (let e = 1; e <= 6; e++) {
      const want = slotEquip(h, e);
      if (!h["equip_" + e] || (want && want !== Number(h["equip_" + e]))) return E.noEquip();
    }
    // Điều kiện tiến giai bậc >= 10 (hero_quality_up, hero_growth.md mục 3; client PartnerMain.js:805-935):
    // need_soul (hồn của chính ninja), need_fruit (số vĩ thú đã mở + cấp con thứ need_fruit), need_item
    // (nhẫn trong túi, 16 thì ×2) và type 2 (bậc 12: thêm 300 hồn + awake2_equip_ids).
    const upNeed = qualityUpRows[Number(h.quality)] || {};
    const soulNeed = Number(upNeed.need_soul) || 0;
    if (soulNeed > 0 && soulOf(h.hero_id) < soulNeed) return E.noSoul(soulNeed - soulOf(h.hero_id));
    const fruitNeed = Number(upNeed.need_fruit) || 0;
    if (fruitNeed > 0) {
      const list = BEASTS.beastsByHero[h.hero_id] || [];
      const last = list[fruitNeed - 1];
      if (list.length < fruitNeed || !last || Number(last.lv) < (Number(upNeed.fruit_level) || 1)) {
        return E.beastMissing("vĩ thú thứ " + fruitNeed + " (cấp " + (Number(upNeed.fruit_level) || 1) + ")");
      }
    }
    const itemNeed = {};
    String(upNeed.need_item || "0").split(",").map(Number).filter(Boolean).forEach((id) => { itemNeed[id] = (itemNeed[id] || 0) + 1; });
    const awakeNeed = {};
    if (Number(upNeed.type) === 2) {
      String((S.heroCfg[h.hero_id] || {}).awake2_equip_ids || "").split(",").map(Number).filter(Boolean)
        .forEach((id) => { awakeNeed[id] = (awakeNeed[id] || 0) + 1; itemNeed[id] = (itemNeed[id] || 0) + 1; });
    }
    for (const id of Object.keys(itemNeed)) {
      if ((S.equips[Number(id)] || 0) < itemNeed[id]) return E.noEquip(itemNeed[id] - (S.equips[Number(id)] || 0));
    }
    // Đủ điều kiện -> TRỪ: hồn, rồi nhẫn (need_item + awake2_equip_ids). Vĩ thú không tiêu (chỉ cần có).
    if (soulNeed > 0) S.addItem(Number(h.hero_id) + 10000, -soulNeed);
    for (const id of Object.keys(itemNeed)) S.addEquip(Number(id), -itemNeed[id]);
    const up = S.qualityUp[h.quality];
    if (up && up.new_skill && !h["skill_" + up.new_skill + "_lv"]) {
      // Kỹ năng THAY THẾ (hero_quality_up.del_skill > 0, bậc 12..16): cấp khởi đầu = cấp ô nó thay.
      // Client dựng ô del_skill bằng cấp `skill_<new>_lv` (`Hero.js:446-469` initReplaceSkill, sau khi
      // `Hero.js:210-230` initMaxSkills gộp max cặp ô i/i+5) ⇒ server để 1 thì lần nâng đầu tiên ghi
      // vào ô mới đang Lv.1 và màn hình nhảy về Lv.2 (bug #171).
      // #T140: cấp kế thừa cũng bị kẹp theo max_level của CHÍNH kỹ năng mới (cùng skill_rules.cap như UpgradeSkill):
      // ô del_skill vượt trần (dữ liệu cũ, ví dụ 83) không được chuyển nguyên sang kỹ năng có trần 80.
      const inherit = Number(up.del_skill) > 0 ? (Number(h["skill_" + up.del_skill + "_lv"]) || 0) : 0;
      const newSk = skillCfg[Number((S.heroCfg[h.hero_id] || {})["skill_id_" + up.new_skill]) || 0];
      const kept = newSk ? Math.min(inherit, skillRules.cap(h, newSk)) : inherit;
      h["skill_" + up.new_skill + "_lv"] = Math.max(1, kept);
    }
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
    if (!h) return E.heroMissing();
    const cfg = S.heroCfg[h.hero_id];
    let idx = 0;
    for (let i = 1; i <= 12; i++) if (cfg["skill_id_" + i] === skillId) idx = i;
    const sk = skillCfg[skillId];
    if (!idx || !sk) return E.skillMissing();
    const key = "skill_" + idx + "_lv";
    // Cấp HIỆU DỤNG = cấp client đang vẽ: `Hero.initMaxSkills` (`Hero.js:210-230`) gộp cặp ô i / i+5
    // bằng max (ô 6..10 là bản "+" thay cho ô 1..5 theo `hero_quality_up.del_skill/new_skill`), còn
    // `initReplaceSkill` vẽ ô del_skill bằng cấp ô new_skill. Nâng từ cấp THÔ của riêng ô được gửi
    // làm ô vừa thay (skill_7_lv = 1) nhảy về Lv.2 dù màn hình đang Lv.20 — bug #171 (skill 2 sau
    // Thức Tỉnh 2; các ô 3/4/5 dính cùng lỗi ở bậc 15/16).
    const pair = idx >= 1 && idx <= 10 ? "skill_" + (idx <= 5 ? idx + 5 : idx - 5) + "_lv" : null;
    const lv = Math.max(h[key] || 0, pair ? (h[pair] || 0) : 0);
    if (lv <= 0) return E.skillLocked();
    const cap = skillRules.cap(h, sk);
    // params[2] = số cấp muốn nâng (client cũ không gửi ⇒ 1), kẹp 1..200. Lặp TỪNG cấp với đủ kiểm;
    // dừng ở cấp đầu không đủ điều kiện (cap / điểm / vàng); chưa nâng được cấp nào ⇒ lỗi y như bản cũ.
    const want = Math.min(200, Math.max(1, Math.floor(Number(params[2])) || 1));
    let cur = lv, done = 0, failure = null;
    for (; done < want; ) {
      if (cur >= cap) { failure = E.skillMax(); break; }
      regen();
      if (pts().left <= 0) { failure = E.noSkillPoint(); break; }
      const cost = price[cur + ":" + sk.quality] || 0;
      const fail = S.charge(1, cost);
      if (fail) { failure = fail; break; }
      if (pts().left >= maxPoints()) pts().last = S.NOW();
      pts().left -= 1;
      cur += 1;
      done += 1;
    }
    if (!done) return failure;
    h[key] = cur;
    S.pushHero(h.hero_id);
    return { leftCount: pts().left, skillLv: h[key], upgraded: done };
  },
};
