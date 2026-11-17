// J286 — GM CHỌN & TẶNG khung động / avatar động từ console, rồi vào game kiểm quyền sở hữu.
// Kịch bản (click thật trên DOM console + click thật trong game):
//   (1) console: Tài khoản → tìm tài khoản → mở chi tiết → "Thêm / bớt đồ & ninja" → gõ "TOP NẠP"
//       ⇒ danh sách có dòng "Khung động TOP NẠP #903 · Khung avatar động" (ảnh 1) → bấm dòng đó → nhập lý
//       do → "Áp dụng" (đi đúng API /bag của console).
//   (2) game: Đổi khung ⇒ ô 903 đã mở, bấm là đeo được (ảnh 2) ⇒ quyền vĩnh viễn đã ghi, không cần túi.
//   CLICK_SLOT=11 node work/tools/click/scenarios/j286_admin_dyn.js --shots work/tools/reports/T286/shots
const path = require("path");
const fs = require("fs");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const fixture = require("../fixture");
const nav = (c) => lib.nav(c);
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;

const HIT = `(function(){
  function walk(n,f){f(n);var ch=(n.getChildren?n.getChildren():[]).concat(n._protectedChildren||[]);for(var i=0;i<ch.length;i++)walk(ch[i],f);}
  var hit=null;
  walk(window.__v,function(n){ if(!hit&&n._lbCfg&&n._lbCfg.kind==="frame"&&n._lbCfg.id===903){
    var cv=document.getElementById('gameCanvas'),r=cv.getBoundingClientRect(),vp=cc.view.getViewPortRect(),
        sx=cc.view.getScaleX(),sy=cc.view.getScaleY(),s=n.getContentSize(),
        p=n.convertToWorldSpace(cc.p(s.width/2,s.height/2)),px=p.x*sx+vp.x,py=cv.height-(p.y*sy+vp.y);
    hit={run:!!n._lbRun,mini:!!n._lbMini,acts:n.getNumberOfRunningActions(),
      at:{x:r.left+px*r.width/cv.width,y:r.top+py*r.height/cv.height}}; }});
  return JSON.stringify(hit);})()`;

