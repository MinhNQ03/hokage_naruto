#!/usr/bin/env node
'use strict';
// J232 measurement only. No engine/config files are changed. HEAD patch is loaded into
// isolated CommonJS VM caches, including state.CONFIG and vendor Config BALANCE_PATCH.
// Usage: node work/tools/sim/j232_balance.js --phase before|after|both --n 200
//   --out work/tools/sim/j232_results.json --modes auto,opening-full --ranks 1,2,3
// n is TOTAL battles per pairing: n/2 fixed seeds, each repeated with sides reversed.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Module = require('module');
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '../../..');
const PATCH = 'work/server/balance_patch.json';
const clone = x => JSON.parse(JSON.stringify(x));
const hash = x => crypto.createHash('sha256').update(x).digest('hex');
const STRONG = [10970,10960,10840,11020,10880,10940,10820,10830,10930,10860,10810,10900];
const META_TEAM = [10970,10960,10840,11020,10880];
const TARGETS = [10280,10140];
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function options(argv) {
  const o = { phase:'both', base:'5716f81aec32dc77bb1b16163ce5824ad60d68ee', n:200,
    diagnostic:20, ring:6, scope:'scoped', seed:232, ranks:'1,2,3', modes:'auto,opening-full', out:'work/tools/sim/j232_results.json' };
  for (let i=0;i<argv.length;i+=2) {
    const k = argv[i].replace(/^--/,'');
    if (!(k in o) || argv[i+1] === undefined) throw Error('Unknown/missing argument '+argv[i]);
    o[k]=argv[i+1];
  }
  o.n=Number(o.n); o.seed=Number(o.seed); o.diagnostic=Number(o.diagnostic); o.ring=Number(o.ring);
  if (!Number.isInteger(o.n)||o.n<2||o.n%2) throw Error('--n must be positive even total battles');
  if (!Number.isInteger(o.diagnostic)||o.diagnostic<2||o.diagnostic%2) throw Error('--diagnostic must be positive even');
  if (!Number.isInteger(o.ring)||o.ring<1||o.ring>STRONG.length) throw Error('--ring must be 1..12');
  if (!['before','after','both'].includes(o.phase)) throw Error('Invalid phase');
  o.ranks=String(o.ranks).split(',').map(Number);
  if (o.ranks.some(x=>!Number.isInteger(x)||x<1)) throw Error('Invalid ranks');
  o.modes=String(o.modes).split(',');
  if (o.modes.some(x=>!['auto','opening-full'].includes(x))) throw Error('Invalid modes');
  return o;
}
function runtime(patch) {
  // All relative game modules have a fresh per-phase VM module cache. External pg
  // remains normal Node; real_players issues SELECT only against ninja_test.realcopy.
  const cache = new Map();
  const math = Object.create(Math);
  const proc = Object.create(process);
  proc.env = {...process.env, PGDATABASE:'ninja_test', PGOPTIONS:'-c search_path=realcopy,public', J200_SCHEMA:'realcopy'};
  const sandbox = {console,process:proc,Buffer,Math:math,setTimeout,clearTimeout,setInterval,clearInterval,setImmediate,clearImmediate,URL,URLSearchParams};
  // Preserve engine_node's native fast closure path while modules/config remain
  // VM-isolated. Bind its Math explicitly so per-battle PRNG never leaks globally.
  sandbox.Function=function(...args) {
    const body=args.pop(), fn=Function(...args,'Math',body);
    return function(...values){return fn.apply(this,[...values,math]);};
  };
  sandbox.global=sandbox;
  const context=vm.createContext(sandbox);
  const wrappedFs=Object.create(fs);
  wrappedFs.readFileSync=function(file, opts) {
    const raw=fs.readFileSync(file,opts);
    if (String(file).endsWith('/vendor/src/mainCtrl/Config.js')) {
      const text=String(raw).replace(/\/\* BALANCE_PATCH_BEGIN \*\/[\s\S]*?\/\* BALANCE_PATCH_END \*\//,
        '/* BALANCE_PATCH_BEGIN */\nvar BALANCE_PATCH = '+JSON.stringify(patch)+';\n/* BALANCE_PATCH_END */');
      return typeof raw==='string'?text:Buffer.from(text);
    }
    return raw;
  };
  function load(file) {
    if(cache.has(file)) return cache.get(file).exports;
    if(file===path.join(ROOT,PATCH)) return clone(patch);
    if(file.endsWith('.json')) return clone(JSON.parse(fs.readFileSync(file,'utf8')));
    const mod={exports:{}}; cache.set(file,mod);
    const native=Module.createRequire(file);
    function req(id) {
      if(id==='fs') return wrappedFs;
      const resolved=native.resolve(id);
      if(resolved.startsWith(ROOT+'/work/')&&!resolved.includes('/node_modules/')) return load(resolved);
      return native(id);
    }
    req.resolve=native.resolve;
    const code=fs.readFileSync(file,'utf8').replace(/^#![^\n]*\n/,'');
    vm.runInContext('(function(exports,require,module,__filename,__dirname){\n'+code+'\n})',context,{filename:file})(mod.exports,req,mod,file,path.dirname(file));
    return mod.exports;
  }
  const real=load(path.join(ROOT,'work/tools/sim/real_players.js'));
  const teams=load(path.join(ROOT,'work/tools/sim/real_teams.js'));
  const sim=load(path.join(ROOT,'work/tools/balance/sim.js'));
  const engine=load(path.join(ROOT,'work/server/battle/engine_node.js'));
  const ctx=engine.load();
  // Put diagnostics on an existing closure object: ctx.run's local eval variables
  // do not persist across calls in the fast engine adapter.
  ctx.run(`(function(){
    var P=BattleUnit.prototype, origCast=P.castSkill, origPower=P.setPower;
    var oldEffect=BattleActionGenerater.prototype.countSkillEffectByAction;
    var oldInfo=FightDataManager.prototype.getSkillEffectInfo;
    function add(map,key){map[key]=(map[key]||0)+1;}
    P.setPower=function(v){var r=origPower.call(this,v), d=P.__j232;
      if(d&&this.getPower()===this.getMaxPower())add(d.full,String(this.hero.config.id));return r;};
    P.castSkill=function(m,t){var d=P.__j232,p=this.getPower();
      if(d)add(d.attempts,String(this.hero.config.id));var r=origCast.call(this,m,t);
      if(d&&p===this.getMaxPower()&&this.getPower()===0&&this.idea&&this.idea.skill)
        add(d.casts,this.hero.config.id+'/'+this.idea.skill.config.id);return r;};
    FightDataManager.prototype.getSkillEffectInfo=function(id){var r=oldInfo.call(this,id);
      if(!r&&P.__j232)add(P.__j232.missingInfo,String(id));return r;};
    BattleActionGenerater.prototype.countSkillEffectByAction=function(a,i,b,t){
      var d=P.__j232,c=a.skill.config,e=c.getValByKey('var_'+i+'_effect');
      var driving=c.getValByKey('type')===SKILLTYPE_DRIVING;
      var key=a.actor.hero.config.id+'/'+c.id+'/e'+i+':'+e;
      var virtual=a.target&&a.target.id===-1, hp=a.target&&a.target.getHp();
      var r=oldEffect.call(this,a,i,b,t);
      if(d&&driving&&e){add(virtual?d.virtualEffects:d.realEffects,key);
        if(!virtual&&a.target){var delta=hp-a.target.getHp();
          if(delta>0)d.immediateHpLoss[key]=(d.immediateHpLoss[key]||0)+delta;}}
      return r;};
    var init=BattleManager.prototype.beginWithModle;
    BattleManager.prototype.beginWithModle=function(){var r=init.apply(this,arguments);
      if(P.__j232&&P.__j232.mode==='opening-full'){
        var all=this.battleModle.attackGroup.concat(this.battleModle.defenceGroup);
        for(var i=0;i<all.length;i++)all[i].setPower(all[i].getMaxPower());}
      return r;};
  })()`);
  return {real,teams,sim,engine,ctx,math};
}
function diag(mode) { return {mode,full:{},attempts:{},casts:{},realEffects:{},virtualEffects:{},missingInfo:{},immediateHpLoss:{}}; }
function merge(a,b) { for(const k of ['full','attempts','casts','realEffects','virtualEffects','missingInfo','immediateHpLoss'])
  for(const [id,n] of Object.entries(b[k]))a[k][id]=(a[k][id]||0)+n; }
function wilson(w,n) { const z=1.96,p=w/n,d=1+z*z/n,c=(p+z*z/(2*n))/d,h=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;
  return [c-h,c+h].map(x=>Math.round(10000*x)/100); }
function pair(rt,a,b,o,mode) {
  let wins=0,hpA=0,hpB=0,rounds=0,timeouts=0;
  const d=diag(mode), random=rng(o.seed), old=rt.math.random;
  const seeds=Array.from({length:o.n/2},()=>1+Math.floor(random()*2147483645));
  try {
    for(const seed of seeds)for(const flip of [false,true]) {
      rt.math.random=rng(seed); // same randomness for the mirrored pair, reset per battle
      rt.ctx.set('__j232_diag',diag(mode));
      rt.ctx.run('BattleUnit.prototype.__j232 = __j232_diag');
      const r=flip?rt.sim.runBattle(clone(b),clone(a),seed):rt.sim.runBattle(clone(a),clone(b),seed);
      wins+=(flip?!r.win:r.win)?1:0; rounds+=r.rounds;
      hpA+=flip?r.hpB:r.hpA; hpB+=flip?r.hpA:r.hpB;
      if(rt.ctx.run('BattleManager.shared().battleTimeup'))timeouts++;
      merge(d,rt.ctx.run('BattleUnit.prototype.__j232'));
    }
  } finally {rt.math.random=old;}
  return {n:o.n,wins,winPct:100*wins/o.n,wilson95Pct:wilson(wins,o.n),
    avgReplayFrames:rounds/o.n,avgHpPctA:hpA/o.n,avgHpPctB:hpB/o.n,timeouts,ulti:d};
}
function surrogate(rt,base,id,donor,q) {
  const S=rt.real.S, SNAP=rt.real.SNAP;
  const quality=rt.teams.validQ(id,q||Number(donor.quality));
  const h=S.newHero(id,Number(donor.lv),quality);
  // Equal investment: level, quality, equipped gear, skill-slot levels (clamped
  // to target max), bamen, books/gems and ninja tools copied from the replaced slot.
  const cfg=S.CONFIG.hero.find(x=>Number(x.id)===id);
  const skills=new Map(S.CONFIG.skill.map(x=>[Number(x.id),x]));
  for(let i=1;i<=12;i++)if(Number(h['skill_'+i+'_lv'])>0){
    const sk=skills.get(Number(cfg['skill_id_'+i]));
    h['skill_'+i+'_lv']=Math.min(Number(sk&&sk.max_level)||1,Math.max(1,Number(donor['skill_'+i+'_lv'])||1));
  }
  for(const [k,v]of Object.entries(donor))if(/^(equip_[1-6]|ninja_tool_[1-6]|bagate_level)$/.test(k))h[k]=v;
  S.refreshStats(h);
  const rec=SNAP.snapshotTeam([h],[],base.state)[0];
  for(const [k,v]of Object.entries(donor))if(/^(secret_[1-6]_|gem_[1-6]_)/.test(k))rec[k]=v;
  return rec;
}
async function fixtures(rt,o) {
  const bases=[];
  for(const rank of o.ranks)bases.push(await rt.real.load(rank));
  const b=bases[0], actual=clone(b.team);
  const upgraded=rt.teams.build(b,{q:17,lv:270,full:true,key:'equal-q17'});
  const top=clone(upgraded.byPower.slice(0,5));
  const meta=top.map((donor,i)=>surrogate(rt,b,META_TEAM[i],donor,17));
  const cases=[];
  for(const [kind,team]of [['actual-top',actual],['equal-q17-full',top],['meta-q17-full',meta]]) {
    // Keep original strongest unit. Replace weakest slot; baseline unchanged team
    // is separately measured against itself for a neutral slot-control reference.
    const weakest=team.map((r,i)=>[rt.real.SNAP.heroPower(r),i]).sort((a,b)=>a[0]-b[0])[0][1];
    for(const id of [0,...TARGETS]) {
      const a=clone(team);
      if(id)a[weakest]=surrogate(rt,b,id,team[weakest],kind==='actual-top'?undefined:17);
      const defenders=kind==='actual-top'?bases.map(x=>({label:x.label,team:clone(x.team)})):[{label:b.label+'-equal-q17',team:clone(team)}];
      for(const def of defenders)cases.push({key:kind+'/'+(id||'control')+'/'+def.label,kind,id,against:def.label,a,b:def.team,
        replacementSlot:weakest,retainedStrongest:Number(team.slice().sort((a,b)=>rt.real.SNAP.heroPower(b)-rt.real.SNAP.heroPower(a))[0].hero_id),
        originalPower:team.reduce((p,r)=>p+rt.real.SNAP.heroPower(r),0),
        candidatePower:a.reduce((p,r)=>p+rt.real.SNAP.heroPower(r),0)});
    }
  }
  // Duels reuse the same upgraded weakest-slot investment on both heroes. The
  // real top roster anchors stats/gear; species-specific stats remain natural.
  const donor=top[top.length-1];
  for(const id of TARGETS)for(const enemy of STRONG.slice(0,o.ring))cases.push({key:'strong-ring/'+id+'/'+enemy,kind:'strong-ring',id,against:enemy,
    a:[surrogate(rt,b,id,donor,17)],b:[surrogate(rt,b,enemy,donor,17)]});
  return {cases,players:bases.map(x=>({label:x.label,power:x.power,heroes:x.team.map(r=>({hero_id:r.hero_id,lv:r.lv,quality:r.quality}))})),
    donor:{hero_id:donor.hero_id,lv:donor.lv,quality:donor.quality}};
}
function sensitivity(rt,o) {
  const a=rt.sim.buildTeam([{id:10810,quality:17,level:151}],'top');
  const b=rt.sim.buildTeam([{id:10820,quality:17,level:151}],'top');
  const small={...o,n:Math.min(o.n,20)};
  const initial=pair(rt,a,b,small,'auto');
  const sid=rt.ctx.run('('+JSON.stringify(a)+').length && Config.hero[10810].skill_id_6');
  const changed=rt.ctx.run('(function(){var c=Config.skill['+sid+'];var v=c.getValByKey("var_1_base");c.setValByKey("var_1_base",v*5);return v})()');
  const scaled=pair(rt,a,b,small,'auto');
  rt.ctx.run('Config.skill['+sid+'].setValByKey("var_1_base",'+JSON.stringify(changed)+')');
  return {skill:sid,n:small.n,before:initial,ultiDamageTimes5:scaled,
    explanation:'Counterexample to BALANCE_LOG patch3: unchanged automatic engine is instrumented at actual effect execution. A win-rate tie alone does not establish missing ulti.'};
}
async function main(argv) {
  const o=options(argv);
  const head=execFileSync('git',['rev-parse',o.base+'^{commit}'],{cwd:ROOT,encoding:'utf8'}).trim();
  const beforeText=execFileSync('git',['show',head+':'+PATCH],{cwd:ROOT,encoding:'utf8'});
  const afterText=fs.readFileSync(path.join(ROOT,PATCH),'utf8');
  const outPath=path.resolve(ROOT,o.out);
  let report=fs.existsSync(outPath)?JSON.parse(fs.readFileSync(outPath,'utf8')):{};
  const metadata={head,scope:o.scope,runCommand:'node work/tools/sim/j232_balance.js '+argv.join(' '),
    seed:o.seed,n:o.n,diagnostic:o.diagnostic,ring:o.ring,ranks:o.ranks,modes:o.modes,
    schema:'ninja_test.realcopy',beforePatchSha256:hash(beforeText),afterPatchSha256:hash(afterText)};
  if(report.metadata&&o.phase!=='both')for(const k of ['head','seed','n','ranks','modes','beforePatchSha256'])
    if(JSON.stringify(report.metadata[k])!==JSON.stringify(metadata[k]))throw Error('Existing output incompatible at '+k+'; choose another --out');
  report.metadata=metadata;
  report.method={pairedSeeds:true,nMeans:'total battles per pairing, half independent seed pairs',
    automatic:'Unmodified sim.runBattle, natural 0 initial power from engine.buildBm; record actual driving-skill effect calls.',
    openingFull:'MEASUREMENT SUBSTITUTE: both teams set to max power once after beginWithModle; ordinary engine targeting, silence, range and power consumption remain. Not normal combat.',
    fixtures:'P1 actual team (replace weakest, preserve strongest) vs P1/P2/P3; separately real_teams q17 lv270 full upgrade from P1 roster and strong-meta roster; configurable strong hero duels use same upgraded weakest-slot investment. Skill levels remain real_teams defaults (opened skills lv1); all sides copy the same donor investment.',
    limits:['Wilson intervals are descriptive; mirrored battles share a seed and are not independent Bernoulli trials.',
      'Timeouts follow engine attacker-loss result; no invented draw rule.',
      'Hp ratios can exceed 100% after temporary max-HP effects and are diagnostics, not a cap.',
      'Effect counters separate virtual-ground and real targets; delayed/DOT HP loss is not credited as immediateHpLoss.',
      'Headless movement/control limitations remain; no browser/device validation and no full regress.',
      'Equal investment is a constructed measurement fixture, not an owned realcopy roster; no DB writes.']};
  for(const phase of (o.phase==='both'?['before','after']:[o.phase])) {
    const rt=runtime(JSON.parse(phase==='before'?beforeText:afterText));
    try {
      const f=await fixtures(rt,o), rows=[];
      report[phase]={players:f.players,donor:f.donor,rows};
      report[phase].ultiSensitivity=sensitivity(rt,o);
      if(o.scope==='main')f.cases=f.cases.filter(c=>c.kind==='meta-q17-full'&&c.id);
      if(!['main','scoped'].includes(o.scope))throw Error('--scope must be main|scoped');
      f.cases.sort((a,b)=>Number(b.kind==='meta-q17-full'&&!!b.id)-Number(a.kind==='meta-q17-full'&&!!a.id));
      for(const mode of o.modes)for(const c of f.cases) {
        const {a,b,...meta}=c;
        const n=c.kind==='meta-q17-full'&&c.id&&mode==='auto'?o.n:o.diagnostic;
        const start=Date.now();
        const r=pair(rt,a,b,{...o,n},mode);
        r.ms=Date.now()-start;
        rows.push({...meta,mode,...r});
        console.log(JSON.stringify({phase,key:c.key,mode,winPct:r.winPct,effectCalls:Object.values(r.ulti.realEffects).reduce((p,x)=>p+x,0),timeouts:r.timeouts}));
        fs.writeFileSync(outPath,JSON.stringify(report,null,2)+'\n');
      }
    } finally {await rt.real.close();}
  }
  if(report.before&&report.after)report.comparison=report.after.rows.map(a=>{
    const b=report.before.rows.find(x=>x.key===a.key&&x.mode===a.mode);
    return {key:a.key,mode:a.mode,before:b&&b.winPct,after:a.winPct,deltaPP:b?a.winPct-b.winPct:null};
  });
  fs.writeFileSync(outPath,JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({output:path.relative(ROOT,outPath),phases:Object.keys(report).filter(x=>['before','after'].includes(x))}));
}
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error('j232_balance: '+e.message);process.exitCode=1;});
module.exports={main,runtime,pair,fixtures,options};
