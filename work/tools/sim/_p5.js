const G = require('./gboss_calib.js');
const S = require('../../server/state');
const SNAP = require('../../server/hero_snapshot');
const CSB = require('../../server/cs_boss');
const SIM = require('../../server/battle/pool');

const MAGIC_SETS = {
  A: [10750, 10660, 10830, 10780, 10120],
  B: [10750, 10660, 10830, 10780, 10530],
  C: [10750, 10660, 10830, 11060, 10530],
  D: [10750, 10830, 11060, 10530, 10450],
  E: [10660, 10830, 10780, 11060, 10530],
  F: [10750, 10660, 10830, 11060, 10780],
};
const toolId = (slot, n) => (slot === 5 ? 140201 + 4 * Math.min(n, 5) : ({ 1: 100201, 2: 110201, 3: 120201, 4: 130201, 6: 160201 })[slot] + Math.min(n, 5));

function build(ids, rung) {
  const spec = G.LADDER[rung - 1];
  const recs = ids.map((id) => {
    const h = S.newHero(id, spec.lv, spec.q);
    if (spec.gear) {
      const row = (S.CONFIG.hero_quality || []).find((r) => Number(r.hero_id) === Number(id) && Number(r.quality) === 11) || {};
      for (let s = 1; s <= 6; s += 1) h['equip_' + s] = Number(row['equip_' + s]) || 0;
      S.refreshStats(h);
    }
    if (spec.tool) for (let s = 1; s <= 6; s += 1) h['ninja_tool_' + s] = toolId(s, spec.tool);
    return h;
  });
  const secrets = [];
  if (spec.book) for (const [pos, id] of G.SECRETS) for (const h of recs) secrets.push({ status: 1, hero_id: h.hero_id, pos, equip_id: id, lv: spec.book });
  if (spec.gem) for (const [slot, id] of G.GEMS) for (const h of recs) secrets.push({ status: 1, hero_id: h.hero_id, pos: 100 + slot, equip_id: id, lv: spec.gem });
  const owner = { misc: { beasts: {} } };
  if (spec.beast) for (const h of recs) owner.misc.beasts[h.hero_id] = [{ beast_id: 30009, hero_id: h.hero_id, lv: spec.beast, exp: 0 }];
  return SNAP.snapshotTeam(recs, secrets, owner);
}

async function dmg(atk, tier, opt) {
  const def = G.bossTeam(tier, opt);
  const out = [];
  for (let s = 1; s <= 2; s += 1) {
    const r = await SIM.simulate({ atk, def, seed: 5000 + 37 * s + tier }, {});
    out.push(CSB.damageOf(r.fightData, atk.length));
  }
  return Math.round((out[0] + out[1]) / 2);
}

(async () => {
  const opt = { def: Number(process.env.DEFB || 400) };
  for (const [name, ids] of Object.entries(MAGIC_SETS)) {
    const line = [];
    for (const tier of [5, 8, 10]) line.push(tier + ':' + await dmg(build(ids, tier), tier, opt));
    console.log('magic', name, line.join(' '));
  }
  const phys = [10920, 10760, 10110, 10560, 10870];
  const line = [];
  for (const tier of [5, 8, 10]) line.push(tier + ':' + await dmg(build(phys, tier), tier, opt));
  console.log('phys   ', line.join(' '));
  process.exit(0);
})();
