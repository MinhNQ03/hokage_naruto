// J424 — ĐO LAG trận Tháp mở rộng (báo 27/11: id 152 s2, id 25 s1 "tháp 3 lag lắm").
// A/B cùng đội 6 ninja (top của id 152): tháp 10 tầng 21 (đối chứng) vs tháp 13 tầng 134/139 (nơi họ kẹt).
// Đo: ms tải trận (requestBattle → FightScene chạy), khoảng cách khung (rAF thật), JS drawScene + render,
// số khung > 50 ms / > 100 ms, số node cây cảnh lúc đỉnh.
//   bash work/tools/click/env.sh up 71 && node work/tools/click/scenarios/j424_tower_lag.js --slot 71 --shots <dir>
const path = require("path"), fs = require("fs");
const lib = require("../lib"), openMod = require("../open"), common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TEAM = process.env.TEAM || "10710,10030,10610,10230,10870,11020";
const CASES = (process.env.CASES || "10:20,13:138").split(",").map((s) => s.split(":").map(Number));

const HOOK = "(function(){try{var D=cc.director,R=cc.renderer;var O=window.__j424o;if(!O)O=window.__j424o={ds:D.drawScene,rr:R.rendering};D.drawScene=O.ds;R.rendering=O.rr;" +
  "var S=window.__j424={rec:null,last:0};" +
  "D.drawScene=function(){var t0=performance.now();if(S.rec){if(S.last)S.rec.gap.push(t0-S.last);S.last=t0;}var r=O.ds.apply(this,arguments);if(S.rec){S.rec.js.push(performance.now()-t0);}return r;};" +
  "R.rendering=function(){var t0=performance.now(),r=O.rr.apply(this,arguments);if(S.rec)S.rec.rend.push(performance.now()-t0);return r;};" +
  "S.start=function(){S.rec={js:[],rend:[],gap:[],nodes:0};S.last=0;return 1;};" +
  "S.nodes=function(){var n=0;(function w(x){n++;var c=x.getChildren?x.getChildren():[];for(var i=0;i<c.length;i++)w(c[i]);})(cc.director.getRunningScene());if(S.rec&&n>S.rec.nodes)S.rec.nodes=n;return n;};" +
  "S.stop=function(){var o=S.rec;S.rec=null;if(!o)return null;function a(x){var s=0;for(var i=0;i<x.length;i++)s+=x[i];return x.length?+(s/x.length).toFixed(2):null;}" +
  "function p(x,q){var y=x.slice().sort(function(a,b){return a-b});return y.length?+y[Math.floor(y.length*q)].toFixed(1):null;}" +
  "function c(x,t){var n=0;for(var i=0;i<x.length;i++)if(x[i]>t)n++;return n;}" +
  "return {frames:o.gap.length,gapAvg:a(o.gap),gapP95:p(o.gap,0.95),gapMax:p(o.gap,0.999),over50:c(o.gap,50),over100:c(o.gap,100),js:a(o.js),jsP95:p(o.js,0.95),jsMax:p(o.js,0.999),rend:a(o.rend),rendP95:p(o.rend,0.95),nodes:o.nodes};};" +
  "return 1;}catch(e){return String(e)}})()";

const SCENE = "(function(){var s=cc.director.getRunningScene();return (typeof FightScene!=='undefined'&&s instanceof FightScene)?'fight':'other';})()";
const FIND_EMB = `(function(){ try { var v=null,e=null;
  (function walk(n){ if(!n||!n.getChildren)return; if(typeof NOEndTowerView!=='undefined'&&n instanceof NOEndTowerView)v=n;
    if(typeof NoEndEmbattleView!=='undefined'&&n instanceof NoEndEmbattleView)e=n;
    var cs=n.getChildren(); for(var i=0;i<cs.length;i++)walk(cs[i]); })(cc.director.getRunningScene());
  if(!e&&v){ v.toChallenge(); return {opened:1, next:v._startId+v._data.layer+1}; }
  if(!e) return {error:'no view'};
  e.requestBattle(); window.__j424t0=performance.now(); return {battle:1, army:(e.army_arr||[]).length};
} catch(err){ return {error:String(err)}; } })()`;

(async () => {
  const noEnd = {};
  for (const [d, l] of CASES) noEnd[d] = { layer: l, max_layer: l, chest: 0 };
  const { c, shots, result } = await common.prepare({
    name: "j424_tower_lag",
    fixture: { lv: 90, gold: 2e6, stone: 2e4, vip: 8, heroes: TEAM, heroLv: Number(process.env.HERO_LV || 80), heroQ: Number(process.env.HERO_Q || 16), noEnd },
  });
  const ev = async (js) => ((await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))) || {}).value;
  const out = {};
  for (const [d, l] of CASES) {
    const tag = "d" + d + "_L" + (l + 1);
    await openMod.closeAll(c); await sleep(800);
    const op = await openMod.open(c, d === 10 ? "noend" : "noendex" + d, { timeout: 20000 });
    await sleep(1500);
    const o1 = await ev(FIND_EMB); await sleep(2500);
    await ev(HOOK); await ev("window.__j424.start()");
    const o2 = await ev(FIND_EMB);
    let loadMs = null;
    for (let i = 0; i < 120; i++) { if ((await ev(SCENE)) === "fight") { loadMs = Math.round(await ev("performance.now()-window.__j424t0")); break; } await sleep(100); }
    const load = await ev("window.__j424.stop()");
    await ev("window.__j424.start()");
    let maxNodes = 0;
    for (let i = 0; i < 40 && (await ev(SCENE)) === "fight"; i++) { maxNodes = Math.max(maxNodes, (await ev("window.__j424.nodes()")) || 0); await sleep(1000); }
    if (shots) await lib.shot(c, path.join(shots, tag + ".png")).catch(() => {});
    const fight = await ev("window.__j424.stop()");
    out[tag] = { open: !!(op && op.ok), o1, o2, loadMs, load, fight, maxNodes };
    console.log(tag + " " + JSON.stringify(out[tag]));
    for (let i = 0; i < 40 && (await ev(SCENE)) === "fight"; i++) await sleep(1000);
    await sleep(2000);
  }
  if (shots) fs.writeFileSync(path.join(shots, "perf.json"), JSON.stringify(out, null, 1));
  const M = fs.readFileSync(path.join(__dirname, "..", "logs", String(c.slot), "mock.log"), "utf8");
  const n = (re) => (M.match(re) || []).length;
  console.log("COUNT before=" + n(/<- BeforeNoEndTowerFight/g) + " after=" + n(/<- AfterNoEndTowerFight/g) + " ferr=" + n(/"k":"ferr"/g));
  const probs = await common.problems(c);
  console.log("problems " + JSON.stringify(probs.slice(0, 3)));
  process.exit(0);
})().catch((e) => { console.log("FAIL " + (e && e.stack || e)); process.exit(1); });