(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 11));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  fs.mkdirSync(shots, { recursive: true });
  const result = new lib.Result("j286_admin_dyn");
  const n = nav(c);

  // Hồ sơ MỚI: chưa có misc.framesOwned — đúng cảnh người chơi thường được GM tặng.
  const acc = await fixture.build(Object.assign({ slot: c.slot, out: path.join(shots, "acc.json") },
    common.BASE_FIXTURE, { heroes: [10010, 10020, 10030] }));
  const st = lib.loadState(c.slot);
  const owner = st.owner || { user: "click_owner", pass: "click-owner-pass" };

  // ---------- (1) CONSOLE ----------
  await ev(c, "location.href='http://127.0.0.1:" + c.admin + "/'");
  await lib.sleep(2000);
  // Đăng nhập bằng XHR ĐỒNG BỘ: /eval của player.js không chờ Promise, fetch + reload ngay sẽ huỷ request.
  const loginCode = await ev(c, "(function(){try{var x=new XMLHttpRequest();x.open('POST','/api/login',false);" +
    "x.setRequestHeader('content-type','application/json');x.send(" +
    JSON.stringify(JSON.stringify({ username: owner.user, password: owner.pass })) + ");return x.status}catch(e){return -1}})()");
  result.check("console: đăng nhập owner", Number(loginCode) === 200, "status=" + loginCode);
  await ev(c, "location.reload()");
  await lib.sleep(2500);
  await ev(c, "location.hash='#/accounts'");
  await lib.sleep(1500);
  const found = await ev(c, `(function(){var q=document.querySelector('#accQ');if(!q)return 0;
    q.value=${JSON.stringify(acc.user)};var b=document.querySelector('#accSearch');if(!b)return 0;b.click();return 1})()`);
  await lib.sleep(1500);
  const opened = await ev(c, `(function(){var tr=document.querySelector('#accList tbody tr');if(!tr)return 0;tr.click();return 1})()`);
  result.check("console: tìm và mở được tài khoản", found === 1 && opened === 1, "found=" + found + " opened=" + opened);
  await lib.sleep(1500);
  const bag = await ev(c, `(function(){var b=document.querySelector('#accDetail [data-act=bag]');if(!b)return 0;b.click();return 1})()`);
  await lib.sleep(1200);
  result.check("console: mở form 'Thêm / bớt đồ & ninja'", bag === 1, "bag=" + bag);
  const typed = await ev(c, `(function(){var i=document.querySelector('#bgSearch');if(!i)return 0;
    i.value='TOP NẠP';i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
  await lib.sleep(2000);
  const rowText = await ev(c, `(function(){var r=document.querySelector('#bgResults .pick[data-id="903"]');return r?r.textContent.replace(/\\s+/g,' ').trim():''})()`);
  result.check("console: gõ 'TOP NẠP' ra dòng #903 đúng tên + nhãn loại",
    typed === 1 && String(rowText).indexOf("Khung động TOP NẠP") >= 0 && String(rowText).indexOf("#903") >= 0 &&
    String(rowText).indexOf("Khung avatar động") >= 0, JSON.stringify(rowText));
  await lib.shot(c, path.join(shots, "1_console_chon_903.png"));
  const picked = await ev(c, `(function(){var r=document.querySelector('#bgResults .pick[data-id="903"]');if(!r)return 0;r.click();return 1})()`);
  await lib.sleep(600);
  const chosen = await ev(c, `(function(){var e=document.querySelector('#bgChosen');return e?e.textContent.replace(/\\s+/g,' ').trim():''})()`);
  const reason = await ev(c, `(function(){var t=document.querySelector('#bgReason');if(!t)return 0;t.value='J286 tặng khung động TOP NẠP';t.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
  result.check("console: chọn được #903 vào ô 'Đã chọn'", picked === 1 && String(chosen).indexOf("903") >= 0, JSON.stringify(chosen));
  const applied = await ev(c, `(function(){var b=document.querySelector('#modalOk');if(!b)return 0;b.click();return 1})()`);
  await lib.sleep(3000);
  const toast = await ev(c, "(function(){var t=document.querySelector('.toast');return t?t.textContent.replace(/\\s+/g,' ').trim():''})()");
  result.check("console: bấm 'Áp dụng' -> tặng thành công (toast không lỗi)",
    applied === 1 && reason === 1 && String(toast).length > 0 && !/lỗi|thất bại|Lỗi/i.test(String(toast)), JSON.stringify(toast));
  const dbRow = lib.dbSql(c, "SELECT data->'misc'->'framesOwned' AS f FROM characters WHERE id = $1", [acc.character_id]);
  const owned = (dbRow[0] && dbRow[0].f) || [];
  result.check("DB: misc.framesOwned có 903 (quyền vĩnh viễn, không vào túi)", owned.indexOf(903) >= 0, JSON.stringify(owned));
  const bagRow = lib.dbSql(c, "SELECT count(*)::int AS n FROM character_items WHERE character_id = $1 AND item_id = 903", [acc.character_id]);
  result.check("DB: túi KHÔNG có 903", !bagRow[0] || Number(bagRow[0].n) === 0, JSON.stringify(bagRow[0]));

  // ---------- (2) GAME ----------
  await ev(c, "location.href='http://127.0.0.1:" + c.client + "/'");
  await lib.sleep(3000);
  const home = await openMod.ensureHome(c, acc, {});
  if (!home.ok) throw new Error("không vào được màn làng: " + home.why);
  const lb = JSON.parse(await ev(c, "JSON.stringify((window.gamePlayer&&gamePlayer.lb_owned)||{})"));
  result.check("game: server cấp quyền 903 cho nhân vật", (lb.frames || []).indexOf(903) >= 0, JSON.stringify(lb));

  await ev(c, "(function(){var v=new SelectFrameView();cc.director.getRunningScene().addChild(v,99991);window.__v=v;return 1})()");
  await lib.sleep(1500);
  let hit = JSON.parse(await ev(c, HIT));
  const H = Number(await ev(c, "window.innerHeight"));
  const vis = (h) => !!h && h.at.y > 30 && h.at.y < H - 30;
  // Cuộn danh sách y như người chơi (t285 dùng cùng cách): 903 là khung ĐỘNG nên nằm cuối danh sách.
  for (const pct of [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]) {
    if (vis(hit)) break;
    await ev(c, `(function(){var l=window.__v._listView;try{l.scrollToPercentVertical(${pct},0.2,false)}catch(e){try{l.jumpToPercentVertical(${pct})}catch(e2){}}return 1})()`);
    await lib.sleep(450);
    hit = JSON.parse(await ev(c, HIT));
  }
  result.check("Đổi khung: ô 903 có trong danh sách, CHẠY và NHÌN THẤY", !!hit && hit.run && !hit.mini && vis(hit), JSON.stringify(hit));
  await lib.shot(c, path.join(shots, "2_doi_khung_903.png"));
  const clickF = hit ? await act.click(c, "TOP NẠP", { at: [hit.at.x, hit.at.y], wait: 1800 })
    : { ok: false, cmds: [], toasts: [], why: "không thấy ô 903" };
  await lib.sleep(900);
  const icon = Number(await ev(c, "gamePlayer.icon"));
  result.check("bấm ô 903: gửi ChangeFrame, không toast lỗi, đeo thật (icon 903…)",
    /ChangeFrame/.test(JSON.stringify(clickF.cmds || [])) && (clickF.toasts || []).length === 0 && Math.floor(icon / 100000) === 903,
    "cmds=" + JSON.stringify(clickF.cmds || []) + " toasts=" + JSON.stringify(clickF.toasts || []) + " icon=" + icon);
  result.check("không lỗi JS/listener", (await common.problems(c)).length === 0, (await common.problems(c)).join(" | "));

  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
