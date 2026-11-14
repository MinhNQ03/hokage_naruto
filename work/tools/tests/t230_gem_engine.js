// J230: bounded gem/config/snapshot/combat/WS regression. No live DB; no files generated.
// PGDATABASE=ninja_test MOCK_PORT=63300 node work/tools/tests/t230_gem_engine.js
'use strict';
const path = require('path'), fs = require('fs'), Module = require('module');
const { execFileSync } = require('child_process');
const { createHash } = require('crypto');
const { isDeepStrictEqual } = require('util');
process.env.MOCK_PORT = process.env.MOCK_PORT || '63300';
const PORTS = require('../ports');
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema('t230');
process.env.PGOPTIONS = '-c search_path=' + SCHEMA + ',public';
const { Harness, sql } = require('../t7b_harness');
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(230), adminPort: PORTS.adminPort(230) });
const SERVER = path.resolve(__dirname, '../../server'), REPO = path.resolve(SERVER, '../..');
const BASELINE = '5716f81a', HERO = 10070, SPECIES = [40400, 40500, 40600];
const TUNE = require(path.join(SERVER, 'tunables'));
const S = require(path.join(SERVER, 'state')), SNAP = require(path.join(SERVER, 'hero_snapshot'));
const engine = require(path.join(SERVER, 'battle/engine_node'));
const check = (ok, name, detail) => H.check(name, !!ok, detail);
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 1e-8;
const D = p => p && p.data || {}, ERR = p => p && p.error;
const hash = s => createHash('sha256').update(s).digest('hex');
const oldSource = rel => execFileSync('git', ['show', BASELINE + ':work/' + rel], { cwd: REPO, encoding: 'utf8', maxBuffer: 1 << 26 });
function compile(source, filename, requireOverride) {
  const m = new Module(filename, module);
  m.filename = filename; m.paths = Module._nodeModulePaths(path.dirname(filename));
  if (requireOverride) { const original = m.require.bind(m); m.require = id => requireOverride(id, original); }
  m._compile(source, filename);
  return m.exports;
}
// Independent engine closure, with every vendor read redirected to its real client origin.
function clientEngine(baseline) {
  const filename = path.join(SERVER, 'battle/.t230_memory_engine.js');
  const origins = new Map(engine.VENDOR_FILES.map(([rel, origin]) => [path.join(engine.VENDOR, rel), origin]));
  const facade = Object.create(fs);
  facade.readFileSync = (file, ...args) => {
    const origin = origins.get(String(file));
    if (baseline && origin && /\/(Hero|BattleUnit)\.js$/.test(origin)) return oldSource(path.relative(path.join(REPO, 'work'), origin));
    return fs.readFileSync(origin || file, ...args);
  };
  return compile(fs.readFileSync(path.join(SERVER, 'battle/engine_node.js'), 'utf8'), filename,
    (id, original) => id === 'fs' ? facade : original(id));
}
async function tune(enabled, cap) {
  const values = { 'gems.new_enabled': enabled };
  if (cap !== undefined) for (const key of ['crit', 'dodge', 'vampire']) values['gems.cap_' + key] = cap;
  await TUNE.reload({ query: async () => ({ rows: Object.entries(values).map(([key, value]) => ({ key, value: String(value) })) }) });
}
const worn = tier => SPECIES.map((base, i) => ({ id: i + 1, equip_id: base + tier, lv: 1, exp: 0, pos: 104 + i, status: 1, hero_id: HERO }));
function record() {
  const r = S.newHero(HERO, 80, 1); S.refreshStats(r);
  // No learned skills: isolate equipment passives; normal attack remains the engine's own config.
  for (let i = 1; i <= 12; i++) r['skill_' + i + '_lv'] = 0;
  return r;
}
function begin(e, rec, foe) {
  const ctx = e.load(), bm = e.buildBm([rec], [foe || rec]);
  ctx.set('__bm', bm);
  ctx.run('BattleManager.shared().init(); BattleManager.shared().beginWithModle(__bm, true, 230);');
  return { ctx, bm, unit: bm.attackGroup[0] };
}
function rates(unit) {
  const d = unit.hasShanbi(), v = unit.hasVampire();
  return [Number(unit.hasPhysicCrit()) || 0, Number(unit.hasMagicCrit()) || 0, d ? d.buffEffVal2 / 100 : 0, v ? v.buffEffVal : 0];
}
async function local() {
  S.makeState(); await tune(1);
  const client = clientEngine(false), rec = record(), none = SNAP.snapshot(rec, []);
  const configRows = [], table = [];
  for (let tier = 1; tier <= 10; tier++) {
    const rows = SPECIES.map(base => S.CONFIG.equip.find(eq => Number(eq.id) === base + tier));
    const skills = rows.map(eq => eq && S.CONFIG.skill.find(sk => Number(sk.id) === Number(eq.skill)));
    configRows.push(rows.every(Boolean) && skills.every(sk => sk && Number(sk.max_level) === 1));
    const snap = SNAP.snapshot(rec, worn(tier)), { unit } = begin(client, snap, none);
    const expected = [Number(skills[0].var_2_base), Number(skills[0].var_1_base), Number(skills[1].var_1_base), Number(skills[2].var_1_base)];
    const got = rates(unit), serverGot = rates(begin(engine, snap, none).unit);
    check(got.every((v, i) => near(v, expected[i])) && serverGot.every((v, i) => near(v, got[i])), 'tier ' + tier + ': real passive rates/config/client/vendor');
    check(unit.hero.getPower() === snap.fight_value, 'tier ' + tier + ': client Hero power = server snapshot', String(snap.fight_value));
    table.push([tier, ...got.map(v => Number(v.toFixed(4))), snap.fight_value - none.fight_value].join('\t'));
  }
  check(configRows.every(Boolean), 'all 30 patched equipment IDs resolve equip.skill with max_level=1');
  console.log('tier\tphysCrit\tmagicCrit\tdodge\tvampire\tdeltaFV\n' + table.join('\n'));
  const stale = Object.assign({}, rec, { gem_1_id: 40101, gem_1_lv: 1, gem_4_id: 40410, gem_4_lv: 1, gem_5_id: 40510, gem_5_lv: 1, gem_6_id: 40610, gem_6_lv: 1 });
  check(!SNAP.snapshot(stale, []).gem_1_id && !SNAP.snapshot(stale, []).gem_4_id, 'live empty inventory strips stale old/new gems');
  await tune(0);
  const off = SNAP.snapshot(stale, null);
  check(!off.gem_4_id && !off.gem_5_id && !off.gem_6_id && off.gem_1_id === 40101, 'flag off strips all new stale gems, preserves old gem');
  check(rates(begin(client, Object.assign({}, stale, { new_gems_enabled: false }), none).unit).every(v => v === 0), 'client flag off ignores stale new gems during passive init');
  const oldSnap = compile(oldSource('server/hero_snapshot.js'), path.join(SERVER, '.t230_memory_snapshot.js'));
  check(!!oldSnap.snapshot(stale, null).gem_4_id && !off.gem_4_id, BASELINE + ' negative control: stale flag-off snapshot fails');
  for (const cap of [0, 0.05]) {
    await tune(1, cap);
    const snap = SNAP.snapshot(rec, worn(10)), b = begin(client, snap, none);
    check(Object.values(snap.gem_caps).every(v => v === cap) && snap.new_gems_enabled === true && rates(b.unit).every(v => near(v, cap)), 'reload cap ' + cap + ': snapshot and initialized passives');
    check(Object.values(b.unit.hero.clone().gem_caps).every(v => v === cap) && b.unit.hero.clone().new_gems_enabled === true, 'Hero.clone preserves cap ' + cap + ' and enabled flag');
    check(b.unit.hero.getPower() === snap.fight_value, 'cap ' + cap + ': power parity');
    check(rates(begin(engine, snap, none).unit).every(v => near(v, cap)), 'cap ' + cap + ': vendor applies snapshot policy');
  }
  await tune(1, 0);
  const zero = SNAP.snapshot(rec, worn(10));
  check(rates(begin(clientEngine(true), zero, none).unit).some(v => v > 0) && rates(begin(client, zero, none).unit).every(v => v === 0), BASELINE + ' negative control: zero cap wrongly permits gem buffs');
  await tune(1);
  const { ctx } = begin(client, SNAP.snapshot(rec, worn(10)), none);
  // Synthetic actions isolate aggregation; use genuine gem skill configs and BattleSkillEffect objects.
  const aggregation = ctx.run(`(function(){
    var u=__bm.attackGroup[0], saved=u.actions, eqs=[40410,40510,40610];
    function act(kind,value,gem){ var e=new BattleSkillEffect(); e.isactive=true; e.buffStatus=kind; e.buffEffVal=value; e.buffEffVal2=value*100;
      var cfg=gem?Hero.resolveTacticSkillConfig(eqs[kind==SKILLEFFECT_SHANBI?1:kind==SKILLEFFECT_VAMPIRE?2:0]):{id:-230};
      return {skill:{config:cfg,effects:[e]}}; }
    function g(k,v){return act(k,v,true);} function s(k,v){return act(k,v,false);}
    u.actions=[g(SKILLEFFECT_PHYSICCRIT,.3),g(SKILLEFFECT_PHYSICCRIT,.3),s(SKILLEFFECT_PHYSICCRIT,.8),g(SKILLEFFECT_MAGICCRIT,.3),g(SKILLEFFECT_MAGICCRIT,.3),s(SKILLEFFECT_MAGICCRIT,.7),g(SKILLEFFECT_SHANBI,.3),g(SKILLEFFECT_SHANBI,.3),g(SKILLEFFECT_VAMPIRE,.2),g(SKILLEFFECT_VAMPIRE,.2)];
    var p=u.hasPhysicCrit(), m=u.hasMagicCrit(), d=u.hasShanbi().buffEffVal2, v=u.hasVampire().buffEffVal;
    u.actions.push(s(SKILLEFFECT_SHANBI,.9),s(SKILLEFFECT_SHANBI,.7),s(SKILLEFFECT_VAMPIRE,.8));
    var strong=u.hasShanbi().buffEffVal2, vampire=u.hasVampire().buffEffVal;
    u.actions.reverse(); var reverse=u.hasShanbi().buffEffVal2;
    var unchanged=u.actions.filter(function(a){return u.isGemAction(a)&&a.skill.effects[0].buffStatus==SKILLEFFECT_VAMPIRE;}).every(function(a){return a.skill.effects[0].buffEffVal==.2;});
    u.actions=saved; return [p,m,d,v,strong,vampire,reverse,unchanged];
  })()`);
  check(aggregation.every((v, i) => i === 7 ? v : near(v, [1.2, 1.1, 40, .3, 70, .8, 90][i])), 'summed gem caps separate from skills; dodge skill last wins; vampire max and buff immutable', JSON.stringify(aggregation));
  await seeded(engine, client, rec);
  TUNE.resetCache();
}
async function seeded(server, client, rec) {
  const plain = SNAP.snapshot(rec, []), gems = SNAP.snapshot(rec, worn(10));
  // One same ninja in each team. Lower attack shortens neither side artificially; bounded by engine battle limit.
  const sums = [{ crit: 0, dodge: 0, heal: 0, wins: 0 }, { crit: 0, dodge: 0, heal: 0, wins: 0 }];
  const digests = [createHash('sha256'), createHash('sha256')];
  let parity = true, deterministic = true, changed = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const outputs = [];
    for (let mode = 0; mode < 2; mode++) {
      const atk = mode ? gems : plain, ctx = server.load();
      // Count actual canCrit successes and effective healing, preserving original methods/returns.
      ctx.run(`BattleActionGenerater.prototype.__t230stats={crit:0,heal:0};
        if(!BattleActionGenerater.prototype.__t230crit){
          BattleActionGenerater.prototype.__t230crit=BattleActionGenerater.prototype.canCrit;
          BattleActionGenerater.prototype.canCrit=function(a,r,p){var v=this.__t230crit(a,r,p);if(a.id==1&&v)BattleActionGenerater.prototype.__t230stats.crit++;return v;};
          BattleUnit.prototype.__t230heal=BattleUnit.prototype.healHp;
          BattleUnit.prototype.healHp=function(n){var v=this.__t230heal(n);if(this.id==1)BattleActionGenerater.prototype.__t230stats.heal+=Number(v)||0;return v;};
        }`);
      const result = server.simulate({ atk: [atk], def: [plain], seed });
      const counters = ctx.run('BattleActionGenerater.prototype.__t230stats'), ev = ctx.run('BattleEvent.onImmunityEvent');
      let dodge = 0;
      const frames = ctx.run('BattleManager.shared().replaydata.data');
      for (const frame of Object.values(frames)) for (const event of frame.e || []) if (event[0] === ev && event[1] === 1 && event[2] === 6) dodge++;
      sums[mode].crit += counters.crit; sums[mode].heal += counters.heal; sums[mode].dodge += dodge; sums[mode].wins += Number(result.result);
      digests[mode].update(result.replayJson); outputs.push(result.replayJson);
      const other = client.simulate({ atk: [atk], def: [plain], seed });
      parity = parity && hash(result.replayJson) === hash(other.replayJson);
      if ([1, 100, 200].includes(seed)) deterministic = deterministic && result.replayJson === server.simulate({ atk: [atk], def: [plain], seed }).replayJson;
    }
    if (outputs[0] !== outputs[1]) changed++;
  }
  check(parity && deterministic, '200 seeds x +/-max gems: independent client/vendor replay hashes; repeat samples');
  check(changed === 200 && sums[1].crit > sums[0].crit && sums[1].dodge > sums[0].dodge && sums[1].heal > sums[0].heal, '200 seeds: actual crit successes, replay dodge immunity=6, effective vampire heal increase', JSON.stringify(sums));
  console.log('seed hashes plain=' + digests[0].digest('hex').slice(0, 16) + ' gems=' + digests[1].digest('hex').slice(0, 16) + ' changed=' + changed);
}
async function auth(api, args) {
  return (await fetch(H.mock + '/auth?api=' + api, { method: 'POST', body: JSON.stringify(args) })).json();
}
async function login(a) {
  const re = await auth('signin', [a.user, a.pass]);
  if (!Array.isArray(re)) throw new Error('signin: ' + JSON.stringify(re));
  a.ws = await H.connect();
  const r = await H.rpc('Login', [Number(re[0]), re[1], 1], a.ws);
  if (ERR(r) || !D(r).player_id) throw new Error('Login: ' + JSON.stringify(r));
  a.id = Number(D(r).player_id); await H.rpc('PlayerInfo', [], a.ws); return a;
}
const asks = (a, fn, params) => H.rpc(fn, params || [], a.ws);
const secrets = async a => D(await asks(a, 'GetSecrets')).secrets || [];
async function fixture(tag, level, pairs, legacy) {
  const a = { user: 't230_' + tag + '_' + Date.now().toString(36), pass: 'pw_t230_1234' };
  const signup = await auth('signup', [a.user, a.pass]);
  if (!Array.isArray(signup)) throw new Error('signup: ' + JSON.stringify(signup));
  await login(a); a.ws.close(); await H.sleep(800);
  const row = (await sql('SELECT data FROM characters WHERE id=$1', [a.id], SCHEMA))[0];
  const data = row.data || {}, list = []; let id = 1;
  for (const [equip_id, count] of pairs) for (let i = 0; i < count; i++) list.push({ id: id++, equip_id, lv: 1, exp: 0, pos: 0, status: 0, hero_id: 0 });
  data.misc = Object.assign({}, data.misc, { secrets: list, secretSeq: { next: id } });
  if (legacy) delete data.misc.secrets;
  data.guide = 999;
  await sql('UPDATE characters SET level=$2,gold=2000000,data=$3 WHERE id=$1', [a.id, level, JSON.stringify(data)], SCHEMA);
  await sql('INSERT INTO character_heroes(character_id,hero_id,data) VALUES($1,$2,$3) ON CONFLICT(character_id,hero_id) DO UPDATE SET data=$3', [a.id, HERO, JSON.stringify(record())], SCHEMA);
  return login(a);
}
async function setEnabled(value) {
  const r = await H.api.post('/api/tunables', { key: 'gems.new_enabled', value, reason: 'T230 isolated regression' });
  if (r.status !== 200) throw new Error('tunables: ' + JSON.stringify(r.body));
  await H.sleep(700);
}
async function card(a) {
  const info = await asks(a, 'ArenaInfo');
  if (ERR(info)) throw new Error('ArenaInfo: ' + JSON.stringify(info.error));
  // JSONB reorders object keys; compare values while retaining array/lineup order.
  const expected = JSON.parse(D(info).rank.def_heros);
  let saved;
  for (let i = 0; i < 20; i++) {
    const rows = await sql("SELECT data FROM server_state WHERE server_id=1 AND name='arena'", [], SCHEMA);
    const c = rows[0] && rows[0].data.cards && rows[0].data.cards[a.id];
    saved = c && c.def_recs;
    if (isDeepStrictEqual(saved, expected)) return saved;
    await H.sleep(100);
  }
  throw new Error('ArenaInfo card ' + (saved ? 'differs from response' : 'missing in DB'));
}
async function websocket() {
  await H.prepare(); await H.startAdmin(); await H.startMock({ MOCK_RESET: '' }); await H.loginAdmin();
  const pairs = [[40101, 1], [40201, 1], [40301, 1], ...SPECIES.flatMap(base => [[base + 1, 4], [base + 10, 1]])];
  const a = await fixture('max', 95, pairs), low = await fixture('low', 89, [[40410, 1]]), legacy = await fixture('legacy', 95, [], true);
  check(!ERR(await asks(legacy, 'GetSecrets')) && (await secrets(legacy)).length === 0, 'WS legacy misc.secrets missing: GetSecrets safe');
  check(!(await secrets(a)).some(r => Number(r.equip_id) >= 40401), 'WS flag off hides stored new gems');
  await setEnabled(1);
  const before = await secrets(a); let wrongOK = true;
  for (const r of before.filter(r => [40101, 40201, 40301, 40410, 40510, 40610].includes(Number(r.equip_id)))) {
    const allowed = Number(S.CONFIG.equip.find(e => Number(e.id) === Number(r.equip_id)).skill_pos);
    for (let slot = 1; slot <= 6; slot++) if (slot !== allowed) wrongOK = !!ERR(await asks(a, 'WearSecret', [HERO, 100 + slot, r.id])) && wrongOK;
  }
  check(wrongOK && JSON.stringify(await secrets(a)) === JSON.stringify(before), 'WS wrong species across 101..106 rejected without inventory change');
  const lowBefore = await secrets(low);
  check(!!ERR(await asks(low, 'WearSecret', [HERO, 104, lowBefore[0].id])) && JSON.stringify(await secrets(low)) === JSON.stringify(lowBefore), 'WS team below90 cannot wear new gem');
  let wearOK = true;
  for (let i = 0; i < 3; i++) wearOK = !ERR(await asks(a, 'WearSecret', [HERO, 104 + i, before.find(r => Number(r.equip_id) === SPECIES[i] + 10).id])) && wearOK;
  const maxWorn = (await secrets(a)).filter(r => Number(r.hero_id) === HERO);
  check(wearOK && maxWorn.length === 3 && maxWorn.every(r => Number(r.equip_id) === SPECIES[Number(r.pos) - 104] + 10), 'WS max gems worn in104/105/106');
  await asks(a, 'SetArenaLineup', [2, String(HERO)]);
  const equippedCard = (await card(a)).find(r => Number(r.hero_id) === HERO);
  check(equippedCard && SPECIES.every((base, i) => Number(equippedCard['gem_' + (i + 4) + '_id']) === base + 10), 'WS defense DB card carries worn max gems');
  for (const r of maxWorn) await asks(a, 'UnWearSecret', [r.id]);
  const bareCard = (await card(a)).find(r => Number(r.hero_id) === HERO);
  check(bareCard && !bareCard.gem_4_id && !bareCard.gem_5_id && !bareCard.gem_6_id && bareCard.fight_value < equippedCard.fight_value, 'WS defense DB card removes unwear gems and updates power');
  for (let i = 0; i < 3; i++) {
    const eq = SPECIES[i] + 1, list = await secrets(a), material = list.find(r => Number(r.equip_id) === eq);
    await asks(a, 'WearSecret', [HERO, 104 + i, material.id]);
    const prior = JSON.stringify(await secrets(a)), fail = await asks(a, 'UpgradeGem', [eq, 0]);
    check(!!ERR(fail) && JSON.stringify(await secrets(a)) === prior, 'WS ' + eq + ': worn material excluded from four-gem forge');
    await asks(a, 'UnWearSecret', [material.id]);
    const up = await asks(a, 'UpgradeGem', [eq, 0]), after = await secrets(a);
    check(!ERR(up) && !after.some(r => Number(r.equip_id) === eq) && after.filter(r => Number(r.equip_id) === eq + 1).length === 1, 'WS ' + eq + ': tier1->2 forge consumes four and creates one');
  }
  await setEnabled(0);
  check(!(await secrets(a)).some(r => Number(r.equip_id) >= 40401), 'WS disabling hides gems again');
  for (const acc of [a, low, legacy]) acc.ws.close();
}
(async () => {
  if (!process.argv.includes('--ws-only')) await local();
  await websocket(); await H.finish();
})().catch(async e => {
  console.error('T230 ERROR: ' + (e.stack || e)); H.fail++;
  TUNE.resetCache();
  try { await H.finish(); } catch (cleanup) { console.error(cleanup.message); process.exit(1); }
});
