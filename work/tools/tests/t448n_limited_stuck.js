// J448n: Giới Hạn hết người hạng cao hơn đánh được / mua lỗi ⇒ bot đứng hạng, KHÔNG hẹn quay lại 10 phút (b2 1/12: 40 lượt vào trống/ngày). node work/tools/tests/t448n_limited_stuck.js
// Giả lập: b2 hạng 7, mục tiêu 2, đã dùng hết lượt; đối thủ chỉ có hạng thấp hơn ⇒ phải đứng, pvpLeft=0.
const Module = require('module'); const path=process.argv[2]||require('path').join(__dirname,'../../server/bots/runner.js');
const R = require(path);
const src = require('fs').readFileSync(path,'utf8');
// thay limitedTarget/limitedRankGoal bằng stub qua eval nhỏ: chạy lại module với hàm bị ghi đè
const m = new Module(path); m.filename=path; m.paths=Module._nodeModulePaths(require('path').dirname(path));
m._compile(src.replace('async function limitedArena(','async function limitedTarget(){return 0}\nasync function limitedRankGoal(){return 2}\nasync function limitedArena(').replace(/sleep\(rnd\(\d+e3, \d+e3\)\)/g,'0'), path);
const LA = m.exports.limitedArena;
let fights=0, buys=0;
function mk(foes, buyOk){
  let info={day:1,revision:1,fightCount:10,freeFights:5,dailyFights:10,buyAvailable:true,rank:{rank:7,fight_value:1000},attack:[1],defense:[1]};
  return async (cmd)=>{
    if(cmd==='LimitedArenaInfo') return {data:info};
    if(cmd==='LimitedArenaBuyFights'){ buys++; if(!buyOk) return {error:{msg:'hết'}}; info={...info,dailyFights:info.dailyFights+5}; return {data:info}; }
    if(cmd==='LimitedArenaOpponents') return {data:{fighters:foes}};
    if(cmd==='LimitedArenaFight'){ fights++; info={...info,fightCount:info.fightCount+1}; return {data:{}}; }
    return {data:{}};
  };
}
(async()=>{
  let ok=true;
  for (const [name,foes,buyOk] of [["chỉ đối thủ hạng thấp hơn",[{fighter_id:9,rank:8,fight_value:900},{fighter_id:8,rank:12,fight_value:800}],true],
                                    ["không có đối thủ",[],true],["mua lượt lỗi",[{fighter_id:9,rank:3,fight_value:900}],false]]) {
    fights=0; buys=0; const st={myPow:1000};
    await LA(mk(foes,buyOk),{key:'b2',buy:true,climb:true},{},st,{},()=>true);
    const pass = !st.pvpLeft; ok = ok && pass;
    console.log(pass?'PASS':'FAIL', name, 'pvpLeft=',st.pvpLeft||0,'fights=',fights,'buys=',buys);
  }
  // còn người hạng cao hơn đánh được ⇒ vẫn đánh (không chặn nhầm)
  fights=0; buys=0; const st={myPow:1000};
  await LA(mk([{fighter_id:9,rank:3,fight_value:900}],true),{key:'b2',buy:true,climb:true},{},st,{},()=>fights<3);
  const p2 = fights>0; ok=ok&&p2; console.log(p2?'PASS':'FAIL','còn người hạng cao ⇒ vẫn đánh, fights=',fights,'buys=',buys);
  process.exit(ok?0:1);
})().catch(e=>{console.error('LỖI',e.message);process.exit(1)});
