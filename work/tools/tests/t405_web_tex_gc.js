// J405 — web: dọn ảnh model nhân vật (DragonBonesNode.texGC) — không sập tab Out of Memory, model đang dùng không mất ảnh.
// Chạy: (cd work/client && python3 -m http.server 8766) & node work/tools/tests/t403_web_loop_guard.js http://127.0.0.1:8766/
// Kiểm trên Chrome thật (headless): 1) 3 khung ném lỗi ⇒ khung vẫn tăng, hook nhận lỗi, khoá scheduler nhả;
// 2) listener sự kiện ném lỗi ⇒ eventManager._inDispatch về 0; 3) lỗi kéo dài ⇒ trang tự tải lại.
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
    await send("Runtime.enable"); await send("Page.navigate", { url }); await sleep(10000);
    // Hàm dùng chung trong trang: nạp model id như đường game (cc.loader.load 3 tệp) rồi tạo node.
    await ev(`window.__ld=function(ids){return new Promise(function(r){var l=[];ids.forEach(function(i){l.push('res/character/skeleton_'+i+'.json','res/character/texture_'+i+'.json','res/character/texture_'+i+'.png')});cc.loader.load(l,function(){r()})})};
      window.__mk=function(i){return DragonBonesNode.create('skeleton_'+i,'texture_'+i,'character_'+i)};
      window.__tx=function(i){return cc.textureCache.getTextureForKey('res/character/texture_'+i+'.png')}; 1`);
    const r1 = await ev(`(async()=>{
      await __ld([10070,10220,10120]);
      var a=__mk(10070), b=__mk(10220), c=__mk(10120);
      cc.director.getRunningScene().addChild(a);            // a đang trên màn; b, c đã tạo rồi bỏ (hết trận)
      var G=DragonBonesNode.texGC, old=Date.now()-200000;
      ['10070','10220','10120'].forEach(function(i){G._use['res/character/texture_'+i+'.png']=old});
      var big=G.collect(1e12);                                // dưới ngân sách ⇒ không dọn gì
      var n=G.collect(1);
      await new Promise(function(r){setTimeout(r,300)});     // texture GPU tạo khi vẽ khung kế tiếp
      return {big:big, n:n, a:!!__tx(10070), b:!!__tx(10220), c:!!__tx(10120), aGl:!!(__tx(10070)&&__tx(10070).isLoaded()&&(__tx(10070)._webTextureObj||__tx(10070)._htmlElementObj)), bLoader:!!cc.loader.getRes('res/character/texture_10220.png')};
    })()`);
    ok("dưới ngân sách ⇒ không dọn", r1.big === 0, r1);
    ok("vượt ngân sách ⇒ dọn 2 model đã bỏ", r1.n === 2 && !r1.b && !r1.c, r1);
    ok("model đang trên màn giữ nguyên ảnh (Canvas: ảnh HTML, WebGL: texture GPU)", r1.a && r1.aGl, r1);
    ok("ảnh đã dọn rời cả cache loader", r1.bLoader === false, r1);
    const r2 = await ev(`(async()=>{
      var G=DragonBonesNode.texGC; G._use['res/character/texture_10070.png']=Date.now();
      var keep=G.collect(1);                                  // dùng < 90 s ⇒ giữ (dù ngân sách 1 byte)
      await __ld([10220]); var b2=__mk(10220); cc.director.getRunningScene().addChild(b2);
      await new Promise(function(r){setTimeout(r,300)});
      var t=__tx(10220);
      return {keep:keep, loaded:!!(t&&t.isLoaded()), gl:!!(t&&(t._webTextureObj||t._htmlElementObj)), w:t&&t.getPixelsWide()};
    })()`);
    ok("model dùng gần đây (<90 s) không bị dọn", r2.keep === 0, r2);
    ok("model đã dọn nạp lại đúng đường game ⇒ có ảnh vẽ được", r2.loaded && r2.gl && r2.w > 0, r2);
    const r4 = await ev(`(async()=>{
      var G=DragonBonesNode.texGC; await __ld([10120]); __mk(10120);
      G._use['res/character/texture_10120.png']=Date.now()-200000; G.collect(1);
      var gone=!__tx(10120), err=null, n=null;
      try { n=__mk(10120); if(n) cc.director.getRunningScene().addChild(n); } catch(e){ err=String(e); }   // tạo lại KHÔNG nạp trước
      await new Promise(function(r){setTimeout(r,800)});
      var t=__tx(10120);
      return {gone:gone, err:err, node:!!n, loaded:!!(t&&t.isLoaded())};
    })()`);
    ok("tạo lại model vừa dọn mà không nạp trước: không lỗi, ảnh tự nạp lại", r4.gone && !r4.err && r4.node && r4.loaded, r4);
    // Giả lập 18 phút chơi: 40 model khác nhau, mỗi "trận" tạo rồi bỏ; so bộ nhớ ảnh có/không dọn.
    const r3 = await ev(`(async()=>{
      var G=DragonBonesNode.texGC, ids=[], f=['10010','10020','10030','10040','10050','10060','10080','10090','10100','10110','10130','10140','10150','10160','10170','10180','10190','10200','10210','10230','10240','10250','10260','10270','10280','10290','10300','10310','10320','10330','10340','10350','10360','10370','10380','10390','10400','10410','10420','10430'];
      var bytes=function(){var s=0;for(var k in cc.textureCache._textures){if(k.indexOf('res/character/texture_')===0)s+=G.bytesOf(cc.textureCache._textures[k])}return s};
      var peak=0, made=0; G.BUDGET=64*1048576;
      for (var i=0;i<f.length;i++){ try{ await __ld([f[i]]); var n=__mk(f[i]); if(n){made++; cc.director.getRunningScene().addChild(n); n.removeFromParent(true);} }catch(e){}
        G._use['res/character/texture_'+f[i]+'.png']=Date.now()-100000;     // coi như trận đã xong >90 s
        G.collect();
        peak=Math.max(peak,bytes()); }
      return {made:made, peakMB:Math.round(peak/1048576), endMB:Math.round(bytes()/1048576), budgetMB:G.BUDGET/1048576, released:G.released};
    })()`);
    ok("40 model liên tiếp (ngân sách 64 MB): bộ nhớ ảnh model không vượt ngân sách + 1 ảnh, có dọn thật", r3.made >= 30 && r3.released > 10 && r3.peakMB <= r3.budgetMB + 17, r3);
    console.log("INFO " + JSON.stringify(r3));
    const r6 = await ev(`(async()=>{
      var G=DragonBonesNode.texGC, n0=0, orig=G.collect; G.collect=function(){n0++; return orig.apply(G,arguments)};
      cc.director.runScene(new cc.Scene()); await new Promise(function(r){setTimeout(r,300)});
      G.collect=orig; return {calls:n0, scene:!!cc.director.getRunningScene()};
    })()`);
    ok("đổi scene thật (runScene) ⇒ tự dọn", r6.calls >= 1 && r6.scene, r6);
    // Âm thanh hiệu ứng: PCM giải nén giữ mãi ⇒ WebMem.collectFx dọn LRU.
    const r5 = await ev(`(async()=>{
      SoundManager.isEnabled=true; SoundManager.isSoundEnabled=true;
      var L=['res/soundeffect/121.mp3','res/soundeffect/365.mp3','res/soundeffect/1611.mp3'];
      L.forEach(function(p){SoundManager._fileExists[p]=true});
      L.forEach(function(p){SoundManager.playEffect(p)});
      await new Promise(function(r){setTimeout(r,2500)});
      var loaded=L.filter(function(p){return WebMem.fxBytes(p)>0}).length;
      cc.audioEngine.stopAllEffects();
      L.forEach(function(p){WebMem._fxUse[p]=Date.now()-120000});
      var n=WebMem.collectFx(1);
      var gone=L.filter(function(p){return !cc.loader.cache[p] && !cc.audioEngine._audioPool[p]}).length;
      SoundManager.playEffect(L[0]); await new Promise(function(r){setTimeout(r,1500)});
      var rep=WebMem.report();
      return {loaded:loaded, n:n, gone:gone, again:WebMem.fxBytes(L[0])>0, rep:rep};
    })()`);
    ok("âm thanh đã nạp thành PCM (đo được byte)", r5.loaded === 3, r5);
    ok("dọn âm thanh cũ không phát: rời cache loader + pool engine", r5.n === 3 && r5.gone === 3, r5);
    ok("phát lại tiếng đã dọn ⇒ tự nạp lại", r5.again, r5);
    ok("WebMem.report có bảng ảnh/âm thanh/node", r5.rep && r5.rep.texN > 0 && r5.rep.nodes > 0 && typeof r5.rep.fx === "number", r5.rep);
    console.log("INFO mem " + JSON.stringify(r5.rep));
  } catch (e) { console.log("FAIL exception " + (e && e.stack)); fail++; }
  chrome.kill(); console.log(fail ? "T405 FAIL " + fail : "T405 ALL PASS"); process.exit(fail ? 1 : 0);
})();
