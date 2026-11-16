#!/usr/bin/env node
'use strict';
// J234b: depth/adaptive Tranh Ba law authorized by the user, 15/11.
// MOCK_PORT=9234 node work/tools/tests/t234b_tb_depth.js
// J234B_BASELINE=aff9fba6 loads task-start zz_modes.js in memory: J238 caps must fail.
// Real WS Before/After requests exercise handlers; no battle simulator is run here.
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const Module = require('module');
const { execFileSync } = require('child_process');
const PORTS = require('../ports');
const PORT = PORTS.mockPort(34);
const schema = PORTS.schema('t234b_tb_depth');
process.env.PGDATABASE = PORTS.testDatabase();
process.env.PGOPTIONS = '-c search_path=' + schema + ',public';
const { sql } = require('../t7b_harness');
const root = path.join(__dirname, '../..');
const S = require(path.join(root, 'server/state'));
const TUNE = require(path.join(root, 'server/tunables'));
TUNE.DEFS['ninja_hard.d5_specials'].def = 0;   // T272: so với đội ghim aff9fba6 (thuật toán cũ); bí/key Ác Mộng có t272 riêng
TUNE.DEFS['ninja_hard.tier_mode'].def = 0;   // 15/11: test kiểm trần cấp/phẩm J238 cũ
const TB = require(path.join(root, 'server/tb_difficulty'));
const WS = require(path.join(root, 'server/node_modules/ws'));
const WSC = require('../ws_client');
const targetFile = path.join(root, 'server/handlers/zz_modes.js');
const originalState = S.getState();
let server, client, handlers, activeState = originalState, schemaCreated = false;
let passes = 0, fails = 0;
const check = (ok, label) => { console.log((ok ? 'PASS ' : 'FAIL ') + label); ok ? passes++ : fails++; };
const near = (a, b) => Number.isFinite(a) && Math.abs(a - b) < 1e-8;
const clone = (x) => JSON.parse(JSON.stringify(x));
const wave = (w, won = 0) => ({ wave: w, is_win: won, has_pick: 0, npc_info: '' });
function select(state) { activeState = state; S.setState(state); global.__player = S.attr; }
function seed(d, count = 1) {
  S.misc.ninja = { difficult: d, cleared: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 },
    waves: Array.from({ length: count }, (_, i) => wave(i + 1, i < count - 1 ? 1 : 0)), hero_info: {}, hire_info: {} };
}
function k(d) { return Number((S.misc.ninjaHard || {})['k' + d]) || 1; }
async function ask(name, params = []) {
  const reply = await client.ask(name, params, 8000);
  if (reply.timeout || reply.error) throw new Error(name + ': ' + JSON.stringify(reply));
  return reply.data;
}
async function fresh(d, hard = { k4: 1, k5: 1 }) {
  // DailyInfo initializes/reset stamps before clearing the real Reset counter, each case.
  await ask('DailyInfo'); S.misc.dayCounts = {};
  S.misc.ninjaHard = clone(hard); seed(d);
}
async function reset(d) {
  await ask('DailyInfo'); S.misc.dayCounts = {};
  return ask('ResetNinjaFight', [d]);
}
async function fight(win) {
  const before = await ask('BeforeNinjaFight', [{}, '']);
  if (!before.sign) throw new Error('BeforeNinjaFight omitted sign: ' + JSON.stringify(before));
  return ask('AfterNinjaFight', [before.sign, win ? 1 : 0, {}, {}, {}]);
}
function pinnedModule(source) {
  const pinned = new Module(targetFile, module);
  pinned.filename = targetFile;
  pinned.paths = Module._nodeModulePaths(path.dirname(targetFile));
  pinned._compile(source, targetFile);
  return pinned.exports;
}
function roster(strong) {
  const ids = S.NPC_IDS.slice(0, strong ? 12 : 1);
  activeState.heroes = {};
  for (const id of ids) {
    const h = S.npcHeroQ(id, strong ? 270 : 1, strong ? Math.max(...S.heroQualities[id]) : Math.min(...S.heroQualities[id]));
    // Synthetic high-stat roster exceeds every legal NPC ceiling; do not mock snapshot/power.
    if (strong) for (const stat of ['hp', 'atk', 'mp', 'def', 'mp_def']) h[stat] *= 100;
    activeState.heroes[id] = h;
  }
  S.attr.team_lv = strong ? 270 : 1;
}
function lineups(info) {
  return info.fightWaves.map((w) => ({ wave: w.wave, npc: w.npc, npc_lv: w.npc_lv,
    npc_quality: w.npc_quality, npc_name: w.npc_name, npc_mul: w.npc_mul === undefined ? 1 : w.npc_mul }));
}
function legalLineup(w) {
  const ids = w.npc.split(',').map(Number);
  return ids.length === 5 && ids.every((id) => (S.heroQualities[id] || []).includes(w.npc_quality)) &&
    Number.isInteger(w.npc_lv) && w.npc_lv >= 1 && w.npc_lv <= 270 &&
    Number.isFinite(w.npc_mul) && w.npc_mul >= 1 && w.npc_mul <= 24;
}
async function qualityCapChecks(baseline) {
  // J238: user 15/11 caps d4/d5 at player max quality +2 and team level +10.
  const ids = S.NPC_IDS.filter((id) => (S.heroQualities[id] || []).includes(7)).slice(0, 12);
  check(ids.length === 12, 'J238 synthetic roster has12 legal q7 heroes');
  activeState.heroes = {};
  for (const id of ids) {
    const h = S.npcHeroQ(id, 54, 7);
    for (const stat of ['hp', 'atk', 'mp', 'def', 'mp_def']) h[stat] *= 1000;
    activeState.heroes[id] = h;
  }
  S.attr.team_lv = 54;
  check(Object.values(S.heroes).every((h) => h.lv === 54 && h.quality === 7),
    'J238 synthetic high-stat roster keeps myQ7/teamLv54');
  for (const cfg of [{ label: 'default', values: {}, q: 9, lv: 64 },
    { label: 'zero overage', values: { q_over_max: 0, lv_over_max: 0 }, q: 7, lv: 54 }]) {
    await TUNE.reload({ query: async () => ({ rows: Object.entries(cfg.values).map(([key, value]) => ({ key: 'ninja_hard.' + key, value })) }) });
    for (const d of [4, 5]) {
      await fresh(d); seed(d, 15);
      const current = lineups(await ask('NinjaFightInfo'));
      const label = 'J238 ' + cfg.label + ' high-stat q7/lv54 d' + d;
      check(current.length === 15 && current.every((w, i) => w.wave === i + 1 && w.npc_quality <= cfg.q && w.npc_lv <= cfg.lv),
        label + ': all15 quality<=' + cfg.q + ' level<=' + cfg.lv);
      check(current.length === 15 && current.every(legalLineup), label + ': all15 use common legal quality and valid level/mul');
      check(current.length === 15 && current.every((w) => w.npc_mul > 1), label + ': beyond-cap depth targets use mul>1 at all15');
      check(current[14] && current[14].npc_quality <= cfg.q && current[14].npc_lv <= cfg.lv && legalLineup(current[14]),
        label + ': wave15 including d5 bosses obeys cap and common legal range');
    }
    for (const d of [1, 2, 3]) {
      await fresh(d); seed(d, 15);
      const old = lineups(baseline.NinjaFightInfo([])), current = lineups(await ask('NinjaFightInfo'));
      check(JSON.stringify(current) === JSON.stringify(old), 'J238 ' + cfg.label + ' high-stat q7/lv54 d' + d + ': all15 identical pinnedaff9fba6');
    }
  }
  await TUNE.reload({ query: async () => ({ rows: [] }) });
}
function pureChecks() {
  const powers = [1, 90, 4, 80, 2, 70, 60, 3, 50, 40, 30, 20, 10, 5];
  const unchanged = JSON.stringify(powers);
  check(TB.depthPower(powers) === 462 && JSON.stringify(powers) === unchanged, 'a depthPower sums top12 without mutating input');
  check(TB.depthPower(powers, 3) === 240 && TB.depthPower([], 12) === 0, 'a depthPower honors N and empty roster');
  const cfg = { d4_depth_ratio_start: 0.2, d4_depth_ratio_end: 0.6,
    d5_depth_ratio_start: 0.3, d5_depth_ratio_end: 0.9 };
  check(near(TB.targetFor(4, 1, 1000, 50, 1.5, cfg), 300) &&
    near(TB.targetFor(4, 8, 1000, 50, 1.5, cfg), 600) &&
    near(TB.targetFor(4, 15, 1000, 50, 1.5, cfg), 900), 'a d4 target interpolates linearly at waves1/8/15');
  check(near(TB.targetFor(5, 1, 1000, 50, 1, cfg), 300) &&
    near(TB.targetFor(5, 15, 1000, 50, 1, cfg), 900) &&
    TB.targetFor(5, 8, 1, 999, 1, cfg) === 999, 'a d5 target uses depth and preserves legacy floor');
  check([1, 2, 3].every((d) => TB.targetFor(d, 15, 1e12, 123, 3, cfg) === 123), 'a d1-d3 target stays legacy');
  check(near(TB.targetFor(4, 1, 1000, 0, 1), 1000 * TB.DEFAULTS.d4_depth_ratio_start) && near(TB.targetFor(5, 15, 1000, 0, 1), 1000 * TB.DEFAULTS.d5_depth_ratio_end), 'a unprefixed default ratios built in');
  check(TB.mulFor(1234, 1000) === 1.23 && TB.mulFor(1236, 1000) === 1.24 &&
    TB.mulFor(1000, 1000) === 1 && TB.mulFor(10, 1000) === 1, 'a multiplier round2 and minimum1');
  check(TB.mulFor(1e9, 1) === 24 && TB.mulFor(1000, 100, { mul_max: 4 }) === 4 &&
    TB.mulFor(100, 0) === 1, 'a multiplier default cap6, configured cap, zero ceiling');
  for (const [d, won, losses, expected] of [
    [5, 0, 1, 0.92], [5, 9, 0, 0.92], [5, 10, 1, 1], [5, 11, 0, 1], [5, 12, 1, 1],
    [5, 13, 0, 1.08], [5, 15, 1, 1.08], [4, 0, 1, 0.92], [4, 14, 0, 0.92],
    [4, 15, 0, 1.08], [4, 15, 1, 1], [3, 15, 0, 1],
  ]) check(near(TB.nextK(d, 1, { fights: 16, losses, maxWin: won }), expected), 'a nextK d' + d + ' maxWin' + won + ' losses' + losses + ' => ' + expected);
  check(TB.nextK(5, 1.4, { fights: 0, losses: 0, maxWin: 15 }) === 1.4 &&
    TB.nextK(4, 1.4, null) === 1.4, 'a no fights or old-save missing run does not settle k');
  check(TB.nextK(5, 3, { fights: 15, losses: 0, maxWin: 15 }) === 3 &&
    TB.nextK(5, 0.7, { fights: 1, losses: 1, maxWin: 0 }) === 0.7 &&
    TB.nextK(4, 2.99, { fights: 15, losses: 0, maxWin: 15 }) === 3 &&
    TB.nextK(4, 0.71, { fights: 1, losses: 1, maxWin: 0 }) === 0.7, 'a nextK clamps both directions at .7/3');
  check(near(TB.nextK(5, 1, { fights: 15, losses: 0, maxWin: 15 }, { k_up: 0.2 }), 1.2) &&
    near(TB.nextK(4, 1, { fights: 1, losses: 1, maxWin: 0 }, { k_down: 0.1 }), 0.9), 'a nextK honors unprefixed k_up/k_down');
}
async function runCase(d, wins, losses, expected) {
  const other = d === 4 ? 5 : 4;
  await fresh(d, { k4: d === 4 ? 1 : 1.23, k5: d === 5 ? 1 : 1.23 });
  let after;
  for (let n = 0; n < losses; n++) after = await fight(false);
  for (let n = 0; n < wins; n++) after = await fight(true);
  const label = 'c d' + d + ' wins' + wins + ' losses' + losses;
  const stats = S.misc.ninja.depth_run;
  check(stats && stats.fights === wins + losses && stats.losses === losses && stats.maxWin === wins,
    label + ': real Before/After produces exact run stats');
  check(k(d) === 1 && k(other) === 1.23, label + ': k unchanged during current run');
  check(after.ninjaFight.current_wave === Math.min(wins + 1, 15) &&
    after.fightWaves.filter((w) => w.is_win === 1).length === wins, label + ': actual returned waves advance correctly');
  const result = await reset(d);
  check(near(k(d), expected) && k(other) === 1.23, label + ': reset settles only current difficulty => ' + expected);
  check(!Object.prototype.hasOwnProperty.call(S.misc.ninja, 'depth_run') && result.ninjaFight.current_wave === 1 &&
    result.fightWaves.length === 1 && result.fightWaves[0].is_win === 0, label + ': reset deletes stats and starts wave1');
}
function clientChecks() {
  const relative = ['client/src/modules/battle/MonsterUnitGenerater.js',
    'client/src/modules/expedition/ExpeditionEmbattleView.js', 'client/src/modules/expedition/EnemyInforItem.js'];
  const files = relative.map((f) => path.join(root, f));
  const [generator, battle, enemy] = files.map((f) => fs.readFileSync(f, 'utf8'));
  const genAt = battle.indexOf('MonsterUnitGenerater.gen(', battle.indexOf('MonsterUnitGenerater.gen('));
  const applyAt = battle.indexOf('MonsterUnitGenerater.applyMul(', genAt);
  const hpAt = battle.indexOf('.setHp(', genAt);
  check(genAt >= 0 && applyAt > genAt && hpAt > applyAt && /npc_mul/.test(battle.slice(applyAt, applyAt + 160)),
    'd battle applies npc_mul after generation before restoring saved enemy HP');
  const enemyGen = enemy.indexOf('MonsterUnitGenerater.gen('), enemyMul = enemy.indexOf('MonsterUnitGenerater.applyMul(', enemyGen);
  check(enemyGen >= 0 && enemyMul > enemyGen && enemyMul < enemy.indexOf('.getMaxHp(', enemyGen) &&
    /npc_mul/.test(enemy.slice(enemyMul, enemyMul + 160)), 'd enemy HP display applies npc_mul before getMaxHp');
  const es5 = execFileSync(process.execPath, [path.join(root, 'tools/hotfix/es5_check.js'), ...files], { encoding: 'utf8' });
  check(/ES5: OK/.test(es5), 'd all three changed client files pass hotfix/es5_check.js');
  const context = {};
  vm.runInNewContext(generator, context, { filename: files[0] });
  const apply = context.MonsterUnitGenerater.applyMul;
  check(typeof apply === 'function', 'd runtime MonsterUnitGenerater.applyMul exists');
  if (typeof apply !== 'function') return;
  function unit() {
    return { hero: { maxhp: 100, physicDmg: 11, magicDmg: 12, physicDef: 13, magicDef: 14, physicCirt: 15, magicCirt: 16 },
      maxhp: 100, hp: 40, power: 37, physicDmg: 11, magicDmg: 12, physicDef: 13, magicDef: 14,
      physicCirt: 15, magicCirt: 16, getHp() { return this.hp; }, getMaxHp() { return this.maxhp; },
      setHp(n) { this.hp = Math.min(n, this.maxhp); }, setMaxHp(n) { this.maxhp = n; } };
  }
  const u = unit(); apply(u, 2.5);
  check(u.hero.maxhp === 250 && u.getMaxHp() === 250 && u.getHp() === 100 &&
    ['physicDmg', 'magicDmg', 'physicDef', 'magicDef'].every((s, i) => u[s] === (11 + i) * 2.5 && u.hero[s] === u[s]),
    'd runtime multiplier scales HP/current HP and all four combat stats');
  check(u.power === 37 && u.physicCirt === 15 && u.magicCirt === 16 && u.hero.physicCirt === 15 && u.hero.magicCirt === 16,
    'd runtime multiplier preserves energy and crit');
  u.setHp(7); check(u.getHp() === 7 && u.getMaxHp() === 250, 'd saved enemy HP restores as absolute value after scaling');
  for (const invalid of [undefined, null, 0, -1, 1, NaN, Infinity]) {
    const v = unit(), before = JSON.stringify(v); apply(v, invalid);
    check(JSON.stringify(v) === before, 'd missing/invalid/neutral multiplier preserves legacy stats: ' + String(invalid));
  }
}
(async () => {
  pureChecks();
  await sql('CREATE SCHEMA IF NOT EXISTS ' + schema, [], schema); schemaCreated = true;
  execFileSync(process.execPath, [path.join(root, 'server/db/migrate.js')], { env: process.env, stdio: 'pipe' });
  await TUNE.reload({ query: async () => ({ rows: [] }) });
  const baselineSource = execFileSync('git', ['show', 'aff9fba6:work/server/handlers/zz_modes.js'], { cwd: root, encoding: 'utf8' });
  const baseline = pinnedModule(baselineSource);
  const compile = Module.prototype._compile;
  if (process.env.J234B_BASELINE) {
    const source = execFileSync('git', ['show', process.env.J234B_BASELINE + ':work/server/handlers/zz_modes.js'], { cwd: root, encoding: 'utf8' });
    Module.prototype._compile = function (content, filename) { return compile.call(this, filename === targetFile ? source : content, filename); };
  }
  try { handlers = require(path.join(root, 'server/rpc_handlers')).loadHandlers(); }
  finally { Module.prototype._compile = compile; }
  select(S.makeState()); S.setPlayerId(23401);
  server = new WS.Server({ host: '127.0.0.1', port: PORT });
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  server.on('connection', (conn) => conn.on('message', async (raw) => {
    const p = JSON.parse(raw.toString());
    try {
      select(activeState);
      const data = await handlers[p.func_name](p.params);
      conn.send(JSON.stringify(data && data.error ? { func_name: p.func_name, error: data.error } : { func_name: p.func_name, data }));
    } catch (e) { conn.send(JSON.stringify({ func_name: p.func_name, error: { message: e.message } })); }
  }));
  client = await WSC.connect(PORT);

  await qualityCapChecks(baseline);
  roster(true);
  const smallCfg = { ...TB.DEFAULTS, d4_depth_ratio_start: 0, d4_depth_ratio_end: 0,
    d5_depth_ratio_start: 0, d5_depth_ratio_end: 0 };
  await TUNE.reload({ query: async () => ({ rows: Object.entries(smallCfg).map(([key, value]) => ({ key: 'ninja_hard.' + key, value })) }) });
  for (const d of [4, 5]) {
    await fresh(d); seed(d, 15);
    const old = lineups(baseline.NinjaFightInfo([])), current = lineups(await ask('NinjaFightInfo'));
    check(JSON.stringify(current) === JSON.stringify(old) && current.every(w => w.npc_mul === 1),
      'e large legacy above ceiling, zero new ratio: all15 equal pinnedaff9fba6 d' + d);
  }
  check(TB.mulFor(TB.newTarget(4, 1, 2000, 1, { d4_depth_ratio_start: 1 }), 1000) === 2,
    'e only newTarget above ceiling produces newTarget/ceiling');
  await TUNE.reload({ query: async () => ({ rows: [] }) });
  roster(true);
  for (const d of [4, 5]) {
    await fresh(d); seed(d, 15);
    const current = await ask('NinjaFightInfo');
    check(current.fightWaves.some((w) => Number(w.npc_mul) > 1) &&
      current.fightWaves.every((w) => Number.isFinite(w.npc_mul) && w.npc_mul >= 1 && w.npc_mul <= 24),
      'b strong depth roster d' + d + ': numeric npc_mul >1, all waves within1..24');
    if (d === 5) check(current.fightWaves[14].npc_mul > 1, 'b d5 high wave exceeds legal NPC stat ceiling');
  }
  for (const strong of [false, true]) {
    roster(strong);
    for (const d of strong ? [1, 2, 3] : [1, 2, 3, 4, 5]) {
      await fresh(d); seed(d, 15);
      const old = lineups(baseline.NinjaFightInfo([])), current = lineups(await ask('NinjaFightInfo'));
      if (d <= 3) {
        check(JSON.stringify(current) === JSON.stringify(old), 'b ' + (strong ? 'strong' : 'weak') + ' roster d' + d + ': all15 wave lineups equal pinnedaff9fba6');
      } else if (d === 4) {
        // J235: sàn d4 (+d4_lv 40) lớn hơn sàn d5 (+d5_lv 10) nên bị kẹp theo d5 ⇒ không còn so với pinned d4 cũ.
        // Luật mới: Địa Ngục không khó hơn Ác Mộng cùng đợt, nên d4 ≤ d5 ở mọi đợt (kể cả dàn yếu).
        await fresh(5); seed(5, 15); const d5cur = lineups(await ask('NinjaFightInfo'));
        check(current.every((w, i) => w.npc_lv <= d5cur[i].npc_lv && w.npc_quality <= d5cur[i].npc_quality && w.npc_mul <= d5cur[i].npc_mul + 1e-9),
          'J235 weak roster d4: all15 (lv,quality,npc_mul) <= d5 (replaces old +d4_lv floor expectation)');
      } else {
        // J238 caps replace the former uncapped legacy floors, including the boss common-quality minimum.
        const myQ = Math.max(...Object.values(S.heroes).map((h) => h.quality));
        check(current.every((w, i) => w.npc === old[i].npc && legalLineup(w) && w.npc_lv <= S.attr.team_lv + 10 &&
          w.npc_quality <= Math.max(myQ + 2, ...w.npc.split(',').map((id) => Math.min(...S.heroQualities[id])))),
          'J238 weak roster d5: all15 obey level/quality caps within common legal range');
      }
    }
  }
  // J235: Địa Ngục (d4) không bao giờ khó hơn Ác Mộng (d5) cùng đợt — dàn rất mạnh (legacy d4 > trần d5).
  roster(true);
  await fresh(4); seed(4, 15); const j235d4 = lineups(await ask('NinjaFightInfo'));
  await fresh(5); seed(5, 15); const j235d5 = lineups(await ask('NinjaFightInfo'));
  check(j235d4.every((w, i) => w.npc_lv <= j235d5[i].npc_lv && w.npc_quality <= j235d5[i].npc_quality && w.npc_mul <= j235d5[i].npc_mul + 1e-9),
    'J235 strong roster: d4 (lv,quality,npc_mul) <= d5 at every wave 1..15');
  const j235Pow = (w) => w.npc.split(',').reduce((sum, id) => sum + S.heroPower(S.npcHeroQ(Number(id), w.npc_lv, w.npc_quality)), 0) * w.npc_mul;
  check(j235d4.every((w, i) => j235Pow(w) <= j235Pow(j235d5[i]) * (1 + 1e-9)), 'J235 strong roster: d4 scaled team power <= d5 at every wave');
  roster(false);
  for (const args of [[5, 14, 0, 1.08], [5, 7, 0, 0.92], [5, 11, 0, 1],
    [4, 15, 0, 1.08], [4, 15, 1, 1], [4, 10, 0, 0.92]]) await runCase(...args);

  await fresh(4, { k4: 1.4, k5: 1.7 }); S.items[40010] = 5;
  const sweep = await ask('SweepNinja');
  check(sweep.allItems.length === 15 && S.misc.ninja.waves.every((w) => w.is_win === 1) &&
    !(S.misc.ninja.depth_run && S.misc.ninja.depth_run.fights), 'c sweep reaches15 without recording real fights');
  await reset(4);
  check(k(4) === 1.4 && k(5) === 1.7 && !S.misc.ninja.depth_run, 'c sweep with no fights leaves both k unchanged on reset');

  for (const wins of [0, 3]) {
    await fresh(4, { k4: 1.4, k5: 1.7 });
    await fight(false);
    for (let i = 0; i < wins; i++) await fight(true);
    S.items[40010] = 5;
    await ask('SweepNinja');
    check(S.misc.ninja.depth_run.swept === true, 'c manual then sweep marks swept, wins=' + wins);
    await reset(4);
    check(k(4) === 1.4 && k(5) === 1.7, 'c manual then sweep preserves k, wins=' + wins);
  }
  // Negative control: same manual partial run without sweep must still lower k.
  await fresh(4, { k4: 1.4, k5: 1.7 });
  await fight(true);
  await reset(4);
  check(near(k(4), 1.4 * (1 - TB.DEFAULTS.k_down)), 'c unswept partial run still settles k');

  await fresh(5, { k4: 1.4, k5: 1.7 }); seed(5, 15);
  S.misc.ninja.waves.forEach((w) => { w.is_win = 1; });
  delete S.misc.ninja.depth_run;
  await reset(5);
  check(k(4) === 1.4 && k(5) === 1.7, 'c old completed save without run stats safely skips k settlement');
  delete S.misc.ninjaHard;
  await ask('NinjaFightInfo'); await reset(5);
  check(k(4) === 1 && k(5) === 1, 'c old save without ninjaHard safely uses k defaults1');

  const first = activeState;
  await fresh(5, { k4: 1.2, k5: 1 });
  for (let i = 0; i < 14; i++) await fight(true);
  const second = S.makeState(); select(second); S.setPlayerId(23402); roster(false);
  await fresh(5, { k4: 1.6, k5: 2 });
  await fight(false); await reset(5);
  check(near(k(5), 1.84) && k(4) === 1.6, 'c second player settles own loss independently');
  select(first);
  check(k(5) === 1 && k(4) === 1.2 && S.misc.ninja.depth_run && S.misc.ninja.depth_run.maxWin === 14,
    'c switching players preserves first player k and pending stats');
  await reset(5);
  check(near(k(5), 1.08) && k(4) === 1.2 && near(second.misc.ninjaHard.k5, 1.84), 'c first player settlement cannot alter second player k');
  clientChecks();
})().catch((e) => { fails++; console.error(e.stack || e); }).finally(async () => {
  if (client) client.ws.terminate();
  if (server) await new Promise((resolve) => server.close(resolve));
  select(originalState);
  if (schemaCreated) try { await sql('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE'); }
  catch (e) { fails++; console.error(e.message); }
  console.log('TOTAL ' + passes + ' PASS / ' + fails + ' FAIL' + (process.env.J234B_BASELINE ? ' [baseline ' + process.env.J234B_BASELINE + ']' : ''));
  process.exitCode = fails ? 1 : 0;
});
