process.env.MOCK_TEST="1";
const S=require("/home/minhnq03/Downloads/ninja-worktrees/master/work/server/state");
const H=require("/home/minhnq03/Downloads/ninja-worktrees/master/work/server/handlers/zzz_shop");
const info=(t)=>JSON.parse(H.ShopInfo([t,1]).playerShop.info);
let a=info(3),b=info(3); console.log("stable between calls:",JSON.stringify(a)===JSON.stringify(b),Object.keys(a).length);
let diff=0;const orig=Object.keys(a).join();
S.attr.diamond=1e9;S.attr.team_lv=200;
for(let i=0;i<20;i++){H.BuyGoods2([6001]);if(Object.keys(info(3)).join()!==orig)diff++;}
console.log("rerolls changed list",diff,"/20");
// buy then sold, then auto-refresh by moving slot back
const k=Object.keys(info(3))[0];const [rid,did]=k.split("_").map(Number);
console.log("buy",JSON.stringify(H.BuyShopGoods([rid,3,did])).slice(0,60),"again",!!H.BuyShopGoods([rid,3,did]).error||JSON.stringify(H.BuyShopGoods([rid,3,did])).slice(0,60));
S.miscGet("shopSlot",()=>({}))[3]=1; const n=info(3); console.log("after boundary passed, sold cleared:",Object.values(n).every(v=>v===1));
console.log("shop1 slot hours ok");
