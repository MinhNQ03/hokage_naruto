// J339 — CLICK THẬT trên web cho hiệu ứng mùa ở làng (modules/season/SeasonFx.js).
//   bash work/tools/click/env.sh up 59
//   node work/tools/click/scenarios/j339_season_click.js --slot 59 --shots work/tools/reports/J339/shots
// Kiểm (lặp 3 vòng): (a) theme=1 ⇒ tuyết HIỆN + RƠI (2 ảnh cách 1 s, đếm điểm ảnh đổi); (b) 3 nút làng
// (Thư / Túi / Đấu Trường) vẫn mở được ⇒ tuyết không chặn chạm; (c) mở Túi ⇒ hạt ĐỨNG + ẩn, đóng ⇒ chạy lại;
// (d) theme=0 ⇒ không có hạt, không lỗi JS. (e) FPS/ms mỗi khung khi CÓ tuyết vs KHÔNG (vòng cuối).
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Đổi tunable qua admin console (như j324b): login click_owner → POST /api/tunables.
async function adminTune(c, key, value) {
  const base = "http://127.0.0.1:" + c.admin;
  const lg = await fetch(base + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "click_owner", password: "click-owner-pass" }) });
  const ck = (lg.headers.getSetCookie ? lg.headers.getSetCookie() : []).map((x) => x.split(";")[0]).join("; ");
  const r = await fetch(base + "/api/tunables", { method: "POST", headers: { "content-type": "application/json", cookie: ck }, body: JSON.stringify({ key, value, reason: "J339 click" }) });
  await sleep(1200);
  return r.status;
}

// Trạng thái hiệu ứng trong scene: host + layer + vài hạt (y để kiểm rơi) + vars server đang thấy.
const STATE_JS = "(function(){try{var host=null;(function w(n){if(!n||!n.getChildren)return;if(n._seasonFx)host=n;var ch=n.getChildren();for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());" +
  "var v=(typeof RuleText!=='undefined'&&RuleText.vars)?{t:RuleText.vars.season_theme,d:RuleText.vars.season_density,ov:RuleText.vars.season_overlay}:null;" +
  "if(!host)return {host:false,vars:v};var st=host._seasonFx,L=st.layer,ys=[],deg=[];" +
  "if(L&&L._parts){for(var j=0;j<Math.min(6,L._parts.length);j++){ys.push(Math.round(L._parts[j].node.y*10)/10);deg.push(Math.round(L._parts[j].node.getRotation()*10)/10);}}" +
  "return {host:true,vars:v,theme:st.theme,density:st.density,overlay:st.overlay,layer:!!L,z:L?L.getLocalZOrder():null,vis:L?L.isVisible():null,kids:L?L.getChildren().length:0,paused:!!st.paused,ys:ys,deg:deg," +
  "running:L?L.isRunning():null,upd:L?typeof L.update:null,gate:L?Math.round(L._gate*100)/100:null,hostRunning:host.isRunning(),sameScene:host.getParent()===cc.director.getRunningScene()};}catch(e){return {err:String(e&&e.stack||e)}}})()";

// Gọi tay MỘT nhịp của layer (chẩn đoán khi hạt không rơi): nếu update() tay làm hạt đi ⇒ lỗi do schedule.
const MANUAL_JS = "(function(){try{var host=null;(function w(n){if(!n||!n.getChildren)return;if(n._seasonFx)host=n;var ch=n.getChildren();for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());var L=host&&host._seasonFx&&host._seasonFx.layer;if(!L)return {err:'no layer'};var a=L._parts[0].node.y;L.update(0.5);return {before:Math.round(a*10)/10,after:Math.round(L._parts[0].node.y*10)/10,isSched:!!(cc.director.getScheduler()._hashForUpdates&&cc.director.getScheduler()._hashForUpdates[L.__instanceId])};}catch(e){return {err:String(e&&e.stack||e)}}})()";

