#!/usr/bin/env node
'use strict';
// T268 design §§2,4,5 + J268d (chỉ số riêng theo skin + độ hiếm, sao skin).
// Run PGDATABASE=ninja_test MOCK_PORT=53768 node work/tools/tests/t268_skin.js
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
const HERO = 10780; // ninja có dòng mẫu (Sử thi Công + Giới hạn Halloween) trong hero_skins.json
let passes=0;
function test(name, fn) { fn(); passes++; console.log('PASS '+name); }
function near(a,b,label) { assert(Math.abs(a-b)<1e-7, `${label}: ${a} != ${b}`); }
function owner(id=10010) { const o=S.makeState(); o.heroes={[id]:S.newHero(id,20,1)}; o.items={}; o.misc={}; return o; }
function compile(src) { const m=new Module(ROOT+'/state_t268_negative.js',module); m.filename=ROOT+'/state_t268_negative.js'; m.paths=Module._nodeModulePaths(ROOT); m._compile(src,m.filename); return m.exports; }
const totalOf = s => KEYS.reduce((n,k)=>n+(Number((s && s.bonus || {})[k])||0),0);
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
    const DMAX=original('skin.default_max')*original('skin.default_step_pct')*2; // mặc định cấp 10 = 6%
    test('old state/no skins returns full API contract',()=>{
      const r=info(); for(const k of ['hero_id','wear','default_lv','default_max','next_cost','stone','owned','slots','bonus','collect','enabled'])assert(k in r,k);
      assert.equal(r.default_lv,0);assert.equal(r.wear,0);assert.deepEqual(r.owned,[]);assert(!a.misc.skins);
    });
    test('slot 1 is the default skin of every ninja; next_cost comes from tunables',()=>{
      const r=info();assert.equal(r.slots.length,1,'no unlocked skin row for this ninja');assert.equal(r.slots[0].skin_id,0);
      assert.equal(r.slots[0].name,'Mặc định');assert.equal(r.next_cost,T.get('skin.default_cost.1'));
      assert.equal(r.slots[0].bonus.hp,0);
    });
    // J268d (a): mỗi dòng có bonus RIÊNG, độ hiếm 1..4, tổng % nằm trong ngân sách rarity và LUÔN
    // mạnh hơn Skin Mặc định cấp tối đa (6%). Trước J268d chỉ có rarity_pct theo bậc ⇒ đỏ ở đây.
    test('every catalog row has own bonus, rarity 1..4, inside skin.budget and above default lv10',()=>{
      const sample=store.rows.filter(r=>Number(r.hero_id)===HERO);
      assert.equal(sample.length,2,'hero_skins.json phải có 2 dòng mẫu cho ninja '+HERO);
      assert(sample.some(r=>r.rarity===2)&&sample.some(r=>r.rarity===4),'mẫu: 1 Sử thi + 1 Giới hạn');
      assert(sample.find(r=>r.rarity===4).event,'dòng Giới hạn phải nêu tên sự kiện');
      assert(!sample.some(r=>r.rarity===1||r.rarity===3),'mẫu chỉ 2 dòng Sử thi + Giới hạn');
      for(const s of sample) assert.strictEqual(s.enabled,false,'dòng mẫu chưa có ảnh phải enabled:false');
      assert.notDeepEqual(KEYS.map(k=>sample.find(r=>r.rarity===2).bonus[k]),KEYS.map(k=>sample.find(r=>r.rarity===4).bonus[k]),'2 skin cùng ninja phải khác chỉ số nhau');
      for(const s of sample){ const t=totalOf(s);
        const lo=original('skin.budget.'+s.rarity+'.min'),hi=original('skin.budget.'+s.rarity+'.max');
        assert(Number.isFinite(lo)&&Number.isFinite(hi),'thiếu ngân sách rarity '+s.rarity);
        assert(t>=lo-1e-9&&t<=hi+1e-9,'dòng '+s.skin_id+' tổng '+t+'% ngoài ngân sách ['+lo+','+hi+']');
        assert(t>DMAX+1e-9,'dòng '+s.skin_id+' tổng '+t+'% không mạnh hơn mặc định cấp 10 ('+DMAX+'%)'); }
      for(const s of store.rows){
        assert(s.bonus&&typeof s.bonus==='object','mọi dòng phải có bonus riêng: '+s.skin_id);
        assert(s.rarity>=1&&s.rarity<=4,'rarity 1..4: '+s.skin_id+'='+s.rarity);
        assert('theme' in s&&'source_text' in s,'thiếu theme/source_text: '+s.skin_id);
        if(s.rarity===4)assert(s.event,'dòng Giới hạn thiếu event: '+s.skin_id);
        const lo=original('skin.budget.'+s.rarity+'.min'),hi=original('skin.budget.'+s.rarity+'.max'),t=totalOf(s);
        assert(t>=lo-1e-9&&t<=hi+1e-9,'dòng '+s.skin_id+' tổng '+t+'% ngoài ngân sách ['+lo+','+hi+']');
        assert(t>DMAX+1e-9,'dòng '+s.skin_id+' tổng '+t+'% không mạnh hơn mặc định cấp 10 ('+DMAX+'%)'); }
    });
    // J268d (a): trước đây skin Hiếm chỉ +1% (thưởng chủ đề) < mặc định cấp 10 (6%).
    test('locked skin (Hiếm) is stronger than default level 10',()=>{
      const rare={hero_id:id,skin_id:91001,name:'Hiếm test',rarity:1,theme:'thủ',event:'',source_text:'',
        bonus:{hp:2,atk:0,def:3,mp:0,mp_def:3,cri:0,mp_cri:0},card:'',preview:'',enabled:true};
      store.rows.push(rare);
      try{
        const q={atk:100,mp:0};
        a.misc.skins={[id]:{lv:10,owned:[],wear:0}};
        const d=store.bonus(id,a,q), dsum=d.hp+d.atk+d.def+d.mp_def;
        a.misc.skins={[id]:{lv:0,owned:[rare.skin_id],wear:0,stars:{[rare.skin_id]:1}}};
        const o=store.bonus(id,a,q), osum=o.hp+o.atk+o.def+o.mp_def;
        near(dsum,6,'mặc định cấp 10');
        assert(osum>dsum,'skin Hiếm +'+osum+'% không mạnh hơn mặc định cấp 10 +'+dsum+'%');
        a.misc.skins={};
      }finally{store.rows.splice(store.rows.indexOf(rare),1);}
    });
    // J268d: nhận trùng ⇒ +1 sao (1..3), mỗi sao +20% (3 sao = ×1,4); đã 3 sao ⇒ quy Đá Skin.
    test('stars ×1,2 / ×1,4 on duplicates then rarity-4 duplicate pays 600 stones',()=>{
      const sid=92001, q={atk:100,mp:0}, row={hero_id:id,skin_id:sid,name:'Sao',rarity:4,theme:'công',
        event:'Halloween',source_text:'',bonus:{hp:4,atk:6,def:2,mp:0,mp_def:2,cri:1,mp_cri:0},card:'',preview:'',enabled:true};
      store.rows.push(row);
      try{
        a.items={}; a.misc.skins={};
        // Tách thưởng HẠNG sưu tầm (cộng vào hp/atk/mp) để chỉ đo đúng phần skin × sao.
        const pure=()=>{const c=store.collection(a),b=store.bonus(id,a,q),x=c.rank_bonus+(c.limited_aura||0);return{hp:b.hp-x,atk:b.atk-x};}; // J374: tách cả cộng toàn đội của skin giới hạn
        assert.strictEqual(store.giveSkin(id,sid),true,'nhận skin lần đầu');
        near(pure().hp,4,'1 sao (×1,0)');
        assert(store.giveSkin(id,sid)); near(pure().hp,4*1.2,'2 sao (×1,2)');
        assert(store.giveSkin(id,sid)); near(pure().hp,4*1.4,'3 sao (×1,4)');
        near(pure().atk,6*1.4,'3 sao công chính');
        const rec=store.record(a,id); assert.equal(rec.stars[sid],original('skin.star_max'));
        const before=Number(a.items[store.STONE_ID])||0;
        assert(store.giveSkin(id,sid),'trùng khi đã 3 sao vẫn là quà hợp lệ');
        assert.equal(Number(a.items[store.STONE_ID])-before,original('skin.dup_stone.4'),'quy đổi Đá Skin rarity 4');
        assert.equal(store.record(a,id).stars[sid],original('skin.star_max'),'không vượt trần sao');
        a.misc.skins={};
      }finally{store.rows.splice(store.rows.indexOf(row),1);}
    });
    // J268d: rarity 4 CHỈ qua sự kiện — SkinUnlock (mua bằng đá) phải từ chối rõ ràng.
    test('SkinUnlock refuses the Giới hạn (rarity 4) skin with a clear reason',()=>{
      const sid=92002, row={hero_id:id,skin_id:sid,name:'Sự kiện',rarity:4,theme:'cân bằng',event:'Tết',
        source_text:'',bonus:{hp:4,atk:5,def:2,mp:0,mp_def:2,cri:2,mp_cri:0},card:'',preview:'',enabled:true};
      store.rows.push(row);
      try{
        a.items[store.STONE_ID]=1000000; a.misc.skins={};
        const before=JSON.stringify(a.misc.skins);
        const err=H.SkinUnlock({hero_id:id,skin_id:sid});
        assert(err&&err.error,'SkinUnlock không được mở skin Giới hạn');
        assert(/Giới hạn|sự kiện/.test(String(err.error.msg)),'lỗi phải nói rõ chỉ nhận qua sự kiện: '+JSON.stringify(err));
        assert.equal(JSON.stringify(a.misc.skins),before,'bị từ chối thì không đổi state/không trừ đá');
        assert.strictEqual(store.giveSkin(id,sid),true,'đường sự kiện (giveSkin) mới cấp được');
        a.misc.skins={};
      }finally{store.rows.splice(store.rows.indexOf(row),1);}
    });
    // J268d: bản ghi cũ (chưa có stars) vẫn chạy — mọi skin đã mở tính 1 sao.
    test('old record without stars keeps working at 1 star',()=>{
      const sid=92003, q={atk:100,mp:0}, row={hero_id:id,skin_id:sid,name:'Cũ',rarity:2,theme:'công',
        event:'',source_text:'',bonus:{hp:3,atk:7,def:0,mp:0,mp_def:0,cri:1,mp_cri:0},card:'',preview:'',enabled:true};
      store.rows.push(row);
      try{
        a.misc.skins={[id]:{lv:0,owned:[sid],wear:0}};
        assert.equal(store.record(a,id).stars[sid],1,'mặc định 1 sao khi thiếu trường stars');
        near(store.bonus(id,a,q).hp,3,'bản ghi cũ + HP');
        near(store.bonus(id,a,q).cri,1,'bản ghi cũ + chí mạng');
        const r=H.SkinInfo({hero_id:id}); assert(!r.error);
        const slot=r.slots.find(s=>s.skin_id===sid); assert(slot&&slot.stars===1&&slot.owned);
        a.misc.skins={};
      }finally{store.rows.splice(store.rows.indexOf(row),1);}
    });
    // J268d: SkinInfo trả bonus (đã nhân sao), stars, star_max, rarity, event cho TỪNG ô.
    test('SkinInfo slots carry bonus/stars/star_max/rarity/event (locked event row included)',()=>{
      const o2=owner(HERO); S.setState(o2);
      try{
        const r=H.SkinInfo({hero_id:HERO});
        assert.equal(r.slots.length,3,'ô 1 Mặc định + 2 dòng mẫu');
        const lim=r.slots.find(s=>s.rarity===4), epic=r.slots.find(s=>s.rarity===2);
        assert(lim&&epic,'thiếu ô Sử thi/Giới hạn');
        for(const k of ['bonus','stars','star_max','rarity','event'])assert(k in lim,k);
        assert.equal(lim.event,'Halloween'); assert.equal(epic.event,'');
        assert.equal(lim.stars,0); assert.equal(lim.owned,false);
        assert.equal(lim.star_max,original('skin.star_max'));
        assert.notDeepEqual(KEYS.map(k=>epic.bonus[k]),KEYS.map(k=>lim.bonus[k]),'2 ô phải khác chỉ số');
      }finally{S.setState(a);}
    });
    test('disabled info and mutations preserve state',()=>{
      overrides['skin.enabled']=0;const before=JSON.stringify(a);
      assert.strictEqual(info().enabled,false);
      for(const cmd of ['SkinUpgrade','SkinUnlock','SkinWear'])assert(H[cmd]({hero_id:id,skin_id:0}).error,cmd);
      assert.equal(JSON.stringify(a),before);assert(KEYS.every(k=>!S.skinBonus(id,a)[k]));overrides['skin.enabled']=1;
    });
    test('insufficient stone is atomic',()=>{a.items={};const before=JSON.stringify(a);assert(H.SkinUpgrade({hero_id:id}).error);assert.equal(JSON.stringify(a),before);});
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
    // J268d: trần skin.cap_pct 25% mỗi chỉ số, skin.cri_cap 5 điểm (đặc tả §2.3).
    test('caps: 25% per stat and 5 crit points across every owned skin',()=>{
      const made=[];
      for(let n=0;n<16;n++){const row={hero_id:id,skin_id:91000+n,name:'test',rarity:3,theme:'công',event:'',source_text:'',
        bonus:{hp:10,atk:10,def:10,mp:0,mp_def:10,cri:10,mp_cri:10},card:'',preview:'',enabled:true};store.rows.push(row);made.push(row);}
      a.misc.skins[id].owned=made.map(r=>r.skin_id);
      const b=S.skinBonus(id,a);
      for(const k of ['hp',main,'def','mp_def'])near(b[k],original('skin.cap_pct'),'trần '+k);
      near(b.cri,original('skin.cri_cap'),'trần cri'); near(b.mp_cri,original('skin.cri_cap'),'trần mp_cri');
    });
    test('wear changes appearance only; signature pushes Hero',()=>{const before=S.withFriendship(base,a);const r=H.SkinWear({hero_id:id,skin_id:91000});assert(!r.error);assert.equal(r.wear,91000);const after=Object.assign({},S.withFriendship(base,a));/* J366: mặc skin chỉ thêm trường ngoại hình `skin` (mô hình trong trận) khi Skin bật — chỉ số giữ nguyên */if(after.skin!==undefined){assert.equal(after.skin,91000);delete after.skin;}const bef=Object.assign({},before);delete bef.skin;assert.deepEqual(after,bef);assert(H.SkinWear({hero_id:id,skin_id:999999}).error);});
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
    // Đối chứng âm cho sao: bỏ nhân sao ⇒ mọi kiểm 3 sao ở trên phải ĐỎ.
    test('negative without the star multiplier the 3-star check goes red',()=>{
      const src=fs.readFileSync(ROOT+'/skin_store.js','utf8');
      const mutant=compile(src.replace(/function starMul\(stars\) \{[\s\S]*?\n\}/,'function starMul(stars) { return 1; }'));
      assert.strictEqual(mutant.starMul(3),1,'mutant phải bỏ hệ số sao');
      assert.throws(()=>near(mutant.bonusOf({bonus:{hp:4,atk:6}},'atk',3).hp,4*1.4,'3 sao'),/3 sao/);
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
    for(const k of ['bonus','stars','star_max','rarity','event'])assert(k in r.data.slots[0],'ô SkinInfo thiếu '+k);
    if(!r.data.enabled)for(const cmd of ['SkinUpgrade','SkinUnlock','SkinWear']){const x=await c.ask(cmd,{hero_id:10070,skin_id:0});assert(x.error,cmd+' disabled must use pkg.error');}
    console.log('PASS WebSocket authenticated old account SkinInfo + disabled mutation errors');passes++;
  } finally {if(c)c.close();await stopMock(own);}
}
async function main(){PORTS.testDatabase();await units();if(!process.argv.includes('--unit'))await ws();console.log('T268 '+passes+' PASS');}
if(require.main===module)main().catch(e=>{console.error('FAIL T268:',e.stack);process.exitCode=1;});
module.exports={INITIAL_COMMIT,units};
