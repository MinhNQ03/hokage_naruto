const WebSocket=require("/home/minhnq03/Downloads/game ninja tự làm/work/server/node_modules/ws");
const PORT=8901;
const auth=async(api,args)=>(await fetch(`http://127.0.0.1:${PORT}/auth?api=${api}`,{method:"POST",body:JSON.stringify(args)})).json();
function connect(){const ws=new WebSocket(`ws://127.0.0.1:${PORT}/rpc`);let pending=null;
 ws.on("message",(m)=>{const p=JSON.parse(m.toString()); if(["PlayerAttr","Item","Equip","Hero","Hero2Soul","NinjaTool"].includes(p.func_name))return; if(pending){const f=pending;pending=null;f(p);}});
 return new Promise((r)=>ws.on("open",()=>r({ws,ask:(fn,params)=>new Promise(res=>{pending=res;ws.send(JSON.stringify({func_name:fn,params}));})})));}
(async()=>{
  const st=Date.now(), nm="long_"+st;
  const a=await auth("signup",[nm,"pw"+st]);
  const c=await connect();
  const l=await c.ask("Login",[a[0],a[1],1]);
  const id=l.data.player_id;
  const long="x".repeat(3000);
  console.log("Chat reply:", JSON.stringify(await c.ask("Chat",[0,"",0,long])).slice(0,80));
  await new Promise(r=>setTimeout(r,900));
  const {pool}=require("/home/minhnq03/Downloads/ninja-worktrees/t5/work/server/db/config");
  const r=await pool.query("SELECT cmd, kind, params FROM ledger WHERE character_id=$1",[id]);
  console.log("ledger rows:", r.rowCount, r.rows.map(x=>x.cmd+"/"+x.kind).join(","));
  const ch=await pool.query("SELECT gold, data->>$$guide$$ g FROM characters WHERE id=$1",[id]);
  console.log("char row ok:", JSON.stringify(ch.rows[0]));
  await pool.end(); c.ws.close();
})();
