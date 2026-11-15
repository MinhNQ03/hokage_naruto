#!/usr/bin/env node
'use strict';
// J233: user-confirmed Tranh Bá laws, 15/11. Real WS requests to the production
// RPC handler registry with isolated state fixtures (same setup as t197/t_tb2_hard).
// MOCK_PORT=9233 node work/tools/tests/t233_tb_rules.js
// J233_BASELINE=ce0974f4 loads that pinned zz_modes.js in memory for negative controls.
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
process.env.MOCK_PORT = process.env.MOCK_PORT || '9233';
const PORTS = require('../ports');
const schema = PORTS.schema('t233_tb_rules');
process.env.PGDATABASE = PORTS.testDatabase();
process.env.PGOPTIONS = '-c search_path=' + schema + ',public';
const { sql } = require('../t7b_harness');
const root = path.join(__dirname, '../..');
const S = require(path.join(root, 'server/state'));
const TUNE = require(path.join(root, 'server/tunables'));
const GH = require(path.join(root, 'server/golden_hour'));
const WS = require(path.join(root, 'server/node_modules/ws'));
let server, socket, fails = 0, passes = 0;
const check = (ok, label) => { console.log((ok ? 'PASS ' : 'FAIL ') + label); ok ? passes++ : fails++; };
const json = (x) => JSON.stringify(x);
const sum = (rows, pred) => (rows || []).filter(pred).reduce((n, r) => n + Number(r.amount || 1), 0);
const mq = (rows) => sum(rows, (r) => Number(r.type) === 1 && Number(r.item_id) === 10040);
const gold = (rows) => sum(rows, (r) => Number(r.type) === 4);
const wave = (w, win = 0, picked = 0) => ({ wave: w, is_win: win, has_pick: picked, npc_info: '' });
function seed(d, waves = [wave(1)], extra = {}) {
  S.misc.ninja = Object.assign({ difficult: d, cleared: { [d]: 1 }, waves, hero_info: {}, hire_info: {} }, extra);
}
async function pin(sunday = false) {
  await TUNE.reload({ query: async () => ({ rows: Object.entries({
    'ninja_hard.d3_apple': 1, 'ninja_hard.d4_apple': 11, 'ninja_hard.d5_apple': 14,
    'golden_hour.enabled': sunday ? 1 : 0, 'golden_hour.mul': 3, 'golden_hour.ninja_sunday': 1,
  }).map(([key, value]) => ({ key, value: String(value) })) }) });
}
async function request(func_name, params = []) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off('message', receive); reject(new Error('WS timeout ' + func_name)); }, 8000);
    const receive = (raw) => { const p = JSON.parse(raw); if (p.func_name === func_name) { clearTimeout(timer); socket.off('message', receive); resolve(p); } };
    socket.on('message', receive);
    socket.send(json({ func_name, params }));
  });
}
async function open(d, vip, w = 5) {
  S.attr.vip_lv = vip; seed(d, [wave(w, 1)]);
  const before = Number(S.items[10040]) || 0;
  const r = await request('OpenNinjaFightBox', [w]);
  return { r, rows: (r.data || {}).items || [], delta: (Number(S.items[10040]) || 0) - before };
}
(async () => {
  await sql('CREATE SCHEMA IF NOT EXISTS ' + schema, [], schema);
  execFileSync(process.execPath, [path.join(root, 'server/db/migrate.js')], { env: process.env, stdio: 'pipe' });
  await pin();
  // Replace only this module's compilation input; never modify the shared server tree.
  if (process.env.J233_BASELINE) {
    const Module = require('module');
    const compile = Module.prototype._compile;
    const target = path.join(root, 'server/handlers/zz_modes.js');
    const baseline = execFileSync('git', ['show', process.env.J233_BASELINE + ':work/server/handlers/zz_modes.js'], { cwd: root, encoding: 'utf8' });
    Module.prototype._compile = function (content, filename) {
      return compile.call(this, filename === target ? baseline : content, filename);
    };
  }
  const handlers = require(path.join(root, 'server/rpc_handlers')).loadHandlers();
  global.__player = S.attr; S.attr.team_lv = 60;
  handlers.DailyInfo([]); S.misc.dayCounts = {};
  server = new WS.Server({ host: '127.0.0.1', port: Number(process.env.MOCK_PORT) });
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  server.on('connection', (conn) => conn.on('message', async (raw) => {
    const p = JSON.parse(raw);
    try {
      const data = await handlers[p.func_name](p.params);
      conn.send(json(data && data.error ? { func_name: p.func_name, error: data.error } : { func_name: p.func_name, data }));
    } catch (e) { conn.send(json({ func_name: p.func_name, error: { message: e.message } })); }
  }));
  socket = new WS('ws://127.0.0.1:' + process.env.MOCK_PORT);
  await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });

  // a: progress cannot be erased by lowering d4/d5, including failed combat.
  for (const d of [4, 5]) {
    for (const progress of ['win', 'npc', 'hero']) {
      seed(d);
      if (progress === 'win') S.misc.ninja.waves[0].is_win = 1;
      if (progress === 'npc') S.misc.ninja.waves[0].npc_info = '{"10070":{"hp":9}}';
      if (progress === 'hero') S.misc.ninja.hero_info = { 10070: { hp: 9 } };
      const before = json(S.misc.ninja);
      const r = await request('SetNinjaFightDifficult', [2]);
      check(r.error && r.error.msg === 'Bạn đã đánh ở độ khó này nên không giảm độ khó được nữa' && json(S.misc.ninja) === before,
        'a d' + d + ' ' + progress + ': exact rejection and unchanged state');
    }
    seed(d, [wave(1)], { hero_info: {}, hire_info: { 10070: { hp: 9 } } });
    const r = await request('SetNinjaFightDifficult', [2]);
    check(!r.error && S.misc.ninja.difficult === 2 && S.misc.ninja.waves.length === 1 && !Object.keys(S.misc.ninja.hire_info).length,
      'a pristine d' + d + ' resets to d2');
  }
  for (const d of [2, 3]) {
    const won = Array.from({ length: 6 }, (_, i) => wave(i + 1, 1, 1));
    seed(d, won.concat(Object.assign(wave(7), { npc_info: '{"enemy":{"hp":1}}' })),
      { hero_info: { 10070: { hp: 17 } }, hire_info: { 10080: { hp: 3 } } });
    const hero = json(S.misc.ninja.hero_info), hire = json(S.misc.ninja.hire_info);
    const r = await request('SetNinjaFightDifficult', [d - 1]);
    check(!r.error && S.misc.ninja.difficult === d - 1 && S.misc.ninja.waves.length === 7 &&
      json(S.misc.ninja.waves.slice(0, 6)) === json(won) && S.misc.ninja.waves[6].npc_info === '' &&
      json(S.misc.ninja.hero_info) === hero && json(S.misc.ninja.hire_info) === hire,
      'a d' + d + ' wave7 lower: keeps won/picked 1-6 and hero/hire, clears unfinished enemy');
    const before = Number(S.items[10040]) || 0;
    const reopen = await request('OpenNinjaFightBox', [3]);
    check(!!reopen.error && (Number(S.items[10040]) || 0) === before, 'a d' + d + ' cannot reopen picked wave3');
  }

  // b: Nightmare rejection precedes both payment paths, even if cleared.
  for (const cards of [5, 0]) {
    seed(5); S.items[40010] = cards; S.attr.stone = 1000;
    const before = json({ n: S.misc.ninja, items: S.items, stone: S.attr.stone });
    const r = await request('SweepNinja');
    check(r.error && r.error.msg === 'Ác Mộng phải tự đánh, không càn quét được' &&
      json({ n: S.misc.ninja, items: S.items, stone: S.attr.stone }) === before,
      'b d5 sweep exact rejection, no ' + (cards ? 'card' : 'stone') + ' cost');
  }

  // c: fixed MQ tunables, VIP still multiplies ordinary rewards.
  const base = await open(5, 0), vip = await open(5, 11);
  check(!vip.r.error && mq(vip.rows) === 14 && vip.delta === 14 && gold(vip.rows) === gold(base.rows) * 3,
    'c VIP11 d5 wave5: MQ14 in response/bag, ordinary gold x3');
  check(vip.rows.filter((r) => Number(r.item_id) === 10040).every((r) => Number(r.box_id) === 990001), 'c MQ uses box990001');
  const d3 = await open(3, 11);
  check(!d3.r.error && mq(d3.rows) === 1 && d3.delta === 1, 'c d3 VIP11 MQ fixed at tunable1');
  await pin(true);
  const RealDate = global.Date;
  const sunday = new RealDate('2026-11-15T12:00:00+07:00').getTime();
  global.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : [sunday])); } static now() { return sunday; } };
  try {
    check(GH.activeFor('ninja'), 'c real golden_hour detects controlled Sunday');
    const sun = await open(5, 11);
    check(!sun.r.error && mq(sun.rows) === 14 && sun.delta === 14 && gold(sun.rows) === gold(vip.rows) * 3 &&
      sun.rows.filter((r) => Number(r.box_id) !== 990001).length === vip.rows.filter((r) => Number(r.box_id) !== 990001).length * 3,
      'c actual Sunday bonusDrops: MQ14 once, other drops retain x3 extras');
  } finally { global.Date = RealDate; }
  await pin();

  // d: Hell remains sweepable after clearing, MQ is 11 at each reward wave.
  seed(4); S.attr.vip_lv = 9; S.items[40010] = 5;
  const before = Number(S.items[10040]) || 0;
  const swept = await request('SweepNinja');
  const flat = ((swept.data || {}).allItems || []).flat();
  check(!swept.error && swept.data.allItems.length === 15 && mq(flat) === 33 && (Number(S.items[10040]) || 0) - before === 33 && S.items[40010] === 0,
    'd cleared d4 VIP9 sweep: MQ33 response/bag and card cost');
  seed(4, [wave(1)], { cleared: {} });
  check(!!(await request('SweepNinja')).error, 'd uncleared d4 sweep remains rejected');

  // e: old serialized state may omit hero/hire fields.
  for (const d of [3, 4, 5]) {
    seed(d); delete S.misc.ninja.hero_info; delete S.misc.ninja.hire_info;
    delete S.misc.ninja.waves[0].npc_info;
    const r = await request('SetNinjaFightDifficult', [2]);
    check(!r.error && S.misc.ninja.difficult === 2, 'e old d' + d + ' missing hero/hire fields lowers safely');
  }
  const expedition = fs.readFileSync(path.join(root, 'client/src/modules/expedition/ExpeditionMain.js'), 'utf8');
  const rules = fs.readFileSync(path.join(root, 'client/src/modules/expedition/RuleView.js'), 'utf8');
  check(/(?:_diff_index|difficult)\s*>=\s*5/.test(expedition) && /canSweep\s*=\s*false/.test(expedition), 'static canSweep disables difficulty >=5');
  check(/ninja_apple_d5/.test(rules), 'static RuleView includes ninja_apple_d5');
})().catch((e) => { fails++; console.error(e.stack || e); }).finally(async () => {
  if (socket) socket.terminate();
  if (server) await new Promise((resolve) => server.close(resolve));
  try { await sql('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE'); } catch (e) { fails++; console.error(e.message); }
  console.log('TOTAL ' + passes + ' PASS / ' + fails + ' FAIL');
  process.exitCode = fails ? 1 : 0;
});
