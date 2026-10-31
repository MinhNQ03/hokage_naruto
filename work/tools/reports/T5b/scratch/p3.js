const WebSocket=require("/home/minhnq03/Downloads/game ninja tự làm/work/server/node_modules/ws");
const ws=new WebSocket("ws://127.0.0.1:8901/rpc");
ws.on("open",()=>{
  ws.send(JSON.stringify({func_name:"BeforeSpecialFight",params:[55001,1,""]}));
});
let n=0;
ws.on("message",(m)=>{const p=JSON.parse(m.toString()); console.log("=>",JSON.stringify(p).slice(0,300)); if(++n>=2) {ws.close();process.exit(0);} });
setTimeout(()=>process.exit(0),3000);
