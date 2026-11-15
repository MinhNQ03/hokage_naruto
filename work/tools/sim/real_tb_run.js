'use strict';
// J234a: read-only realcopy, full expedition; no hires. See --help.
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const P = require('./real_players');
const S = P.S;
const SNAP = require(path.join(ROOT, 'server/hero_snapshot'));
const ENGINE = require(path.join(ROOT, 'server/battle/engine_node'));
const TUNE = require(path.join(ROOT, 'server/tunables'));
const TB = require(path.join(ROOT, 'server/tb_difficulty'));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const median = a => a.slice().sort((x,y)=>x-y)[Math.floor(a.length / 2)];
const group = p => p >= 75000 ? 'TOP' : p >= 12000 ? 'GIUA' : 'MOI';
const fields = ['maxhp','physicDmg','magicDmg','physicDef','magicDef'];
function curve(text) {
  const a = text.split(',').map(s => s.split(':').map(Number)).sort((x,y)=>x[0]-y[0]);
  if (!a.length || a.some(x => x.length !== 2 || !x.every(Number.isFinite) || x[1] <= 0)) throw Error('Invalid curve');
  return w => { if(w<=a[0][0]) return a[0][1]; for(let i=1;i<a.length;i++) if(w<=a[i][0]) return a[i-1][1]+(a[i][1]-a[i-1][1])*(w-a[i-1][0])/(a[i][0]-a[i-1][0]); return a[a.length-1][1]; };
}
function lineup(handlers,d,w) {
  const keep = S.misc.ninja;
  try {
    S.misc.ninja = {difficult:d,cleared:{},waves:[{wave:w,is_win:0,has_pick:0,npc_info:''}],hero_info:{},hire_info:{}};
    const f=handlers.NinjaFightInfo([]).fightWaves[0];
    const units = String(f.npc).split(',').map(Number).map(id=>S.npcHeroQ(id,Number(f.npc_lv),Number(f.npc_quality)));
    units.npcMul = Number(f.npc_mul) || 1;
    return units;
  } finally { S.misc.ninja=keep; }
}
// buildBm uses the same Hero/snapshot path as real_tb. Mutate constructed units,
// not records: Hero.initUpdate recalculates stats and would discard record multipliers.
function prepare(ctx,atk,def,mul,home,enemy) {
  const bm=ENGINE.buildBm(atk,def);
  ctx.set('__bm',bm);
  ctx.run(`(function(){var b=__bm;
    b.defenceGroupBackup=b.defenceGroup.slice();
    var gs=[b.attackGroup,b.defenceGroup], states=${JSON.stringify([home,enemy])};
    for(var g=0;g<2;g++)for(var i=0;i<gs[g].length;i++){
      var u=gs[g][i],h=u.hero,id=String(h.config.id),v=states[g][id];
      if(g===1){${fields.map(f=>`h.${f} *= ${mul};`).join('')}${fields.slice(1).map(f=>`u.${f} = h.${f};`).join('')}u.setMaxHp(h.maxhp);}
      u.setHp(v?v.hp:h.maxhp);u.setPower(v?v.power:0);
    }
  })()`);
  return bm;
}
function endState(ctx) {
  return JSON.parse(ctx.run(`JSON.stringify((function(){function take(a){var o={};for(var i=0;i<a.length;i++){var u=a[i];o[u.hero.config.id]={hp:u.getHp(),power:u.getPower(),maxhp:u.hero.maxhp};}return o;}return [take(__bm.attackGroupBackup),take(__bm.defenceGroupBackup)];})())`));
}
function targetLineup(original,target) {
  const ids=original.map(r=>r.hero_id);
  const topQ=Math.min(...ids.map(id=>Math.max(...S.heroQualities[id])));
  const lowQ=Number(original[0].quality),floorLv=Number(original[0].lv)||1;
  const power=def=>def.reduce((p,h)=>p+S.heroPower(h),0);
  let best=null;
  for(let q=lowQ;q<=topQ;q++) {
    let a=Math.min(270,floorLv),b=270;
    while(a<=b){const lv=(a+b)>>1,def=ids.map(id=>S.npcHeroQ(id,lv,q)),p=power(def);
      if(p>=target){if(!best||p<best.p)best={def,p};b=lv-1;}else a=lv+1;}
  }
  if(!best){const def=ids.map(id=>S.npcHeroQ(id,270,topQ));best={def,p:power(def)};}
  const ceiling=power(ids.map(id=>S.npcHeroQ(id,270,topQ)));
  return {def:best.def,mul:TB.mulFor(target,ceiling,Object.fromEntries(Object.keys(TB.DEFAULTS).map(k=>[k,TUNE.get('ninja_hard.'+k)])))};
}
function fullrun(ctx,me,enemies,muls,seed,fixed) {
  const home={}, initial=me.byPower.slice(0,5).map(r=>r.hero_id).sort().join(',');
  // Obtain actual engine maxhp once; state.heroPower is only a ranking measure.
  const probe=ENGINE.buildBm(me.byPower,[]);ctx.set('__bm',probe);
  const maxima=JSON.parse(ctx.run('JSON.stringify(__bm.attackGroup.map(function(u){return [u.hero.config.id,u.hero.maxhp];}))'));
  for(const [id,hp] of maxima)home[id]={hp,maxhp:hp,power:0};
  let passed=0, firstSwap=0, capped=false; const attempts=[];
  for(let w=1;w<=15;w++) {
    let enemy={},won=false;
    for(let n=1;n<=40;n++) {
      const atk=(fixed?me.byPower.slice(0,5):me.byPower).filter(r=>home[r.hero_id].hp>0).sort((a,b)=>SNAP.heroPower(b)*home[b.hero_id].hp/home[b.hero_id].maxhp-SNAP.heroPower(a)*home[a.hero_id].hp/home[a.hero_id].maxhp).slice(0,5);
      if(!atk.length)break;
      if(!firstSwap&&atk.map(r=>r.hero_id).sort().join(',')!==initial)firstSwap=w;
      const def=enemies[w-1].filter(r=>!enemy[r.hero_id]||enemy[r.hero_id].hp>0);
      if(!def.length){won=true;break;}
      const bm=prepare(ctx,atk,def,muls[w-1],home,enemy);
      const r=ENGINE.simulate({bm,seed:seed+(w-1)*104729+(n-1)*15485863});
      const states=endState(ctx);Object.assign(home,states[0]);Object.assign(enemy,states[1]);attempts[w-1]=n;
      if(r.result){won=true;break;} if(n===40)capped=true;
    }
    if(!won)break;passed=w;
  }
  return {passed,firstSwap,firstRetry:attempts.findIndex(n=>n>1)+1,attempts,capped};
}
async function main(){
  if(process.argv.includes('--help')){console.log('--top N (per group, 0=all) --only ranks --seeds N (>=3) --pmode display|real --mul "1:1,15:1" --mulfn "1 + (w-1)/14" (w,d,P,base,target) --ratio "start,end" (P-relative target; both d4/d5) --grid --self-check --fixed (diagnostic: initial five only)');return;}
  await TUNE.reload({query:async()=>({rows:[]})});
  const handlers=require(path.join(ROOT,'server/rpc_handlers')).loadHandlers(),ctx=ENGINE.load();
  const seeds=Math.max(3,Number(arg('seeds',3))),top=Number(arg('top',0)),only=String(arg('only','')).split(',').map(Number);
  const pmode=arg('pmode','display');if(!['display','real'].includes(pmode))throw Error('Invalid pmode');
  const mul=curve(arg('mul','1:1,15:1')),fn=arg('mulfn','');
  const mulfn=fn?new Function('w','d','P','base','target','return ('+fn+');'):null;
  const grid=process.argv.includes('--grid');
  const ratios=String(arg('ratio','')).split(',').filter(Boolean).map(Number);
  if(ratios.length && (ratios.length!==2 || ratios.some(x=>!Number.isFinite(x)||x<=0)))throw Error('--ratio requires two positive finite endpoints');
  const configs=grid?[...['display','real'].flatMap(mode=>(mode==='display'?[[0.025,0.05],[0.05,0.1],[0.075,0.15],[0.1,0.2],[0.15,0.3],[0.2,0.4],[0.3,0.6]]:[[0.5,1],[0.75,1.5],[1,2],[1.5,3],[2,4],[3,6],[4,8]]).map(r=>({key:r.join('-'),mode,r})))]:[{key:ratios.length?'ratio':'base',mode:pmode,r:ratios.length?ratios:null}];
  const counts={};let checked=false;
  console.log('| cfg | pmode | player | group | displayP | realP | d | passed | swap | attempts(1..stop) | range | cap | retry |');
  for(const c of await P.list()){
    if(only.some(Boolean)&&!only.includes(c.rank))continue;
    const me=await P.load(c.rank),g=group(me.power);counts[g]=(counts[g]||0)+1;if(top&&counts[g]>top)continue;
    const eff=Object.values(me.state.heroes).map(h=>S.heroPower(h)).sort((a,b)=>b-a).slice(0,5).reduce((a,b)=>a+b,0);
    for(const d of [4,5]){
      const enemies=Array.from({length:15},(_,i)=>lineup(handlers,d,i+1));
      if(!checked&&process.argv.includes('--self-check')){
        const atk=me.byPower.slice(0,5),a=ENGINE.simulate({atk,def:enemies[0],seed:1000});
        const b=ENGINE.simulate({bm:prepare(ctx,atk,enemies[0],1,{},{}),seed:1000});
        if(a.result!==b.result||a.replayJson!==b.replayJson)throw Error('self-check differs from real_tb wave 1');
        console.log('SELF_CHECK PASS real_tb wave1 replay identical seed=1000');checked=true;
      }
      const base=enemies.map(e=>e.reduce((a,h)=>a+S.heroPower(h),0));
      const depthCfg=Object.fromEntries(Object.keys(TB.DEFAULTS).map(k=>[k,TUNE.get('ninja_hard.'+k)]));
      const displayPowers=SNAP.snapshotTeam(Object.values(me.state.heroes),S.misc.secrets||[],S.getState()).map(h=>SNAP.heroPower(h));
      const realPowers=Object.values(me.state.heroes).map(h=>S.heroPower(h));
      const legacyP=TB.depthPower(displayPowers,5);
      for(const cfg of configs){
        const power=TB.depthPower(cfg.mode==='real'?realPowers:displayPowers,depthCfg.depth_n);
        const selected=enemies.slice();
        const ms=base.map((b,i)=>{const w=i+1,t=i/14;
          const legacy=d===4?legacyP*(TUNE.get('ninja_hard.d4_ratio_start')+(TUNE.get('ninja_hard.d4_ratio_end')-TUNE.get('ninja_hard.d4_ratio_start'))*t):TUNE.get('ninja_hard.d5_power_start')*Math.pow(TUNE.get('ninja_hard.d5_power_end')/TUNE.get('ninja_hard.d5_power_start'),t);
          const tuning=cfg.r?Object.assign({},depthCfg,{['d'+d+'_depth_ratio_start']:cfg.r[0],['d'+d+'_depth_ratio_end']:cfg.r[1]}):depthCfg;
          const target=TB.targetFor(d,w,power,legacy,Number((S.misc.ninjaHard||{})['k'+d])||1,tuning);
          let factor=(enemies[i].npcMul||1)*mul(w);
          if(process.argv.includes('--self-check')&&!cfg.r){
            const ids=enemies[i].map(h=>h.hero_id),q=Math.min(...ids.map(id=>Math.max(...S.heroQualities[id])));
            const ceiling=ids.reduce((p,id)=>p+S.heroPower(S.npcHeroQ(id,270,q)),0);
            if(TB.mulFor(target,ceiling,depthCfg)!==(enemies[i].npcMul||1))throw Error('self-check depth multiplier differs from live handler d'+d+' wave'+w);
          }
          if(cfg.r){const picked=targetLineup(enemies[i],target);selected[i]=picked.def;factor=picked.mul*mul(w);}
          const m=mulfn?mulfn(w,d,power,b,target):factor;if(!Number.isFinite(m)||m<=0)throw Error('Invalid multiplier');return m;});
        const runs=Array.from({length:seeds},(_,s)=>fullrun(ctx,me,selected,ms,1000+s*7919,process.argv.includes('--fixed')));
        const passed=median(runs.map(r=>r.passed));
        const representative=runs.find(r=>r.passed===passed);
        console.log('| '+[cfg.key,cfg.mode,me.label,g,me.power,eff,d,passed,median(runs.map(r=>r.firstSwap||16)),representative.attempts.join(','),Math.min(...runs.map(r=>r.passed))+'-'+Math.max(...runs.map(r=>r.passed)),runs.some(r=>r.capped),median(runs.map(r=>r.firstRetry||16))].join(' | ')+' |');
      }
    }
  }
  await P.close();console.log('DONE fullrun seeds='+seeds+' (swap=16 means no change; attempts representative median-pass seed)');
}
main().then(()=>process.exit(0)).catch(e=>{console.error(e.stack);process.exit(1);});
