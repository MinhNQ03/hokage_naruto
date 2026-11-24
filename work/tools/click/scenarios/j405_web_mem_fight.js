// (khung từ t391) J391 — skin Haku phải hiện ở MỌI chế độ (trước chỉ PvP: Hero.clone làm rơi skinWear) + tuyết rơi khi đòn THẬT trúng
// (trước gọi với action.target = đơn vị dữ liệu ⇒ không hiện). KHÔNG ép gọi SkinHitSnow: chỉ đếm lượt nổ tự nhiên.
//   node work/tools/click/scenarios/t391_skin_pve.js --slot 41 --shots work/tools/reports/T391/shots
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const fixture = require("../fixture");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
async function endLabels(c) { return (await common.labels(c)); }
const CONFIRM_AT = `(function(){ var cf=null; (function w(n,d){ if(cf||!n||d>8) return; if(typeof Confirm!=='undefined' && n instanceof Confirm){ cf=n; return; } var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0);
  if(!cf||!cf._ensureBtn) return null;
  var cv=document.getElementById('gameCanvas'), r=cv.getBoundingClientRect(), vp=cc.view.getViewPortRect(), sx=cc.view.getScaleX(), sy=cc.view.getScaleY();
  var bb=cf._ensureBtn.getBoundingBoxToWorld(); var px=(bb.x+bb.width/2)*sx+vp.x, py=cv.height-((bb.y+bb.height/2)*sy+vp.y);
  return {x:Math.round(r.left+px*r.width/cv.width), y:Math.round(r.top+py*r.height/cv.height)}; })()`;
const IN_FIGHT = `(function(){ var sc=cc.director.getRunningScene(); return (typeof FightScene!=='undefined' && sc instanceof FightScene)?1:0; })()`;
const END_STATE = `(function(){ var m=null; (function w(n,d){ if(m||!n||d>6) return; if(typeof FightEndView!=='undefined'&&n instanceof FightEndView){ m=n; return; }
  var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0);
  if(!m||!m._autoBtn) return null; var col=m._autoBtn.getColor(), ncol=m._nextBtn.getColor();
  return { chapter:m.chapter_id, nextId:m._nextId, auto:NextStage.auto, autoLabel:String(m._autoBtn._lbl.getString()), autoGrey:col.r<200,
           nextGrey:ncol.r<200, tip:String(m._autoTip.getString()), ws:cc.director.getWinSize() }; })()`;
const GO_ARROW = `(function(){ var sc=cc.director.getRunningScene(); if(!(sc instanceof FightScene)) return null; var W=cc.director.getWinSize().width, hit=null;
  (function w(n,d){ if(hit||!n||d>8) return; if(n.isVisible&&n.isVisible()&&n.getBoundingBoxToWorld&&n.getContentSize){ var cs=n.getContentSize();
    if(Math.abs(cs.width-103)<6&&Math.abs(cs.height-82)<6){ var bb=n.getBoundingBoxToWorld(); if(bb.x>W*0.75){ hit=bb; return; } } }
    var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(sc,0);
  if(!hit) return null;
  var cv=document.getElementById('gameCanvas'), r=cv.getBoundingClientRect(); var vp=cc.view.getViewPortRect(), sx=cc.view.getScaleX(), sy=cc.view.getScaleY();
  var px=(hit.x+hit.width/2)*sx+vp.x, py=cv.height-((hit.y+hit.height/2)*sy+vp.y);
  return { x: Math.round(r.left+px*r.width/cv.width), y: Math.round(r.top+py*r.height/cv.height) }; })()`;

const FAIL_STATE = `(function(){ var m=null; (function w(n,d){ if(m||!n||d>6) return; if(typeof FightEndView!=='undefined'&&n instanceof FightEndView){ m=n; return; } var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0); return !!(m && !m._autoBtn); })()`;
async function endLabels(c) { return (await common.labels(c)); }

