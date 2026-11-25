// J418 — chữ chạy: admin gỡ/sửa thông báo (LanternInfo tải lại) ⇒ node hẹn giờ mồ côi đọc _lanternSys[id]=undefined mỗi khung ⇒ ferr liên tục ⇒ J403 tự tải lại trang (25/11 pid 21 web). Kỳ vọng nErr=0, orphanNodes=0.
// Chạy: (cd work/client && python3 -m http.server 8766) & node work/tools/tests/t418_lantern_orphan.js http://127.0.0.1:8766/
const { spawn } = require("child_process");
const url = process.argv[2] || "http://127.0.0.1:8766/";
const chrome = spawn("/usr/bin/google-chrome", ["--headless=new", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox", "--remote-debugging-pipe", "--window-size=1136,800", "about:blank"],
  { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
const inP = chrome.stdio[3], outP = chrome.stdio[4];
let buf = Buffer.alloc(0), id = 1, sid; const pending = new Map();
const send = (method, params = {}, s = sid) => { const m = { id: id++, method, params }; if (s) m.sessionId = s;
  inP.write(Buffer.concat([Buffer.from(JSON.stringify(m)), Buffer.from([0])])); return new Promise((r) => pending.set(m.id, r)); };
outP.on("data", (c) => { buf = Buffer.concat([buf, c]); let i;
  while ((i = buf.indexOf(0)) !== -1) { const raw = buf.slice(0, i).toString("utf8"); buf = buf.slice(i + 1);
    let o; try { o = JSON.parse(raw); } catch (e) { continue; } if (o.id && pending.has(o.id)) { pending.get(o.id)(o); pending.delete(o.id); } } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  return r.result && r.result.result ? r.result.result.value : r; };
let fail = 0; const ok = (n, c, d) => { console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  " + JSON.stringify(d))); if (!c) fail++; };
(async () => {
  try {
    const t = await send("Target.getTargets", {}, undefined);
    sid = (await send("Target.attachToTarget", { targetId: t.result.targetInfos.find((x) => x.type === "page").targetId, flatten: true }, undefined)).result.sessionId;
    await send("Runtime.enable"); await send("Page.navigate", { url }); await sleep(12000);
    const r = await ev(`(async()=>{ try {
      var errs=[]; cc.game.onLoopError=function(e){errs.push(String(e&&e.message||e))};
      var le=0, oL=EventDispatcher.reportListenerError; EventDispatcher.reportListenerError=function(k,e){le++; errs.push('L:'+k+':'+(e&&e.message))};
      Netty.shared().sendPackage=function(){};
      var P=MainSceneLayer.prototype, L=new cc.Layer(); ['initLantern','onLantern','getSysMsg'].forEach(function(k){ if(P[k]) L[k]=P[k]; });
      Object.getOwnPropertyNames(P).forEach(function(k){var d=Object.getOwnPropertyDescriptor(P,k); if(d && typeof d.value==='function' && !(k in L)) L[k]=d.value;});
      cc.director.getRunningScene().addChild(L); L.initLantern();
      var now=Math.floor(Cache.getServerTime()/1000);
      var lan={id:18,type:LANTERN.TYPE_SYSTEM,msg:'test chu chay',from:now-5,to:now+3600,interval:0.02};
      EventDispatcher.shared().dispatchEvent(SVRCMD.Lantern,{func_name:'Lantern',data:{lantern:lan}});
      EventDispatcher.shared().dispatchEvent(SVRCMD.LanternInfo,{func_name:'LanternInfo',data:{lanterns:[JSON.parse(JSON.stringify(lan))]}});
      EventDispatcher.shared().dispatchEvent(SVRCMD.LanternInfo,{func_name:'LanternInfo',data:{lanterns:[]}});   // admin gỡ thông báo
      await new Promise(function(r){setTimeout(r,4000)});
      var left=0; L.getChildren().forEach(function(c){ if(c.tag==18) left++; });
      return {errs:errs.slice(0,4), nErr:errs.length, orphanNodes:left};
    } catch(e){ return {e:String(e.stack).slice(0,300)} } })()`);
    console.log(JSON.stringify(r));
  } catch (e) { console.log("ERR", e); }
  chrome.kill(); process.exit(0);
})();
