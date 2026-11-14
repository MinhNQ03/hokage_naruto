'use strict';
// J230: anonymous, read-only realcopy teams; paired fixed seeds; no tuning/DB writes.
// PGDATABASE=ninja_test MOCK_PORT=63300 node work/tools/sim/j230_gems.js --n=200 --revision=current
// Add --revision=5716f81a for the pinned engine; loads its tracked vendor sources in memory.
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const Module = require('module');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '../../..');
const args = Object.fromEntries(process.argv.slice(2).map(x => x.replace(/^--/, '').split('=')));
const N = Number(args.n || 200);
const REV = args.revision || 'current';
const RANKS = String(args.ranks || '1,2,3').split(',').map(Number);
if (process.env.PGDATABASE && process.env.PGDATABASE !== 'ninja_test') throw new Error('ninja_test required');
if (process.env.MOCK_PORT && process.env.MOCK_PORT !== '63300') throw new Error('MOCK_PORT=63300 required');
if (!(N > 0 && Number.isInteger(N)) || RANKS.some(x => !(x > 0 && Number.isInteger(x)))) throw new Error('invalid run arguments');
if (REV !== 'current' && !/^[0-9a-f]{7,40}$/.test(REV)) throw new Error('revision must be a commit hash');
process.env.PGDATABASE = 'ninja_test';
process.env.MOCK_PORT = '63300';
process.env.J200_SCHEMA = 'realcopy';
process.env.PGOPTIONS = '-c search_path=realcopy,public -c default_transaction_read_only=on';
process.env.PGAPPNAME = 'j230_gems_readonly';
const P = require('./real_players');
const seen = new Map();
const readSource = (file) => {
  const rel = path.relative(ROOT, file).split(path.sep).join('/');
  const historical = REV !== 'current' && (rel === 'work/server/battle/engine_node.js' || rel.startsWith('work/server/battle/vendor/'));
  const text = historical ? execFileSync('git', ['show', REV + ':' + rel], { cwd: ROOT, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }) : fs.readFileSync(file, 'utf8');
  seen.set(rel, crypto.createHash('sha256').update(text).digest('hex'));
  return text;
};
function engine() {
  const file = path.join(ROOT, 'work/server/battle/engine_node.js');
  const m = new Module(file, module);
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file));
  const ordinary = m.require.bind(m);
  m.require = (id) => id === 'fs' ? Object.assign({}, fs, { readFileSync: (f, enc) => {
    const absolute = path.resolve(String(f));
    if (absolute.startsWith(path.join(ROOT, 'work/server/battle/'))) return readSource(absolute);
    return fs.readFileSync(f, enc);
  } }) : ordinary(id);
  m._compile(readSource(file), file);
  return m.exports;
}
function teams(base, gems) {
  return base.map(r => {
    const x = Object.assign({}, r);
    // Model the feature enabled only for the added-gem scenario, without a DB toggle.
    if (gems) x.new_gems_enabled = true;
    // Retain strongest actual ninjas and all progression/old gems; replace only slots 4..6.
    for (let slot = 4; slot <= 6; slot++) {
      delete x['gem_' + slot + '_id'];
      delete x['gem_' + slot + '_lv'];
      if (gems) { x['gem_' + slot + '_id'] = 40010 + slot * 100; x['gem_' + slot + '_lv'] = 1; }
    }
    return x;
  });
}
function installCounters(ctx) {
  ctx.run(`(function(){
    var G = BattleActionGenerater.prototype, U = BattleUnit.prototype;
    var crit = G.canCrit;
    G.canCrit = function(actor, rate, physical) {
      var result = crit.apply(this, arguments), mgr = BattleManager.shared(), c = mgr.__j230;
      if (c) { c.critChecks++; if (result) c.crits++; }
      return result;
    };
    var push = ReplayData.prototype.pushAction;
    ReplayData.prototype.pushAction = function(time, event, values) {
      var c = BattleManager.shared().__j230;
      if (c && event === BattleEvent.onImmunityEvent && values[2] === 6) c.dodges++;
      return push.apply(this, arguments);
    };
    var vampire = U.hasVampire, heal = U.healHp;
    U.hasVampire = function() {
      var result = vampire.apply(this, arguments);
      this.__j230vamp = !!result;
      return result;
    };
    U.healHp = function(value) {
      var isVamp = this.__j230vamp;
      this.__j230vamp = false;
      var result = heal.apply(this, arguments), c = BattleManager.shared().__j230;
      if (c && isVamp) { c.vampCalls++; c.vampHeal += Number(result) || 0; }
      return result;
    };
    var init = BattleManager.prototype.init;
    BattleManager.prototype.init = function() {
      var result = init.apply(this, arguments);
      this.__j230 = { critChecks:0, crits:0, dodges:0, vampCalls:0, vampHeal:0 };
      return result;
    };
  })()`);
}
async function main() {
  const people = [];
  for (const rank of RANKS) {
    const p = await P.load(rank);
    if (p.team.length !== 5) throw new Error('five-member team required');
    people.push({ label: p.label, rank, power: p.power, plain: teams(p.team, false), gems: teams(p.team, true) });
  }
  const E = engine(), ctx = E.load();
  installCounters(ctx);
  const revision = REV === 'current' ? execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim() : REV;
  console.log(JSON.stringify({ kind:'setup', revision, n:N, labels:people.map(p => p.label), gems:[40410,40510,40610], gemsPerNinja:3, equipmentTier:10, skillLevel:1, sameStrongestNinjas:true, power:people.map(p=>({label:p.label,power:p.power})), counters:'both sides combined; vampire is effective heal after hasVampire; crit counts successful canCrit checks' }));
  const variants = [ ['baseline','plain','plain'], ['attacker','gems','plain'], ['both','gems','gems'] ];
  for (const a of people) for (const d of people) {
    if (args.pairs === 'mirror' && a !== d) continue;
    if (args.pairs === 'cross' && a === d) continue;
    if (args.matchups && !args.matchups.split(',').includes(a.rank + ':' + d.rank)) continue;
    for (const [variant, ak, dk] of variants) {
      const total = { kind:'result', revision:REV, atk:a.label, def:d.label, variant, n:N, wins:0, losses:0, timeouts:0, elapsedMs:0, meanBattleMs:0, dodges:0, crits:0, critChecks:0, vampCalls:0, vampHeal:0 };
      const start = Date.now();
      for (let i = 0; i < N; i++) {
        const seed = 2300000 + a.rank * 10000 + d.rank * 1000 + i;
        const r = E.simulate({ atk:a[ak], def:d[dk], seed });
        if (!r.replay) throw new Error('missing replay');
        const info = ctx.run('(function(){var m=BattleManager.shared();return {timeout:!!m.battleTimeup,time:m.battleTime(),c:m.__j230};})()');
        if (r.result) total.wins++; else total.losses++;
        if (info.timeout) total.timeouts++;
        total.meanBattleMs += Number(r.replay.maxframetime) || 0;
        for (const key of ['dodges','crits','critChecks','vampCalls','vampHeal']) total[key] += info.c[key];
      }
      total.elapsedMs = Date.now() - start;
      total.meanBattleMs = Math.round(total.meanBattleMs / N);
      total.vampHeal = Math.round(total.vampHeal);
      console.log(JSON.stringify(total));
    }
  }
  console.log(JSON.stringify({kind:'dependencies', revision:REV, hashes:Object.fromEntries(seen)}));
}
main().then(() => P.close()).catch(async () => {
  // Do not expose database ids/names/serialized records through raw exception messages.
  console.error(JSON.stringify({kind:'error', message:'simulation failed; inspect helper/environment without dumping player records'}));
  await P.close(); process.exitCode = 1;
});
