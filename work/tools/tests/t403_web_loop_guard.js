// J403 — web: lỗi JS trong vòng khung KHÔNG được làm chết vòng rAF (đen màn tới F5).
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
    const r1 = await ev(`(async()=>{
      const errs=[]; const orig=cc.game.onLoopError; cc.game.onLoopError=(e,s)=>errs.push(String(e&&e.message)+'#'+s);
      let n=0; const sc=cc.director.getRunningScene(); sc.schedule(function j403(){ if(++n<=3) throw new Error('boom'+n); },0);
      await new Promise(r=>setTimeout(r,300)); const f0=cc.director.getTotalFrames();
      await new Promise(r=>setTimeout(r,1000)); const f1=cc.director.getTotalFrames();
      cc.eventManager.addCustomListener('j403ev',()=>{throw new Error('ev boom')});
      try{cc.eventManager.dispatchCustomEvent('j403ev')}catch(e){}
      cc.game.onLoopError=orig;
      return {errs, f0, f1, n, inD:cc.eventManager._inDispatch, locked:cc.director.getScheduler()._updateHashLocked, hook:orig===Game.onLoopError};
    })()`);
    ok("game gắn hook onLoopError", r1.hook, r1);
    ok("3 khung lỗi đều tới hook, streak 1..3", r1.errs && r1.errs.length === 3 && /#1$/.test(r1.errs[0]), r1.errs);
    ok("vòng khung chạy tiếp sau lỗi", r1.f1 - r1.f0 > 20 && r1.n > 3, r1);
    ok("scheduler không kẹt khoá", r1.locked === false, r1);
    ok("listener ném lỗi không kẹt _inDispatch", r1.inD === 0, r1);
    await ev(`window.__j403mark=1; try{sessionStorage.removeItem('j403_reload')}catch(e){}; Game.LOOP_RELOAD_STREAK=30;
      cc.director.getRunningScene().schedule(function(){ throw new Error('persist'); },0); 1`);
    await sleep(4500);
    const r2 = await ev(`({mark: window.__j403mark, rel: sessionStorage.getItem('j403_reload')})`);
    ok("lỗi kéo dài ⇒ tự tải lại trang (1 lần, có mốc chống lặp)", r2.mark === undefined && !!r2.rel, r2);
  } catch (e) { console.log("FAIL exception " + (e && e.stack)); fail++; }
  chrome.kill(); console.log(fail ? "T403 FAIL " + fail : "T403 ALL PASS"); process.exit(fail ? 1 : 0);
})();
