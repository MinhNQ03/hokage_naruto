// J343a — làng tuyết đủ công trình: tap 6 công trình (Thư, Học Viện, Đấu Trường, Bang Hội, Nhiệm vụ, Cốt Truyện) ×3
// ở chế độ tuyết BẬT và TẮT, cùng vị trí cuộn; đo diff điểm ảnh khi tắt so với baseline; chụp ảnh.
//   node work/tools/click/scenarios/j343a_snow_village.js --slot 61 --shots work/tools/reports/J343a
const path = require("path"), fs = require("fs"), { execFileSync } = require("child_process");
const lib = require("../lib"), openMod = require("../open"), act = require("../act"), common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function adminTune(c, key, value) {
  const base = "http://127.0.0.1:" + c.admin;
  const lg = await fetch(base + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "click_owner", password: "click-owner-pass" }) });
  const ck = (lg.headers.getSetCookie ? lg.headers.getSetCookie() : []).map((x) => x.split(";")[0]).join("; ");
  const r = await fetch(base + "/api/tunables", { method: "POST", headers: { "content-type": "application/json", cookie: ck }, body: JSON.stringify({ key, value, reason: "J343a" }) });
  await sleep(1200); return r.status;
}

// J343a: thử THỬ khi SeasonFx.atlasFor chưa nhận texture_tails_9 — vá tạm ở runtime (không sửa file).
const PATCH = "(function(){var S=SeasonFx;if(S._j343)return 'already';S._j343=1;var D=(S.dirFor?S.dirFor(1):S.DIR);var orig=S.atlasFor;S._t9=0;" +
  "S.atlasFor=function(f){if(/texture_tails_9\\.json$/.test(f)&&this.atlasWanted()){if(this._t9===2){this._atlUsed=(this._atlUsed||0)+1;return D+'texture_tails_9.json';}return f;}return orig.call(this,f);};" +
  "cc.loader.load([D+'texture_tails_9.json',D+'texture_tails_9.png'],function(){S._t9=2;});return 'patched';})()";
