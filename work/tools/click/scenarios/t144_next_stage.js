// T144 — màn thắng cốt truyện: nút "Ải tiếp" + "Auto ải"; màn đăng nhập không còn con mắt.
// Luồng (click thật): bản đồ → ải 1 → chọn đội 3 ninja → nút "Chiến": popup "đội chưa đủ 5" (bấm OK) → đánh → THẮNG
// → "Ải tiếp" KHÔNG hỏi lại, ải 2 chạy luôn với ĐÚNG đội đó (BeforeFight.heroids khớp) → "Ải tiếp" ×2 LIỀN (ải 3→4)
// → bật x3 + "Auto ải" → tự vào ≥ 4 ải kế (50015→50018), mỗi lần chuyển cảnh kiểm timeScale + rác FightEndView
// → GM hạ thể lực < cost_sp → Auto tự TẮT (xám).
//   node work/tools/click/scenarios/t144_next_stage.js --slot 21 --shots <dir> [--wide]
// Cỡ ảnh: mặc định 1136x657 (cửa sổ Chrome của kit). Khung 1884x867: `PLAYER_CHROME_FLAGS="--window-size=1884,970" bash env.sh up <slot>` rồi chạy với --wide (chỉ đổi tên ảnh).
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const fixture = require("../fixture");

const HEROES = [10010, 10020, 10030, 10040, 10250];
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Ghi mọi gói BeforeFight client GỬI (Netty.sendPackage) — chỉ ghi rồi gọi hàm gốc.
const HOOK_BF = `(function(){ var n=Netty.shared(); window.__bf=window.__bf||[];
  if(!n.__bfHooked){ var o=n.sendPackage; n.sendPackage=function(cmd,p){ try{ if(String(cmd)==='BeforeFight') window.__bf.push({cmd:String(cmd),p:p}); }catch(e){} return o.apply(this,arguments); }; n.__bfHooked=1; }
  return !!n.__bfHooked; })()`;
const TAKE_BF = `(function(){ var a=window.__bf||[]; return a; })()`;
// J149: popup xác nhận (Confirm — NumUnit.confirm, z=200) đang hiện? → trả toạ độ nút OK để bấm.
const CONFIRM_AT = `(function(){ var cf=null; (function w(n,d){ if(cf||!n||d>8) return; if(typeof Confirm!=='undefined' && n instanceof Confirm){ cf=n; return; } var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0);
  if(!cf||!cf._ensureBtn) return null;
  var cv=document.getElementById('gameCanvas'), r=cv.getBoundingClientRect(), vp=cc.view.getViewPortRect(), sx=cc.view.getScaleX(), sy=cc.view.getScaleY();
  var bb=cf._ensureBtn.getBoundingBoxToWorld(); var px=(bb.x+bb.width/2)*sx+vp.x, py=cv.height-((bb.y+bb.height/2)*sy+vp.y);
  return {x:Math.round(r.left+px*r.width/cv.width), y:Math.round(r.top+py*r.height/cv.height)}; })()`;
const TS = `(function(){ var s=cc.director.getScheduler(); return s.getTimeScale?s.getTimeScale():-1; })()`;
const IN_FIGHT = `(function(){ var sc=cc.director.getRunningScene(); return (typeof FightScene!=='undefined' && sc instanceof FightScene)?1:0; })()`;
// Loading.bg còn NẰM TRONG cảnh (z=200, swallowTouches) ⇒ nếu kẹt thì nuốt mọi cú chạm của màn đang mở.
const LOADING_STUCK = `(function(){ return !!(typeof Loading!=='undefined' && Loading.bg && Loading.bg.getParent && Loading.bg.getParent()); })()`;
// Rác còn sống của FightEndView (đếm TOÀN CỤC, không phụ thuộc 1 instance): node trong cảnh + timer của
// Scheduler + listener của EventDispatcher + timeScale + lớp phủ Loading. Sau khi vào trận mới cả 5 phải sạch.
const LEFTOVER = `(function(){ var o={fe:0, timers:0, listeners:0}; var FE=(typeof FightEndView!=='undefined')?FightEndView:null;
  var s=cc.director.getScheduler();
  (function w(n,d){ if(!n||d>10) return; if(FE&&n instanceof FE) o.fe++; var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0);
  var h=s._hashForTimers||{}; for(var k in h){ var t=h[k]&&(h[k].target||h[k]); if(FE&&t instanceof FE) o.timers++; }
  var km=(typeof EventDispatcher!=='undefined')?(EventDispatcher.shared().keyMap||{}):{};
  for(var e in km){ var L=km[e]||[]; for(var i=0;i<L.length;i++){ if(FE&&L[i].delegate instanceof FE) o.listeners++; } }
  o.ts=(s.getTimeScale?s.getTimeScale():-1);
  o.loading=!!(typeof Loading!=='undefined' && Loading.bg && Loading.bg.getParent && Loading.bg.getParent());
  return o; })()`;
