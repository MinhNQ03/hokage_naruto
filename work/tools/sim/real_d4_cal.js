'use strict';
// J201 — DÒ hệ số d4 (ninja_hard.d4_ratio_start/end) trên đội THẬT: nhóm TOP (P1..P5) và GIỮA (P6..P12).
//   MOCK_PORT=63014 PGDATABASE=ninja_test node work/tools/sim/real_d4_cal.js --seeds 4 \
//     --cand "0.3,0.58 0.3,0.68 0.35,0.72" > /tmp/j201_cal_d4.txt
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const P = require(path.join(__dirname, 'real_players'));
const TUNE = require(path.join(ROOT, 'server/tunables'));
const S = P.S;
const ENGINE = require(path.join(ROOT, 'server/battle/engine_node'));

const arg = (name, def) => {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : def;
};
const SEEDS = Math.max(1, Number(arg('seeds', 4)) || 4);
const RANKS = String(arg('ranks', '1,2,3,4,5,6,7,8,9,10,11,12')).split(',').map(Number).filter((x) => x > 0);
const CAND = String(arg('cand', '0.3,0.58 0.3,0.68 0.35,0.72'))
  .split(/\s+/).filter(Boolean).map((s) => s.split(',').map(Number));
const WAVE = Number(arg('wave', 15)) || 15;
// --lv / --q: dò thêm MỨC SÀN d4 (ninja_hard.d4_lv / d4_q) — đây mới là đòn bẩy của nhóm GIỮA/người mới
// (địch của họ thường đã chạm sàn nên hệ số theo P gần như không đổi gì).
const FLV = arg('lv', '');
const FQ = arg('q', '');

const setD4 = (s, e) => {
  const rows = [{ key: 'ninja_hard.d4_ratio_start', value: s }, { key: 'ninja_hard.d4_ratio_end', value: e }];
  if (FLV !== '') rows.push({ key: 'ninja_hard.d4_lv', value: Number(FLV) });
  if (FQ !== '') rows.push({ key: 'ninja_hard.d4_q', value: Number(FQ) });
  return TUNE.reload({ query: async () => ({ rows }) });
};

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
      try { const r = await ENGINE.simulate({ atk, def, seed: 2000 + s }); if (r && r.result) wins += 1; } catch (e) { /* lỗi engine = thua */ }
    }
    return Math.round((wins / SEEDS) * 100);
  };
  const loaded = [];
  for (const r of RANKS) loaded.push(await P.load(r));

  console.log('J201 — DÒ hệ số d4 (đợt ' + WAVE + ', ' + SEEDS + ' seed/ô).\n');
  for (const [a, b] of CAND) {
    await setD4(a, b);
    console.log('=== d4_ratio=' + a + '..' + b + ' sàn lv=' + (FLV || 'mặc định') + ' q=' + (FQ || 'mặc định'));
    console.log('| Đội | P | địch | cấp/phẩm | thắng |');
    console.log('|---|---|---|---|---|');
    let top = [0, 0], mid = [0, 0];
    for (const me of loaded) {
      S.setState(me.state);
      const en = lineup(4, WAVE);
      const win = await winRate(me.byPower.slice(0, 5), en.def);
      const g = me.power >= 75000 ? 'TOP' : me.power >= 12000 ? 'GIUA' : 'MOI';
      console.log('| ' + me.label + ' [' + g + '] | ' + me.power + ' | ' + en.power + ' | ' + en.lv + '/' + en.q + ' | ' + win + '% |');
      if (g === 'TOP') { top[0] += win; top[1] += 1; }
      if (g === 'GIUA') { mid[0] += win; mid[1] += 1; }
    }
    console.log('→ trung bình TOP ' + (top[1] ? Math.round(top[0] / top[1]) : '—') + '%, GIỮA '
      + (mid[1] ? Math.round(mid[0] / mid[1]) : '—') + '%\n');
  }
  await P.close();
  process.exit(0);
})().catch((e) => { console.error('real_d4_cal lỗi: ' + ((e && e.stack) || e)); process.exit(1); });
