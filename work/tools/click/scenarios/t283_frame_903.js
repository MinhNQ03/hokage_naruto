// J283 — khung động 903 "TOP NẠP" (mốc nạp $800, sự kiện Nạp Mỗi Ngày): hồ sơ ĐÃ có 903
// (misc.framesOwned) ⇒ Đổi khung thấy ô 903 chạy được ⇒ bấm là đeo ⇒ Làng vẽ khung 903 CĂN ĐÚNG lỗ avatar.
// Đo căn bằng harness __lbm của t187 (cùng luật T215/T216: khung = 1.8 × avatar, tâm lỗ = tâm avatar).
//   CLICK_SLOT=11 node work/tools/click/scenarios/t283_frame_903.js --acc <acc.json> --shots work/tools/reports/T283/shots
//   (không có --acc thì dựng hồ sơ mới rồi ghi misc.framesOwned; khi đó mock phải nạp lại mới thấy 903)
const path = require("path");
const fs = require("fs");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;

// Harness căn khung của t187 (nguồn duy nhất: chép nguyên văn từ file đó, không viết lại luật).
const T187 = fs.readFileSync(path.join(__dirname, "t187_lb_align.js"), "utf8");
const HK = "const HARNESS = `";
const HARNESS = T187.slice(T187.indexOf(HK) + HK.length, T187.indexOf("`;", T187.indexOf(HK) + HK.length));

// WORLD -> CSS px, GIỐNG /ui và /click của work/tools/player.js ⇒ bấm đúng chỗ người chơi nhìn thấy.
const TO_SCREEN = `function(n){var cv=document.getElementById('gameCanvas'),r=cv.getBoundingClientRect(),
  vp=cc.view.getViewPortRect(),sx=cc.view.getScaleX(),sy=cc.view.getScaleY(),s=n.getContentSize(),
  p=n.convertToWorldSpace(cc.p(s.width/2,s.height/2)),px=p.x*sx+vp.x,py=cv.height-(p.y*sy+vp.y);
  return {x:r.left+px*r.width/cv.width,y:r.top+py*r.height/cv.height};}`;

// Ô 903 trong danh sách Đổi khung: {run, mini, acts, at} hoặc null.
const HIT_JS = `(function(){
  function walk(n,f){f(n);var ch=(n.getChildren?n.getChildren():[]).concat(n._protectedChildren||[]);for(var i=0;i<ch.length;i++)walk(ch[i],f);}
  var toScreen=${TO_SCREEN},hit=null;
  walk(window.__v,function(n){
    if(n._lbCfg&&n._lbCfg.kind==="frame"&&n._lbCfg.id===903&&!hit)
      hit={id:903,mini:!!n._lbMini,run:!!n._lbRun,acts:n.getNumberOfRunningActions(),at:toScreen(n)};
  });
  return JSON.stringify(hit);
})()`;

