'use strict';
// J201 — DÒ mốc cố định d5 (ninja_hard.d5_power_start/end) trên đội THẬT + 3 ĐỘI CHIẾU.
// Chạy 1 tiến trình: nạp P1..P5 một lần, dựng đội chiếu một lần, rồi đo nhiều cặp (start,end).
//   MOCK_PORT=63013 PGDATABASE=ninja_test node work/tools/sim/real_d5_cal.js --seeds 4 \
//     --cand "55000,80000 55000,85000 60000,82000 60000,90000" > /tmp/j201_cal.txt
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const P = require(path.join(__dirname, 'real_players'));
const RT = require(path.join(__dirname, 'real_teams'));
const TUNE = require(path.join(ROOT, 'server/tunables'));
const S = P.S;
const ENGINE = require(path.join(ROOT, 'server/battle/engine_node'));

const arg = (name, def) => {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : def;
};
const SEEDS = Math.max(1, Number(arg('seeds', 4)) || 4);
const RANKS = String(arg('ranks', '1,2,3,4,5')).split(',').map(Number).filter((x) => x > 0);
const CAND = String(arg('cand', '55000,80000 55000,85000 60000,82000 60000,90000'))
  .split(/\s+/).filter(Boolean).map((s) => s.split(',').map(Number));

const setD5 = (s, e) => TUNE.reload({ query: async () => ({ rows: [
  { key: 'ninja_hard.d5_power_start', value: s }, { key: 'ninja_hard.d5_power_end', value: e }] }) });

(async () => {
  const handlers = require(path.join(ROOT, 'server/rpc_handlers')).loadHandlers();
  await ENGINE.load();
  const validQ = (ids, q) => ids.every((id) => (S.heroQualities[id] || []).some((x) => Number(x) === Number(q)));
  const lineup = (d, w) => {
    const keep = S.misc.ninja;
    S.misc.ninja = { difficult: d, cleared: {}, waves: [{ wave: w, is_win: 0, has_pick: 0, npc_info: '' }], hero_info: {}, hire_info: {} };
    const f = (handlers.NinjaFightInfo([]).fightWaves || [])[0] || {};
    S.misc.ninja = keep;
    const ids = String(f.npc || '').split(',').filter(Boolean).map(Number);
    const lv = Number(f.npc_lv) || 1;
    const q = Number(f.npc_quality) || 1;
    return { ids, lv, q, ok: ids.length > 0 && lv <= 270 && validQ(ids, q), def: ids.map((id) => S.npcHeroQ(id, lv, q)),
      power: ids.reduce((s, id) => s + S.heroPower(S.npcHeroQ(id, lv, q)), 0) };
  };
  const winRate = async (atk, def) => {
    let wins = 0;
    for (let s = 0; s < SEEDS; s += 1) {
      try { const r = await ENGINE.simulate({ atk, def, seed: 1000 + s }); if (r && r.result) wins += 1; } catch (e) { /* lỗi engine = thua */ }
    }
    return Math.round((wins / SEEDS) * 100);
  };

  // Nạp P1..P5 một lần (state đặt lại trước mỗi lần đo).
  const players = [];
  for (const r of RANKS) players.push(P.load(r));
  const loaded = [];
  for (const p of players) loaded.push(await p);
  const base = loaded[0];
  const refs = RT.milestones(base);

  console.log('J201 — DÒ mốc d5 (' + SEEDS + ' seed/ô). Nhóm = P1..P' + RANKS.length + ' (P thật) + 3 đội chiếu.\n');
  for (const [s, e] of CAND) {
    await setD5(s, e);
    console.log('=== d5_power_start=' + s + ' end=' + e + ' (đợt 1 = ' + s + ', đợt 15 = ' + e + ')');
    console.log('| Đội | P | đợt | địch | cấp/phẩm | thắng |');
    console.log('|---|---|---|---|---|---|');
    for (const me of loaded) {
      S.setState(me.state);
      for (const w of [1, 5, 15]) {
        const en = lineup(5, w);
        const win = await winRate(me.byPower.slice(0, 5), en.def);
        console.log('| ' + me.label + ' | ' + me.power + ' | ' + w + ' | ' + en.power + ' | ' + en.lv + '/' + en.q + ' | ' + win + '% |');
      }
    }
    for (const r of refs) {
      S.setState(r.state);
      const en = lineup(5, 15);
      const win = await winRate(r.byPower.slice(0, 5), en.def);
      console.log('| CHIEU-' + r.key + ' | ' + r.power + ' | 15 | ' + en.power + ' | ' + en.lv + '/' + en.q + ' | ' + win + '% |');
    }
    console.log('');
  }
  await P.close();
  process.exit(0);
})().catch((e) => { console.error('real_d5_cal lỗi: ' + ((e && e.stack) || e)); process.exit(1); });
