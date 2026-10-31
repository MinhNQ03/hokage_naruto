// Beasts (tailed beasts) state shared by BeastInfo/UnlockBreast/Beast (handlers/zz_fix_lists.js) and
// the feeding commands (handlers/zzz_beast.js). Record shape the client reads: Player.updateTails /
// Hero.beasts keyed by beast_id, with lv + exp.
// Since T5a the records are per character (S.misc), exposed through the `beastsByHero` getter so the
// feeding commands and delta_audit keep their `store.beastsByHero[...]` syntax. Naruto (10020) starts
// with his beasts unlocked, as before.
const S = require("./state");

const BEAST_IDS = S.CONFIG.beast.filter((b) => b.level === 1).map((b) => b.id);
// Config.beast[id][level].upg_exp is the exp needed to leave that level (TailsUpgrade.js:290).
const upgExp = {};
const maxLv = {};
for (const r of S.CONFIG.beast) {
  upgExp[r.id + ":" + r.level] = Number(r.upg_exp) || 0;
  maxLv[r.id] = Math.max(maxLv[r.id] || 0, Number(r.level) || 1);
}

const beasts = () => S.miscGet("beasts", () => ({
  10020: BEAST_IDS.map((id) => ({ beast_id: id, hero_id: 10020, lv: 1, exp: 0 })),
}));

function unlockBeasts(heroId) {
  const by = beasts();
  if (!by[heroId]) {
    by[heroId] = BEAST_IDS.map((id) => ({ beast_id: id, hero_id: heroId, lv: 1, exp: 0 }));
  }
  return by[heroId];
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

module.exports = { BEAST_IDS, unlockBeasts, addExp, maxLv, get beastsByHero() { return beasts(); } };
