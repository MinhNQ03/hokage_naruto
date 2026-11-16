#!/usr/bin/env node
'use strict';
// Read-only measurement of actual ninja_test.realcopy; never creates or writes data.
const path=require('path');
const ROOT=path.resolve(__dirname,'../../server');
const PORTS=require('../ports');
const {Client}=require(ROOT+'/node_modules/pg');
const {cfg}=require(ROOT+'/db/config');
const S=require(ROOT+'/state');
const T=require(ROOT+'/tunables');
const SNAP=require(ROOT+'/hero_snapshot');
async function main(){
  const db=PORTS.testDatabase();
  const c=new Client({host:cfg.PGHOST||'127.0.0.1',port:Number(cfg.PGPORT)||5432,database:db,user:cfg.PGUSER||'ninja',password:cfg.PGPASSWORD});
  await c.connect();
  const old=T.get;
  try{
    await c.query('BEGIN READ ONLY');
    const available=await c.query("SELECT to_regclass('realcopy.characters') AS c,to_regclass('realcopy.character_heroes') AS h,to_regclass('realcopy.character_items') AS i");
    if(!available.rows[0].c||!available.rows[0].h||!available.rows[0].i){console.log('UNAVAILABLE: '+db+'.realcopy lacks characters/character_heroes/character_items; no simulated players or values fabricated.');return;}
    const chars=(await c.query('SELECT id,name,level,vip_lv,data FROM realcopy.characters')).rows;
    const heroes=(await c.query('SELECT character_id,hero_id,data FROM realcopy.character_heroes')).rows;
    const items=(await c.query('SELECT character_id,item_id,amount FROM realcopy.character_items')).rows;
    const owners=new Map(chars.map(r=>[String(r.id),{row:r,heroes:{},items:{},attr:{vip_lv:r.vip_lv},misc:(r.data||{}).misc||{}}]));
    for(const h of heroes){const o=owners.get(String(h.character_id));if(o)o.heroes[h.hero_id]=S.refreshStats({...h.data});}
    for(const i of items){const o=owners.get(String(i.character_id));if(o)o.items[i.item_id]=Number(i.amount);}
    const power=o=>SNAP.totalPower(SNAP.snapshotTeam(Object.values(o.heroes),(o.misc||{}).secrets||[],o));
    T.get=k=>k==='skin.enabled'?0:old(k);
    const top=[...owners.values()].map(o=>({o,base:power(o)})).filter(x=>x.base>0).sort((a,b)=>b.base-a.base).slice(0,20);
    if(!top.length){console.log('UNAVAILABLE: realcopy has no heroes with positive measured power; no values fabricated.');return;}
    const store=require(ROOT+'/skin_store');
    // Scenario C is an explicit hypothetical bonus, never an invented owned catalog entry.
    const origBonus=S.skinBonus;
    console.log('source='+db+'.realcopy; top='+top.length+'; ranking=all owned heroes power; readonly transaction; C=one hypothetical legendary attack skin on strongest owned hero');
    console.log('id\tname\tbase_power\t(a) default10 %\t(b) + Silver %\t(c) + legendary attack %');
    for(const {o,base}of top){
      const clone=()=>JSON.parse(JSON.stringify(o));const a=clone();a.misc.skins={};for(const id of Object.keys(a.heroes))a.misc.skins[id]={lv:10,owned:[],wear:0};
      const legendaryId=Object.values(a.heroes).slice().sort((x,y)=>SNAP.power(y)-SNAP.power(x))[0].hero_id;
      let scenario=0;
      T.get=k=>k==='skin.enabled'?1:old(k);
      // Explicit scenario rank: A none, B/C Silver; avoids higher collection rank on large rosters.
      const oldGet=T.get;
      T.get=k=>/^skin.ranks.\d.score$/.test(k)?(scenario===0?1e12:(k==='skin.ranks.2.score'?0:1e12)):oldGet(k);
      const values=[];
      for(scenario=0;scenario<3;scenario++){
        // withFriendship uses lexical skinBonus, so apply hypothetical C on a view after real default/rank output.
        let recs=Object.values(a.heroes).map(h=>{const v=S.withFriendship(h,a);if(scenario===2&&h.hero_id===legendaryId){const q=S.CONFIG.hero_quality.find(r=>r.hero_id===h.hero_id&&r.quality===h.quality)||{},k=q.mp>q.atk?'mp':'atk';return {...v,[k]:v[k]+h[k]*Math.min(old('skin.rarity_pct.3'),old('skin.cap_pct')-origBonus(h.hero_id,a)[k])/100};}return v;});
        const p=SNAP.totalPower(SNAP.snapshotTeam(recs,a.misc.secrets||[]));values.push(((p/base-1)*100).toFixed(3));
      }
      S.skinBonus=origBonus;T.get=old;
      console.log([o.row.id,JSON.stringify(o.row.name),base,...values].join('\t'));
    }
    S.skinBonus=origBonus;
  }finally{T.get=old;await c.query('ROLLBACK');await c.end();}
}
if(require.main===module)main().catch(e=>{console.error('skin_sim:',e.message);process.exitCode=1;});