// Đánh tới khi hiện màn kết thúc: bấm mũi tên "tiếp" mỗi khi nó xuất hiện. Trả "win" | "lose" | "timeout".
async function playToEnd(c, ms) {
  const end = Date.now() + (ms || 150000);
  while (Date.now() < end) {
    const st = await ev(c, END_STATE);
    if (st) return "win";
    if (await ev(c, FAIL_STATE)) { await sleep(1500); if (!(await ev(c, END_STATE)) && (await ev(c, FAIL_STATE))) return "lose"; }
    const labs = await endLabels(c);
    if (labs.some((t) => /Dữ liệu/.test(t)) && !st) { await sleep(800); const s2 = await ev(c, END_STATE); return s2 ? "win" : "lose"; }
    const a = await ev(c, GO_ARROW);
    if (a) await act.click(c, "", { at: [a.x, a.y], label: "mũi tên tiếp", wait: 500 });
    else {
      // Hội thoại cốt truyện (FightDialog) chờ chạm: bấm giữa khung như người chơi.
      const dlg = await ev(c, "(function(){ var f=false; (function w(n,d){ if(f||!n||d>6) return; if(typeof FightDialog!=='undefined'&&n instanceof FightDialog){ f=true; return; } var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0); return f; })()");
      if (dlg) await act.click(c, "", { at: [560, 330], label: "hội thoại", wait: 400 });
      else await sleep(700);
    }
  }
  return "timeout";
}

const CSS = "var cv=document.getElementById('gameCanvas'), r=cv.getBoundingClientRect(), vp=cc.view.getViewPortRect(), sx=cc.view.getScaleX(), sy=cc.view.getScaleY(); function css(bb){ var px=(bb.x+bb.width/2)*sx+vp.x, py=cv.height-((bb.y+bb.height/2)*sy+vp.y); return {x:Math.round(r.left+px*r.width/cv.width), y:Math.round(r.top+py*r.height/cv.height)}; }";
const withEmb = (body) => `(function(){ ${CSS} var e=null; (function w(n,d){ if(e||!n||d>8) return; if(n instanceof FightEmbattleView){ e=n; return; } var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0); if(!e) return null; ${body} })()`;
const EMB_POS = withEmb(`return { start: css(e.start_btn.getBoundingBoxToWorld()) };`);
const EMB_HEROES = withEmb(`return (e.hero_arr||[]).map(function(h,i){ var q=css(h.getBoundingBoxToWorld()); q.on=!!(h._chosenImg&&h._chosenImg.isVisible()); q.id=Number(e._curHeroes&&e._curHeroes[i]?e._curHeroes[i].id:0); return q; });`);
const ARMY_N = withEmb(`return e.army_arr.length;`);
const GO_POS = `(function(){ ${CSS} var g=null; (function w(n,d){ if(g||!n||d>8) return; if(n instanceof FightGoView){ g=n; return; } var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0); if(!g||!g.btn_next) return null; return css(g.btn_next.getBoundingBoxToWorld()); })()`;
const MAP_OPEN = "typeof MapMainLayer!=='undefined' && !!(function(){var m=null;(function w(n,d){if(m||!n||d>8)return;if(n instanceof MapMainLayer){m=n;return}var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i],d+1)})(cc.director.getRunningScene(),0);return m})()";
const stageJs = (id) => `(function(){ ${CSS} var out=null; (function w(n){ if(out||!n) return; if(n.tab===${Number(id)}&&n.getBoundingBoxToWorld){ out=css(n.getBoundingBoxToWorld()); return; } var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i]); })(cc.director.getRunningScene()); return out; })()`;


// Đếm lượt tuyết TỰ NHIÊN: bọc burst (gọi hàm gốc), ghi số bông tăng thêm sau mỗi lượt.
const HOOK_SNOW = `(function(){ window.__sn={calls:0,ok:0,max:0}; if(!SkinHitSnow.__h){ var o=SkinHitSnow.burst; SkinHitSnow.burst=function(){ window.__sn.calls++; var a=SkinHitSnow.aliveCount(); var r=o.apply(this,arguments); if(SkinHitSnow.aliveCount()>a) window.__sn.ok++; window.__sn.max=Math.max(window.__sn.max,SkinHitSnow.aliveCount()); return r; }; SkinHitSnow.__h=1; } return 1; })()`;
const HAKU_IN_FIGHT = `(function(){ try{ var arr=cc.director.getRunningScene().layer._characterLayer.getAllCharacters()||[], o=null;
  arr.forEach(function(c){ var h=c&&c.data&&c.data.hero; if(h&&(String(h.config&&h.config.id)=='10190'||String(h.id)=='10190'||Math.floor(Number(h.id)%100000)==10190)) o={skin:h.skinWear, model:Hero.getModelId(h)}; });
  return o||{none:arr.map(function(c){return c.data&&c.data.hero&&c.data.hero.id}).join(',')}; }catch(e){ return {err:String(e)}; } })()`;

