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
  const FIND="(function(){var L=null,f=function(n){if(n instanceof MainSceneLayer)L=n;else n.getChildren().forEach(f)};f(cc.director.getRunningScene());var h=L&&L.zhuangPanMenu;return JSON.stringify({host:!!h,x:!!(h&&h._xmasEntry),o:!!(L&&L._onlineEntry),menu:h?h.getChildrenCount():0,pos:h?h.getChildren().filter(function(n){return n.isVisible()}).map(function(n){return Math.round(n.x)}).sort(function(a,b){return a-b}):[],dot:!!(Xmas._entryDot),inf:!!OnlineGift.info,n:globalThis.__nx||0,w:!!globalThis.__w})})()";
  const st=async()=>JSON.parse(await ev(c,FIND.replace(/globalThis/g,"window")));
  await ev(c,"(function(){var o=Netty.shared().sendPackage;window.__nx=0;Netty.shared().sendPackage=function(a){if(a=='XmasInfo'){window.__nx++;if(window.__drop>0){window.__drop--;return}}return o.apply(this,arguments)};var P=ActivityDataManager.prototype,g=ActivityDataManager.instance().isGetDataDone;ActivityDataManager.instance().isGetDataDone=function(){return !window.__hold&&g.call(this)};return 1})()");
  // vào làng THẬT: chờ scene làng MỚI chạy xong (không chờ giây cố định — Chrome thử có lúc rất ít khung hình)
  const enter=async()=>{await ev(c,"(function(){window.__nx=0;window.__old=cc.director.getRunningScene();window.__in=0;Loading.loadRes(res_main,function(){cc.director.runScene(new MainScene())});return 1})()");
    for(let k=0;k<80;k++){await sleep(500);if(await ev(c,"(function(){var s=cc.director.getRunningScene();return s!==window.__old&&s instanceof MainScene?1:0})()"))return;}
    throw new Error("không vào lại được làng sau 40 s: "+await ev(c,"cc.director.getTotalFrames()+' khung, loadscene='+!!Loading.loadscene"));};
  let s=await st();const gap=q=>q.pos.length>0&&q.pos.every((x,k)=>k===0||x-q.pos[k-1]>=100);
  result.check("bình thường: đủ 2 nút, không đè",s.x&&s.o&&gap(s),JSON.stringify(s));const full=s.menu;
  await lib.shot(c,path.join(shots,"thuong.png"));
  await ev(c,"window.__hold=1");await enter();await sleep(4000);s=await st();
  result.check("dữ liệu vòng quay CHƯA về: nút vẫn hiện ngay",s.x&&s.o&&gap(s),JSON.stringify(s));await lib.shot(c,path.join(shots,"cho.png"));
  await ev(c,"window.__hold=0");await sleep(2500);s=await st();result.check("dữ liệu về: đủ hàng, không đè",s.x&&s.o&&gap(s)&&s.menu===full,JSON.stringify(s));
  await ev(c,"window.__drop=99");await enter();await sleep(5000);s=await st();result.check("mọi gói XmasInfo MẤT: nút vẫn có",s.x,JSON.stringify(s));await ev(c,"window.__drop=0");
  await ev(c,"(function(){var f=function(n){if(n instanceof MainSceneLayer)n._isLoadZhuanPan=false;else n.getChildren().forEach(f)};f(cc.director.getRunningScene());return 1})()");await sleep(2500);s=await st();result.check("hàng DỰNG LẠI: đủ, không đè",s.x&&s.o&&gap(s)&&s.menu===full,JSON.stringify(s));
  for(let k=0;k<6;k++){await enter();await sleep(2500)}s=await st();result.check("vào làng 6 lần: không nhân đôi",s.menu===full&&gap(s),JSON.stringify(s));
  await ev(c,"(function(){window.__lv=gamePlayer.team_lv;gamePlayer.team_lv=1;return 1})()");await enter();await sleep(4000);s=await st();result.check("chưa đủ cấp: không có nút Lễ Tuyết",!s.x,JSON.stringify(s));
  await ev(c,"(function(){gamePlayer.team_lv=window.__lv;return 1})()");await sleep(1500);s=await st();result.check("đủ cấp: nút hiện ngay",s.x,JSON.stringify(s));
  await ev(c,"window.__nx=0");await sleep(30000);s=await st();result.check("đứng làng 30 s: không hỏi dồn",s.n<=2,JSON.stringify(s));
  const R=await fetch(B+"/api/tunables",{method:"POST",headers:{"content-type":"application/json",cookie:ck},body:JSON.stringify({key:"xmas.enabled",value:0,reason:"J469"})});await sleep(8000);await enter();await sleep(4000);s=await st();result.check("tắt sự kiện: nút ẩn",R.status===200&&!s.x&&s.o,JSON.stringify(s));
  const p=await common.problems(c);result.check("không lỗi JS",p.length===0,p.join(" | "));const r=result.summary();process.exit(r.fail?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
