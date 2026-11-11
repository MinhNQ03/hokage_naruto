// T144 — màn thắng cốt truyện: nút "Ải tiếp" + "Auto ải"; màn đăng nhập không còn con mắt.
// Luồng (click thật): bản đồ → ải 1 → chọn đội 3 ninja → nút "Chiến": popup "đội chưa đủ 5" (bấm OK) → đánh → THẮNG
// → "Ải tiếp" KHÔNG hỏi lại, ải 2 chạy luôn với ĐÚNG đội đó (BeforeFight.heroids khớp) → "Ải tiếp" ×2 LIỀN (ải 3→4)
// → bật x3 + "Auto ải" → tự vào ≥ 4 ải kế (50015→50018), mỗi lần chuyển cảnh kiểm timeScale + rác FightEndView
// → GM hạ thể lực < cost_sp → Auto tự TẮT (xám).
//   node work/tools/click/scenarios/t144_next_stage.js --slot 21 --shots <dir> [--wide] [--only team3|next3|auto3x|sp] [--fast]
// Cỡ ảnh: mặc định 1136x657 (cửa sổ Chrome của kit). Khung 1884x867: `PLAYER_CHROME_FLAGS="--window-size=1884,970" bash env.sh up <slot>` rồi chạy với --wide (chỉ đổi tên ảnh).
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const fixture = require("../fixture");

