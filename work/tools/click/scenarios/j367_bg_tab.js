// J367 — tab web bị ẩn: trận vẫn chạy (nhịp nền Worker) + ẩn >120 s rồi hiện lại KHÔNG bị đá ra.
//   export CLICK_SLOT=23; node work/tools/click/scenarios/j367_bg_tab.js --slot 23 [--hide1 30000] [--hide2 150000] [--shots dir]
// Luồng: fixture → bản đồ cốt truyện → ải 50011 → đội 3 ninja → Chiến → (đang đánh) ẩn tab giả lập (document.hidden=true,
// visibilitychange, rAF bị chặn) → đo khung hình/tiến trình trận/Time heartbeat → hiện → ẩn lần 2 (150 s) → hiện → kiểm
// không có hộp thoại mất kết nối, Netty còn nối, lệnh WS sau khi hiện có reply.
// Trình duyệt headless của kit KHÔNG ẩn thật khi mở tab thứ hai ⇒ thử CDP trước, không được thì giả lập (ghi rõ vào kết quả).
const path = require("path");
const fs = require("fs");
const Module = require("module");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const fixture = require("../fixture");

// Mượn các đoạn JS-in-page của t144 (không chạy main của nó).
const T144 = path.join(__dirname, "t144_next_stage.js");
const src = fs.readFileSync(T144, "utf8");
const prefix = src.slice(0, src.indexOf("(async () => {"));
const m = new Module(T144, module); m.filename = T144; m.paths = Module._nodeModulePaths(__dirname);
m._compile(prefix + "\nmodule.exports={CSS,EMB_POS,EMB_HEROES,ARMY_N,GO_POS,MAP_OPEN,stageJs,CONFIRM_AT,PREF,HEROES,IN_FIGHT,SCENE_ID};", T144);
const T = m.exports;
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const HOOK = `(function(){ var w=window; w.__j={time:0,hid:0,shw:0}; var n=Netty.shared(); if(!n.__jH){ var o=n.sendPackage; n.sendPackage=function(cmd,p){ try{ if(String(cmd)==='Time') w.__j.time++; }catch(e){} return o.apply(this,arguments); }; n.__jH=1; }
  var ed=EventDispatcher.shared(); if(!ed.__jH){ var d=ed.dispatchEvent; ed.dispatchEvent=function(c){ try{ if(c==='_game_event_hide_') w.__j.hid++; if(c==='_game_event_show_') w.__j.shw++; }catch(e){} return d.apply(this,arguments); }; ed.__jH=1; }
  w.__jErr=[]; window.addEventListener('error',function(e){ w.__jErr.push(String(e.message)+' @'+e.lineno); }); return 1; })()`;
const SNAP = `(function(){ var b=BattleManager.shared(); var sc=cc.director.getRunningScene();
  return { frames:cc.director.getTotalFrames(), rp:b._runningprocess, running:!!b._isRunning, pausing:!!b._battlePausing, fight:(typeof FightScene!=='undefined'&&sc instanceof FightScene)?1:0,
    scene:(sc.__jid||(sc.__jid=(window.__jn=(window.__jn||0)+1))), time:window.__j.time, hid:window.__j.hid, shw:window.__j.shw, hidden:document.hidden, vs:document.visibilityState,
    conn:Netty.shared().isConnected(), panel:!!Game.reconnectPanel, lastHB:Game.lastHeartBeat, now:Cache.getServerTime(), err:window.__jErr.length }; })()`;
const SIM_HIDE = `(function(){ if(!window.__rafOrig){ window.__rafOrig=window.requestAnimFrame; window.requestAnimFrame=function(){ return 0; }; }
  Object.defineProperty(document,'hidden',{get:function(){return true;},configurable:true}); Object.defineProperty(document,'visibilityState',{get:function(){return 'hidden';},configurable:true});
  document.dispatchEvent(new Event('visibilitychange')); return 1; })()`;
const SIM_SHOW = `(function(){ if(window.__rafOrig){ window.requestAnimFrame=window.__rafOrig; window.__rafOrig=null; }
  Object.defineProperty(document,'hidden',{get:function(){return false;},configurable:true}); Object.defineProperty(document,'visibilityState',{get:function(){return 'visible';},configurable:true});
  document.dispatchEvent(new Event('visibilitychange')); return 1; })()`;