// J405 — web dọn ảnh model (DragonBonesNode.texGC) + âm thanh (WebMem) trong TRẬN THẬT: ép dọn mỗi lần đổi màn
// (ngân sách 24 MB, KEEP 0), đánh liên tiếp nhiều ải bằng nút "Ải tiếp" KHÔNG tải lại trang, mỗi trận kiểm không
// node nào trên màn dùng ảnh đã bị dọn/chưa nạp; về làng kiểm lại; không lỗi JS.
//   node work/tools/click/scenarios/j405_web_mem_fight.js --slot 7 --shots work/tools/reports/J405/shots
const TEX_BAD = `(function(){ var bad=[], n=0; (function w(nd,d){ if(!nd||d>40) return; var t=nd._texture;
  if(t&&t.url&&nd.isVisible&&nd.isVisible()){ n++; if(!t.isLoaded()||(t.url.indexOf('res/character/')===0&&cc.textureCache.getTextureForKey(t.url)!==t)) bad.push(t.url); }
  var ch=nd._children; if(ch) for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0);
  return {n:n, bad:bad.slice(0,5), nbad:bad.length}; })()`;
const NEXT_POS = `(function(){ ${CSS} var m=null; (function w(n,d){ if(m||!n||d>6) return; if(typeof FightEndView!=='undefined'&&n instanceof FightEndView){ m=n; return; } var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0);
  if(!m||!m._nextBtn||!m._nextId) return null; return css(m._nextBtn.getBoundingBoxToWorld()); })()`;
