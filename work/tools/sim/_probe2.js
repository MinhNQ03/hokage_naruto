const P = '/home/minhnq03/Downloads/ninja-worktrees/J195/work/server/';
const C = require(P + '../decoded/res_vn/res/ConfigData.json');
const q = C.hero_quality;
const byHero = {};
for (const r of q) (byHero[r.hero_id] = byHero[r.hero_id] || []).push(r);
const heroes = {};
for (const h of C.hero) heroes[h.id] = h;
const tag = (h) => { const i = (h.intro || '').toLowerCase(); return i.includes('vật lý') ? 'phys' : (i.includes('phép') ? 'magic' : '?'); };
const list = [];
for (const id of Object.keys(byHero).map(Number)) {
  if (!heroes[id]) continue;
  const maxq = Math.max(...byHero[id].map((r) => r.quality));
  const row = byHero[id].filter((r) => r.quality === Math.min(maxq, 17)).pop() || byHero[id][byHero[id].length - 1];
  list.push({ id, name: heroes[id].name, type: heroes[id].type, maxq, atk: row.atk, mp: row.mp, hp: row.hp, tag: tag(heroes[id]) });
}
for (const t of ['phys', 'magic']) {
  const arr = list.filter((x) => x.tag === t).sort((a, b) => (b.atk + b.mp) - (a.atk + a.mp)).slice(0, 8);
  console.log(t, JSON.stringify(arr.map((x) => [x.id, x.name, x.maxq, x.atk, x.mp])));
}
const noTag = list.filter((x) => x.tag === '?').sort((a, b) => (b.atk + b.mp) - (a.atk + a.mp)).slice(0, 5);
console.log('untagged', JSON.stringify(noTag.map((x) => [x.id, x.name, x.maxq, x.atk, x.mp])));
