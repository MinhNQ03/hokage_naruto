// J343 — tuyết 3 lớp: đo ms/khung (JS + render) có/không tuyết ở density 60 và 90, chụp 2 ảnh cách 0,5 s.
//   node work/tools/click/scenarios/j343_snow_perf.js --slot 64 --shots work/tools/reports/J343
const path = require("path"), fs = require("fs");
const lib = require("../lib"), openMod = require("../open"), common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function adminTune(c, key, value) {
  const base = "http://127.0.0.1:" + c.admin;
  const lg = await fetch(base + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "click_owner", password: "click-owner-pass" }) });
  const ck = (lg.headers.getSetCookie ? lg.headers.getSetCookie() : []).map((x) => x.split(";")[0]).join("; ");
  await fetch(base + "/api/tunables", { method: "POST", headers: { "content-type": "application/json", cookie: ck }, body: JSON.stringify({ key, value, reason: "J343" }) });
  await sleep(1200);
}
async function relogin(c, acc) {
  await lib.nav(c).get("/reload"); await sleep(3500);
  const r = await lib.loginBrowser(c, acc, { server: acc.server || 1, reload: false });
  if (!r.ok) throw new Error("login: " + r.why);
  await sleep(9000); await openMod.closeAll(c); await sleep(900);
}
const HOOK = "(function(){try{var O=window.__j343o;if(!O)O=window.__j343o={ds:cc.director.drawScene,rr:cc.renderer.rendering};var D=cc.director,R=cc.renderer;D.drawScene=O.ds;R.rendering=O.rr;var S=window.__j343={rec:null};" +
  "D.drawScene=function(){var t0=performance.now(),r=O.ds.apply(this,arguments);if(S.rec)S.rec.js.push(performance.now()-t0);return r;};" +
  "R.rendering=function(){var t0=performance.now(),r=O.rr.apply(this,arguments);if(S.rec)S.rec.rend.push(performance.now()-t0);return r;};" +
  "S.start=function(){S.rec={js:[],rend:[]};return 1;};" +
  "S.stop=function(){var o=S.rec;S.rec=null;function a(x){var s=0;for(var i=0;i<x.length;i++)s+=x[i];return x.length?+(s/x.length).toFixed(2):null;}return {n:o.js.length,js:a(o.js),rend:a(o.rend)};};" +
  "return 1;}catch(e){return String(e)}})()";
(async () => {
  const { c, acc, shots, result } = await common.prepare({ name: "j343", fixture: { lv: 70, heroes: [10010, 10020, 10030], heroLv: 70 } });
  const ev = async (js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
  const out = {};
  async function measure(tag) {
    await ev(HOOK); await ev("window.__j343.start()"); await sleep(5000);
    out[tag] = await ev("window.__j343.stop()"); console.log(tag + " " + JSON.stringify(out[tag]));
  }
  for (const d of (process.env.SHOT_ONLY ? [60] : [60, 90])) {
    await adminTune(c, "season.density", d); await adminTune(c, "season.overlay", 0);
    await adminTune(c, "season.theme", 1); await relogin(c, acc);
    if (!process.env.SHOT_ONLY) await measure("on_" + d);
    if (d === 60) { await lib.shot(c, path.join(shots, "snow_60_a.png")); await sleep(500); await lib.shot(c, path.join(shots, "snow_60_b.png")); }
    if (process.env.SHOT_ONLY) process.exit(0);
    await adminTune(c, "season.theme", 0); await relogin(c, acc);
    await measure("off_" + d);
  }
  for (const d of [60, 90]) console.log("DELTA d" + d + " js=" + (out["on_" + d].js - out["off_" + d].js).toFixed(2) + " rend=" + (out["on_" + d].rend - out["off_" + d].rend).toFixed(2));
  fs.writeFileSync(path.join(shots, "perf.json"), JSON.stringify(out, null, 1));
  process.exit(0);
})().catch((e) => { console.log("FAIL " + e.stack); process.exit(1); });
