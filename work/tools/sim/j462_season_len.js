// J462 — chọn độ dài mùa: mô phỏng N mùa với lực chiến người chơi thật (tệp "p1,p2,…" lấy read-only từ prod).
// Chạy: node tools/sim/j462_season_len.js <pw.txt> [14,21,28]  ⇒ quà/tháng, bậc ổn định, ngày chạm trần, ngày đua top.
const R=require("../../server/ranked"),RW=require("../../server/ranked_rewards"),D=require("../../server/data/ranked.json");
const PW=require("fs").readFileSync(process.argv[2],"utf8").split(",").filter(Boolean).map(Number);
let seed=11;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648};
function season(P,days,start,claimedUpTo){let rp=start,st=0,peak=rp,day={};
 for(let d=1;d<=days;d++){for(let i=0;i<5;i++){const fp=R.powerAt(rp),pw=1/(1+Math.pow(fp/P,4));
  if(rnd()<pw){st++;rp+=R.winGain(rp,rp)+R.streakBonus(st);}else{st=0;rp=Math.max(R.floorOf(peak),rp-R.lossCost(rp,rp));}
  if(rp>peak){peak=rp;day.last=d;}}}
 const t=R.tierOf(peak);const items={};const add=(l)=>l.forEach(r=>{if(r[0]===1&&(r[1]===10040||r[1]===10430))items[r[1]]=(items[r[1]]||0)+r[2]});
 add(RW.season(t));for(let k=claimedUpTo+1;k<=t;k++)add(RW.up(k));
 return {rp,peak,t,items,plateau:day.last||0};}
(async()=>{await RW.load(true);
for(const L of (process.argv[3]||"14,21,28").split(",").map(Number)){
 // mùa 1 từ 0, mùa sau từ min(825, rp/2)
 let mq=0,gk=0,plat=[],race=[],tiers=[0,0,0,0,0,0];const N=6; // 6 mùa đầu
 let st=PW.map(()=>0),mqS1=0;
 for(let s=0;s<N;s++){PW.forEach((P,i)=>{const start=st[i],cl=R.tierOf(start)*(s>0?1:0);const r=season(P,L,start,s>0?R.tierOf(start):0);
   mq+=r.items[10040]||0;gk+=r.items[10430]||0;if(s===0)mqS1+=r.items[10040]||0;
   if(s===N-1){tiers[r.t]++;plat.push(r.plateau);if(r.t===5)race.push(L-r.plateau);}
   st[i]=Math.min(825,Math.round(r.rp*0.5));});}
 const perMonth=(x)=>Math.round(x/(N*L)*30);
 plat.sort((a,b)=>a-b);
 console.log(`${L} ngày | MQ/tháng ${perMonth(mq)} | Chìa vàng/tháng ${perMonth(gk)} | bậc ổn định ${JSON.stringify(tiers)} | ngày chạm trần (trung vị) ${plat[plat.length>>1]} | TT còn ${race.length?Math.min(...race)+"–"+Math.max(...race):"-"} ngày đua top | mùa/tháng ${(30/L).toFixed(2)}`);
}
process.exit(0)})();
