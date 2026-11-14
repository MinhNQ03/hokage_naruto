const P = '/home/minhnq03/Downloads/ninja-worktrees/J195/work/server/';
const S = require(P + 'state');
const SNAP = require(P + 'hero_snapshot');
const NAMES = ['Shukaku', 'Matatabi', 'Isobu', 'Son Goku', 'Kokuo'];
const HERO_BASE = [16101, 16201, 16301, 16401, 16501];
const LV_STEP = [35, 60, 85, 140, 240, 270];
const bi = (t) => ((t - 1) % 5) + 1;
for (let t = 1; t <= 8; t += 1) {
  const lv = LV_STEP[Math.min(t - 1, LV_STEP.length - 1)];
  const id = HERO_BASE[bi(t) - 1];
  const qs = (S.heroQualities && S.heroQualities[id]) || [];
  const rec = SNAP.snapshotTeam([S.npcHeroQ(id, lv, Math.max(...qs))], [])[0];
  console.log('tier', t, NAMES[bi(t) - 1], 'id', id, 'lv', lv, 'q', Math.max(...qs), JSON.stringify(rec));
}
