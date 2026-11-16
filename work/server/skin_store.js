// J268 rules: tools/reports/T268_skin_design.md §2–4. No client artwork in phase 1.
const T = require('./tunables');
const rows = require('./data/hero_skins.json');
const KEYS = ['hp', 'atk', 'def', 'mp', 'mp_def', 'cri', 'mp_cri'];
const zero = () => Object.fromEntries(KEYS.map(k => [k, 0]));
const value = key => T.get('skin.' + key);
function record(owner, heroId) {
  const r = owner && owner.misc && owner.misc.skins && owner.misc.skins[heroId] || {};
  return { lv: Math.max(0, Math.min(Math.floor(Number(r.lv) || 0), Math.floor(value('default_max')))),
    owned: Array.isArray(r.owned) ? [...new Set(r.owned.map(Number))] : [], wear: Number(r.wear) || 0 };
}
function save(owner, heroId, r) {
  owner.misc.skins = owner.misc.skins || {};
  owner.misc.skins[heroId] = r;
}
function collection(owner) {
  let score = 0;
  for (const id of Object.keys(owner && owner.misc && owner.misc.skins || {})) {
    if (!owner.heroes || !owner.heroes[id]) continue;
    const r = record(owner, id);
    score += r.lv * value('collect_points.default');
    for (const sid of r.owned) {
      const skin = rows.find(s => s.enabled && Number(s.hero_id) === Number(id) && s.skin_id === sid);
      if (skin) score += value('collect_points.' + skin.rarity);
    }
  }
  const names = ['Đồng', 'Bạc', 'Vàng', 'Bạch Kim', 'Kim Cương'];
  let rank = '', rank_bonus = 0, next_rank_score = null;
  for (let i = 1; i <= names.length; i++) {
    const threshold = value('ranks.' + i + '.score');
    if (score >= threshold) { rank = names[i - 1]; rank_bonus = value('ranks.' + i + '.pct'); }
    else if (next_rank_score === null) next_rank_score = threshold;
  }
  return { score, rank, next_rank_score, rank_bonus };
}
function themeBonus(skin, main) {
  const b = zero(), n = value('rarity_pct.' + skin.rarity);
  if (skin.theme === 'công') b[main] = n;
  if (skin.theme === 'thủ') b.def = b.mp_def = n;
  if (skin.theme === 'sinh_lực') b.hp = n;
  if (skin.theme === 'chí_mạng') b.cri = b.mp_cri = n;
  return b;
}
function bonus(heroId, owner, q) {
  const b = zero();
  if (!value('enabled') || !owner || !owner.heroes || !owner.heroes[heroId]) return b;
  const r = record(owner, heroId), main = Number(q && q.mp) > Number(q && q.atk) ? 'mp' : 'atk';
  b.hp = b[main] = r.lv * value('default_step_pct');
  for (const sid of r.owned) {
    const s = rows.find(s => s.enabled && Number(s.hero_id) === Number(heroId) && s.skin_id === sid);
    if (!s) continue;
    const n = themeBonus(s, main);
    for (const k of KEYS) b[k] += n[k];
  }
  const c = collection(owner);
  for (const k of ['hp', 'atk', 'mp']) b[k] += c.rank_bonus;
  for (const k of KEYS) b[k] = Math.min(b[k], value(k === 'cri' || k === 'mp_cri' ? 'cri_cap' : 'cap_pct'));
  return b;
}
// Reward/admin entry point: duplicate copies convert once per granted copy, never collection points.
function giveSkin(heroId, skinId) {
  const S = require('./state'), owner = S.getState();
  const skin = rows.find(s => s.enabled && s.hero_id === Number(heroId) && s.skin_id === Number(skinId));
  if (!value('enabled') || !skin || !owner.heroes[heroId]) return false;
  const r = record(owner, heroId);
  if (r.owned.includes(Number(skinId))) S.addItem(10180, value('dup_stone.' + skin.rarity));
  else { r.owned.push(Number(skinId)); save(owner, heroId, r); S.syncFriendship(owner); }
  return true;
}
module.exports = { STONE_ID: 10180, giveSkin, rows, KEYS, zero, value, record, save, collection, themeBonus, bonus };