const HEROES = [10010, 10020, 10030, 10040, 10070, 10250];
// Đội 3 ninja MẠNH NHẤT trong tài khoản test (ConfigData hero.strength: 10070=9, 10010=7 skill 10, 10030=7 skill 10).
// Đội yếu (10250 str 3, 10040 str 6) từng làm ải 50014 đánh không thắng nổi ⇒ test treo, không phải lỗi game.
const PREF = [10070, 10010, 10030];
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
const TS_REPORT = `(function(){ var a=window.__ts||[], o={n:a.length, nFight:0, nFight3:0, nOther:0, badOther:0, tsFight:[], tsOther:[]};
  for(var i=0;i<a.length;i++){ var f=a[i][0], v=a[i][1];
    if(f){ o.nFight++; if(v===3) o.nFight3++; if(o.tsFight.indexOf(v)<0) o.tsFight.push(v); }
    else { o.nOther++; if(v!==1) o.badOther++; if(o.tsOther.indexOf(v)<0) o.tsOther.push(v); } }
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

// Màn THUA của trận ải (FightEndView.init_fail: không có nút "Ải tiếp" ⇒ không có _autoBtn).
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
// J150: BeforeFight được gửi lúc cảnh trận CŨ (kèm màn thắng của nó) còn chạy ⇒ chỉ coi là "vào trận mới"
// khi cảnh đang chạy là một FightScene KHÁC cảnh có mặt lúc markScene() (trước khi bấm đánh/Ải tiếp/Auto).
const SCENE_ID = `(function(){ var s=cc.director.getRunningScene(); if(!s) return 0; if(!s.__t144id) s.__t144id=(window.__t144n=(window.__t144n||0)+1); return s.__t144id; })()`;
let prevScene = 0;
async function markScene(c) { prevScene = Number(await ev(c, SCENE_ID)) || 0; }
async function waitFight(c, ms) {
  const end = Date.now() + (ms || 25000);
  while (Date.now() < end) { if (Number(await ev(c, IN_FIGHT)) === 1 && Number(await ev(c, SCENE_ID)) !== prevScene) return true; await sleep(300); }
  return false;
}

// ---- J150: chạy theo đoạn (--only). Mỗi đoạn dựng tài khoản + tiến độ ải riêng, KHÔNG đi lại từ ải 1 ----
const SEGS = ["team3", "next3", "auto3x", "sp"];
// misc.fightProgress[1][ải] = số sao: ải đã qua ⇒ ải kế mở trên bản đồ (server/chapter_stars.js).
const PROG = {
  team3: {},
  next3: { 50011: 3 },
  auto3x: { 50011: 3, 50012: 3, 50013: 3 },
  sp: { 50011: 3, 50012: 3, 50013: 3 },
};
// Toạ độ CSS của node cocos: css(bb) nhận getBoundingBoxToWorld().
const CSS = "var cv=document.getElementById('gameCanvas'), r=cv.getBoundingClientRect(), vp=cc.view.getViewPortRect(), sx=cc.view.getScaleX(), sy=cc.view.getScaleY(); function css(bb){ var px=(bb.x+bb.width/2)*sx+vp.x, py=cv.height-((bb.y+bb.height/2)*sy+vp.y); return {x:Math.round(r.left+px*r.width/cv.width), y:Math.round(r.top+py*r.height/cv.height)}; }";
const withEmb = (body) => `(function(){ ${CSS} var e=null; (function w(n,d){ if(e||!n||d>8) return; if(n instanceof FightEmbattleView){ e=n; return; } var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0); if(!e) return null; ${body} })()`;
const EMB_POS = withEmb(`return { start: css(e.start_btn.getBoundingBoxToWorld()) };`);
const EMB_HEROES = withEmb(`return (e.hero_arr||[]).map(function(h,i){ var q=css(h.getBoundingBoxToWorld()); q.on=!!(h._chosenImg&&h._chosenImg.isVisible()); q.id=Number(e._curHeroes&&e._curHeroes[i]?e._curHeroes[i].id:0); return q; });`);
const ARMY_N = withEmb(`return e.army_arr.length;`);
const GO_POS = `(function(){ ${CSS} var g=null; (function w(n,d){ if(g||!n||d>8) return; if(n instanceof FightGoView){ g=n; return; } var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0); if(!g||!g.btn_next) return null; return css(g.btn_next.getBoundingBoxToWorld()); })()`;
const MAP_OPEN = "typeof MapMainLayer!=='undefined' && !!(function(){var m=null;(function w(n,d){if(m||!n||d>8)return;if(n instanceof MapMainLayer){m=n;return}var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i],d+1)})(cc.director.getRunningScene(),0);return m})()";
const stageJs = (id) => `(function(){ ${CSS} var out=null; (function w(n){ if(out||!n) return; if(n.tab===${Number(id)}&&n.getBoundingBoxToWorld){ out=css(n.getBoundingBoxToWorld()); return; } var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i]); })(cc.director.getRunningScene()); return out; })()`;

// Ghi tiến độ ải vào DB (sau khi phiên fixture đóng, như --mines của fixture.js).
async function setProgress(c, characterId, prog) {
  for (let i = 0; i < 80; i += 1) {
    const r = lib.dbSql(c, "SELECT online_at FROM characters WHERE id = $1", [characterId]);
    if (!r.length || r[0].online_at === null) break;
    await sleep(200);
  }
  const rows = lib.dbSql(c, "SELECT data FROM characters WHERE id = $1", [characterId]);
  const data = rows.length ? (typeof rows[0].data === "string" ? JSON.parse(rows[0].data) : rows[0].data) : {};
  data.misc = data.misc || {};
  data.misc.fightProgress = { "1": prog };
  lib.dbSql(c, "UPDATE characters SET data = $1::jsonb WHERE id = $2", [JSON.stringify(data), characterId]);
}

(async () => {
  const { opt, flag } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 21));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  require("fs").mkdirSync(shots, { recursive: true });
  const tag = flag("wide") ? "wide" : "std";
  const only = String(opt("only", "") || "");
  if (only && SEGS.indexOf(only) < 0) { console.error("LỖI: --only phải là một trong: " + SEGS.join(", ")); process.exit(2); }
  // --fast: tốc độ trận 8 qua API của game (BattleManager.setSpeed ⇒ BATTLE_SPEED ⇒ FightScene.onEnter đặt lại).
  const FAST = flag("fast") ? 8 : 0;
  const BOOST = FAST || 6;   // không --fast: tua của chính bộ test (như trước)
  const result = new lib.Result("t144_next_stage");
  const nav = lib.nav(c);
  const base = { slot: c.slot, lv: 60, gold: 1000000, stone: 10000, sp: 900, vip: 8, guide: "done", heroes: HEROES.join(","), heroLv: 60 };
  const times = {};

  // Tài khoản mới + tiến độ của đoạn, rồi đăng nhập lại (Chrome nạp đúng hồ sơ, không giữ state cũ).
  async function session(seg) {
    const acc = await fixture.build({ ...base, out: path.join(shots, "acc_" + seg + ".json") });
    await setProgress(c, acc.character_id, PROG[seg]);
    await nav.get("/reload");
    await sleep(4000);
    const home = await openMod.ensureHome(c, acc, {});
    result.check("đăng nhập vào làng [" + seg + "]", home.ok, home.why || "");
    if (!home.ok) throw new Error("không đăng nhập được: " + (home.why || ""));
    await ev(c, HOOK_BF);
    return acc;
  }
  async function enterStage(id) {
    await openMod.open(c, "home", {});
    const labNode = await act.findLabel(c, "Cốt Truyện");
    await act.click(c, "", { at: [labNode.x, labNode.y - 38], label: "Cốt Truyện", wait: 3500 });
    result.check("mở bản đồ Cốt truyện", !!(await ev(c, MAP_OPEN)), "");
    const sp = await ev(c, stageJs(id));
    result.check("tìm thấy nút ải " + id, !!sp, JSON.stringify(sp));
    if (!sp) return null;
    await act.click(c, "", { at: [sp.x, sp.y], label: "ải " + id, wait: 3000 });
    const go = await ev(c, GO_POS);
    result.check("FightGoView có nút vào ải " + id, !!go, JSON.stringify(go));
    if (!go) return null;
    await act.click(c, "", { at: [go.x, go.y], label: "vào ải", wait: 3000 });
    const emb = await ev(c, EMB_POS);
    result.check("màn chọn đội mở", !!emb, "");
    return emb;
  }
  // Đội 3 ninja bằng cú bấm thật: bỏ ninja KHÔNG thuộc PREF, rồi bấm thêm PREF cho tới khi đủ 3.
  async function pickThree() {
    const hs = (await ev(c, EMB_HEROES)) || [];
    for (const p of hs) {
      if (!PREF.includes(p.id) && p.on) await act.click(c, "", { at: [p.x, p.y], label: "bỏ ninja " + p.id, wait: 500 });
    }
    for (const id of PREF) {
      const n = Number(await ev(c, ARMY_N));
      if (n >= 3) break;
      const p = (await ev(c, EMB_HEROES) || []).find((h) => h.id === id);
      if (p && !p.on) await act.click(c, "", { at: [p.x, p.y], label: "thêm ninja " + id, wait: 500 });
    }
    const army = Number(await ev(c, ARMY_N));
    result.check("đội hình 3 ninja (bấm tay) trước khi Chiến", army === 3, "army=" + army);
    return army;
  }
  // Bấm tay "Chiến" (FAST: đặt tốc độ trận trước). Trả toạ độ popup "đội chưa đủ 5" nếu đang hiện.
  async function pressChien(emb) {
    await markScene(c);
    if (FAST) await ev(c, "BattleManager.shared().setSpeed(" + FAST + "); 1");
    await ev(c, "window.__bf=[]; 1");
    await act.click(c, "", { at: [emb.start.x, emb.start.y], label: "Chiến", wait: 1200 });
    return ev(c, CONFIRM_AT);
  }
  // Vào ải bằng "Chiến" (bấm OK nếu có popup) rồi kiểm BeforeFight: đúng ải, đúng 3 ninja. Trả chuỗi đội.
  async function startFight(emb, id) {
    const cfd = await pressChien(emb);
    if (cfd) await act.click(c, "", { at: [cfd.x, cfd.y], label: "OK (popup)", wait: 1500 });
    const bf = await waitBF(c, 1, 25000);
    const team = bf[0] ? String(bf[0].p[2]) : "";
    result.check("BeforeFight " + id + " gửi đúng 3 ninja", bf.length >= 1 && Number(bf[0].p[0]) === id && team.split(",").length === 3, "gói=" + JSON.stringify(bf[0] && bf[0].p));
    return bf.length >= 1 && Number(bf[0].p[0]) === id ? team : null;
  }
  // Đánh tới màn thắng (tua BOOST) rồi kiểm "Ải tiếp" trỏ đúng ải kế.
  async function winFight(label, nextId) {
    await waitFight(c, 25000);
    await act.setTimeScale(c, BOOST);
    const r = await playToEnd(c, 220000);
    await act.setTimeScale(c, 1);
    result.check(label + ": thắng", r === "win", r);
    const st = await waitEndState(c);
    if (nextId) result.check(label + ": màn thắng, ải tiếp = " + nextId, !!st && st.nextId === nextId, JSON.stringify(st));
    return st;
  }
  // "Ải tiếp" (không popup, cùng đội) ⇒ kiểm BeforeFight đúng ải + đúng đội.
  async function nextFight(id, teamRef) {
    await markScene(c);
    await ev(c, "window.__bf=[]; 1");
    const nb = await act.click(c, "Ải tiếp", { byLabel: true, wait: 500 });
    const bf = await waitBF(c, 1, 30000);
    const got = bf.length ? Number(bf[0].p[0]) : 0;
    const team = bf.length ? String(bf[0].p[2]) : "";
    result.check("Ải tiếp: vào ải " + id + " cùng đội", !!nb.ok && got === id && team === teamRef, "đội ref=" + teamRef + " · gói=" + JSON.stringify(bf[0] && bf[0].p));
    return got === id;
  }
  // Game đặt timeScale = BATTLE_SPEED trong lúc DỰNG giao diện trận (sau runScene), nên đọc ngay sau khi
  // cảnh trận xuất hiện có thể còn 1 ⇒ chờ tới khi bằng giá trị mong đợi (tối đa ms), rồi mới kiểm.
  async function waitTs(want, ms) {
    const end = Date.now() + (ms || 8000);
    let v = Number(await ev(c, TS));
    while (v !== want && Date.now() < end) { await sleep(200); v = Number(await ev(c, TS)); }
    return v;
  }
  async function clickAuto() {
    const au = await act.click(c, "Auto ải: TẮT", { byLabel: true, wait: 400 });
    result.check("bấm bật 'Auto ải'", !!au.ok, au.why || "");
    const st = await ev(c, END_STATE);
    result.check("Auto ải: nhãn BẬT + có đếm ngược", !!st && st.auto && /BẬT/.test(st.autoLabel) && !st.autoGrey && /Vào ải sau/.test(st.tip), JSON.stringify(st));
    return st;
  }

  // ---- Đoạn team3: popup khi bấm tay "Chiến" với 3 ninja; "Ải tiếp" KHÔNG hỏi lại; thắng ải 1 + ải 2 ----
  async function segTeam3() {
    await session("team3");
    const emb = await enterStage(50011);
    if (!emb) return;
    await pickThree();
    const cfd = await pressChien(emb);
    result.check("bấm tay 'Chiến' với 3 ninja ⇒ hiện popup 'đội chưa đủ 5'", !!cfd, JSON.stringify(cfd));
    const bf0 = await ev(c, TAKE_BF);
    result.check("popup chặn đúng: chưa gửi BeforeFight khi chưa bấm OK", !bf0 || bf0.length === 0, "số gói=" + (bf0 ? bf0.length : 0));
    if (cfd) await act.click(c, "", { at: [cfd.x, cfd.y], label: "OK (popup)", wait: 1500 });
    const bf1 = await waitBF(c, 1, 20000);
    result.check("ải 1: client gửi BeforeFight 50011", bf1.length >= 1 && Number(bf1[0].p[0]) === 50011, JSON.stringify(bf1[0]));
    const team1 = bf1[0] ? String(bf1[0].p[2]) : "";
    result.check("ải 1: đội gửi lên đúng 3 ninja đã chọn", team1.split(",").length === 3, "đội=" + team1);
    const st = await winFight("ải 1", 50012);
    result.check("ải 1: màn thắng có 'Auto ải' (TẮT/xám)", !!st && st.auto === false && st.autoGrey && /TẮT/.test(st.autoLabel), JSON.stringify(st));
    await sleep(2500);
    const lvV = await ev(c, LEFTOVER);
    result.check("màn thắng: đếm được FightEndView đang sống (phép đếm không rỗng)", !!lvV && lvV.fe >= 1, JSON.stringify(lvV));
    await lib.shot(c, path.join(shots, "victory_" + tag + ".png"));

    // Ải tiếp: KHÔNG popup, ải 2 chạy với ĐÚNG đội (3 ninja)
    await markScene(c);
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
    const ts2 = await waitTs(FAST || 1);
    result.check("trận ải 2: timeScale = " + (FAST || 1) + " (không mang 3x từ cảnh trước)", inF2 && ts2 === (FAST || 1), "ts=" + ts2 + " inFight=" + inF2);
    const lv2 = await ev(c, LEFTOVER);
    result.check("vào trận ải 2: 0 FightEndView cũ trong cảnh + không kẹt Loading.bg", !!lv2 && lv2.fe === 0 && lv2.loading === false, JSON.stringify(lv2));
    await winFight("ải 2", 50013);
  }

  // ---- Đoạn next3: vào 50012 (bản đồ, popup tay) rồi "Ải tiếp" ×3 liền: 50013, 50014, 50015 ----
  async function segNext3() {
    await session("next3");
    const emb = await enterStage(50012);
    if (!emb) return;
    await pickThree();
    const team1 = await startFight(emb, 50012);
    if (!team1) return;
    await winFight("ải 50012", 50013);
    for (const id of [50013, 50014, 50015]) {
      if (!(await nextFight(id, team1))) break;
      await winFight("ải " + id, id === 50015 ? 50016 : id + 1);
    }
  }

  // ---- Đoạn auto3x: Auto + x3 ≥ 4 ải (50015→50018); timeScale trong/ngoài trận; BATTLE_SPEED giữ 3 ----
  async function segAuto3x() {
    await session("auto3x");
    const emb = await enterStage(50014);
    if (!emb) return;
    await pickThree();
    const team1 = await startFight(emb, 50014);
    if (!team1) return;
    await winFight("ải 50014", 50015);
    await ev(c, "window.__bf=[]; 1");
    await clickAuto();
    await lib.shot(c, path.join(shots, "auto_on_" + tag + ".png"));
    await ev(c, "BattleManager.shared().setSpeed(3); 1");
    await ev(c, TS_SAMPLER);
    const chained = [];
    for (let k = 0; k < 4; k++) {
      await markScene(c);
      const bf = await waitBF(c, chained.length + 1, 40000);
      const got = bf[chained.length];
      if (!got) break;
      chained.push(Number(got.p[0]));
      const inF = await waitFight(c, 25000);
      const tsk = await waitTs(3);
      result.check("ải " + got.p[0] + " (auto x3): timeScale trong trận = 3 (nhớ lựa chọn x3)", inF && tsk === 3, "ts=" + tsk + " inFight=" + inF);
      const lv = await ev(c, LEFTOVER);
      result.check("ải " + got.p[0] + " (auto x3): 0 FightEndView cũ trong cảnh + không kẹt Loading.bg", !!lv && lv.fe === 0 && lv.loading === false, JSON.stringify(lv));
      const r = await playToEnd(c);
      if (r !== "win") { result.check("ải " + got.p[0] + " (auto): thắng", false, r); break; }
      await waitEndState(c);
    }
    result.check("Auto ải x3 tự vào ≥ 4 ải liên tiếp (50015→50018)", chained.length >= 4 && chained[0] === 50015 && chained[3] === 50018, JSON.stringify(chained));
    const tsr = await ev(c, TS_REPORT);
    result.check("x3 KHÔNG rò ra ngoài trận: mẫu ngoài trận đều timeScale 1 (có mẫu ngoài trận)", !!tsr && tsr.badOther === 0 && tsr.nFight3 > 0 && tsr.nOther > 0, JSON.stringify(tsr));
    const bs = Number(await ev(c, "BattleManager.shared().getSpeed()"));
    result.check("lựa chọn tốc độ x3 được giữ (BATTLE_SPEED = 3) sau khi rời trận", bs === 3, "BATTLE_SPEED=" + bs);
  }

  // ---- Đoạn sp: hết thể lực khi Auto đang BẬT ⇒ Auto tự TẮT ----
  async function segSp() {
    const acc = await session("sp");
    const emb = await enterStage(50014);
    if (!emb) return;
    await pickThree();
    const team1 = await startFight(emb, 50014);
    if (!team1) return;
    await winFight("ải 50014", 50015);
    await ev(c, "window.__bf=[]; 1");
    const st0 = await clickAuto();
    result.check("đang ở màn thắng với Auto BẬT trước khi hạ thể lực", !!st0 && st0.auto, JSON.stringify(st0));
    // Ghim thể lực phía client (mock tính lại từ misc.spTime; đồng hồ "Vào ải sau" hết trước khi admin kịp).
    // Cổng thật vẫn là gamePlayer.sp < cost_sp trong FightGoView.onNext.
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
    await playToEnd(c, 220000);   // trận Auto đang chạy (nếu đã vào ải) tới màn thắng
    const stopEnd = Date.now() + 150000; let off = false;
    while (Date.now() < stopEnd) { if (!(await ev(c, "NextStage.auto"))) { off = true; break; } await sleep(500); }
    await ev(c, "clearInterval(window.__pinSp); window.__pinSp = null; 1");
    result.check("hết thể lực ⇒ Auto ải tự TẮT", off, "");
    await sleep(1500);
    await lib.shot(c, path.join(shots, "auto_stopped_" + tag + ".png"));
  }

  try {
    const fns = { team3: segTeam3, next3: segNext3, auto3x: segAuto3x, sp: segSp };
    for (const seg of only ? [only] : SEGS) {
      const t0 = Date.now();
      console.log("== đoạn " + seg + (FAST ? " (--fast " + FAST + "x)" : ""));
      await fns[seg]();
      times[seg] = Math.round((Date.now() - t0) / 1000);
      console.log("SEG " + seg + " " + times[seg] + "s");
    }
  } catch (e) {
    result.check("kịch bản không bị gãy giữa chừng", false, String(e && e.message || e).slice(0, 200));
  }
  // Bỏ QUA đúng một loại 404 có chủ đích: game dò file âm thanh chết của NPC/ninja không có file
  // (client/src/mainCtrl/Sound.js:17-20 probeFile — HEAD rồi ghi nhớ). Mọi lỗi khác vẫn tính.
  const allProbs = await common.problems(c);
  const probs = allProbs.filter((x) => !/HTTP 404 \S*\/res\/deadSound\/dead_\d+\.mp3/.test(x));
  if (allProbs.length !== probs.length) console.log("INFO bỏ qua " + (allProbs.length - probs.length) + " 404 dò file âm thanh chết (Sound.js probeFile)");
  result.check("không lỗi console/listener", probs.length === 0, probs.slice(0, 5).join(" || "));
  const sm = result.summary();
  console.log("TỔNG: " + sm.pass + " PASS, " + sm.fail + " FAIL · lỗi console " + probs.length + " · thời gian " + JSON.stringify(times));
  process.exit(result.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
