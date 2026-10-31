const path=require("path");
const WebSocket=require("/home/minhnq03/Downloads/game ninja tự làm/work/server/node_modules/ws");
const PORT=8901;
const auth=async(api,args)=>(await fetch(`http://127.0.0.1:${PORT}/auth?api=${api}`,{method:"POST",body:JSON.stringify(args)})).json();
function connect(){const ws=new WebSocket(`ws://127.0.0.1:${PORT}/rpc`);let pending=null;
 ws.on("message",(m)=>{const p=JSON.parse(m.toString()); if(["PlayerAttr","Item","Equip","Hero","Hero2Soul","NinjaTool"].includes(p.func_name))return; if(pending){const f=pending;pending=null;f(p);}});
 return new Promise((r)=>ws.on("open",()=>r({ws,ask:(fn,params)=>new Promise(res=>{pending=res;ws.send(JSON.stringify({func_name:fn,params}));})})));}
(async()=>{
 const st=Date.now(), pw="pw"+st;
 const accs=[]; for(let i=0;i<3;i++) accs.push(await auth("signup",["q"+st+"_"+i,pw]));
 console.log("accs:",JSON.stringify(accs).slice(0,120));
 const socks=await Promise.all(accs.map(()=>connect()));
 const res=await Promise.all(accs.map((a,i)=>socks[i].ask("Login",[a[0],a[1],1])));
 console.log("logins:", JSON.stringify(res).slice(0,400));
 socks.forEach(s=>s.ws.close());
})();