// Lấy mẫu timeScale mỗi 60ms kèm "đang ở cảnh trận hay không" để chứng minh x3 không rò ra ngoài trận.
const TS_SAMPLER = `(function(){ window.__ts=[]; if(!window.__tsT){ window.__tsT=setInterval(function(){ try{ var s=cc.director.getScheduler(), sc=cc.director.getRunningScene();
  var f=(typeof FightScene!=='undefined' && sc instanceof FightScene)?1:0; window.__ts.push([f, s.getTimeScale?s.getTimeScale():-1]); if(window.__ts.length>400) window.__ts.shift(); }catch(e){} }, 60); } return !!window.__tsT; })()`;
const TS_REPORT = `(function(){ var a=window.__ts||[], o={n:a.length, nFight:0, nFight3:0, badOther:0, tsFight:[], tsOther:[]};
  for(var i=0;i<a.length;i++){ var f=a[i][0], v=a[i][1];
    if(f){ o.nFight++; if(v===3) o.nFight3++; if(o.tsFight.indexOf(v)<0) o.tsFight.push(v); }
    else { if(v!==1) o.badOther++; if(o.tsOther.indexOf(v)<0) o.tsOther.push(v); } }
  return o; })()`;
// Trạng thái màn thắng: nút + nhãn Auto + chữ đếm ngược.
const END_STATE = `(function(){ var m=null; (function w(n,d){ if(m||!n||d>6) return; if(typeof FightEndView!=='undefined'&&n instanceof FightEndView){ m=n; return; }
  var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0);
  if(!m||!m._autoBtn) return null; var col=m._autoBtn.getColor(), ncol=m._nextBtn.getColor();
  return { chapter:m.chapter_id, nextId:m._nextId, auto:NextStage.auto, autoLabel:String(m._autoBtn._lbl.getString()), autoGrey:col.r<200,
           nextGrey:ncol.r<200, tip:String(m._autoTip.getString()), ws:cc.director.getWinSize() }; })()`;
// Toạ độ CSS của mũi tên "Tiếp tục" (FightScene.goBtn) để click thật.
const GO_ARROW = `(function(){ var sc=cc.director.getRunningScene(); if(!(sc instanceof FightScene)) return null; var W=cc.director.getWinSize().width, hit=null;
  (function w(n,d){ if(hit||!n||d>8) return; if(n.isVisible&&n.isVisible()&&n.getBoundingBoxToWorld&&n.getContentSize){ var cs=n.getContentSize();
    if(Math.abs(cs.width-103)<6&&Math.abs(cs.height-82)<6){ var bb=n.getBoundingBoxToWorld(); if(bb.x>W*0.75){ hit=bb; return; } } }
    var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(sc,0);
  if(!hit) return null;
  var cv=document.getElementById('gameCanvas'), r=cv.getBoundingClientRect(); var vp=cc.view.getViewPortRect(), sx=cc.view.getScaleX(), sy=cc.view.getScaleY();
  var px=(hit.x+hit.width/2)*sx+vp.x, py=cv.height-((hit.y+hit.height/2)*sy+vp.y);
  return { x: Math.round(r.left+px*r.width/cv.width), y: Math.round(r.top+py*r.height/cv.height) }; })()`;

async function endLabels(c) { return (await common.labels(c)); }

