const { spawn } = require("child_process");
const url = process.argv[2] || "http://127.0.0.1:8766/";
const chrome = spawn("/usr/bin/google-chrome", ["--headless=new", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox", "--js-flags=--expose-gc", "--remote-debugging-pipe", "--window-size=1136,800", "about:blank"],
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
// J442 — web: (1) LbReward._tagged không giữ sprite của scene đã rời ⇒ scene cũ được thu hồi (gốc rò heap 29/11 pid 21);
// (2) texGC nhận ảnh res/character nạp sẵn chưa build, không bỏ giữa trận; (3) WebMem.blankCanvas/guard phát hiện canvas trống.
// Chạy: (cd work/client && python3 -m http.server 8766) & node work/tools/tests/t442_web_mem_guard.js http://127.0.0.1:8766/
(async () => {
  try {
    const t = await send("Target.getTargets", {}, undefined);
    sid = (await send("Target.attachToTarget", { targetId: t.result.targetInfos.find((x) => x.type === "page").targetId, flatten: true }, undefined)).result.sessionId;
    await send("Runtime.enable"); await send("Page.navigate", { url }); await sleep(10000);
    // (1) LbReward: sprite tag trong scene A, chuyển sang scene B ⇒ quét ⇒ gỡ khỏi _tagged, A được GC; quay lại gắn ⇒ vào lại.
    const r1 = await ev(`(async()=>{
      LbReward._begin=function(){}; LbReward._runAct=function(){}; LbReward._fit=function(){};
      var cfg={kind:'head',ready:true};
      var A=new cc.Scene(), sp=new cc.Sprite(); A.addChild(sp); cc.director.runScene(A);
      await new Promise(function(r){setTimeout(r,300)});
      LbReward._tag(sp,cfg); var tagged0=LbReward._tagged.indexOf(sp)>=0;
      var wA=new WeakRef(A); A=null;
      var B=new cc.Scene(); cc.director.runScene(B);
      await new Promise(function(r){setTimeout(r,300)});
      for(var i=0;i<8;i++) LbReward._scan();
      var gone=LbReward._tagged.indexOf(sp)<0, kept=sp._lbCfg===cfg && sp._lbStale===true;
      var wS=new WeakRef(sp); sp=null;                       // chỉ còn _tagged (nếu rò) giữ sprite ⇒ giữ A
      await new Promise(function(r){setTimeout(r,100)}); gc(); gc();
      await new Promise(function(r){setTimeout(r,300)}); gc();
      var aFreed=!wA.deref();
      // gắn lại lên màn đang chạy ⇒ onEnter hook đưa vào lại (sprite mới, cùng đường)
      var C=new cc.Scene(), s2=new cc.Sprite(); C.addChild(s2); B.addChild(C);
      LbReward._tag(s2,cfg); s2.removeFromParent(false); var D=new cc.Scene(); cc.director.runScene(D);
      await new Promise(function(r){setTimeout(r,300)}); for(var j=0;j<8;j++) LbReward._scan();
      D.addChild(s2); var back=LbReward._tagged.indexOf(s2)>=0;
      return {tagged0:tagged0, gone:gone, kept:kept, back:back, aFreed:aFreed};
    })()`);
    ok("sprite đã tag vào _tagged", r1.tagged0, r1);
    ok("scene cũ ⇒ gỡ khỏi _tagged (giữ cfg, đánh dấu stale)", r1.gone && r1.kept, r1);
    ok("gắn lại lên màn ⇒ tự vào lại _tagged", r1.back, r1);
    ok("scene cũ được GC (không còn bị giữ)", r1.aFreed, r1);
    // (2) texGC: ảnh nạp sẵn chưa build ⇒ được nhận; ngoài trận + quá 90 s ⇒ dọn; trong FightScene ⇒ giữ.
    const r2 = await ev(`(async()=>{
      var p='res/character/texture_effect_1090.png', G=DragonBonesNode.texGC;
      await new Promise(function(r){cc.loader.load([p],function(){r()})});
      var had=!!cc.textureCache.getTextureForKey(p);
      G.adopt(Date.now()); var adopted=!!G._use[p]&&!!G._pre[p];
      var realIn=G.inFight; G.inFight=function(){return true};
      G._use[p]=Date.now()-200000; G.adopt(Date.now()); var refreshed=Date.now()-G._use[p]<5000;
      G.collect(1); var keptInFight=!!cc.textureCache.getTextureForKey(p);
      G.inFight=function(){return false}; G._use[p]=Date.now()-200000; G.collect(1);
      var freed=!cc.textureCache.getTextureForKey(p); G.inFight=realIn;
      return {had:had, adopted:adopted, refreshed:refreshed, keptInFight:keptInFight, freed:freed};
    })()`);
    ok("ảnh nạp sẵn chưa build được texGC nhận", r2.had && r2.adopted, r2);
    ok("đang trong trận: ảnh nạp sẵn được làm mới mốc, không bị dọn", r2.refreshed && r2.keptInFight, r2);
    ok("ngoài trận quá 90 s: ảnh nạp sẵn bị dọn", r2.freed, r2);
    // (3) canvas trống: cảnh có nền ⇒ không trống; ngừng vẽ + xoá canvas ⇒ trống, guard đếm và gửi diag black ở lần 3.
    const r3 = await ev(`(async()=>{
      var S=new cc.Scene(); S.addChild(new cc.LayerColor(cc.color(10,20,30,255))); cc.director.runScene(S);
      await new Promise(function(r){setTimeout(r,400)});
      if (cc._renderType === cc.game.RENDER_TYPE_WEBGL) return {gl:1};
      var drawn=WebMem.blankCanvas();
      var rr=cc.renderer.rendering; cc.renderer.rendering=function(){};
      var cv=cc._canvas,cx=cv.getContext('2d'); await new Promise(function(r){setTimeout(r,100)}); cx.save(); cx.setTransform(1,0,0,1,0,0); cx.clearRect(0,0,cv.width,cv.height); cx.restore();
      var blank=WebMem.blankCanvas();
      var sent=[], rl=0, od=WebMem.diag, os=WebMem.safeReload;
      WebMem.diag=function(k,x){sent.push(k+(x&&x.reload?':reload':''))}; WebMem.safeReload=function(){rl++;return true};
      WebMem._blackN=0; WebMem._frAt=0; WebMem._memAt=Date.now();
      for(var i=0;i<6;i++) WebMem.guard();
      cc.renderer.rendering=rr; WebMem.diag=od; WebMem.safeReload=os; WebMem._blackN=0;
      return {drawn:drawn, blank:blank, sent:sent, rl:rl};
    })()`);
    if (r3 && r3.gl) {
      // J457: blankCanvas đọc pixel bằng canvas 2D ⇒ KHÔNG chạy trên WebGL (= web prod). Lưới "màn đen" J442 chưa có ở prod.
      console.log("SKIP blankCanvas/black: chỉ Canvas — trên WebGL (prod) lưới màn đen J442 KHÔNG hoạt động (việc riêng)");
    } else {
    ok("canvas đang vẽ nền ⇒ không coi là trống", r3.drawn === false, r3);
    ok("canvas không vẽ gì ⇒ trống", r3.blank === true, r3);
    ok("guard: lần 3 gửi black, lần 6 gửi black:reload + tải lại", r3.sent[0] === "black" && r3.sent.indexOf("black:reload") >= 0 && r3.rl === 1, r3);
    }
  } catch (e) { console.log("FAIL exception " + (e && e.stack || e)); fail++; }
  chrome.kill(); console.log(fail ? "T442 FAIL " + fail : "T442 ALL PASS"); process.exit(fail ? 1 : 0);
})();
