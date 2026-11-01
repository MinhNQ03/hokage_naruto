// Beasts (tailed beasts) state shared by BeastInfo/UnlockBreast/Beast (handlers/zz_fix_lists.js) and
// the feeding commands (handlers/zzz_beast.js). Record shape the client reads: Player.updateTails /
// Hero.beasts keyed by beast_id, with lv + exp.
// Per character (S.misc). A brand-new account has NO beast: a ninja unlocks them one by one through
// UnlockBreast, which needs BEAST_UNLOCK_NEED_SOUL souls of that same ninja (20,40,…,180 —
// docs/game_spec/beast.md). Before T4c the old mock gave Naruto (10020) all nine beasts on every new
// account, so the embattle card showed "Cửu" and the beast screen said "đã mở toàn bộ".
const S = require("./state");

// The nine beasts in unlock order (a config `beast` row of level 1 is one beast).
const BEAST_IDS = S.CONFIG.beast.filter((b) => Number(b.level) === 1).map((b) => Number(b.id)).sort((a, b) => a - b);
// Config.beast[id][level].upg_exp is the exp needed to leave that level (TailsUpgrade.js:290).
const upgExp = {};
const maxLv = {};
for (const r of S.CONFIG.beast) {
  upgExp[r.id + ":" + r.level] = Number(r.upg_exp) || 0;
  maxLv[r.id] = Math.max(maxLv[r.id] || 0, Number(r.level) || 1);
}
// Souls needed to unlock the next beast (global_var BEAST_UNLOCK_NEED_SOUL = "20,40,...,180").
const SOUL_NEED = String(S.GV.BEAST_UNLOCK_NEED_SOUL || "").split(",").map(Number);

const beasts = () => S.miscGet("beasts", () => ({}));

// Soul price of the NEXT beast of a hero that already has `owned` beasts (0 = list open).
function soulNeeded(owned) {
  return Number(SOUL_NEED[Number(owned) || 0]) || 0;
}

// Adds the next locked beast of the hero (lv 1, exp 0) and returns it, or null when all nine are
// open. Price is NOT checked here: the UnlockBreast handler applies the soul rule from beast.md.
function unlockBeasts(heroId) {
  const by = beasts();
  const list = by[heroId] || (by[heroId] = []);
  if (list.length >= BEAST_IDS.length) return null;
  const rec = { beast_id: BEAST_IDS[list.length], hero_id: Number(heroId), lv: 1, exp: 0 };
  list.push(rec);
  return rec;
}

// Adds exp and returns the record; exp past the last level is dropped, as the real client shows no
// bar left to fill at max level.
function addExp(beast, n) {
  const need = (lv) => upgExp[beast.beast_id + ":" + lv] || 0;
  beast.exp += Number(n) || 0;
  while (beast.lv < (maxLv[beast.beast_id] || 1) && beast.exp >= need(beast.lv) && need(beast.lv) > 0) {
    beast.exp -= need(beast.lv);
    beast.lv += 1;
  }
  if (beast.lv >= (maxLv[beast.beast_id] || 1)) beast.exp = 0;
  return beast;
}

// Exp còn thiếu để lên cấp tối đa (exp nạp quá mức này bị bỏ — client trừ nó khỏi giá vàng,
// TailsUpgrade.js `_virtual_exp_out`).
function expToMax(beast) {
  const top = maxLv[beast.beast_id] || 1;
  let need = 0;
  for (let lv = beast.lv; lv < top; lv++) need += upgExp[beast.beast_id + ":" + lv] || 0;
  return Math.max(0, need - (Number(beast.exp) || 0));
}
module.exports = { BEAST_IDS, expToMax, SOUL_NEED, soulNeeded, unlockBeasts, addExp, maxLv, get beastsByHero() { return beasts(); } };