// Đánh tới khi hiện màn kết thúc: bấm mũi tên "tiếp" mỗi khi nó xuất hiện. Trả "win" | "lose" | "timeout".
async function playToEnd(c, ms) {
  const end = Date.now() + (ms || 150000);
  while (Date.now() < end) {
    const st = await ev(c, END_STATE);
    if (st) return "win";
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

async function waitEndState(c, ms) {
  const end = Date.now() + (ms || 8000);
  while (Date.now() < end) { const s = await ev(c, END_STATE); if (s) return s; await sleep(400); }
  return null;
}
async function waitBF(c, n, ms) {
  const end = Date.now() + (ms || 15000);
  while (Date.now() < end) { const a = await ev(c, TAKE_BF); if (a && a.length >= n) return a; await sleep(400); }
  return (await ev(c, TAKE_BF)) || [];
}
// BeforeFight được GỬI trước khi FightScene ra đời (chờ server trả lời) ⇒ phải chờ cảnh trận mới đọc timeScale.
async function waitFight(c, ms) {
  const end = Date.now() + (ms || 25000);
  while (Date.now() < end) { if (Number(await ev(c, IN_FIGHT)) === 1) return true; await sleep(300); }
  return false;
}

(async () => {
  const { opt, flag } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 21));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  require("fs").mkdirSync(shots, { recursive: true });
  const tag = flag("wide") ? "wide" : "std";
  const result = new lib.Result("t144_next_stage");

  const acc = await fixture.build({ slot: c.slot, out: path.join(shots, "acc.json"), lv: 60, gold: 1000000, stone: 10000,
    sp: 900, vip: 8, guide: "done", heroes: HEROES.join(","), heroLv: 60 });
  const home = await openMod.ensureHome(c, acc, {});
  result.check("đăng nhập vào làng", home.ok, home.why || "");
  if (!home.ok) { result.summary(); process.exit(1); }
  await ev(c, HOOK_BF);

  // --- Ải 1: bản đồ → ải → chọn đội → đánh (cú bấm thật) ---
  await openMod.open(c, "home", {});
  // Nhãn nằm DƯỚI toà nhà: bấm ngay phía trên nhãn (cùng cách screen_nav.openBuilding).
  const labNode = await act.findLabel(c, "Cốt Truyện");
  await act.click(c, "", { at: [labNode.x, labNode.y - 38], label: "Cốt Truyện", wait: 3500 });
  result.check("mở bản đồ Cốt truyện", (await ev(c, "typeof MapMainLayer!=='undefined' && !!(function(){var m=null;(function w(n,d){if(m||!n||d>8)return;if(n instanceof MapMainLayer){m=n;return}var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i],d+1)})(cc.director.getRunningScene(),0);return m})()")), "");
  // Ải 50011: nút đầu tiên trên bản đồ — toạ độ lấy từ nút có tab==50011.
  const stagePos = await ev(c, `(function(){ var out=null; (function w(n){ if(out||!n) return; if(n.tab===50011&&n.getBoundingBoxToWorld){ var bb=n.getBoundingBoxToWorld();
    var cv=document.getElementById('gameCanvas'), r=cv.getBoundingClientRect(); var vp=cc.view.getViewPortRect(), sx=cc.view.getScaleX(), sy=cc.view.getScaleY();
    var px=(bb.x+bb.width/2)*sx+vp.x, py=cv.height-((bb.y+bb.height/2)*sy+vp.y); out={x:Math.round(r.left+px*r.width/cv.width),y:Math.round(r.top+py*r.height/cv.height)}; return; }
    var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i]); })(cc.director.getRunningScene()); return out; })()`);
  result.check("tìm thấy nút ải 50011", !!stagePos, JSON.stringify(stagePos));
  await act.click(c, "", { at: [stagePos.x, stagePos.y], label: "ải 50011", wait: 3000 });
  // Nút "vào" (mũi tên vàng) của FightGoView: nhãn không có ⇒ lấy qua sprite tên button_next*/arrow trong FightGoView.
  const goPos = await ev(c, `(function(){ var g=null; (function w(n,d){ if(g||!n||d>8) return; if(n instanceof FightGoView){ g=n; return; } var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0);
    if(!g||!g.btn_next) return null; var bb=g.btn_next.getBoundingBoxToWorld(); var cv=document.getElementById('gameCanvas'), r=cv.getBoundingClientRect(); var vp=cc.view.getViewPortRect(), sx=cc.view.getScaleX(), sy=cc.view.getScaleY();
    var px=(bb.x+bb.width/2)*sx+vp.x, py=cv.height-((bb.y+bb.height/2)*sy+vp.y); return {x:Math.round(r.left+px*r.width/cv.width),y:Math.round(r.top+py*r.height/cv.height)}; })()`);
  result.check("FightGoView có nút vào ải", !!goPos, JSON.stringify(goPos));
  await act.click(c, "", { at: [goPos.x, goPos.y], label: "vào ải", wait: 3000 });
  // Chọn đội: bấm 5 ninja đầu rồi nút Chiến (toạ độ lấy theo node: FightEmbattleView.start_btn + ô ninja).
  const embPos = await ev(c, `(function(){ var e=null; (function w(n,d){ if(e||!n||d>8) return; if(n instanceof FightEmbattleView){ e=n; return; } var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0);
    if(!e) return null; var cv=document.getElementById('gameCanvas'), r=cv.getBoundingClientRect(); var vp=cc.view.getViewPortRect(), sx=cc.view.getScaleX(), sy=cc.view.getScaleY();
    function css(bb){ var px=(bb.x+bb.width/2)*sx+vp.x, py=cv.height-((bb.y+bb.height/2)*sy+vp.y); return {x:Math.round(r.left+px*r.width/cv.width),y:Math.round(r.top+py*r.height/cv.height)}; }
    return { start: css(e.start_btn.getBoundingBoxToWorld()), n: e.hero_arr?e.hero_arr.length:0 }; })()`);
  console.log("INFO embattle: " + JSON.stringify(embPos));
  result.check("màn chọn đội mở", !!embPos, "");
  if (!embPos) { result.summary(); process.exit(1); }
  const heroXY = await ev(c, `(function(){ var e=null; (function w(n,d){ if(e||!n||d>8) return; if(n instanceof FightEmbattleView){ e=n; return; } var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0);
    var cv=document.getElementById('gameCanvas'), r=cv.getBoundingClientRect(); var vp=cc.view.getViewPortRect(), sx=cc.view.getScaleX(), sy=cc.view.getScaleY();
    return (e.hero_arr||[]).slice(0,5).map(function(h){ var bb=h.getBoundingBoxToWorld(); var px=(bb.x+bb.width/2)*sx+vp.x, py=cv.height-((bb.y+bb.height/2)*sy+vp.y); return {x:Math.round(r.left+px*r.width/cv.width),y:Math.round(r.top+py*r.height/cv.height)}; }); })()`);
  const ARMY_N = `(function(){ var e=null; (function w(n,d){ if(e||!n||d>8) return; if(n instanceof FightEmbattleView){ e=n; return; } var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0); return e?e.army_arr.length:-1; })()`;
  const armyN = async () => Number(await ev(c, ARMY_N));
  // J149 (LỖI 1, nửa "được hỏi"): đội 3 ninja — bấm chọn/bỏ đúng như người chơi cho tới khi đội = 3,
  // rồi bấm TAY nút "Chiến": popup "đội chưa đủ 5" PHẢI hiện, PHẢI bấm OK được và mới vào trận.
  const selXY = await ev(c, `(function(){ var e=null; (function w(n,d){ if(e||!n||d>8) return; if(n instanceof FightEmbattleView){ e=n; return; } var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0);
    if(!e) return [];
    var cv=document.getElementById('gameCanvas'), r=cv.getBoundingClientRect(); var vp=cc.view.getViewPortRect(), sx=cc.view.getScaleX(), sy=cc.view.getScaleY();
    return (e.hero_arr||[]).map(function(h){ var bb=h.getBoundingBoxToWorld(); var px=(bb.x+bb.width/2)*sx+vp.x, py=cv.height-((bb.y+bb.height/2)*sy+vp.y);
      return {x:Math.round(r.left+px*r.width/cv.width), y:Math.round(r.top+py*r.height/cv.height), on:!!(h._chosenImg&&h._chosenImg.isVisible())}; }); })()`);
  // bỏ từ CUỐI danh sách = bỏ 2 ninja yếu nhất ⇒ 3 ninja còn lại mạnh nhất, trận 3-ninja không lê thê
  for (const p of selXY.slice().reverse()) {
    const n = await armyN();
    if (n === 3) break;
    if ((n > 3 && p.on) || (n < 3 && !p.on)) await act.click(c, "", { at: [p.x, p.y], label: p.on ? "bỏ ninja" : "thêm ninja", wait: 500 });
  }
  const army0 = await armyN();
  result.check("đội hình 3 ninja (bấm tay) trước khi Chiến", army0 === 3, "army=" + army0);
  await ev(c, "window.__bf=[]; 1");
  await act.click(c, "", { at: [embPos.start.x, embPos.start.y], label: "Chiến", wait: 1200 });
  const cfd = await ev(c, CONFIRM_AT);
  result.check("bấm tay 'Chiến' với 3 ninja ⇒ hiện popup 'đội chưa đủ 5'", !!cfd, JSON.stringify(cfd));
  const bf0 = await ev(c, TAKE_BF);
  result.check("popup chặn đúng: chưa gửi BeforeFight khi chưa bấm OK", !bf0 || bf0.length === 0, "số gói=" + (bf0 ? bf0.length : 0));
  if (cfd) await act.click(c, "", { at: [cfd.x, cfd.y], label: "OK (popup)", wait: 1500 });
  const bf1 = await waitBF(c, 1, 20000);
  result.check("ải 1: client gửi BeforeFight 50011", bf1.length >= 1 && Number(bf1[0].p[0]) === 50011, JSON.stringify(bf1[0]));
  const team1 = bf1[0] && String(bf1[0].p[2]);
  result.check("ải 1: đội gửi lên đúng 3 ninja đã chọn", String(team1).split(",").length === 3, "đội=" + team1);
  await act.setTimeScale(c, 6);
  const r1 = await playToEnd(c, 220000);
  result.check("ải 1: thắng", r1 === "win", r1);
  await act.setTimeScale(c, 1);
  let st = await waitEndState(c);
  result.check("ải 1: màn thắng có 'Ải tiếp' + 'Auto ải' (Auto mặc định TẮT/xám)", !!st && st.nextId === 50012 && !st.nextGrey && st.autoGrey && /TẮT/.test(st.autoLabel), JSON.stringify(st));
  await sleep(2500);
  // Chứng minh phép đếm KHÔNG rỗng: ngay trên màn thắng phải thấy FightEndView sống + timer/listener của nó.
  const lvV = await ev(c, LEFTOVER);
  result.check("màn thắng: đếm được FightEndView đang sống (phép đếm không rỗng)", !!lvV && lvV.fe >= 1, JSON.stringify(lvV));
  await lib.shot(c, path.join(shots, "victory_" + tag + ".png"));

  // --- Ải tiếp: ải 2 chạy luôn với đúng đội (đội vẫn 3 ninja ⇒ KHÔNG được hỏi lại) ---
  await ev(c, "window.__bf=[]; 1");
  const nb = await act.click(c, "Ải tiếp", { byLabel: true, wait: 500 });
  result.check("bấm 'Ải tiếp'", !!nb.ok, nb.why || "");
  let pop2 = null, bf2 = [];
  for (let k = 0; k < 25; k++) {
    pop2 = await ev(c, CONFIRM_AT);
    if (pop2) break;
    bf2 = (await ev(c, TAKE_BF)) || [];
    if (bf2.length) break;
    await sleep(400);
  }
  result.check("'Ải tiếp' với 3 ninja: KHÔNG hiện popup 'đội chưa đủ 5'", !pop2, JSON.stringify(pop2));
  if (!bf2.length) bf2 = await waitBF(c, 1, 25000);
  result.check("ải 2: BeforeFight 50012 với CÙNG đội ải 1", bf2.length >= 1 && Number(bf2[0].p[0]) === 50012 && String(bf2[0].p[2]) === team1,
    "đội 1=" + team1 + " · gói=" + JSON.stringify(bf2[0] && bf2[0].p));
  const inF2 = await waitFight(c, 25000);
  const ts2 = Number(await ev(c, TS));
  result.check("trận ải 2: timeScale = 1 (chưa bật x3) — không mang 3x từ cảnh trước", inF2 && ts2 === 1, "ts=" + ts2 + " inFight=" + inF2);
  const lv2 = await ev(c, LEFTOVER);
  result.check("vào trận ải 2: 0 FightEndView cũ trong cảnh + không kẹt Loading.bg",
    !!lv2 && lv2.fe === 0 && lv2.loading === false, JSON.stringify(lv2));
  // tua đồng hồ của CHÍNH bộ test (không phải luật game) để trận 3 ninja không quá dài; trả về 1 ngay sau đó
  await act.setTimeScale(c, 6);
  const r2 = await playToEnd(c, 220000);
  await act.setTimeScale(c, 1);
  result.check("ải 2: thắng", r2 === "win", r2);
  st = await waitEndState(c);
  result.check("ải 2: màn thắng, ải tiếp = 50013", !!st && st.nextId === 50013, JSON.stringify(st));

  // --- Ải tiếp ×3 LIỀN (ải 2→3→4): mỗi lần vào ĐÚNG ải kế với ĐÚNG đội, không văng/không kẹt ---
  for (const id of [50013, 50014]) {
    await ev(c, "window.__bf=[]; 1");
    const nbk = await act.click(c, "Ải tiếp", { byLabel: true, wait: 500 });
    const bfk = await waitBF(c, 1, 30000);
    const gotk = bfk.length ? Number(bfk[0].p[0]) : 0;
    result.check("Ải tiếp (liền): vào ải " + id + " cùng đội", !!nbk.ok && gotk === id && String(bfk[0].p[2]) === team1,
      "đội 1=" + team1 + " · gói=" + JSON.stringify(bfk[0] && bfk[0].p));
    if (gotk !== id) break;
    await act.setTimeScale(c, 6);
    const rk = await playToEnd(c, 220000);
    await act.setTimeScale(c, 1);
    if (rk !== "win") { result.check("ải " + id + ": thắng", false, rk); break; }
    await waitEndState(c);
  }
  st = await waitEndState(c);
  result.check("sau 3 lần 'Ải tiếp': màn thắng ải 50014, ải tiếp = 50015", !!st && st.chapter === 50014 && st.nextId === 50015, JSON.stringify(st));

  // --- Auto ải: bật, chờ chuyền ≥ 3 ải ---
  await ev(c, "window.__bf=[]; 1");
  const au = await act.click(c, "Auto ải: TẮT", { byLabel: true, wait: 400 });
  result.check("bấm bật 'Auto ải'", !!au.ok, au.why || "");
  st = await ev(c, END_STATE);
  result.check("Auto ải: nhãn BẬT + có đếm ngược", !!st && st.auto && /BẬT/.test(st.autoLabel) && !st.autoGrey && /Vào ải sau/.test(st.tip), JSON.stringify(st));
  await lib.shot(c, path.join(shots, "auto_on_" + tag + ".png"));
  // J149 (LỖI 2): bật x3 đúng hàm của nút tốc độ (FightScene.js:440-448 gọi BattleManager.setSpeed) rồi
  // để Auto ải chạy LIÊN TIẾP ≥ 4 ải; sau mỗi lần chuyển cảnh kiểm: timeScale + rác của FightEndView cũ.
  await ev(c, "BattleManager.shared().setSpeed(3); 1");
  await ev(c, TS_SAMPLER);
  const chained = [];
  for (let k = 0; k < 4; k++) {
    const bf = await waitBF(c, chained.length + 1, 40000);
    const got = bf[chained.length];
    if (!got) break;
    chained.push(Number(got.p[0]));
    const inF = await waitFight(c, 25000);
    const tsk = Number(await ev(c, TS));
    result.check("ải " + got.p[0] + " (auto x3): timeScale trong trận = 3 (nhớ lựa chọn x3)", inF && tsk === 3, "ts=" + tsk + " inFight=" + inF);
    const lv = await ev(c, LEFTOVER);
    result.check("ải " + got.p[0] + " (auto x3): 0 FightEndView cũ trong cảnh + không kẹt Loading.bg",
      !!lv && lv.fe === 0 && lv.loading === false, JSON.stringify(lv));
    const r = await playToEnd(c);
    if (r !== "win") { result.check("ải " + got.p[0] + " (auto): thắng", false, r); break; }
    await waitEndState(c);
  }
  result.check("Auto ải x3 tự vào ≥ 4 ải liên tiếp (50015→50018)", chained.length >= 4 && chained[0] === 50015 && chained[3] === 50018, JSON.stringify(chained));
  const tsr = await ev(c, TS_REPORT);
  result.check("x3 KHÔNG rò ra ngoài trận (mọi mẫu ngoài cảnh trận đều timeScale 1)", !!tsr && tsr.badOther === 0 && tsr.nFight3 > 0, JSON.stringify(tsr));

  // --- Điều kiện dừng: hạ thể lực < cost_sp bằng console GM (đường thật), rồi để Auto tự chạy tới hết thể lực ---
  st = await waitEndState(c);
  result.check("đang ở màn thắng với Auto BẬT trước khi hạ thể lực", !!st && st.auto, JSON.stringify(st));
  // Ghim thể lực phía client NGAY khi màn thắng hiện ra: mock tự tính lại thể lực từ misc.spTime
  // (work/server/state.js staminaNow) nên giá trị admin/hạ xuống bị trả về sau vài giây, còn đồng hồ
  // "Vào ải sau 1.2s" thì hết trước — không ghim thì Auto kịp vào ải và test đo sai. Cổng chặn thật
  // vẫn là gamePlayer.sp < cost_sp trong FightGoView.onNext, giữ nguyên luật thể lực.
  await ev(c, "window.__pinSp = setInterval(function(){ gamePlayer.sp = 0; }, 30); 1");
  process.env.PGDATABASE = c.db || "ninja_test";
  process.env.PGOPTIONS = "-c search_path=" + c.schema + ",public";
  process.env.PGAPPNAME = process.env.PGAPPNAME || "click-kit-t144";
  const adjust = require(path.join(lib.WORK, "admin/api/adjust"));
  const spNow = Number(await ev(c, "gamePlayer.sp"));
  const adminId = Number((lib.dbSql(c, "SELECT id FROM admin_users ORDER BY id LIMIT 1")[0] || {}).id);
  const ctx = { params: [acc.character_id], body: { sp: -(spNow - 1), reason: "t144: hạ thể lực để dừng Auto" }, admin: { id: adminId }, ip: "127.0.0.1" };
  await adjust.adjust(ctx);
  const spEnd = Date.now() + 15000; let spAfter = spNow;
  while (Date.now() < spEnd) { spAfter = Number(await ev(c, "gamePlayer.sp")); if (spAfter < 6) break; await sleep(500); }
  console.log("INFO sp " + spNow + " → " + spAfter);
  result.check("thể lực client đã hạ < cost_sp", spAfter < 6, "sp=" + spAfter);
  // Chờ Auto đếm xong và bị chặn bởi kiểm thể lực của chính client (FightGoView.onNext).
  const stopEnd = Date.now() + 20000; let off = false;
  while (Date.now() < stopEnd) { if (!(await ev(c, "NextStage.auto"))) { off = true; break; } await sleep(500); }
  await ev(c, "clearInterval(window.__pinSp); window.__pinSp = null; 1");
  result.check("hết thể lực ⇒ Auto ải tự TẮT", off, "");
  await sleep(1500);
  await lib.shot(c, path.join(shots, "auto_stopped_" + tag + ".png"));
  const toasts = (await lib.log(c)).toasts || [];
  console.log("INFO sau dừng: " + (await endLabels(c)).slice(0, 12).join(" | ") + " · toasts " + JSON.stringify(toasts).slice(0, 200));

  const probs = await common.problems(c);
  result.check("không lỗi console/listener", probs.length === 0, probs.slice(0, 5).join(" || "));
  const sm = result.summary(); console.log("TỔNG: " + sm.pass + " PASS, " + sm.fail + " FAIL · lỗi console " + probs.length);
  process.exit(result.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
