// J285 — TOP 1 BXH Nạp: khung động 903 (bản LỖ GẦN VUÔNG mới) + avatar động 9004 "Naruto Cửu Vĩ".
// Hồ sơ: misc.lbReward = {nap:true} + misc.framesOwned = [903] ⇒ server cấp 903 (vĩnh viễn) và 9004 (theo hạng Nạp).
//   CLICK_SLOT=11 node work/tools/click/scenarios/t285_frame_avatar_nap.js --shots work/tools/reports/T285/shots
// Đo căn bằng harness của t187 (nguồn duy nhất, chép nguyên văn): khung = 1.8 × avatar, tâm lỗ = tâm avatar.
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;

const T187 = fs.readFileSync(path.join(__dirname, "t187_lb_align.js"), "utf8");
const HK = "const HARNESS = `";
const HARNESS = T187.slice(T187.indexOf(HK) + HK.length, T187.indexOf("`;", T187.indexOf(HK) + HK.length));

const TO_SCREEN = `function(n){var cv=document.getElementById('gameCanvas'),r=cv.getBoundingClientRect(),
  vp=cc.view.getViewPortRect(),sx=cc.view.getScaleX(),sy=cc.view.getScaleY(),s=n.getContentSize(),
  p=n.convertToWorldSpace(cc.p(s.width/2,s.height/2)),px=p.x*sx+vp.x,py=cv.height-(p.y*sy+vp.y);
  return {x:r.left+px*r.width/cv.width,y:r.top+py*r.height/cv.height};}`;

const hitJs = (kind, id) => `(function(){
  function walk(n,f){f(n);var ch=(n.getChildren?n.getChildren():[]).concat(n._protectedChildren||[]);for(var i=0;i<ch.length;i++)walk(ch[i],f);}
  var toScreen=${TO_SCREEN},hit=null;
  walk(window.__v,function(n){
    if(n._lbCfg&&n._lbCfg.kind==="${kind}"&&n._lbCfg.id===${id}&&!hit)
      hit={id:${id},mini:!!n._lbMini,run:!!n._lbRun,acts:n.getNumberOfRunningActions(),at:toScreen(n)};
  });
  return JSON.stringify(hit);
})()`;

// Ô (khung/avatar) về CSS px để cắt ảnh phóng to — theo TỈ LỆ cửa sổ để không phụ thuộc độ phân giải ảnh chụp.
const zoomJs = (kind, id) => `(function(){
  function walk(n,f){f(n);var ch=(n.getChildren?n.getChildren():[]).concat(n._protectedChildren||[]);for(var i=0;i<ch.length;i++)walk(ch[i],f);}
  var k=null;
  walk(cc.director.getRunningScene(),function(n){ if(!k&&n._lbCfg&&n._lbCfg.kind==="${kind}"&&n._lbCfg.id===${id})k=n; });
  if(!k)return JSON.stringify(null);
  var b=cc.rectApplyAffineTransform(cc.rect(0,0,k.width,k.height),k.getNodeToWorldTransform());
  var cv=document.getElementById('gameCanvas'),r=cv.getBoundingClientRect(),vp=cc.view.getViewPortRect(),
      sx=cc.view.getScaleX(),sy=cc.view.getScaleY();
  var x0=(b.x*sx+vp.x)*r.width/cv.width, x1=((b.x+b.width)*sx+vp.x)*r.width/cv.width,
      y0=(cv.height-((b.y+b.height)*sy+vp.y))*r.height/cv.height, y1=(cv.height-(b.y*sy+vp.y))*r.height/cv.height;
  return JSON.stringify({x:(r.left+x0)/window.innerWidth,y:(r.top+y0)/window.innerHeight,
    w:(x1-x0)/window.innerWidth,h:(y1-y0)/window.innerHeight});
})()`;

