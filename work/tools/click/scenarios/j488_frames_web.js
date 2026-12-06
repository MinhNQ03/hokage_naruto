// J488 — khung động 915–918 (lấy từ game tham khảo): Đổi khung thấy CHẠY + đeo được; avatar làng đeo khung;
// popup "Quà xếp hạng" in dòng quà khung tháng 12. Click thật + ảnh.
//   CLICK_SLOT=48 node work/tools/click/scenarios/j488_frames_web.js --shots work/tools/reports/J488/shots
const path = require("path");
const fs = require("fs");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const fixture = require("../fixture");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const HIT = (id) => `(function(){
  function walk(n,f){f(n);var ch=(n.getChildren?n.getChildren():[]).concat(n._protectedChildren||[]);for(var i=0;i<ch.length;i++)walk(ch[i],f);}
  var hit=null;
  walk(window.__v,function(n){ if(!hit&&n._lbCfg&&n._lbCfg.kind==="frame"&&n._lbCfg.id===${id}){
    var cv=document.getElementById('gameCanvas'),r=cv.getBoundingClientRect(),vp=cc.view.getViewPortRect(),
        sx=cc.view.getScaleX(),sy=cc.view.getScaleY(),s=n.getContentSize(),
        p=n.convertToWorldSpace(cc.p(s.width/2,s.height/2)),px=p.x*sx+vp.x,py=cv.height-(p.y*sy+vp.y);
    var f=n.getSpriteFrame?n.getSpriteFrame():null;
    hit={run:!!n._lbRun,acts:n.getNumberOfRunningActions(),w:s.width,rect:f?JSON.stringify(f.getRect()):"",
      at:{x:r.left+px*r.width/cv.width,y:r.top+py*r.height/cv.height}}; }});
  return JSON.stringify(hit);})()`;

(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 48));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  fs.mkdirSync(shots, { recursive: true });
  const result = new lib.Result("j488_frames_web");
  const acc = await fixture.build(Object.assign({ slot: c.slot, out: path.join(shots, "acc.json") }, common.BASE_FIXTURE, { heroes: [10010, 10020, 10030] }));
  // Quyền vĩnh viễn như sau khi mở thư quà (t488 kiểm đường thư thật ở server).
  // Cấp bằng API GM thật (console /bag, nhân vật offline ⇒ ghi thẳng) — cùng đường state.addItem ⇒ misc.framesOwned.
  const own = (lib.loadState(c.slot).owner) || { user: "click_owner", pass: "click-owner-pass" };
  const A = "http://127.0.0.1:" + c.admin;
  const lg = await fetch(A + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: own.user, password: own.pass }) });
  const ck = (lg.headers.get("set-cookie") || "").split(";")[0];
  const g = await fetch(A + "/api/characters/" + acc.character_id + "/bag", { method: "POST", headers: { "content-type": "application/json", cookie: ck },
    body: JSON.stringify({ reason: "J488 test khung", items: [915, 916, 917, 918].map((id) => ({ kind: "item", ref_id: id, delta: 1 })) }) });
  result.check("GM cấp 915–918 qua console /bag", g.status === 200, "HTTP " + g.status + " " + (await g.text()).slice(0, 200));
  const home = await openMod.ensureHome(c, acc, {});
  if (!home.ok) throw new Error("không vào được màn làng: " + home.why);
  const lb = JSON.parse(await ev(c, "JSON.stringify((window.gamePlayer&&gamePlayer.lb_owned)||{})"));
  result.check("server báo client sở hữu 915–918", [915, 916, 917, 918].every((i) => (lb.frames || []).indexOf(i) >= 0), JSON.stringify(lb));

  await ev(c, "(function(){var v=new SelectFrameView();cc.director.getRunningScene().addChild(v,99991);window.__v=v;return 1})()");
  await lib.sleep(2500);
  const Hh = Number(await ev(c, "window.innerHeight"));
  const vis = (h) => !!h && h.at.y > 30 && h.at.y < Hh - 30;
  for (const id of [916, 917, 918, 915]) {   // 915 cuối: bấm đeo sẽ đóng màn
    let hit = JSON.parse(await ev(c, HIT(id)));
    if (!vis(hit)) {   // cuộn đúng tới ô: đẩy lớp trong của ListView sao cho ô về giữa khung nhìn
      await ev(c, `(function(){var l=window.__v._listView,ic=l.getInnerContainer(),t=null;
        (function w(n){if(t)return;if(n._lbCfg&&n._lbCfg.kind==="frame"&&n._lbCfg.id===${id}){t=n;return}(n.getChildren()||[]).forEach(w)})(ic);
        if(!t)return 0;var p=l.convertToNodeSpace(t.convertToWorldSpace(cc.p(0,0))),mid=l.getContentSize().height/2;
        ic.setPositionY(Math.min(0,Math.max(l.getContentSize().height-ic.getContentSize().height,ic.getPositionY()+mid-p.y)));return 1})()`);
      await lib.sleep(700);
      hit = JSON.parse(await ev(c, HIT(id)));
    }
    await lib.sleep(400);
    const h2 = JSON.parse(await ev(c, HIT(id)));
    result.check("Đổi khung: ô " + id + " nhìn thấy + CHẠY (khung hình đổi)", vis(hit) && hit.run && h2 && h2.rect !== hit.rect, JSON.stringify([hit, h2 && h2.rect]));
    await lib.shot(c, path.join(shots, "1_doi_khung_" + id + ".png"));
    if (id === 915 && hit) {
      const r = await act.click(c, "Kim Vương", { at: [hit.at.x, hit.at.y], wait: 1800 });
      await lib.sleep(800);
      const icon = Number(await ev(c, "gamePlayer.icon"));
      result.check("bấm ô 915 ⇒ ChangeFrame, không toast lỗi, đeo thật", /ChangeFrame/.test(JSON.stringify(r.cmds || [])) && !(r.toasts || []).length && Math.floor(icon / 100000) === 915,
        JSON.stringify({ cmds: r.cmds, toasts: r.toasts, icon }));
    }
  }
  await ev(c, "(function(){try{window.__v.removeFromParent(true)}catch(e){}return 1})()");
  await lib.sleep(1500);
  await lib.shot(c, path.join(shots, "2_lang_khung_915.png"));

  await ev(c, "(function(){var v=new LeaderboardView();cc.director.getRunningScene().addChild(v,99991);window.__v=v;return 1})()");
  await lib.sleep(1800);
  const r = await act.click(c, "Quà xếp hạng", { byLabel: true, wait: 1800 });
  const labs = (await common.labels(c)).join(" | ");
  const strip = JSON.parse(await ev(c, `(function(){var o=[];(function w(n){if(n._lbCfg&&n._lbCfg.kind==="frame")o.push({id:n._lbCfg.id,run:!!n._lbRun});(n.getChildren()||[]).forEach(w)})(cc.director.getRunningScene());return JSON.stringify(o)})()`));
  const sids = strip.filter((x) => x.run).map((x) => x.id);
  result.check("popup Quà xếp hạng (Nạp): dải tháng 12 có 3 khung CHẠY 915/917/916 + chữ", !!r.ok && /Tháng 12 tặng thêm/.test(labs) && /Kim Vương/.test(labs) && [915, 916, 917].every((i) => sids.indexOf(i) >= 0), JSON.stringify(strip) + " " + labs.slice(-300));
  await lib.shot(c, path.join(shots, "3_popup_nap.png"));
  result.check("không lỗi JS/listener", (await common.problems(c)).length === 0, (await common.problems(c)).join(" | "));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