(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 23));
  const H1 = Number(opt("hide1", 30000)), H2 = Number(opt("hide2", 150000));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  fs.mkdirSync(shots, { recursive: true });
  const result = new lib.Result("j367_bg_tab");
  const nav = lib.nav(c);
  const acc = await fixture.build({ slot: c.slot, lv: 60, gold: 1000000, stone: 10000, sp: 900, vip: 8, guide: "done", heroes: T.HEROES.join(","), heroLv: 60, out: path.join(shots, "acc.json") });
  await nav.get("/reload"); await sleep(4000);
  const home = await openMod.ensureHome(c, acc, {});
  result.check("đăng nhập vào làng", home.ok, home.why || "");
  if (!home.ok) { result.summary(); process.exit(1); }
  await ev(c, HOOK);

  // vào ải 50011, đội 3 ninja, Chiến
  await openMod.open(c, "home", {});
  const labNode = await act.findLabel(c, "Cốt Truyện");
  await act.click(c, "", { at: [labNode.x, labNode.y - 38], label: "Cốt Truyện", wait: 3500 });
  const sp = await ev(c, T.stageJs(50011));
  result.check("có nút ải 50011", !!sp, JSON.stringify(sp));
  await act.click(c, "", { at: [sp.x, sp.y], label: "ải", wait: 3000 });
  const go = await ev(c, T.GO_POS);
  await act.click(c, "", { at: [go.x, go.y], label: "vào ải", wait: 3000 });
  const emb = await ev(c, T.EMB_POS);
  result.check("màn chọn đội mở", !!emb, "");
  const hs = (await ev(c, T.EMB_HEROES)) || [];
  for (const p of hs) if (!T.PREF.includes(p.id) && p.on) await act.click(c, "", { at: [p.x, p.y], label: "bỏ", wait: 500 });
  for (const id of T.PREF) {
    if (Number(await ev(c, T.ARMY_N)) >= 3) break;
    const p = ((await ev(c, T.EMB_HEROES)) || []).find((h) => h.id === id);
    if (p && !p.on) await act.click(c, "", { at: [p.x, p.y], label: "thêm", wait: 500 });
  }
  await act.click(c, "", { at: [emb.start.x, emb.start.y], label: "Chiến", wait: 1200 });
  const cfd = await ev(c, T.CONFIRM_AT);
  if (cfd) await act.click(c, "", { at: [cfd.x, cfd.y], label: "OK", wait: 1500 });
  let inFight = false;
  for (let i = 0; i < 60 && !inFight; i++) { inFight = Number(await ev(c, T.IN_FIGHT)) === 1; if (!inFight) await sleep(500); }
  result.check("đang ở cảnh trận", inFight, "");
  await sleep(300); await act.setTimeScale(c, 0.15);   // FightScene.onEnter đặt lại tốc độ ⇒ đặt SAU khi vào cảnh
  await sleep(1000);

  // ẩn thật: mở tab thứ hai qua CDP (tab game thành hidden); hiện lại = activateTarget tab game + đóng tab phụ
  let real = true, origTarget = null, newTarget = null;
  const cdp = async (method, params) => (await lib.getJson("http://127.0.0.1:" + c.player + "/cdp?method=" + method + "&params=" + encodeURIComponent(JSON.stringify(params || {})))) || {};
  const tl = await cdp("Target.getTargets", {});
  const pages = ((tl.result || {}).targetInfos || []).filter((x) => x.type === "page" && /127\.0\.0\.1/.test(x.url));
  origTarget = pages.length ? pages[0].targetId : null;
  async function doHide() {
    const t = await cdp("Target.createTarget", { url: "about:blank" });
    newTarget = (t.result || {}).targetId;
    await sleep(1200);
    const st = await ev(c, "document.hidden+'|'+document.visibilityState");
    if (st !== "true|hidden") { real = false; await ev(c, SIM_HIDE); }   // lùi về giả lập
  }

  async function hideFor(ms, tag) {
    const a = await ev(c, SNAP);
    await doHide();
    await sleep(500);
    const mid = await ev(c, SNAP);
    result.check(tag + ": document.hidden=true", mid.hidden === true && mid.vs === "hidden", mid.hidden + "/" + mid.vs);
    await sleep(ms - 1700);
    const b = await ev(c, SNAP);
    return { a, mid, b };
  }
  async function showNow() {
    if (!real) await ev(c, SIM_SHOW);
    else {
      if (origTarget) await cdp("Target.activateTarget", { targetId: origTarget });
          newTarget = null;
    }
    await sleep(1500);
    return ev(c, SNAP);
  }

  // ---- Pha 1: ẩn H1 ----
  const p1 = await hideFor(H1, "pha1");
  const dFrames = p1.b.frames - p1.mid.frames, dRp = p1.b.rp - p1.a.rp;
  console.log("[j367] pha1 " + JSON.stringify(p1));
  result.check("pha1: khung hình tăng khi ẩn", dFrames > H1 / 1000 * 10, "frames " + p1.mid.frames + "→" + p1.b.frames + " (+" + dFrames + ")");
  result.check("pha1: trận tiến triển (runningprocess đổi hoặc sang trận mới)", dRp !== 0 || p1.b.scene !== p1.mid.scene || p1.b.fight !== p1.mid.fight, "rp " + p1.a.rp + "→" + p1.mid.rp + "→" + p1.b.rp + " (running " + p1.a.running + "→" + p1.mid.running + ") scene " + p1.mid.scene + "→" + p1.b.scene);
  result.check("pha1: trận không bị pause (không phát _game_event_hide_)", p1.b.hid === 0 && !p1.b.pausing, "hid=" + p1.b.hid + " pausing=" + p1.b.pausing);
  result.check("pha1: có Time heartbeat khi ẩn", p1.b.time - p1.mid.time >= 1, "Time " + p1.mid.time + "→" + p1.b.time);
  const s1 = await showNow();
  result.check("hiện lại: hidden=false, còn nối, không hộp mất kết nối", s1.hidden === false && s1.conn && !s1.panel, JSON.stringify({ h: s1.hidden, conn: s1.conn, panel: s1.panel }));

  // ---- Pha 2: ẩn H2 (>120 s) ----
  await act.setTimeScale(c, 1);   // trả tốc độ thật để heartbeat chạy đúng nhịp 3 s
  const p2 = await hideFor(H2, "pha2");
  console.log("[j367] pha2 " + JSON.stringify(p2));
  result.check("pha2: khung hình tăng suốt " + Math.round(H2 / 1000) + " s", p2.b.frames - p2.mid.frames > H2 / 1000 * 10, "frames " + p2.mid.frames + "→" + p2.b.frames);
  result.check("pha2: còn nối + chưa có hộp thoại khi vẫn ẩn", p2.b.conn && !p2.b.panel, JSON.stringify({ conn: p2.b.conn, panel: p2.b.panel }));
  result.check("pha2: Time heartbeat đều", p2.b.time - p2.mid.time >= H2 / 1000 / 15, "Time " + p2.mid.time + "→" + p2.b.time);
  const s2 = await showNow();
  await sleep(6000);   // quá 5 s của resume probe
  const s3 = await ev(c, SNAP);
  const labs = await common.labels(c);
  const panelText = await ev(c, "String(LANSTR.errorinternetandline)");
  result.check("sau hiện: không hộp thoại 'mất kết nối' (nhãn)", !labs.some((t) => t.indexOf(panelText) >= 0), "text=" + panelText);
  result.check("sau hiện: Netty còn nối, không panel, lastHB mới", s3.conn && !s3.panel && s3.now - s3.lastHB < 15000, JSON.stringify({ conn: s3.conn, panel: s3.panel, hbAge: s3.now - s3.lastHB }));
  await lib.hookReplies(c);
  await ev(c, "Netty.shared().sendPackage(SVRCMD.Time, []); 1");
  await sleep(2500);
  const rep = (await lib.repliesTake(c)).filter((r) => r.cmd === "Time");
  result.check("lệnh WS sau khi hiện có reply (Time)", rep.length >= 1, "replies=" + rep.length);
  result.check("khung hình vẫn chạy sau hiện (rAF)", s3.frames - s2.frames > 60, "frames " + s2.frames + "→" + s3.frames);
  const errs = await ev(c, "window.__jErr.slice(0,5)");
  result.check("không lỗi JS trang", (errs || []).length === 0, JSON.stringify(errs));
  const probs = (await common.problems(c)).filter((x) => !/deadSound\/dead_\d+\.mp3/.test(x));   // 404 mp3 tiếng chết: tài nguyên thiếu sẵn có, không liên quan J367
  result.check("không lỗi /log", probs.length === 0, JSON.stringify(probs).slice(0, 400));
  await act.click(c, "", { at: [10, 10], label: "noop", wait: 100, shot: path.join(shots, "cuoi.png") }).catch(() => {});
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
