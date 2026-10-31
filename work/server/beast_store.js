// Beasts (tailed beasts) state shared by BeastInfo/UnlockBreast/Beast (handlers/zz_fix_lists.js) and
// the feeding commands (handlers/zzz_beast.js). Record shape the client reads: Player.updateTails /
// Hero.beasts keyed by beast_id, with lv + exp.
const S = require("./state");

const BEAST_IDS = S.CONFIG.beast.filter((b) => b.level === 1).map((b) => b.id);
// Config.beast[id][level].upg_exp is the exp needed to leave that level (TailsUpgrade.js:290).
const upgExp = {};
const maxLv = {};
for (const r of S.CONFIG.beast) {
  upgExp[r.id + ":" + r.level] = Number(r.upg_exp) || 0;
  maxLv[r.id] = Math.max(maxLv[r.id] || 0, Number(r.level) || 1);
}

const beastsByHero = {};
function unlockBeasts(heroId) {
  if (!beastsByHero[heroId]) {
    beastsByHero[heroId] = BEAST_IDS.map((id) => ({ beast_id: id, hero_id: heroId, lv: 1, exp: 0 }));
  }
  return beastsByHero[heroId];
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

unlockBeasts(10020); // Naruto starts with his beasts unlocked on the admin account

module.exports = { BEAST_IDS, beastsByHero, unlockBeasts, addExp, maxLv };
