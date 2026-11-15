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
    // Same legacy floors as zz_modes npcLineup/ninjaNpcRow; never use its already depth-tuned level as a floor.
    const row=require(path.join(ROOT,'decoded/res_vn/res/ConfigData.json')).ninja_npc.find(r=>Number(r.wave)===w&&Number(r.difficult)===3);
    units.floorLv=Math.max(1,(Number(S.attr.team_lv)||1)+(row?Number(row.lv_change)||0:0)+TUNE.get('ninja_hard.d'+d+'_lv'));
    const lowQ=Math.max(1,...units.map(h=>Math.min(...S.heroQualities[h.hero_id]))),topQ=Math.min(...units.map(h=>Math.max(...S.heroQualities[h.hero_id])));
    units.floorQ=Math.max(lowQ,Math.min(topQ,Math.max(1,...Object.values(S.heroes).map(h=>Number(h.quality)||1))+(row?Number(row.quality_change)||0:0)+TUNE.get('ninja_hard.d'+d+'_q')));
    if(d===4){ // J235: d4 kẹp ≤ sàn d5 cùng đợt (như zz_modes npcLineup)
      const myQ=Math.max(1,...Object.values(S.heroes).map(h=>Number(h.quality)||1));
      const floorLv5=Math.max(1,(Number(S.attr.team_lv)||1)+(row?Number(row.lv_change)||0:0)+TUNE.get('ninja_hard.d5_lv'));
      const floorQ5=Math.max(lowQ,Math.min(topQ,Math.max(1,myQ+(row?Number(row.quality_change)||0:0)+TUNE.get('ninja_hard.d5_q'))));
      units.floorLv=Math.min(units.floorLv,floorLv5); units.floorQ=Math.min(units.floorQ,floorQ5);
    }
    if(d===4||d===5){
      const myQ=Math.max(1,...Object.values(S.heroes).map(h=>Number(h.quality)||1));
      units.qCap=Math.max(lowQ,Math.min(topQ,myQ+TUNE.get('ninja_hard.q_over_max')));
      units.lvCap=Math.max(1,Math.min(270,(Number(S.attr.team_lv)||1)+TUNE.get('ninja_hard.lv_over_max')));
      units.floorQ=Math.min(units.floorQ,units.qCap); units.floorLv=Math.min(units.floorLv,units.lvCap);
    }
    return units;
  } finally { S.misc.ninja=keep; }
}
// buildBm uses the same Hero/snapshot path as real_tb. Mutate constructed units,
// not records: Hero.initUpdate recalculates stats and would discard record multipliers.
function prepare(ctx,atk,def,mul,home,enemy,grow=1) {
  const bm=ENGINE.buildBm(atk,def);
  ctx.set('__bm',bm);
  ctx.run(`(function(){var b=__bm;
    b.defenceGroupBackup=b.defenceGroup.slice();
    var gs=[b.attackGroup,b.defenceGroup], states=${JSON.stringify([home,enemy])};
    for(var g=0;g<2;g++)for(var i=0;i<gs[g].length;i++){
      var u=gs[g][i],h=u.hero,id=String(h.config.id),v=states[g][id];
      var scale=g===1?${mul}:${grow};
       if(scale!==1){${fields.map(f=>`h.${f} *= scale;`).join('')}${fields.slice(1).map(f=>`u.${f} = h.${f};`).join('')}u.setMaxHp(h.maxhp);}
      u.setHp(v?v.hp:h.maxhp);u.setPower(v?v.power:0);
    }
  })()`);
  return bm;
}
function endState(ctx) {
  return JSON.parse(ctx.run(`JSON.stringify((function(){function take(a){var o={};for(var i=0;i<a.length;i++){var u=a[i];o[u.hero.config.id]={hp:u.getHp(),power:u.getPower(),maxhp:u.hero.maxhp};}return o;}return [take(__bm.attackGroupBackup),take(__bm.defenceGroupBackup)];})())`));
}
function targetLineup(original,target,tuning,newTarget=target) {
  const ids=original.map(r=>r.hero_id);
  const topQ=original.qCap;
  const lowQ=original.floorQ,floorLv=original.floorLv,lvCap=original.lvCap;
  const power=def=>def.reduce((p,h)=>p+S.heroPower(h),0);
  let best=null;
  for(let q=lowQ;q<=topQ;q++) {
    let a=floorLv,b=lvCap;
    while(a<=b){const lv=(a+b)>>1,def=ids.map(id=>S.npcHeroQ(id,lv,q)),p=power(def);
      if(p>=target){if(!best||p<best.p)best={def,p};b=lv-1;}else a=lv+1;}
  }
  if(!best){const def=ids.map(id=>S.npcHeroQ(id,lvCap,topQ));best={def,p:power(def)};}
  const ceiling=power(ids.map(id=>S.npcHeroQ(id,lvCap,topQ)));
  return {def:best.def,mul:TB.mulFor(newTarget,ceiling,tuning)};
}
function fullrun(ctx,me,enemies,muls,seed,fixed,grow=1) {
  const home={}, initial=me.byPower.slice(0,5).map(r=>r.hero_id).sort().join(',');
  // Obtain actual engine maxhp once; state.heroPower is only a ranking measure.
  const probe=ENGINE.buildBm(me.byPower,[]);ctx.set('__bm',probe);
  const maxima=JSON.parse(ctx.run('JSON.stringify(__bm.attackGroup.map(function(u){return [u.hero.config.id,u.hero.maxhp];}))'));
  for(const [id,hp] of maxima)home[id]={hp:hp*grow,maxhp:hp*grow,power:0};
  let passed=0, firstSwap=0, capped=false; const attempts=[];
  const daily={fights:0,losses:0,maxWin:0};
  for(let w=1;w<=15;w++) {
    let enemy={},won=false;
    for(let n=1;n<=40;n++) {
      const atk=(fixed?me.byPower.slice(0,5):me.byPower).filter(r=>home[r.hero_id].hp>0).sort((a,b)=>SNAP.heroPower(b)*home[b.hero_id].hp/home[b.hero_id].maxhp-SNAP.heroPower(a)*home[a.hero_id].hp/home[a.hero_id].maxhp).slice(0,5);
      if(!atk.length)break;
      if(!firstSwap&&atk.map(r=>r.hero_id).sort().join(',')!==initial)firstSwap=w;
      const def=enemies[w-1].filter(r=>!enemy[r.hero_id]||enemy[r.hero_id].hp>0);
      if(!def.length){won=true;break;}
      const bm=prepare(ctx,atk,def,muls[w-1],home,enemy,grow);
      const r=ENGINE.simulate({bm,seed:seed+(w-1)*104729+(n-1)*15485863});
      daily.fights++;if(!r.result)daily.losses++;else daily.maxWin=Math.max(daily.maxWin,w);
      const states=endState(ctx);Object.assign(home,states[0]);Object.assign(enemy,states[1]);attempts[w-1]=n;
      if(r.result){won=true;break;} if(n===40)capped=true;
    }
    if(!won)break;passed=w;
  }
  return {passed,firstSwap,firstRetry:attempts.findIndex(n=>n>1)+1,attempts,capped,...daily};
}
async function main(){
  if(process.argv.includes('--help')){console.log('--top N (per group, 0=all) --only ranks --seeds N (>=3) --pmode display|real --mul "1:1,15:1" --mulfn "1 + (w-1)/14" (w,d,P,base,target) --ratio "start,end" (P-relative target; both d4/d5) --difficult 4|5 --d4ratio s,e --d5ratio s,e --depthn N --depthpmode display|real|0|1 --mulmax N --kmax N --kup F --kdown F --days N (each phase; default 1) --grow F[,F] (each factor independently starts from baseline final k, N days at scaled player stats/power) --grid --calibrate-grid (54 paired presets: depths 8/12/15, modes display/real, rates .05/.08/.12) --gridlimit N (run only first N presets) --self-check --fixed (diagnostic: initial five only)');return;}
  await TUNE.reload({query:async()=>({rows:[]})});
  const handlers=require(path.join(ROOT,'server/rpc_handlers')).loadHandlers(),ctx=ENGINE.load();
  const seeds=Math.max(3,Number(arg('seeds',3))),top=Number(arg('top',0)),only=String(arg('only','')).split(',').map(Number);
  const pmode=arg('pmode','display');if(!['display','real'].includes(pmode))throw Error('Invalid pmode');
  const mul=curve(arg('mul','1:1,15:1')),fn=arg('mulfn','');
  const mulfn=fn?new Function('w','d','P','base','target','return ('+fn+');'):null;
  const grid=process.argv.includes('--grid');
  const ratios=String(arg('ratio','')).split(',').filter(Boolean).map(Number);
  if(ratios.length && (ratios.length!==2 || ratios.some(x=>!Number.isFinite(x)||x<=0)))throw Error('--ratio requires two positive finite endpoints');
  let configs=grid?[...['display','real'].flatMap(mode=>(mode==='display'?[[0.025,0.05],[0.05,0.1],[0.075,0.15],[0.1,0.2],[0.15,0.3],[0.2,0.4],[0.3,0.6]]:[[0.5,1],[0.75,1.5],[1,2],[1.5,3],[2,4],[3,6],[4,8]]).map(r=>({key:r.join('-'),mode,r})))]:[{key:ratios.length?'ratio':'base',mode:pmode,r:ratios.length?ratios:null}];
  const positive=(name,fallback,integer=false)=>{const n=Number(arg(name,fallback));if(!Number.isFinite(n)||n<=0||(integer&&!Number.isInteger(n)))throw Error('--'+name+' requires a positive '+(integer?'integer':'number'));return n;};
  const days=positive('days',1,true),growths=String(arg('grow',1)).split(',').map(Number);
  if(growths.some(n=>!Number.isFinite(n)||n<=0))throw Error('--grow requires positive factors, optionally comma-separated');
  const depthCfg=Object.fromEntries(Object.keys(TB.DEFAULTS).map(k=>[k,TUNE.get('ninja_hard.'+k)]));
  depthCfg.depth_n=positive('depthn',depthCfg.depth_n,true);
  depthCfg.mul_max=positive('mulmax',depthCfg.mul_max);
  depthCfg.k_max=positive('kmax',depthCfg.k_max);
  depthCfg.k_up=positive('kup',depthCfg.k_up);depthCfg.k_down=positive('kdown',depthCfg.k_down);
  if(depthCfg.k_down>=1)throw Error('--kdown must be less than 1');
  const capOverrides=['mulmax','kmax'].filter(name=>process.argv.includes('--'+name));
  if(capOverrides.length)await TUNE.reload({query:async()=>({rows:capOverrides.map(name=>({key:'ninja_hard.'+(name==='mulmax'?'mul_max':'k_max'),value:depthCfg[name==='mulmax'?'mul_max':'k_max']}))})});
  const depthMode=arg('depthpmode',null);
  if(depthMode!==null&&!['display','real','0','1'].includes(depthMode))throw Error('--depthpmode requires display|real|0|1');
  const perRatio={};for(const d of [4,5]){const text=arg('d'+d+'ratio',null);if(text!==null){const r=String(text).split(',').map(Number);if(r.length!==2||r.some(x=>!Number.isFinite(x)||x<=0))throw Error('--d'+d+'ratio requires two positive finite endpoints');perRatio[d]=r;}}
  if(process.argv.includes('--calibrate-grid')){
    const presets={display:[[[.025,.05],[.15,.3]],[[.075,.15],[.2,.4]],[[.15,.3],[.3,.6]]],real:[[[.5,1],[1.5,3]],[[1,2],[2,4]],[[2,4],[3,6]]]};
    configs=Object.entries(presets).flatMap(([mode,pairs])=>[8,12,15].flatMap(n=>[.05,.08,.12].flatMap(rate=>pairs.map(([r4,r5],i)=>({key:`cal-${mode}-n${n}-rate${rate}-pair${i+1}`,mode,r4,r5,n,rate})))));
    const gridLimit=Number(arg('gridlimit',configs.length));if(!Number.isInteger(gridLimit)||gridLimit<1)throw Error('--gridlimit requires a positive integer');configs=configs.slice(0,gridLimit);
    console.log('CALIBRATE_GRID '+configs.length+' configs; paired ratio presets; explicit depth/rate/ratio/mode flags override grid values');
  }
  const counts={};let checked=false;
  console.log('| cfg | pmode | player | group | displayP | realP | d | passed | swap | attempts(1..stop) | range | cap | retry | phase | day | kMedianNext | kPerSeedNext |');
  for(const c of await P.list()){
    if(only.some(Boolean)&&!only.includes(c.rank))continue;
    const me=await P.load(c.rank),g=group(me.power);counts[g]=(counts[g]||0)+1;if(top&&counts[g]>top)continue;
    const eff=Object.values(me.state.heroes).map(h=>S.heroPower(h)).sort((a,b)=>b-a).slice(0,5).reduce((a,b)=>a+b,0);
    const difficult=Number(arg('difficult',0));if(![0,4,5].includes(difficult))throw Error('--difficult requires 4|5');
    for(const d of (difficult?[difficult]:[4,5])){
      const combatCache=new Map();
      const enemies=Array.from({length:15},(_,i)=>lineup(handlers,d,i+1));
      if(!checked&&process.argv.includes('--self-check')){
        const atk=me.byPower.slice(0,5),a=ENGINE.simulate({atk,def:enemies[0],seed:1000});
        const b=ENGINE.simulate({bm:prepare(ctx,atk,enemies[0],1,{},{}),seed:1000});
        if(a.result!==b.result||a.replayJson!==b.replayJson)throw Error('self-check differs from real_tb wave 1');
        console.log('SELF_CHECK PASS real_tb wave1 replay identical seed=1000');checked=true;
      }
      const base=enemies.map(e=>e.reduce((a,h)=>a+S.heroPower(h),0));
      const displayPowers=SNAP.snapshotTeam(Object.values(me.state.heroes),S.misc.secrets||[],S.getState()).map(h=>SNAP.heroPower(h));
      const realPowers=Object.values(me.state.heroes).map(h=>S.heroPower(h));
      for(const cfg of configs){
        const mode=depthMode===null?cfg.mode:(depthMode==='real'||depthMode==='1'?'real':'display');
        const ratio=perRatio[d]||cfg['r'+d]||cfg.r;
        const tuning=Object.assign({},depthCfg);
        if(cfg.n&&!process.argv.includes('--depthn'))tuning.depth_n=cfg.n;
        if(cfg.rate&&!process.argv.includes('--kup'))tuning.k_up=cfg.rate;
        if(cfg.rate&&!process.argv.includes('--kdown'))tuning.k_down=cfg.rate;
        if(ratio)Object.assign(tuning,{['d'+d+'_depth_ratio_start']:ratio[0],['d'+d+'_depth_ratio_end']:ratio[1]});
        let ks=Array(seeds).fill(1),baselineKs;
        const runCache=new Map();
        const phases=[{name:'baseline',grow:1}];if(process.argv.includes('--grow'))for(const grow of growths)phases.push({name:'growth',grow});
        for(const phase of phases)for(let day=1;day<=days;day++){
          if(phase.name==='growth'&&day===1)ks=baselineKs.slice();
          const grownRealPowers=Object.values(me.state.heroes).map(h=>{
            const grown=Object.assign({},h);
            for(const key of ['hp','atk','mp','def','mp_def'])grown[key]=(Number(h[key])||0)*phase.grow;
            return S.heroPower(grown);
          });
          const grownRealP=TB.depthPower(grownRealPowers,5);
          const power=TB.depthPower(mode==='real'?grownRealPowers:displayPowers.map(p=>p*phase.grow),tuning.depth_n);
          const legacyP=TB.depthPower(displayPowers.map(p=>p*phase.grow),5);
          const runs=ks.map((k,s)=>{
            const cacheKey=[s,phase.grow,k].join(':');
            let r=runCache.get(cacheKey);
            if(!r){
            const selected=enemies.slice(),capShort=[];
            const ms=base.map((b,i)=>{const w=i+1,t=i/14;
              const legacy5=TUNE.get('ninja_hard.d5_power_start')*Math.pow(TUNE.get('ninja_hard.d5_power_end')/TUNE.get('ninja_hard.d5_power_start'),t);const legacy=d===4?Math.min(legacyP*(TUNE.get('ninja_hard.d4_ratio_start')+(TUNE.get('ninja_hard.d4_ratio_end')-TUNE.get('ninja_hard.d4_ratio_start'))*t),legacy5):legacy5; // J235: d4 ≤ d5 cùng đợt
              const newTarget=TB.newTarget(d,w,power,k,tuning),target=Math.max(legacy,newTarget);
              const picked=targetLineup(enemies[i],target,tuning,newTarget);selected[i]=picked.def;
              const pickedPower=picked.def.reduce((p,h)=>p+S.heroPower(h),0);
              if(picked.mul>=tuning.mul_max&&pickedPower*picked.mul<target)capShort.push(w);
              const factor=picked.mul*mul(w);
              if(process.argv.includes('--self-check')&&!ratio&&phase.name==='baseline'&&day===1&&s===0&&depthMode===null&&!process.argv.includes('--depthn')){
                const ids=enemies[i].map(h=>h.hero_id),q=enemies[i].qCap,lv=enemies[i].lvCap;
                const ceiling=ids.reduce((p,id)=>p+S.heroPower(S.npcHeroQ(id,lv,q)),0);
                if(TB.mulFor(newTarget,ceiling,tuning)!==(enemies[i].npcMul||1)||picked.def.some((h,j)=>h.lv!==enemies[i][j].lv||h.quality!==enemies[i][j].quality))throw Error('self-check lineup/multiplier differs from live handler d'+d+' wave'+w);
                 if(w===15)console.log('SELF_CHECK PASS live handler lineup/multiplier d'+d+' all15 waves');
              }
              const m=mulfn?mulfn(w,d,power,b,target):factor;if(!Number.isFinite(m)||m<=0)throw Error('Invalid multiplier');return m;});
            const combatKey=JSON.stringify([s,phase.grow,selected.map(team=>team.map(h=>[h.hero_id,h.lv,h.quality])),ms]);
            r=combatCache.get(combatKey);
            if(!r){r=fullrun(ctx,me,selected,ms,1000+s*7919,process.argv.includes('--fixed'),phase.grow);combatCache.set(combatKey,r);}
            r={...r,myQ:Math.max(1,...Object.values(me.state.heroes).map(h=>Number(h.quality)||1)),teamLv:Number(S.attr.team_lv)||1,
              npcQMax:Math.max(...selected.flat().map(h=>h.quality)),npcLvMax:Math.max(...selected.flat().map(h=>h.lv)),npcMulMax:Math.max(...ms),capShort};
            runCache.set(cacheKey,r);
            }
            ks[s]=TB.nextK(d,k,r,tuning);
            console.log('SEED '+JSON.stringify({cfg:cfg.key,mode,player:me.label,d,phase:phase.name,day,seed:1000+s*7919,grow:phase.grow,depth:power,depthn:tuning.depth_n,ratio:ratio||[tuning['d'+d+'_depth_ratio_start'],tuning['d'+d+'_depth_ratio_end']],kup:tuning.k_up,kdown:tuning.k_down,displayP:me.power*phase.grow,realP:grownRealP,k,nextK:ks[s],...r}));
            return r;
          });
          const passed=median(runs.map(r=>r.passed)),representative=runs.find(r=>r.passed===passed);
          console.log('| '+[cfg.key,mode,me.label,g,me.power*phase.grow,grownRealP,d,passed,median(runs.map(r=>r.firstSwap||16)),representative.attempts.join(','),Math.min(...runs.map(r=>r.passed))+'-'+Math.max(...runs.map(r=>r.passed)),runs.some(r=>r.capped),median(runs.map(r=>r.firstRetry||16)),phase.name,day,median(ks),ks.join(',')].join(' | ')+' |');
          if(day===days&&phase.name==='baseline')baselineKs=ks.slice();
          if(day===1||day===days)console.log('FINAL '+JSON.stringify({cfg:cfg.key,mode,player:me.label,group:g,d,phase:phase.name,day,days,grow:phase.grow,passed,swap:median(runs.map(r=>r.firstSwap||16)),passRange:[Math.min(...runs.map(r=>r.passed)),Math.max(...runs.map(r=>r.passed))],kPerSeed:ks.slice(),kMedian:median(ks),mulMax:tuning.mul_max,kMax:tuning.k_max,myQ:runs[0].myQ,teamLv:runs[0].teamLv,npcQMax:Math.max(...runs.map(r=>r.npcQMax)),npcLvMax:Math.max(...runs.map(r=>r.npcLvMax)),npcMulMax:Math.max(...runs.map(r=>r.npcMulMax)),capShort:[...new Set(runs.flatMap(r=>r.capShort))]}));
        }
      }
    }
  }
  await P.close();console.log('DONE fullrun seeds='+seeds+' (swap=16 means no change; attempts representative median-pass seed)');
}
main().then(()=>process.exit(0)).catch(e=>{console.error(e.stack);process.exit(1);});