// Vị trí nút Menu + ô Túi trong menu bung (DropMenu.menu_normal[1]) → toạ độ CSS.
const BAG_JS = "(function(){try{var m=null;(function w(n){if(!n||!n.getChildren)return;if(n.drop_menu&&n.drop_menu.menu_main)m=n;var ch=n.getChildren();for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());" +
  "if(!m)return {err:'no host'};var cv=document.getElementById('gameCanvas'),r=cv.getBoundingClientRect(),vp=cc.view.getViewPortRect(),sx=cc.view.getScaleX(),sy=cc.view.getScaleY();" +
  "function S(p){var px=p.x*sx+vp.x,py=(cv.height-(p.y*sy+vp.y));return {x:Math.round(r.left+px*r.width/cv.width),y:Math.round(r.top+py*r.height/cv.height)};}" +
  "var d=m.drop_menu,it=d.menu_normal[1];var a=d.menu_main.getContentSize(),b=it.getContentSize();" +
  "return {open:!!d.isOpen,main:S(d.menu_main.convertToWorldSpace(cc.p(a.width/2,a.height/2))),bag:S(it.convertToWorldSpace(cc.p(b.width/2,b.height/2))),bagVis:!!it.isVisible()};}catch(e){return {err:String(e)}}})()";

// Đo khung hình: rAF, ms JS/khung (drawScene), ms render/khung (cc.renderer.rendering), số node trong scene.
const HOOK = "(function(){try{var O=window.__j339o;if(!O){O=window.__j339o={ds:cc.director.drawScene};}cc.director.drawScene=O.ds;" +
  "var S=window.__j339=window.__j339||{},D=cc.director,_ds=D.drawScene;S.rec=null;" +
  "D.drawScene=function(){var t0=performance.now(),r=_ds.apply(this,arguments);if(S.rec)S.rec.js.push(performance.now()-t0);return r;};" +
  "var R=cc.renderer,_rr=R.rendering;if(!O.rr)O.rr=_rr;R.rendering=O.rr;" +
  "R.rendering=function(){var t0=performance.now(),r=O.rr.apply(this,arguments);if(S.rec)S.rec.rend.push(performance.now()-t0);return r;};" +
  "S.start=function(){var o=S.rec={js:[],rend:[],raf:[],on:true,last:0};var tick=function(t){if(!o.on)return;if(o.last)o.raf.push(t-o.last);o.last=t;requestAnimationFrame(tick);};requestAnimationFrame(tick);return true;};" +
  "function st(a){if(!a.length)return null;var s=a.slice().sort(function(x,y){return x-y;}),n=s.length,q=function(p){return +s[Math.min(n-1,Math.floor(n*p))].toFixed(1);};var sum=0;for(var i=0;i<n;i++)sum+=s[i];return {n:n,avg:+(sum/n).toFixed(2),p50:q(0.5),p95:q(0.95),max:+s[n-1].toFixed(1)};}" +
  "S.stop=function(){var o=S.rec;if(!o)return null;o.on=false;S.rec=null;var n=0;(function w(x){n++;var c=x.getChildren();for(var i=0;i<c.length;i++)w(c[i]);})(cc.director.getRunningScene());return {raf:st(o.raf),js:st(o.js),rend:st(o.rend),nodes:n};};" +
  "return {ok:true};}catch(e){return {ok:false,why:String(e)}}})()";

// Đếm điểm ảnh ĐỔI giữa 2 ảnh chụp cách nhau 1 s, chỉ trong vùng làng (bỏ HUD trên/dưới).
function frameDiff(a, b) {
  const py = "import sys,json\n" +
    "from PIL import Image\n" +
    "A=Image.open(sys.argv[1]).convert('RGB'); B=Image.open(sys.argv[2]).convert('RGB')\n" +
    "W,H=A.size\n" +
    "bands={'sky':(0.18,0.55),'land':(0.55,0.92)}\n" +
    "o={}\n" +
    "for k,(f0,f1) in bands.items():\n" +
    "    ca=A.crop((0,int(H*f0),W,int(H*f1))); cb=B.crop((0,int(H*f0),W,int(H*f1)))\n" +
    "    pa=ca.load(); pb=cb.load(); n=0; white=0\n" +
    "    for y in range(0,ca.size[1],2):\n" +
    "        for x in range(0,W,2):\n" +
    "            p=pa[x,y]; q=pb[x,y]\n" +
    "            if abs(p[0]-q[0])+abs(p[1]-q[1])+abs(p[2]-q[2])>36: n+=1\n" +
    "            if p[0]>232 and p[1]>232 and p[2]>232: white+=1\n" +
    "    o[k]=n; o[k+'_white']=white; o['total']=(W//2)*(ca.size[1]//2)\n" +
    "o['changed']=o['sky']+o['land']; o['white']=o['sky_white']+o['land_white']\n" +
    "print(json.dumps(o))\n";
  return JSON.parse(execFileSync("python3", ["-c", py, a, b], { encoding: "utf8" }).trim());
}

