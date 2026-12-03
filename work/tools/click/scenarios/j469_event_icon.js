// J469: icon Lễ Tuyết phải hiện khi hàng icon dựng MUỘN / gói XmasInfo mất / hàng dựng lại.  node … --slot 69
const fs=require("fs"),path=require("path"),lib=require("../lib"),common=require("./common");
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ev=async(c,js)=>(await lib.getJson("http://127.0.0.1:"+c.player+"/eval?js="+encodeURIComponent(js))).value;
const ymd=d=>d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate();
(async()=>{
  const now=new Date(Date.now()-5*3600e3),D=n=>ymd(new Date(+now+n*864e5));
  const {c,acc,shots,result}=await common.prepare({name:"j469"});
  const B="http://127.0.0.1:"+c.admin,lg=await fetch(B+"/api/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({username:"click_owner",password:"click-owner-pass"})});
  const ck=lg.headers.getSetCookie().map(x=>x.split(";")[0]).join("; ");
  for(const [key,value] of [["xmas.enabled",1],["xmas.from",D(0)],["xmas.to",D(30)],["xmas.shop_end",D(32)]]){const r=await fetch(B+"/api/tunables",{method:"POST",headers:{"content-type":"application/json",cookie:ck},body:JSON.stringify({key,value,reason:"J469"})});if(r.status!==200)throw new Error(key+r.status);}
  await sleep(1500);await lib.nav(c).get("/reload");await sleep(3500);
  const lr=await lib.loginBrowser(c,acc,{server:acc.server||1,reload:false});if(!lr.ok)throw new Error(lr.why);await sleep(5000);
  const FIND="(function(){var L=null,f=function(n){if(n instanceof MainSceneLayer)L=n;else n.getChildren().forEach(f)};f(cc.director.getRunningScene());var h=L&&L.zhuangPanMenu;return JSON.stringify({host:!!h,x:!!(h&&h._xmasEntry),o:!!(h&&h._onlineEntry),n:globalThis.__nx||0,w:!!globalThis.__w})})()";
  const st=async()=>JSON.parse(await ev(c,FIND.replace(/globalThis/g,"window")));
  await ev(c,"(function(){var o=Netty.shared().sendPackage;window.__nx=0;Netty.shared().sendPackage=function(a){if(a=='XmasInfo'){window.__nx++;if(window.__drop>0){window.__drop--;return}}return o.apply(this,arguments)};var P=ActivityDataManager.prototype,g=ActivityDataManager.instance().isGetDataDone;ActivityDataManager.instance().isGetDataDone=function(){return !window.__hold&&g.call(this)};return 1})()");
  const enter=()=>ev(c,"(function(){window.__nx=0;Loading.loadRes(res_main,function(){cc.director.runScene(new MainScene())});return 1})()");
  let s=await st();result.check("bình thường: có icon",s.x,JSON.stringify(s));
  await ev(c,"window.__hold=1");await enter();await sleep(6000);s=await st();result.check("đang giữ dữ liệu 6 s: chưa có hàng icon",!s.host,JSON.stringify(s));
  await ev(c,"window.__hold=0");await sleep(3000);s=await st();result.check("dữ liệu về MUỘN: icon Lễ Tuyết + Chakra",s.x&&s.o,JSON.stringify(s));
  await lib.shot(c,path.join(shots,"muon.png"));
  await enter();await sleep(8000);s=await st();result.check("vào làng thường: có icon",s.x,JSON.stringify(s));
  await ev(c,"window.__drop=1");await enter();await sleep(9000);let a=await st();await sleep(13000);s=await st();result.check("gói MẤT: tự hỏi lại, có icon",!a.x&&s.x,JSON.stringify([a,s]));
  await ev(c,"(function(){var f=function(n){if(n instanceof MainSceneLayer)n._isLoadZhuanPan=false;else n.getChildren().forEach(f)};f(cc.director.getRunningScene());return 1})()");await sleep(3000);s=await st();result.check("hàng DỰNG LẠI: icon còn",s.x,JSON.stringify(s));
  await enter();await sleep(50000);s=await st();result.check("không hỏi dồn: ≤2 XmasInfo/50 s",s.x&&s.n<=2,JSON.stringify(s));
  const p=await common.problems(c);result.check("không lỗi JS",p.length===0,p.join(" | "));const r=result.summary();process.exit(r.fail?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
