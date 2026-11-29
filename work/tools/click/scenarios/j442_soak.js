// J442 — SOAK bộ nhớ web: lặp trận Tháp Vô Cực (đường pid 21 đánh nhiều trước khi đen màn 29/11) trên slot đã đăng nhập,
// sau mỗi vòng gc() (cần PLAYER_CHROME_FLAGS="--js-flags=--expose-gc") rồi đo heap JS, ảnh theo nhóm, node, số trận.
//   node work/tools/click/scenarios/j442_soak.js --slot 1 --n 20 [--out file.jsonl]
const fs = require("fs");
const lib = require("../lib"), openMod = require("../open");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i < 0 ? d : process.argv[i + 1]; };
const c = lib.cfg(Number(arg("slot", 1))), N = Number(arg("n", 20)), OUT = arg("out", "");
const ev = async (js) => { const r = (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js), 60000)) || {}; return r.error ? { __err: r.error } : r.value; };
const SCENE = "(function(){var s=cc.director.getRunningScene();if(!s)return 'none';if(typeof FightScene!=='undefined'&&s instanceof FightScene){var e=0;(function w(n){if(typeof FightEndView!=='undefined'&&n instanceof FightEndView)e=1;var ch=n.getChildren();for(var i=0;i<ch.length;i++)w(ch[i]);})(s);return e?'fightend':'fight';}return s.__className||'other';})()";
const FIND_EMB = `(function(){ try { var v=null,e=null;
  (function walk(n){ if(!n||!n.getChildren)return; if(typeof NOEndTowerView!=='undefined'&&n instanceof NOEndTowerView)v=n;
    if(typeof NoEndEmbattleView!=='undefined'&&n instanceof NoEndEmbattleView)e=n;
    var cs=n.getChildren(); for(var i=0;i<cs.length;i++)walk(cs[i]); })(cc.director.getRunningScene());
  if(!e&&v){ v.toChallenge(); return 'opened'; }
  if(!e) return 'noview';
  e.requestBattle(); return 'battle';
} catch(err){ return 'ERR '+err; } })()`;
const MEASURE = "(function(){try{if(typeof gc==='function'){gc();gc();}var r=WebMem.report();var m=performance.memory;r.heapExact=+(m.usedJSHeapSize/1048576).toFixed(1);" +
  "var lc=0,lj=0;for(var k in cc.loader.cache){if(!cc.loader.cache.hasOwnProperty(k))continue;lc++;if(/\\.json$/.test(k))lj++;}r.loaderN=lc;r.loaderJson=lj;" +
  "r.texTotal=0;for(var g in r.tex)r.texTotal+=r.tex[g];r.useN=Object.keys(DragonBonesNode.texGC._use).length;" +
  "try{r.listeners=0;var L=EventDispatcher.shared()._listeners||EventDispatcher.shared().listeners;for(var q in L)r.listeners+=(L[q]&&L[q].length)||0;}catch(e){}" +
  "try{r.sched=0;var hs=cc.director.getScheduler()._hashForTimers;r.sched=(hs&&hs.length)||Object.keys(cc.director.getScheduler()._hashForTimers||{}).length;}catch(e){}" +
  "return r;}catch(e){return {err:String(e)}}})()";
(async () => {
  for (let it = 0; it < N; it++) {
    const t0 = Date.now();
    await openMod.closeAll(c); await sleep(500);
    await openMod.open(c, "noend", { timeout: 20000 }).catch(() => null);
    await sleep(1500);
    let st = await ev(FIND_EMB); await sleep(2000);
    if (st === "opened") st = await ev(FIND_EMB);
    let sc = "", seen = 0;
    for (let i = 0; i < 300; i++) { sc = await ev(SCENE); if (sc === "fight" && !seen) { seen = 1; await ev("BattleManager.shared().setSpeed(3),1"); } if (sc === "fightend") break; await sleep(500); }
    await ev("(function(){Loading.loadRes(res_main,function(){cc.director.runScene(new MainScene())});return 1})()");
    for (let i = 0; i < 60; i++) { if ((await ev(SCENE)) === "MainScene" || (await ev("cc.director.getRunningScene() instanceof MainScene"))) break; await sleep(500); }
    await sleep(3000);
    const m = await ev(MEASURE);
    const row = Object.assign({ it, st, end: sc, sec: Math.round((Date.now() - t0) / 1000) }, m);
    console.log(JSON.stringify({ it, st, end: sc, sec: row.sec, heap: m.heapExact, tex: Math.round(m.texTotal || 0), eff: m.tex && m.tex.eff, char: m.tex && m.tex.char, texN: m.texN, useN: m.useN, gc: m.texGcN, nodes: m.nodes, loaderN: m.loaderN, json: m.loaderJson, lis: m.listeners, sched: m.sched, err: m.err }));
    if (OUT) fs.appendFileSync(OUT, JSON.stringify(row) + "\n");
  }
  process.exit(0);
})().catch((e) => { console.log("FAIL " + (e && e.stack || e)); process.exit(1); });
