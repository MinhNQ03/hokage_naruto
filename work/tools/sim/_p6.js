const G = require('./gboss_calib.js');
const S = require('../../server/state');
const SNAP = require('../../server/hero_snapshot');
const CSB = require('../../server/cs_boss');
const SIM = require('../../server/battle/pool');

const MAG = [10030, 10050, 10090, 10100, 10120, 10130, 10190, 10200, 10220, 10230, 10260, 10280, 10290, 10300, 10310, 10330, 10350, 10360, 10370, 10380, 10390, 10410, 10420, 10430, 10450, 10470, 10510, 10530, 10540, 10570, 10620, 10660, 10680, 10750, 10780, 10810, 10850, 10910, 10960, 11000, 17030, 17040, 17050, 17060, 17080, 17090, 17100, 17110, 17120];
const PHYS = [10920, 10760, 10110, 10560, 10870, 10160, 10400, 11010, 11030, 11070, 11020, 10800, 10640, 10690];

const toolId = (slot, n) => (slot === 5 ? 140201 + 4 * Math.min(n, 5) : ({ 1: 100201, 2: 110201, 3: 120201, 4: 130201, 6: 160201 })[slot] + Math.min(n, 5));

function hero(id) {
  const h = S.newHero(id, 270, 17);
  const row = (S.CONFIG.hero_quality || []).find((r) => Number(r.hero_id) === Number(id) && Number(r.quality) === 11) || {};
  for (let s = 1; s <= 6; s += 1) h['equip_' + s] = Number(row['equip_' + s]) || 0;
  S.refreshStats(h);
  for (let s = 1; s <= 6; s += 1) h['ninja_tool_' + s] = toolId(s, 5);
  const secrets = [];
  for (const [pos, sid] of G.SECRETS) secrets.push({ status: 1, hero_id: id, pos, equip_id: sid, lv: 20 });
  for (const [slot, sid] of G.GEMS) secrets.push({ status: 1, hero_id: id, pos: 100 + slot, equip_id: sid, lv: 20 });
  const owner = { misc: { beasts: {} } };
  owner.misc.beasts[id] = [{ beast_id: 30009, hero_id: id, lv: 10, exp: 0 }];
  return SNAP.snapshotTeam([h], secrets, owner);
}

async function dmg(id, tier) {
  const atk = hero(id);
  if (!atk.length) return -1;
  const def = G.bossTeam(tier, { def: 400 });
  def[0].atk = 0;                     // boss không đánh ⇒ đo TRẦN sát thương của riêng hero
  def[0].mp = 0;
  const r = await SIM.simulate({ atk, def, seed: 99 + tier }, {});
  return CSB.damageOf(r.fightData, atk.length);
}

(async () => {
  const has = new Set((S.CONFIG.hero_quality || []).map((r) => Number(r.hero_id)));
  for (const [label, list] of [['MAGIC', MAG], ['PHYS', PHYS]]) {
    const out = [];
    for (const id of list) {
      if (!has.has(id)) continue;
      try { out.push([id, await dmg(id, 10)]); } catch (e) { out.push([id, 'ERR ' + e.message]); }
    }
    out.sort((a, b) => (Number(b[1]) || 0) - (Number(a[1]) || 0));
    console.log(label, JSON.stringify(out.slice(0, 10)));
  }
  process.exit(0);
})();