(async () => {
  const T0 = Date.now(), CAP = 9 * 60000;                 // trần cứng 9 phút
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 7));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  require("fs").mkdirSync(shots, { recursive: true });
  const result = new lib.Result("j405_web_mem_fight");
  const nav = lib.nav(c);
  const acc = await fixture.build(Object.assign({ slot: c.slot, out: path.join(shots, "acc.json") }, common.BASE_FIXTURE,
    { lv: 60, gold: 1000000, stone: 10000, sp: 900, vip: 8, guide: "done", heroes: "10190,10070,10010,10030,10020", heroLv: 60 }));
  await nav.get("/reload"); await sleep(4000);
  const home = await openMod.ensureHome(c, acc, {});
  result.check("đăng nhập", home.ok, home.why || "");
  if (!home.ok) throw new Error("home: " + home.why);
  await ev(c, "(function(){window.__err=0; window.addEventListener('error',function(){window.__err++}); var o=cc.game.onLoopError; cc.game.onLoopError=function(e,s){window.__err++; return o&&o(e,s)}; DragonBonesNode.texGC.BUDGET=(" + (process.argv.includes('--nogc') ? '1e15' : '24*1048576') + "); DragonBonesNode.texGC.KEEP_MS=0; WebMem.FX_BUDGET=4*1048576; WebMem.FX_KEEP_MS=0; return 1;})()");
  await openMod.open(c, "home", {});
  const labNode = await act.findLabel(c, "Cốt Truyện");
  await act.click(c, "", { at: [labNode.x, labNode.y - 38], label: "Cốt Truyện", wait: 3500 });
  const sp = await ev(c, stageJs(50011));
  if (sp) await act.click(c, "", { at: [sp.x, sp.y], label: "ải 50011", wait: 3000 });
  const go = await ev(c, GO_POS);
  if (go) await act.click(c, "", { at: [go.x, go.y], label: "vào ải", wait: 3000 });
  let fights = 0, badTotal = 0;
  for (let k = 0; k < 6 && Date.now() - T0 < CAP; k++) {
    const already = await lib.waitFor(async () => (Number(await ev(c, IN_FIGHT)) === 1 ? 1 : null), "đã vào trận (Ải tiếp)", k ? 8000 : 1500, 400);
    if (!already) {
      const emb = await lib.waitFor(async () => { const e = await ev(c, EMB_POS); if (e) return e;
        const g2 = await ev(c, GO_POS); if (g2) await act.click(c, "", { at: [g2.x, g2.y], label: "vào ải", wait: 2500 }); return null; }, "màn chọn đội", 20000, 600);
      if (!emb) { result.check("trận " + (k + 1) + ": có màn chọn đội", false, ""); break; }
      const hs = (await ev(c, EMB_HEROES)) || [];
      for (const h of hs.filter((x) => !x.on).slice(0, 5)) await act.click(c, "", { at: [h.x, h.y], label: "chọn ninja " + h.id, wait: 500 });
      if (k === 0) result.check("đội có ninja", ((await ev(c, EMB_HEROES)) || []).some((x) => x.on), "");
      await act.click(c, "", { at: [emb.start.x, emb.start.y], label: "Chiến", wait: 1500 });
      const cfd = await ev(c, CONFIRM_AT);
      if (cfd) await act.click(c, "", { at: [cfd.x, cfd.y], label: "OK", wait: 1500 });
    }
    const inF = await lib.waitFor(async () => (Number(await ev(c, IN_FIGHT)) === 1 ? 1 : null), "trận", 25000, 400);
    if (!inF) { result.check("trận " + (k + 1) + ": vào trận", false, ""); break; }
    await sleep(3000);
    const tb = (await ev(c, TEX_BAD)) || { nbad: -1, n: 0 };
    badTotal += tb.nbad;
    result.check("trận " + (k + 1) + ": mọi node trên màn có ảnh hợp lệ (" + tb.n + " node ảnh)", tb.nbad === 0 && tb.n > 20, JSON.stringify(tb));
    await lib.shot(c, path.join(shots, "fight_" + (k + 1) + ".png"));
    await act.setTimeScale(c, 4);
    const r = await playToEnd(c, 150000);
    await act.setTimeScale(c, 1);
    fights++;
    if (r !== "win") { await lib.shot(c, path.join(shots, "end_" + (k + 1) + "_" + r + ".png")); result.check("trận " + (k + 1) + " thắng", false, r + " " + JSON.stringify(await ev(c, "(function(){var sc=cc.director.getRunningScene();return {scene:sc&&sc.__className||'', frames:cc.director.getTotalFrames()}})()"))); break; }
    const nx = await ev(c, NEXT_POS);
    if (!nx) break;
    await act.click(c, "", { at: [nx.x, nx.y], label: "Ải tiếp", wait: 2500 });
    await lib.shot(c, path.join(shots, "after_next_" + (k + 1) + ".png"));
  }
  const g = await ev(c, "({tex:DragonBonesNode.texGC.released, fx:WebMem.fxReleased, mem:WebMem.report()})");
  result.check("đánh ≥4 trận liên tiếp không tải lại trang", fights >= 4, "fights=" + fights);
  result.check("bộ dọn THẬT SỰ chạy trong trận thật (ảnh dọn > 0)", g.tex > 0, JSON.stringify(g));
  const errs = await ev(c, "window.__err");
  await openMod.ensureHome(c, acc, {});
  await sleep(2500);
  const th = (await ev(c, TEX_BAD)) || { nbad: -1, n: 0 };
  result.check("về làng: mọi node có ảnh hợp lệ", th.nbad === 0 && th.n > 20, JSON.stringify(th));
  await lib.shot(c, path.join(shots, "village_after.png"));
  const bad = (await common.problems(c)).filter((x) => !/404 .*\.mp3$/.test(x));
  result.check("không lỗi JS (window.onerror + vòng khung)", errs === 0 && bad.length === 0, "err=" + errs + " " + bad.slice(0, 3).join(" | "));
  console.log("INFO " + JSON.stringify(g));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI: " + (e && e.stack || e)); process.exit(1); });