(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 11));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  const result = new lib.Result("t283_frame_903");

  const accFile = opt("acc");
  let acc;
  if (accFile && accFile !== true) acc = JSON.parse(fs.readFileSync(path.resolve(accFile), "utf8"));
  else {
    const fixture = require("../fixture");
    acc = await fixture.build(Object.assign({ slot: c.slot, out: path.join(shots, "acc.json") },
      common.BASE_FIXTURE, { heroes: [10010, 10020, 10030] }));
    lib.dbSql(c, "UPDATE characters SET data = jsonb_set(data,'{misc,framesOwned}','[903]'::jsonb,true) WHERE id = $1", [acc.character_id]);
  }
  const home = await openMod.ensureHome(c, acc, {});
  if (!home.ok) throw new Error("không vào được màn làng: " + home.why);

  // (1) Đổi khung: ô 903 có trong danh sách, khung CHẠY, KHÔNG phải bản mini.
  await ev(c, `(function(){var v=new SelectFrameView();cc.director.getRunningScene().addChild(v,99991);window.__v=v;return 1})()`);
  await lib.sleep(1200);
  let hit = JSON.parse(await ev(c, HIT_JS));
  const own = JSON.parse(await ev(c, `JSON.stringify((window.gamePlayer&&gamePlayer.lb_owned&&gamePlayer.lb_owned.frames)||[])`));
  result.check("hồ sơ đã có khung 903 (gamePlayer.lb_owned.frames)", own.indexOf(903) >= 0, JSON.stringify(own));

  // Cuộn danh sách tới chỗ NHÌN THẤY ô 903 rồi mới bấm (như người chơi).
  const H = Number(await ev(c, "window.innerHeight"));
  for (const pct of [0, 20, 40, 60, 80, 100]) {
    if (hit && hit.at.y > 30 && hit.at.y < H - 30) break;
    await ev(c, `(function(){window.__v._listView.jumpToPercentVertical(${pct});return 1})()`);
    await lib.sleep(450);
    hit = JSON.parse(await ev(c, HIT_JS));
  }
  result.check("Đổi khung: ô 903 khung CHẠY, không mini", !!hit && hit.run && !hit.mini && hit.acts > 0, JSON.stringify(hit));
  await lib.shot(c, path.join(shots, "doi_khung_903.png"));

  // (2) Bấm NHƯ NGƯỜI CHƠI vào đúng ô 903 ⇒ client gửi ChangeFrame ⇒ server nhận ⇒ màn đóng.
  const click = hit ? await act.click(c, "TOP NẠP", { at: [hit.at.x, hit.at.y], wait: 1800 })
    : { ok: false, cmds: [], toasts: [], why: "không thấy ô 903" };
  const cmds = JSON.stringify(click.cmds || []);
  result.check("bấm ô 903 gửi ChangeFrame", !!click.ok && /ChangeFrame/.test(cmds), cmds);
  result.check("server nhận ChangeFrame, không toast lỗi", (click.toasts || []).length === 0, (click.toasts || []).join(" | "));
  await lib.sleep(900);
  const closed = await ev(c, `(function(){return !!(window.__v&&window.__v.isRunning&&window.__v.isRunning())})()`);
  result.check("đeo xong: màn Đổi khung tự đóng", closed === false, "còn mở=" + closed);
  const icon = Number(await ev(c, "gamePlayer.icon"));
  result.check("server đổi khung thật: gamePlayer.icon = 903…", Math.floor(icon / 100000) === 903, "icon=" + icon);

  // (3) Làng: khung 903 vẽ quanh avatar, đúng ô khung + tâm lỗ = tâm avatar (harness t187).
  await lib.sleep(900);
  const al = JSON.parse(await ev(c, `(function(){${HARNESS};return JSON.stringify(window.__lbm(cc.director.getRunningScene()))})()`));
  await lib.shot(c, path.join(shots, "lang_903.png"));
  const f = (al || []).filter((o) => o.t === "frame" && o.id === 903)[0];
  result.check("Làng: khung 903 đang vẽ quanh avatar", !!f && !f.noAv, JSON.stringify(al));
  result.check("Làng: khung 903 CHẠY (có action lặp)", Number(await ev(c, "(function(){var w=[];function walk(n){if(n._lbCfg&&n._lbCfg.id===903)w.push(n.getNumberOfRunningActions());(n.getChildren()||[]).forEach(walk)}walk(cc.director.getRunningScene());return w.length?w[0]:0})()")) > 0, "");
  result.check("căn: tâm lỗ khung = tâm avatar (≤2px)", !!f && f.dctr <= 2, f ? "dctr=" + f.dctr : "không thấy khung");
  result.check("căn: khung chiếm đúng ô khung tĩnh (fill ≥ 0.95)", !!f && f.inCell && f.fill >= 0.95, f ? JSON.stringify(f) : "");
  result.check("căn: khung không tràn màn hơn ô (ovX/ovY ≤ cellOv)", !!f && f.ovX <= f.cellOvX && f.ovY <= f.cellOvY,
    f ? JSON.stringify({ ovX: f.ovX, ovY: f.ovY, cx: f.cellOvX, cy: f.cellOvY }) : "");
  result.check("không lỗi JS/listener", (await common.problems(c)).length === 0, (await common.problems(c)).join(" | "));

  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