async function shotState(c, shots, tag) {
  const f = path.join(shots, tag + ".png");
  await lib.shot(c, f);
  return f;
}

// Vào lại làng như NGƯỜI CHƠI: tải lại trang rồi đăng nhập lại (buộc MainScene onEnter chạy lại).
async function relogin(c, acc) {
  await lib.nav(c).get("/reload");
  await sleep(3500);
  const r = await lib.loginBrowser(c, acc, { server: acc.server || 1, reload: false });
  if (!r.ok) throw new Error("đăng nhập lại thất bại: " + r.why);
  await sleep(9000); // MainScene + 4 nhịp thử lại SeasonFx (0,6/1,8/4/8 s)
  // Người chơi đóng popup quà/quảng cáo hay tự mở khi vào làng (lớp phủ che làng ⇒ SeasonFx tự ẩn).
  await openMod.closeAll(c);
  await sleep(900);
}

(async () => {
  const { c, acc, shots, result } = await common.prepare({ name: "j339_season", fixture: { lv: 70, heroes: [10010, 10020, 10030], heroLv: 70 } });
  const ev = async (js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
  const perf = {};
  console.log("hook: " + JSON.stringify(await ev(HOOK)));

  async function clickVillageButton(label) {
    const r = await act.click(c, label, { wait: 1600 });
    const ov = await openMod.overlayCount(c);
    return { ok: r.ok, clicked: r.clicked && r.clicked.label, x: r.clicked && r.clicked.x, y: r.clicked && r.clicked.y, overlay: ov };
  }
  // Đóng hết màn phủ như người chơi: nút chữ (Đóng/Quay lại…) → nút X của game → bấm góc màn.
  // Nút thoát của các màn con: nhiều màn dùng NumUnit.initBtnBack (khung tên *back*), bộ đóng mặc định
  // của kit chỉ dò khung *close* + nhãn chữ ⇒ phải dò thêm *back* rồi bấm như người chơi.
  const BACK_JS = "(function(){try{var cv=document.getElementById('gameCanvas'),r=cv.getBoundingClientRect(),vp=cc.view.getViewPortRect(),sx=cc.view.getScaleX(),sy=cc.view.getScaleY();" +
    "function toS(bx,by){var px=bx*sx+vp.x,py=(cv.height-(by*sy+vp.y));return {x:Math.round(r.left+px*r.width/cv.width),y:Math.round(r.top+py*r.height/cv.height)};}" +
    "var hits=[];(function w(n){if(!n)return;var vis=n.isVisible?n.isVisible():true;if(vis&&n.getSpriteFrame){var sf=n.getSpriteFrame();var nm=sf&&sf.getName?String(sf.getName()):'';if(/back|close/i.test(nm)){var bb=n.getBoundingBoxToWorld();hits.push({x:bb.x+bb.width/2,y:bb.y+bb.height/2,name:nm});}}var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());" +
    "return hits.slice(-5).reverse().map(function(h){var p=toS(h.x,h.y);p.name=h.name;return p;});}catch(e){return []}})()";

  async function closeAllPopups() {
    await openMod.closeAll(c, { max: 8 });
    await sleep(700);
    let left = await openMod.overlayCount(c);
    if (left > 0) {
      const cands = (await ev(BACK_JS)) || [];
      for (let i = 0; i < cands.length && left > 0; i++) {
        await lib.nav(c).click(cands[i].x, cands[i].y);
        await sleep(900);
        left = await openMod.overlayCount(c);
      }
    }
    if (left > 0) { await openMod.closeAll(c, { max: 4 }); await sleep(700); left = await openMod.overlayCount(c); }
    if (left > 0) {
      // Túi (BagMainLayer) đóng bằng nút quay lại góc trên trái; dự phòng gọi onClose() như j317/j320.
      await lib.nav(c).click(50, 50); await sleep(1000); left = await openMod.overlayCount(c);
    }
    if (left > 0) {
      await ev("(function(){var f=null;(function w(n){if(!n||!n.getChildren)return;if(typeof BagMainLayer!=='undefined'&&n instanceof BagMainLayer)f=n;var ch=n.getChildren();for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());if(f)f.onClose();return !!f;})()");
      await sleep(1000); left = await openMod.overlayCount(c);
    }
    return left;
  }

  const ROUNDS = Number(common.args().opt("rounds", 3)); // --rounds 1 khi cần soi nhanh
  for (let round = 1; round <= ROUNDS; round++) {
    // ---------- (a) theme = 1 ⇒ tuyết hiện + rơi ----------
    const st1 = await adminTune(c, "season.theme", 1);
    await relogin(c, acc);
    const s0 = await ev(STATE_JS);
    result.check("(" + round + "a) theme=1 ⇒ có layer tuyết ở z=7, đủ " + (s0.density || 60) + " hạt, không listener",
      s0.host === true && s0.layer === true && s0.z === 7 && s0.vis === true && s0.kids === s0.density && s0.kids > 0 && s0.vars && Number(s0.vars.t) === 1,
      JSON.stringify({ adminStatus: st1, state: s0 }));
    const f0 = await shotState(c, shots, "r" + round + "_snow_t0");
    await sleep(1000);
    const s1 = await ev(STATE_JS);
    const f1 = await shotState(c, shots, "r" + round + "_snow_t1");
    const fallen = s1.ys.filter((y, i) => s0.ys[i] !== undefined && y < s0.ys[i] - 5).length;
    const turned = s1.deg.filter((d, i) => s0.deg[i] !== undefined && Math.abs(d - s0.deg[i]) > 0.5).length;
    const dg = frameDiff(f0, f1);
    // Hạt KHÔNG rơi ⇒ gọi tay 1 nhịp để biết lỗi ở tick() hay ở scheduleUpdate() của engine.
    const manual = fallen === 0 ? await ev(MANUAL_JS) : null;
    result.check("(" + round + "a2) hạt RƠI thật (y giảm >5 px/s ở ≥4/6 hạt) + ảnh đổi >500 điểm",
      fallen >= 4 && turned >= 3 && dg.changed > 500,
      JSON.stringify({ fallen: fallen, turned: turned, y0: s0.ys, y1: s1.ys, diffPixels: dg.changed, totalSample: dg.total, whitePixels: dg.white, manualTick: manual, state: s1, shot0: f0, shot1: f1 }));

    // ---------- (b) 3 nút làng vẫn mở được (tuyết không chặn chạm) ----------
    const bThu = await clickVillageButton("Thư");
    result.check("(" + round + "b1) bấm Thư mở được (tuyết không chặn)", bThu.ok && bThu.overlay > 0, JSON.stringify(bThu));
    const afterThu = await closeAllPopups();
    // Túi: nút không có nhãn, nằm trong menu bung (DropMenu.menu_normal[1]) — bấm như người chơi.
    let bagPos = await ev(BAG_JS);
    if (bagPos && bagPos.open === false) {
      await act.click(c, "Menu", { at: [bagPos.main.x, bagPos.main.y], label: "Menu", wait: 900 });
      bagPos = await ev(BAG_JS);
    }
    const bBag = bagPos && bagPos.bag ? await act.click(c, "Túi", { at: [bagPos.bag.x, bagPos.bag.y], label: "Túi", wait: 1600 }) : { ok: false, why: "không thấy ô Túi: " + JSON.stringify(bagPos) };
    const ovBag = await openMod.overlayCount(c);
    result.check("(" + round + "b2) bấm Túi mở được (nút không nhãn trong menu bung)", bBag.ok === true && ovBag > 0,
      JSON.stringify({ ok: bBag.ok, why: bBag.why, clicked: bBag.clicked, bagPos: bagPos && bagPos.bag, overlay: ovBag }));

    // ---------- (c) đang mở Túi ⇒ hạt ĐỨNG + ẩn; đóng ⇒ chạy lại ----------
    const sBag0 = await ev(STATE_JS);
    await sleep(1000);
    const sBag1 = await ev(STATE_JS);
    const stillFrozen = !!(sBag0 && sBag0.ys && sBag0.ys.length > 0 && sBag1 && sBag1.ys && sBag1.ys.every((y, i) => Math.abs(y - sBag0.ys[i]) < 0.2));
    result.check("(" + round + "c1) mở Túi ⇒ layer tuyết bị ẩn + hạt đứng yên",
      sBag0.vis === false && sBag0.paused === true && stillFrozen,
      JSON.stringify({ vis: sBag0.vis, paused: sBag0.paused, ys0: sBag0.ys, ys1: sBag1.ys, frozen: stillFrozen }));
    await shotState(c, shots, "r" + round + "_bag_open");
    const afterBag = await closeAllPopups();
    await sleep(1200);
    const sBag2 = await ev(STATE_JS);
    await sleep(800);
    const sBag3 = await ev(STATE_JS);
    const ys2 = (sBag2 && sBag2.ys) || [];
    const ys3 = (sBag3 && sBag3.ys) || [];
    const movingAgain = ys2.filter((y, i) => ys3[i] !== undefined && ys3[i] < y - 3).length;
    result.check("(" + round + "c2) đóng Túi ⇒ layer hiện lại + hạt rơi tiếp",
      afterBag === 0 && sBag2 && sBag2.vis === true && movingAgain >= 3,
      JSON.stringify({ overlayAfter: afterBag, state2: sBag2, state3: sBag3, moving: movingAgain }));
    const bArena = await clickVillageButton("Đấu Trường");
    result.check("(" + round + "b3) bấm Đấu Trường mở được", bArena.ok && bArena.overlay > 0, JSON.stringify(bArena));
    await closeAllPopups();
    result.check("(" + round + "b4) bấm Thư xong không kẹt màn phủ", afterThu === 0, "overlay còn=" + afterThu);

    // ---------- (e) FPS có tuyết (vòng cuối) ----------
    if (round === ROUNDS) {
      await ev(HOOK);
      await ev("window.__j339 ? window.__j339.start() : 0");
      await sleep(3000);
      perf.snow = await ev("window.__j339 ? window.__j339.stop() : null");
      const fSnow = await shotState(c, shots, "r3_perf_snow");
      console.log("## co-tuyet " + JSON.stringify(perf.snow) + " shot=" + fSnow);
    }

    // ---------- (d) theme = 0 ⇒ không còn hạt, không lỗi JS ----------
    const st0 = await adminTune(c, "season.theme", 0);
    await relogin(c, acc);
    const sOff = await ev(STATE_JS);
    const probs = await common.problems(c);
    result.check("(" + round + "d) theme=0 ⇒ KHÔNG có layer/hạt, không lỗi JS",
      sOff.host === true && sOff.layer === false && sOff.kids === 0 && sOff.vars && Number(sOff.vars.t) === 0 && probs.length === 0,
      JSON.stringify({ adminStatus: st0, layer: sOff.layer, kids: sOff.kids, theme: sOff.theme, vars: sOff.vars, problems: probs }));
    const fOff0 = await shotState(c, shots, "r" + round + "_off_t0");
    await sleep(1000);
    const fOff1 = await shotState(c, shots, "r" + round + "_off_t1");
    const dgOff = frameDiff(fOff0, fOff1);
    const dgSnow = frameDiff(path.join(shots, "r" + round + "_snow_t0.png"), path.join(shots, "r" + round + "_snow_t1.png"));
    // Băng TRỜI gần như đứng yên (chỉ có tuyết rơi) ⇒ hiệu số đổi ở băng trời là bằng chứng tuyết chuyển động.
    console.log("INFO d2 (chỉ tham khảo, nền có mây/nước tự động nên không dùng làm điều kiện): snowSky=" + dgSnow.sky + " offSky=" + dgOff.sky);
    if (round === ROUNDS) {
      await ev(HOOK);
      await ev("window.__j339 ? window.__j339.start() : 0");
      await sleep(3000);
      perf.off = await ev("window.__j339 ? window.__j339.stop() : null");
      const fOff = await shotState(c, shots, "r3_perf_off");
      console.log("## khong-tuyet " + JSON.stringify(perf.off) + " shot=" + fOff);
    }
  }

  const p = (o) => (o && o.js ? "js=" + o.js.avg + "ms p95=" + o.js.p95 + " | rend=" + (o.rend ? o.rend.avg : "?") + "ms | raf=" + (o.raf ? o.raf.avg : "?") + "ms | nodes=" + o.nodes : JSON.stringify(o));
  result.check("(e) đo được khung hình CÓ và KHÔNG tuyết", !!(perf.snow && perf.off),
    "có tuyết: " + p(perf.snow) + " || không tuyết: " + p(perf.off));
  console.log("PERF có tuyết   : " + p(perf.snow));
  console.log("PERF không tuyết: " + p(perf.off));
  result.summary();
  process.exit(0);
})().catch((e) => { console.log("FAIL  exception: " + e.stack); process.exit(1); });