(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 11));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  fs.mkdirSync(shots, { recursive: true });
  const result = new lib.Result("t285_frame_avatar_nap");

  // (0) Hồ sơ: TOP 1 BXH Nạp (misc.lbReward.nap) + đã mở 903 (misc.framesOwned).
  const fixture = require("../fixture");
  const acc = await fixture.build(Object.assign({ slot: c.slot, out: path.join(shots, "acc.json") },
    common.BASE_FIXTURE, { heroes: [10010, 10020, 10030] }));
  // Sổ chủ (`server_state` name 'lb_reward') quyết định ai là TOP 1: đặt nap = nhân vật này rồi để `due()`
  // tự cấp quà như thật (không sửa tay misc.lbReward — lần đối chiếu kế tiếp sẽ ghi đè, đúng luật game).
  await lib.sleep(2500);   // mock ghi hồ sơ ngay sau khi phiên fixture đóng; UPDATE trước đó sẽ bị ghi đè
  lib.dbSql(c, "UPDATE server_state SET data = jsonb_set(jsonb_set(jsonb_set(data,'{nap}',to_jsonb($1::int),true),'{idx}',(data->'idx'),true),'{cycle}',(data->'cycle'),true) WHERE name = 'lb_reward'", [acc.character_id]);
  lib.dbSql(c, "UPDATE characters SET data = jsonb_set(data,'{misc,framesOwned}','[903]'::jsonb,true) WHERE id = $1", [acc.character_id]);
  await lib.sleep(11000);  // sổ có bộ đệm RAM 10 s trong mock (lb_reward.js TTL_MS) — chờ hết hạn để lần vào làng đọc sổ mới
  const home = await openMod.ensureHome(c, acc, {});
  if (!home.ok) throw new Error("không vào được màn làng: " + home.why);
  const owned = JSON.parse(await ev(c, "JSON.stringify((window.gamePlayer&&gamePlayer.lb_owned)||{})"));
  result.check("server cấp 903 (vĩnh viễn) + 9004 (TOP 1 Nạp)", (owned.frames || []).indexOf(903) >= 0 && (owned.heads || []).indexOf(9004) >= 0, JSON.stringify(owned));

  // (1) Đổi khung: ô 903 phải dùng ẢNH MỚI (9 khung) và CHẠY.
  await ev(c, `(function(){var v=new SelectFrameView();cc.director.getRunningScene().addChild(v,99991);window.__v=v;return 1})()`);
  await lib.sleep(1200);
  let hit = JSON.parse(await ev(c, hitJs("frame", 903)));
  const H = Number(await ev(c, "window.innerHeight"));
  for (const pct of [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]) {
    if (hit && hit.at.y > 30 && hit.at.y < H - 30) break;
    await ev(c, `(function(){var l=window.__v._listView;try{l.scrollToPercentVertical(${pct},0.2,false)}catch(e){try{l.jumpToPercentVertical(${pct})}catch(e2){}}return 1})()`);
    await lib.sleep(400);
    hit = JSON.parse(await ev(c, hitJs("frame", 903)));
  }
  if (!(hit && hit.at.y > 30 && hit.at.y < H - 30)) {   // vẫn khuất: dịch thẳng inner container cho ô vào giữa màn
    await ev(c, `(function(){var l=window.__v._listView,it=null,ch=l.getChildren();
      for(var i=0;i<ch.length;i++){(function w(n){if(n._lbCfg&&n._lbCfg.kind==="frame"&&n._lbCfg.id===903)it=n;var k=n.getChildren()||[];for(var j=0;j<k.length;j++)w(k[j])})(ch[i])}
      if(!it)return 0;var p=it.convertToWorldSpace(cc.p(it.width/2,it.height/2));
      var vy=cc.view.getViewPortRect().y+cc.winSize.height/2; l.getInnerContainer().y+=p.y-vy; return 1})()`);
    await lib.sleep(500);
    hit = JSON.parse(await ev(c, hitJs("frame", 903)));
  }
  result.check("Đổi khung: ô 903 khung CHẠY, không mini", !!hit && hit.run && !hit.mini && hit.acts > 0, JSON.stringify(hit));
  await lib.shot(c, path.join(shots, "1_doi_khung_903.png"));
  const clickF = hit ? await act.click(c, "TOP NẠP", { at: [hit.at.x, hit.at.y], wait: 1800 })
    : { ok: false, cmds: [], toasts: [], why: "không thấy ô 903" };
  result.check("bấm ô 903 gửi ChangeFrame", !!clickF.ok && /ChangeFrame/.test(JSON.stringify(clickF.cmds || [])), JSON.stringify(clickF.cmds || []));
  result.check("server nhận ChangeFrame, không toast lỗi", (clickF.toasts || []).length === 0, (clickF.toasts || []).join(" | "));
  await lib.sleep(900);
  let icon = Number(await ev(c, "gamePlayer.icon"));
  result.check("đeo khung thật: gamePlayer.icon = 903…", Math.floor(icon / 100000) === 903, "icon=" + icon);

  await ev(c, `(function(){try{if(window.__v&&window.__v.isRunning())window.__v.removeFromParent()}catch(e){}return 1})()`);
  // (2) Đổi avatar: ô 9004 có trong danh sách (LbReward.list("head")), CHẠY, bấm là đeo.
  await ev(c, `(function(){var v=new SelectHeadView();cc.director.getRunningScene().addChild(v,99992);window.__v=v;return 1})()`);
  await lib.sleep(1200);
  let hitAv = JSON.parse(await ev(c, hitJs("head", 9004)));
  for (const pct of [0, 20, 40, 60, 80, 100]) {
    if (hitAv && hitAv.at.y > 30 && hitAv.at.y < H - 30) break;
    await ev(c, `(function(){try{window.__v._listView.jumpToPercentVertical(${pct})}catch(e){return 0}return 1})()`);
    await lib.sleep(450);
    hitAv = JSON.parse(await ev(c, hitJs("head", 9004)));
  }
  result.check("Đổi avatar: ô 9004 khung CHẠY, không mini", !!hitAv && hitAv.run && !hitAv.mini && hitAv.acts > 0, JSON.stringify(hitAv));
  await lib.shot(c, path.join(shots, "2_doi_avatar_9004.png"));
  const clickA = hitAv ? await act.click(c, "Avatar Naruto Cửu Vĩ", { at: [hitAv.at.x, hitAv.at.y], wait: 1800 })
    : { ok: false, cmds: [], toasts: [], why: "không thấy ô 9004" };
  result.check("bấm ô 9004 gửi ChangeIcon", !!clickA.ok && /ChangeIcon/.test(JSON.stringify(clickA.cmds || [])), JSON.stringify(clickA.cmds || []));
  result.check("server nhận ChangeIcon, không toast lỗi", (clickA.toasts || []).length === 0, (clickA.toasts || []).join(" | "));
  await lib.sleep(900);
  icon = Number(await ev(c, "gamePlayer.icon"));
  result.check("đeo avatar thật: gamePlayer.icon % 100000 = 9004", icon % 100000 === 9004, "icon=" + icon);

  await ev(c, `(function(){try{if(window.__v){window.__v.removeFromParent();window.__v=null}}catch(e){}return 1})()`);
  await lib.sleep(500);
  // (3) Làng: khung 903 + avatar 9004 cùng vẽ, tâm lỗ = tâm avatar, avatar nằm trong khung (harness t187).
  await lib.sleep(900);
  const al = JSON.parse(await ev(c, `(function(){${HARNESS};return JSON.stringify(window.__lbm(cc.director.getRunningScene()))})()`));
  const f = (al || []).filter((o) => o.t === "frame" && o.id === 903)[0];
  const av = (al || []).filter((o) => o.t === "head" && o.id === 9004)[0];
  const langShot = path.join(shots, "3_lang_903_9004.png");
  await lib.shot(c, langShot);
  result.check("Làng: avatar 9004 đang vẽ", !!av, JSON.stringify(av));
  result.check("Làng: khung 903 đang vẽ quanh avatar 9004", !!f && !f.noAv, JSON.stringify(f));
  result.check("căn: tâm lỗ khung 903 = tâm avatar (≤2px)", !!f && f.dctr <= 2, f ? "dctr=" + f.dctr : "không thấy khung");
  result.check("căn: khung 903 phủ kín ô khung tĩnh (fill ≥ 0.95)", !!f && f.fill >= 0.95, f ? "fill=" + f.fill + " inCell=" + f.inCell + " (lỗ lệch tâm nên khung nhích lên " + (f.ovY - f.cellOvY).toFixed(1) + "px so với ô)" : "");
  // Lỗ MỚI gần vuông (bản cũ 2:1 làm avatar vuông thò ra trên/dưới rất nhiều) + avatar nằm trong viền khung.
  const holeR = f ? Math.max(f.holeW, f.holeH) / Math.min(f.holeW, f.holeH) : 99;
  result.check("lỗ 903 gần VUÔNG (cạnh dài/cạnh ngắn ≤ 1.25 — bản 2:1 cũ ≈ 1.9)", holeR <= 1.25,
    f ? f.holeW + "x" + f.holeH + " tỉ lệ " + holeR.toFixed(2) : "");
  result.check("avatar 9004 nằm trong lỗ khung 903 ≥ 90% mỗi cạnh",
    !!f && f.holeW >= f.avW * 0.9 && f.holeH >= f.avH * 0.7,
    f ? "lỗ " + f.holeW + "x" + f.holeH + " / avatar " + f.avW + "x" + f.avH : "");

  // (4) Ảnh phóng to góc avatar: cắt từ ảnh làng (3×) để người dùng soi viền khung/lỗ.
  const box = JSON.parse(await ev(c, zoomJs("frame", 903)));
  if (box) {
    const pad = 0.03;
    const x = Math.max(0, box.x - pad), y = Math.max(0, box.y - pad);
    const w = Math.min(1 - x, box.w + pad * 2), h = Math.min(1 - y, box.h + pad * 2);
    execFileSync("python3", ["-I", "-c",
      "import sys\nfrom PIL import Image\ni=Image.open(sys.argv[1]);W,H=i.size\n" +
      "b=[float(v) for v in sys.argv[2:6]]\nc=i.crop((int(b[0]*W),int(b[1]*H),int((b[0]+b[2])*W),int((b[1]+b[3])*H)))\n" +
      "c=c.resize((c.width*3,c.height*3),Image.LANCZOS);c.save(sys.argv[6])",
      langShot, String(x), String(y), String(w), String(h), path.join(shots, "4_zoom_lo_903.png")]);
  }
  result.check("không lỗi JS/listener", (await common.problems(c)).length === 0, (await common.problems(c)).join(" | "));

  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