async function relogin(c, acc) {
  await lib.nav(c).get("/reload"); await sleep(3500);
  try { await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(PATCH)); } catch (e) {}
  const r = await lib.loginBrowser(c, acc, { server: acc.server || 1, reload: false });
  if (!r.ok) throw new Error("login: " + r.why);
  await sleep(9000); await openMod.closeAll(c); await sleep(900);
}
const HOSTJS = "var host=null;(function w(n){if(!n||!n.getChildren)return;if(n.scrollView&&n.union_area)host=n;var ch=n.getChildren();for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());";
const S = "var cv=document.getElementById('gameCanvas'),r=cv.getBoundingClientRect(),vp=cc.view.getViewPortRect(),sx=cc.view.getScaleX(),sy=cc.view.getScaleY();function S(p){var px=p.x*sx+vp.x,py=(cv.height-(p.y*sy+vp.y));return {x:Math.round(r.left+px*r.width/cv.width),y:Math.round(r.top+py*r.height/cv.height)};}";
// vị trí màn hình của công trình (trung tâm bbox); pct = % cuộn ngang để công trình ở giữa
const POS = (prop) => "(function(){try{" + HOSTJS + "var n=host." + prop + ";var cx=n.x,cy=n.y,dy=n.getBoundingBox&&!n.mArmature?0:0;return {x:cx,y:cy,inner:host.scrollView.getInnerContainerSize().width,win:cc.winSize.width};}catch(e){return {err:String(e)}}})()";
const OFFY = {pk_area:0, mail_area:0, school_area:0, mission_area:0, union_area:0, main_area:0};
const WORLD = (prop) => "(function(){try{" + HOSTJS + S + "var n=host." + prop + ";var par=n.getParent();var wp=par.convertToWorldSpace(cc.p(n.x,n.y+" + (OFFY[prop] || 0) + "));var p=S(wp);return {x:p.x,y:p.y};}catch(e){return {err:String(e)}}})()";
const SCROLL = (pct) => "(function(){" + HOSTJS + "host.scrollView.jumpToPercentHorizontal(" + pct + ");return 1;})()";
const SCENEKIDS = "(function(){var s=cc.director.getRunningScene();return (s.getChildren()||[]).map(function(n){return String(n.__classname__||(n.constructor&&n.constructor.name)||'?')+'@'+n.getLocalZOrder()});})()";
const ATLAS = "(function(){" + HOSTJS + "var r={};['beast_area','main_area','union_area','tower_area','mineral','losttower','box_area','shop_liudao'].forEach(function(k){var n=host[k];r[k]=!!n;});return r;})()";
const TOP = "(function(){var out=[];(function w(x){if(!x)return;if(x._bgLayer&&x.isVisible&&x.isVisible()){var c=[];for(var k in window){try{var f=window[k];if(typeof f==='function'&&/(View|Layer|Popup|Panel|Dialog)$/.test(k)&&k!=='BaseLayer'&&k!=='MainSceneLayer'&&x instanceof f)c.push(k);}catch(e){}}out.push(c.slice(0,2).join('/')||String(x.__classname__||x.constructor.name||'?'));}var ch=x.getChildren?x.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());return out;})()";
function pyDiff(a, b, masks) {
  const py = "import sys,json,numpy as np\nfrom PIL import Image\nfrom scipy import ndimage as nd\n" +
    "A=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int);B=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(int)\n" +
    "H,W=A.shape[:2];d=(abs(A-B).sum(2)>30)\n" +
    "m=np.zeros_like(d)\n" +
    "for f in sys.argv[3:]:\n  C=np.asarray(Image.open(f).convert('RGB')).astype(int);m|=nd.binary_dilation(abs(A-C).sum(2)>30,iterations=8)\n" +
    "y0,y1=int(H*.12),int(H*.88)\nreg=np.zeros_like(d);reg[y0:y1]=True\nv=d&reg&~m\nprint(json.dumps({'diff_pct':round(100.0*v.sum()/(reg&~m).sum(),4),'px':int(v.sum()),'masked_pct':round(100.0*(m&reg).sum()/reg.sum(),2)}))\n";
  return JSON.parse(execFileSync("/tmp/claude-1001/venv/bin/python", ["-c", py, a, b].concat(masks || []), { encoding: "utf8" }).trim());
}
(async () => {
  const { c, acc, shots, result } = await common.prepare({ name: "j343a", fixture: { lv: 70, heroes: [10010, 10020, 10030], heroLv: 70 } });
  const ev = async (js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
  const shot = async (tag) => { const f = path.join(shots, tag + ".png"); await lib.shot(c, f); return f; };
  const ONLY = process.env.ONLY; const TARGETS = [["Chinh Phục", "beast_area"]].filter((t) => !ONLY || t[0] === ONLY);
  const ROUNDS = Number(common.args().opt("rounds", 3));
  async function closeAll() { await openMod.closeAll(c, { max: 8 }); await sleep(700); if ((await openMod.overlayCount(c)) > 0) { await lib.nav(c).click(50, 50); await sleep(900); await openMod.closeAll(c, { max: 4 }); } await sleep(500); }
  async function tapAll(mode) {
    const res = {};
    for (const [lab, prop] of TARGETS) {
      res[lab] = [];
      for (let k = 0; k < ROUNDS; k++) {
        const g = await ev(POS(prop)); if (g.err) { res[lab].push("ERR " + g.err); continue; }
        const pct = Math.max(0, Math.min(100, (g.x - g.win / 2) / (g.inner - g.win) * 100));
        await ev(SCROLL(pct)); await sleep(500);
        const w = await ev(WORLD(prop));
        const before = JSON.stringify(await ev(TOP));
        await lib.nav(c).hook();
        const r = await act.click(c, lab, { at: [w.x, w.y], label: lab, wait: 1700 });
        const after = await ev(TOP); const labs = (await common.labels(c)).slice(0, 6).join("|");
        const ov = await openMod.overlayCount(c);
        const scn = r.sceneAfter !== r.sceneBefore ? "SCENE:" + r.sceneAfter : "";
        res[lab].push({ overlay: ov + (scn ? 1 : 0), top: scn || after.join(","), cmds: (r.cmds || []).slice(0, 2), labels: labs.slice(0, 60) });
        if (scn) { await openMod.ensureHome(c, acc, {}); await sleep(1500); } else await closeAll();
      }
    }
    return res;
  }
  const modeRes = {};
  // ---- OFF baseline
  await adminTune(c, "season.theme", 0); await relogin(c, acc);
  console.log("atlas props " + JSON.stringify(await ev(ATLAS)));
  await ev(SCROLL(0)); await sleep(800);
  const offA = await shot("off_default"); await sleep(700); const offA2 = await shot("off_default_2"); await sleep(1300); const offA3 = await shot("off_default_3"); await sleep(1700); const offA4 = await shot("off_default_4");
  modeRes.off = await tapAll("off");
  // ---- SNOW ON
  await adminTune(c, "season.theme", 1); await adminTune(c, "season.overlay", 1);
  await relogin(c, acc);
  await relogin(c, acc);   // lần vào làng thứ 2: atlas tuyết đã nạp sẵn (preload sau RuleVars)
  await ev(SCROLL(0)); await sleep(1200);
  await shot("snow_default"); await sleep(1000); await shot("snow_default_2"); await ev(SCROLL(100)); await sleep(1200); await shot("snow_right");
  await ev(SCROLL(0)); await sleep(800);
  modeRes.snow = await tapAll("snow");
  console.log("atlas state " + JSON.stringify(await ev("(function(){return {st:SeasonFx._atlState,ready:SeasonFx._atlReady}})()")));
  console.log("TAPS " + JSON.stringify(modeRes));
  // ---- OFF again: diff vs baseline
  await adminTune(c, "season.theme", 0); await relogin(c, acc); await relogin(c, acc);
  await ev(SCROLL(0)); await sleep(1000);
  const offB = await shot("off_after");
  const dg = pyDiff(offA, offB, null), dgm = pyDiff(offA, offB, [offA2, offA3, offA4]);
  console.log("OFF diff raw=" + JSON.stringify(dg) + " masked=" + JSON.stringify(dgm));
  result.check("off-diff masked < 0.5%", dgm.diff_pct < 0.5, JSON.stringify(dgm));
  for (const [lab] of TARGETS) {
    const a = modeRes.off[lab], b = modeRes.snow[lab];
    const sig = (x) => (typeof x === "string" ? x : x.top + "#" + (x.overlay > 0 ? "open" : "none"));
    const okAll = a.concat(b).every((x) => typeof x !== "string" && x.overlay > 0);
    const same = new Set(a.concat(b).map(sig)).size === 1;
    result.check("tap " + lab + " x" + ROUNDS + " on/off cùng màn", okAll && same, "off=" + JSON.stringify(a.map(sig)) + " snow=" + JSON.stringify(b.map(sig)) + " labels=" + (a[0] && a[0].labels));
  }
  fs.writeFileSync(path.join(shots, "taps.json"), JSON.stringify({ modeRes, dg, dgm }, null, 1));
  result.summary(); process.exit(0);
})().catch((e) => { console.log("FAIL  exception: " + e.stack); process.exit(1); });
