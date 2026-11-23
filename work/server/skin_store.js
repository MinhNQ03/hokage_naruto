// J268 rules: tools/reports/T268_skin_design.md §2–4 + J268d (bonus riêng theo skin/độ hiếm, sao skin).
// No client artwork in phase 1.
const T = require('./tunables');
const rows = require('./data/hero_skins.json');
const KEYS = ['hp', 'atk', 'def', 'mp', 'mp_def', 'cri', 'mp_cri'];
const zero = () => Object.fromEntries(KEYS.map(k => [k, 0]));
const value = key => T.get('skin.' + key);
const num = v => Number(v) || 0;
const starMax = () => Math.max(1, Math.floor(num(value('star_max'))));
// misc.skins[hero] = {lv, owned[], wear, stars:{skin_id: 1..star_max}}. Bản ghi cũ (J268c) chưa có `stars`
// ⇒ skin đã mở tính 1 sao, không đọc ra NaN/undefined.
function record(owner, heroId) {
  const r = owner && owner.misc && owner.misc.skins && owner.misc.skins[heroId] || {};
  const owned = Array.isArray(r.owned) ? [...new Set(r.owned.map(Number))] : [];
  const raw = r.stars && typeof r.stars === 'object' ? r.stars : {};
  const stars = {}, max = starMax();
  for (const sid of owned) stars[sid] = Math.max(1, Math.min(Math.floor(num(raw[sid])) || 1, max));
  return { lv: Math.max(0, Math.min(Math.floor(num(r.lv)), Math.floor(value('default_max')))),
    owned, wear: Number(r.wear) || 0, stars };
}
function save(owner, heroId, r) {
  owner.misc.skins = owner.misc.skins || {};
  owner.misc.skins[heroId] = r;
}
// Design §2.1: mỗi sao cộng thêm `skin.star_pct`% bonus của CHÍNH skin đó (1 sao = ×1, 3 sao = ×1,4).
function starMul(stars) {
  return 1 + (Math.max(1, Math.floor(num(stars)) || 1) - 1) * num(value('star_pct')) / 100;
}
// Bonus của một dòng hero_skins.json ở `stars`, đã nhân hệ số sao. "atk" trong bonus = công CHÍNH của
// ninja (vật lý hoặc chakra, cái cao hơn ở hero_quality) — giữ đúng quy ước của Skin Mặc định.
function bonusOf(skin, main, stars) {
  const b = zero(), src = skin && skin.bonus || {}, mul = starMul(stars), m = main === 'mp' ? 'mp' : 'atk';
  for (const k of KEYS) if (k !== 'atk') b[k] += num(src[k]) * mul;
  b[m] += num(src.atk) * mul;
  return b;
}
// Điểm sưu tầm (§2.2): bậc mặc định + độ hiếm của từng skin + mỗi sao (J268d).
function collection(owner) {
  let score = 0;
  for (const id of Object.keys(owner && owner.misc && owner.misc.skins || {})) {
    if (!owner.heroes || !owner.heroes[id]) continue;
    const r = record(owner, id);
    score += r.lv * value('collect_points.default');
    for (const sid of r.owned) {
      const skin = rows.find(s => s.enabled && Number(s.hero_id) === Number(id) && s.skin_id === sid);
      if (skin) score += value('collect_points.' + skin.rarity) + r.stars[sid] * value('collect_points.star');
    }
  }
  const names = ['Đồng', 'Bạc', 'Vàng', 'Bạch Kim', 'Kim Cương'];
  let rank = '', rank_bonus = 0, next_rank_score = null;
  for (let i = 1; i <= names.length; i++) {
    const threshold = value('ranks.' + i + '.score');
    if (score >= threshold) { rank = names[i - 1]; rank_bonus = value('ranks.' + i + '.pct'); }
    else { next_rank_score = threshold; break; }
  }
  // J374: skin GIỚI HẠN (rarity 4, skin sự kiện) đã sở hữu cộng thêm skin.limited_aura_pct% HP/công cho MỌI ninja
  // (kể cả ninja không mặc/không có skin), trần skin.limited_aura_cap — để skin sự kiện có giá trị cả khi
  // người chơi không xếp ninja đó vào đội. Vẫn nằm trong trần chung skin.cap_pct ở bonus().
  let limited = 0;
  for (const id of Object.keys(owner && owner.misc && owner.misc.skins || {})) {
    for (const sid of record(owner, id).owned) {
      const skin = rows.find(s => s.enabled && Number(s.hero_id) === Number(id) && s.skin_id === sid);
      if (skin && Number(skin.rarity) === 4) limited += 1;
    }
  }
  const limited_aura = Math.min(limited * num(value('limited_aura_pct')), num(value('limited_aura_cap')));
  return { score, rank, next_rank_score, rank_bonus, limited_aura };
}
// Tổng %/điểm skin của MỘT ninja: Skin Mặc định theo bậc + mọi skin đã mở (× sao) + thưởng hạng sưu tầm,
// mỗi chỉ số bị chặn ở skin.cap_pct (chí mạng: skin.cri_cap điểm). Trả % (không phải hệ số).
function bonus(heroId, owner, q) {
  const b = zero();
  if (!num(value('enabled')) || !owner || !owner.heroes || !owner.heroes[heroId]) return b;
  const r = record(owner, heroId), main = num(q && q.mp) > num(q && q.atk) ? 'mp' : 'atk';
  b.hp = b[main] = r.lv * num(value('default_step_pct'));
  for (const sid of r.owned) {
    const skin = rows.find(s => s.enabled && Number(s.hero_id) === Number(heroId) && s.skin_id === sid);
    if (!skin) continue;
    const one = bonusOf(skin, main, r.stars[sid]);
    for (const k of KEYS) b[k] += one[k];
  }
  const c = collection(owner);
  for (const k of ['hp', 'atk', 'mp']) b[k] += num(c.rank_bonus) + num(c.limited_aura);
  const cap = num(value('cap_pct')), criCap = num(value('cri_cap'));
  for (const k of KEYS) b[k] = Math.min(b[k], k === 'cri' || k === 'mp_cri' ? criCap : cap);
  return b;
}
// Một chỗ DUY NHẤT cấp skin (thưởng chế độ + sự kiện, sau này): chưa có ⇒ 1 sao; trùng ⇒ +1 sao tới
// skin.star_max; đã max ⇒ quy Đá Skin theo skin.dup_stone.<rarity>. Rarity 4 chỉ vào bằng đường này.
function giveSkin(heroId, skinId) {
  const S = require('./state'), owner = S.getState();
  const skin = rows.find(s => s.enabled && Number(s.hero_id) === Number(heroId) && s.skin_id === Number(skinId));
  if (!num(value('enabled')) || !skin || !owner.heroes[heroId]) return false;
  const r = record(owner, heroId), sid = Number(skinId);
  if (!r.owned.includes(sid)) {
    r.owned.push(sid); r.stars[sid] = 1; save(owner, heroId, r); S.syncFriendship(owner);
  } else if (r.stars[sid] < starMax()) {
    r.stars[sid] += 1; save(owner, heroId, r); S.syncFriendship(owner);
  } else S.addItem(10180, value('dup_stone.' + skin.rarity));
  return true;
}
module.exports = { STONE_ID: 10180, giveSkin, rows, KEYS, zero, value, record, save, collection, starMul, starMax, bonusOf, bonus };
