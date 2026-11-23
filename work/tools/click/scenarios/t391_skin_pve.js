// J391 — skin Haku phải hiện ở MỌI chế độ (trước chỉ PvP: Hero.clone làm rơi skinWear) + tuyết rơi khi đòn THẬT trúng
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
(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 41));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  require("fs").mkdirSync(shots, { recursive: true });
  const schema = c.schema || "c" + c.slot;
  const result = new lib.Result("t391_skin_pve");
  const nav = lib.nav(c);
  lib.dbSql(c, `WITH e AS (INSERT INTO server_tunables (server_id,key,value,reason,updated_at) VALUES (0,'skin.enabled',1,'J391',now())
    ON CONFLICT (server_id,key) DO UPDATE SET value=1, updated_at=now() RETURNING value) SELECT value, pg_notify($1,$2) FROM e`,
    [(process.env.TUNE_CHANNEL_BASE || "ninja_tunables") + "@" + schema, JSON.stringify({ type: "tunable_change", key: "skin.enabled", value: 1 })]);
  await sleep(800);
  const acc = await fixture.build(Object.assign({ slot: c.slot, out: path.join(shots, "acc.json") }, common.BASE_FIXTURE,
    { lv: 60, gold: 1000000, stone: 10000, sp: 900, vip: 8, guide: "done", heroes: "10190,10070,10010,10030,10020", heroLv: 60, arena: true }));
  for (let i = 0; i < 80; i++) { const r = lib.dbSql(c, "SELECT online_at FROM characters WHERE id=$1", [acc.character_id]); if (!r.length || r[0].online_at === null) break; await sleep(200); }
  const rows = lib.dbSql(c, "SELECT data FROM characters WHERE id=$1", [acc.character_id]);
  const data = typeof rows[0].data === "string" ? JSON.parse(rows[0].data) : rows[0].data;
  data.misc = data.misc || {}; data.misc.skins = { 10190: { lv: 1, owned: [1], wear: 1, stars: { 1: 1 } } };
  lib.dbSql(c, "UPDATE characters SET data=$1::jsonb WHERE id=$2", [JSON.stringify(data), acc.character_id]);
  await nav.get("/reload"); await sleep(4000);
  const home = await openMod.ensureHome(c, acc, {});
  result.check("đăng nhập", home.ok, home.why || "");
  if (!home.ok) throw new Error("home: " + home.why);

  // ---- PvE: ải Cốt truyện 50011, đội có Haku ----
  await openMod.open(c, "home", {});
  const labNode = await act.findLabel(c, "Cốt Truyện");
  await act.click(c, "", { at: [labNode.x, labNode.y - 38], label: "Cốt Truyện", wait: 3500 });
  result.check("mở bản đồ Cốt truyện", !!(await ev(c, MAP_OPEN)), "");
  const sp = await ev(c, stageJs(50011));
  if (sp) await act.click(c, "", { at: [sp.x, sp.y], label: "ải 50011", wait: 3000 });
  const go = await ev(c, GO_POS);
  if (go) await act.click(c, "", { at: [go.x, go.y], label: "vào ải", wait: 3000 });
  const emb = await ev(c, EMB_POS);
  result.check("màn chọn đội mở", !!emb, JSON.stringify({ sp, go }));
  const hs = (await ev(c, EMB_HEROES)) || [];
  const hk = hs.find((h) => h.id === 10190);
  if (hk && !hk.on) await act.click(c, "", { at: [hk.x, hk.y], label: "thêm Haku", wait: 600 });
  const hs2 = (await ev(c, EMB_HEROES)) || [];
  result.check("Haku trong đội", !!(hs2.find((h) => h.id === 10190 && h.on)), JSON.stringify(hs2.map((h) => [h.id, h.on])));
  await ev(c, HOOK_SNOW);
  const cfd = await (async () => { await act.click(c, "", { at: [emb.start.x, emb.start.y], label: "Chiến", wait: 1500 }); return ev(c, CONFIRM_AT); })();
  if (cfd) await act.click(c, "", { at: [cfd.x, cfd.y], label: "OK", wait: 1500 });
  const inF = await lib.waitFor(async () => (Number(await ev(c, IN_FIGHT)) === 1 ? 1 : null), "trận ải", 25000, 400);
  result.check("vào trận ải (PvE)", !!inF);
  await sleep(1500);
  const m1 = await ev(c, HAKU_IN_FIGHT);
  result.check("PvE: Haku trong trận mặc skin (skinWear=1, mô hình s1)", m1 && m1.skin === 1 && /s1$/.test(String(m1.model)), JSON.stringify(m1));
  await lib.shot(c, path.join(shots, "pve_1.png"));
  await act.setTimeScale(c, 3);
  await sleep(2500); await lib.shot(c, path.join(shots, "pve_2.png"));
  const r = await playToEnd(c, 180000);
  await act.setTimeScale(c, 1);
  const s1 = await ev(c, "window.__sn");
  result.check("PvE: tuyết tự nổ từ đòn thật (ok>0, sống<=40)", s1 && s1.ok > 0 && s1.max <= 40, JSON.stringify(s1) + " kết quả=" + r);

  // ---- PvP: Đấu trường (tải lại trang ⇒ thoát màn kết thúc ải sạch sẽ) ----
  await nav.get("/reload"); await sleep(4000);
  await openMod.ensureHome(c, acc, {});
  let ar = await openMod.open(c, "arena", {});
  result.check("mở Đấu trường", ar.ok, ar.why || "");
  await ev(c, HOOK_SNOW);
  await act.click(c, "Khiêu chiến", { wait: 3000 });
  await nav.press({ x: 1003, y: 575 }, { wait: 4000 });
  const inA = await lib.waitFor(async () => (/FightScene/.test(String(await nav.where())) ? 1 : null), "trận PvP", 25000, 500);
  result.check("vào trận Đấu trường", !!inA);
  await sleep(1500);
  const m2 = await ev(c, HAKU_IN_FIGHT);
  result.check("PvP: Haku mặc skin", m2 && m2.skin === 1 && /s1$/.test(String(m2.model)), JSON.stringify(m2));
  await act.setTimeScale(c, 3);
  for (let i = 0; i < 14; i++) { await sleep(1500); const s = await ev(c, "window.__sn"); if (s && s.ok > 0) break; }
  await lib.shot(c, path.join(shots, "pvp_1.png"));
  await act.setTimeScale(c, 1);
  const s2 = await ev(c, "window.__sn");
  result.check("PvP: tuyết tự nổ từ đòn thật", s2 && s2.ok > 0 && s2.max <= 40, JSON.stringify(s2));
  const bad = (await common.problems(c)).filter((x) => !/404 .*\.mp3$/.test(x));   // âm thanh thiếu có sẵn, không liên quan
  result.check("không lỗi JS", bad.length === 0, bad.slice(0, 3).join(" | "));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI: " + (e && e.stack || e)); process.exit(1); });
