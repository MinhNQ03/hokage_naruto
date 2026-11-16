#!/usr/bin/env node
'use strict';
// T268 design §§2,4,5. Run PGDATABASE=ninja_test MOCK_PORT=53768 node work/tools/tests/t268_skin.js
// Mock riêng của test nằm ở PORTS.mockPort(268), không phải MOCK_PORT (cổng của mock regress).
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const Module = require('module');
const http = require('http');
const {execFileSync, spawn} = require('child_process');
const ROOT = path.resolve(__dirname, '../../server');
const PORTS = require('../ports');
// Luật port_audit: cổng phải suy ra từ MOCK_PORT của job, không bao giờ chạy trên cổng mặc định. Mock
// riêng của t268 PHẢI khác cổng regress đang dựng (MOCK_PORT) — trước đây dùng thẳng MOCK_PORT nên chạy
// trong regress là EADDRINUSE.
if (!process.env.MOCK_PORT) { console.log('FAIL t268: đặt MOCK_PORT riêng của job (cổng mặc định là server người dùng)'); process.exit(1); }
const PORT = PORTS.mockPort(268, 'T268_MOCK_PORT');
const WSC = require('../ws_client');
const S = require(ROOT + '/state');
const T = require(ROOT + '/tunables');
const SNAP = require(ROOT + '/hero_snapshot');
const INITIAL_COMMIT = '4264fb05ea6052fc01d626df7d362daa4d9e873c';
const KEYS = ['hp','atk','def','mp','mp_def','cri','mp_cri'];
let passes=0;
function test(name, fn) { fn(); passes++; console.log('PASS '+name); }
function near(a,b,label) { assert(Math.abs(a-b)<1e-7, `${label}: ${a} != ${b}`); }
function owner(id=10010) { const o=S.makeState(); o.heroes={[id]:S.newHero(id,20,1)}; o.items={}; o.misc={}; return o; }
function compile(src) { const m=new Module(ROOT+'/state_t268_negative.js',module); m.filename=ROOT+'/state_t268_negative.js'; m.paths=Module._nodeModulePaths(ROOT); m._compile(src,m.filename); return m.exports; }
async function units() {
  assert.strictEqual(typeof S.skinBonus,'function','RED: state.skinBonus is not implemented');
  const store=require(ROOT+'/skin_store');
  const H=require(ROOT+'/handlers/zzz_skin');
  const original=T.get, rows=store.rows.length, prev=S.getState();
  let overrides={'skin.enabled':1};
  T.get=k=>Object.prototype.hasOwnProperty.call(overrides,k)?overrides[k]:original(k);
  try {
    const a=owner(), id=10010, base=a.heroes[id]; S.setState(a);
    const info=()=>H.SkinInfo({hero_id:id});
    test('old state/no skins returns full API contract',()=>{
      const r=info(); for(const k of ['hero_id','wear','default_lv','default_max','next_cost','stone','owned','slots','bonus','collect','enabled'])assert(k in r,k);
      assert.equal(r.default_lv,0);assert.equal(r.wear,0);assert.deepEqual(r.owned,[]);assert(!a.misc.skins);
    });
    test('slot 1 is the default skin of every ninja; next_cost comes from tunables',()=>{
      const r=info();assert.equal(r.slots.length,1,'no unlocked skin row for this ninja');assert.equal(r.slots[0].skin_id,0);
      assert.equal(r.slots[0].name,'Mặc định');assert.equal(r.next_cost,T.get('skin.default_cost.1'));
      assert.equal(r.slots[0].bonus.hp,0);
    });
    test('disabled info and mutations preserve state',()=>{
      overrides['skin.enabled']=0;const before=JSON.stringify(a);
      assert.strictEqual(info().enabled,false);
      for(const cmd of ['SkinUpgrade','SkinUnlock','SkinWear'])assert(H[cmd]({hero_id:id,skin_id:0}).error,cmd);
      assert.equal(JSON.stringify(a),before);assert(KEYS.every(k=>!S.skinBonus(id,a)[k]));overrides['skin.enabled']=1;
    });
    test('insufficient stone is atomic',()=>{const before=JSON.stringify(a);assert(H.SkinUpgrade({hero_id:id}).error);assert.equal(JSON.stringify(a),before);});
    test('levels 1..10 exact costs and Hero/Item pushes; max is atomic',()=>{
      a.items[store.STONE_ID]=10000000;
      for(let lv=1;lv<=10;lv++) {const before=a.items[store.STONE_ID];a.takePushes(); const r=H.SkinUpgrade({hero_id:id});assert(!r.error,JSON.stringify(r));assert.equal(r.default_lv,lv);assert.equal(before-a.items[store.STONE_ID],T.get('skin.default_cost.'+lv));const p=a.takePushes();assert(p.some(x=>x.func_name==='Hero'));assert(p.some(x=>x.func_name==='Item'));}
      const before=JSON.stringify(a);assert(H.SkinUpgrade({hero_id:id}).error);assert.equal(JSON.stringify(a),before);
      assert.equal(info().next_cost,null);assert.equal(info().slots[0].bonus.hp,3);
    });
    const q=S.CONFIG.hero_quality.find(x=>x.hero_id===id&&x.quality===1), main=q.mp>q.atk?'mp':'atk';
    test('default lv10 hand computed 3% on base, no stored mutation',()=>{
      const before=JSON.stringify(base),v=S.withFriendship(base,a),f=S.friendshipBonus(a),b=S.beastBonus(id,a);
      for(const k of KEYS) near(v[k],base[k]+(f[k]||0)+(b[k]||0)+(['hp',main].includes(k)?base[k]*.03:0),k);
      assert.equal(JSON.stringify(base),before);
    });
    for(let n=0;n<16;n++)store.rows.push({hero_id:id,skin_id:90000+n,name:'test',rarity:3,theme:['công','thủ','sinh_lực','chí_mạng'][n%4],enabled:true});
    a.misc.skins[id].owned=store.rows.slice(rows).map(r=>r.skin_id);
    test('all owned themes stack; percentage and crit caps',()=>{const b=S.skinBonus(id,a);for(const k of ['hp',main,'def','mp_def'])assert.equal(b[k],10,k);assert.equal(b.cri,3);assert.equal(b.mp_cri,3);});
    test('wear changes appearance only; signature pushes Hero',()=>{const before=S.withFriendship(base,a);const r=H.SkinWear({hero_id:id,skin_id:90000});assert(!r.error);assert.equal(r.wear,90000);assert.deepEqual(S.withFriendship(base,a),before);assert(H.SkinWear({hero_id:id,skin_id:999999}).error);});
    test('snapshot uses owner A, not current B, power matches independent snapshot',()=>{const b=owner();S.setState(b);const aa=SNAP.snapshotTeam([base],[],a)[0],bb=SNAP.snapshotTeam([base],[],b)[0];assert(aa.hp>bb.hp);assert.equal(aa.fight_value,SNAP.power(aa));assert.equal(bb.fight_value,SNAP.power(bb));assert.deepEqual(SNAP.snapshotTeam([aa],null)[0],aa);S.setState(a);});
    test('skin percent uses base before friendship and beast flat additions',()=>{
      const beast=S.CONFIG.beast.find(r=>r.hp>0); assert(beast);a.misc.beasts={[id]:[{beast_id:beast.id,lv:beast.level}]};
      const f=S.friendshipBonus(a),v=S.beastBonus(id,a),skin=S.skinBonus(id,a),out=S.withFriendship(base,a);
      for(const k of KEYS)near(out[k],base[k]+(f[k]||0)+(v[k]||0)+(k==='cri'||k==='mp_cri'?skin[k]:base[k]*skin[k]/100),k);
    });
    test('flag off restores exact prior friendship/beast stats',()=>{overrides['skin.enabled']=0;const out=S.withFriendship(base,a),f=S.friendshipBonus(a),v=S.beastBonus(id,a);for(const k of KEYS)near(out[k],base[k]+(f[k]||0)+(v[k]||0),k);overrides['skin.enabled']=1;});
    test('negative pinned initial withFriendship fails same integration assertion',()=>{
      const src=execFileSync('git',['show',INITIAL_COMMIT+':work/server/state.js'],{encoding:'utf8'}),old=compile(src);
      assert.throws(()=>near(old.withFriendship(base,a).hp,S.withFriendship(base,a).hp,'skin hp'),/skin hp/);
    });
    test('negative remove live skin integration fails hand-computed assertion',()=>{
      const src=fs.readFileSync(ROOT+'/state.js','utf8');
      const mutant=compile(src.replace(/const (\w+) = skinBonus\(view.hero_id, owner\);/, 'const $1 = Object.fromEntries(BEAST_KEYS.map(k => [k,0]));'));
      assert.throws(()=>near(mutant.withFriendship(base,a).hp,S.withFriendship(base,a).hp,'skin hp'),/skin hp/);
    });
  } finally {store.rows.splice(rows);T.get=original;S.setState(prev);}
}
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
function probe(){return new Promise(res=>{const r=http.request({host:'127.0.0.1',port:PORT,path:'/auth?api=get_server_list',method:'POST'},x=>{x.resume();res(true);});r.on('error',()=>res(false));r.end('[]');});}
// Tự dựng mock riêng (như t182/t5b): MOCK_TEST=1 để có /__shutdown, cwd work/server, cổng MOCK_PORT.
// regress.sh đã dựng mock ở MOCK_PORT trước khi chạy tests/ ⇒ chỉ dựng khi cổng chưa ai nghe.
async function startMock(){
  const child=spawn(process.execPath,[path.join(ROOT,'index.js')],{
    env:Object.assign({},process.env,{MOCK_PORT:String(PORT),MOCK_TEST:'1',MOCK_RESET:'0',MOCK_LOG_CMDS:'0'}),
    cwd:ROOT,stdio:['ignore','pipe','pipe']});
  let log='';child.stdout.on('data',b=>{log+=String(b);});child.stderr.on('data',b=>{log+=String(b);});
  for(let i=0;i<120;i++){
    await sleep(150);
    if(child.exitCode!==null)throw new Error('mock thoát sớm: '+log.slice(-400));
    if(await probe())return child;
  }
  child.kill();throw new Error('mock không lên ở cổng '+PORT+': '+log.slice(-400));
}
async function stopMock(child){
  if(!child)return;
  try{await fetch('http://127.0.0.1:'+PORT+'/__shutdown');}catch(e){/* đã tắt */}
  await new Promise(res=>{child.once('exit',res);setTimeout(res,5000);});
}
async function ws() {
  // Fixtures are unique accounts, never DROP shared schema.
  const own=await probe()?null:await startMock();
  let c=null;
  const user='t268_'+Date.now().toString(36),pw='t268_password';
  const auth=async(api,p)=>(await fetch('http://127.0.0.1:'+PORT+'/auth?api='+api,{method:'POST',body:JSON.stringify(p)})).json();
  try {
    c=await WSC.connect(PORT);
    await auth('signup',[user,pw]); const sign=await auth('signin',[user,pw]);
    const login=await c.ask('Login',[Number(sign[0]),sign[1],0]);assert(!login.error&&!login.timeout,JSON.stringify(login));
    const r=await c.ask('SkinInfo',{hero_id:10070});assert(!r.error&&!r.timeout,JSON.stringify(r));
    for(const k of ['enabled','default_lv','owned','collect','bonus','stone'])assert(k in r.data,k);
    assert.equal(r.data.default_lv,0);assert.deepEqual(r.data.owned,[]);assert.equal(r.data.slots[0].skin_id,0);
    if(!r.data.enabled)for(const cmd of ['SkinUpgrade','SkinUnlock','SkinWear']){const x=await c.ask(cmd,{hero_id:10070,skin_id:0});assert(x.error,cmd+' disabled must use pkg.error');}
    console.log('PASS WebSocket authenticated old account SkinInfo + disabled mutation errors');passes++;
  } finally {if(c)c.close();await stopMock(own);}
}
async function main(){PORTS.testDatabase();await units();if(!process.argv.includes('--unit'))await ws();console.log('T268 '+passes+' PASS');}
if(require.main===module)main().catch(e=>{console.error('FAIL T268:',e.stack);process.exitCode=1;});
module.exports={INITIAL_COMMIT,units};
