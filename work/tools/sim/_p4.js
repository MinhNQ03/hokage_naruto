const ROOT = '/home/minhnq03/Downloads/ninja-worktrees/J195/work';
const S = require(ROOT + '/server/state'), SNAP = require(ROOT + '/server/hero_snapshot');
const CSB = require(ROOT + '/server/cs_boss'), SIM = require(ROOT + '/server/battle/pool');
const ids = [10920, 10760, 10110, 10560, 10870];
const toolId = (slot, n) => (slot === 5 ? 140201 + 4 * Math.min(n, 5) : (100201 + (slot - 1) * 10000) + Math.min(n, 5));
async function run(label, recs) {
  const atk = SNAP.snapshotTeam(recs, [], null);
  const boss = S.npcHeroQ(16301, 85, 11); boss.def = 3000; boss.mp_def = 3000;
  try { const r = await SIM.simulate({ atk, def: [boss], seed: 7 }, {}); console.log(label, 'ok', CSB.damageOf(r.fightData, atk.length)); }
  catch (e) { console.log(label, 'ERR', e.message); }
}
(async () => {
  for (let slot = 1; slot <= 6; slot += 1) {
    const recs = ids.map((id) => S.newHero(id, 45, 11));
    for (const h of recs) h['ninja_tool_' + slot] = toolId(slot, 2);
    console.log('slot', slot, 'id', toolId(slot, 2));
    await run('  slot' + slot, recs);
  }
  process.exit(0);
})();
