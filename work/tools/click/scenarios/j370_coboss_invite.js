// J370 — popup MỜI Huyết Nguyệt: bấm CHUỘT THẬT vào TỪ CHỐI / VÀO (toạ độ ảnh nút). Lỗi cũ: cc.Menu không
// setPosition(0,0) ⇒ vùng chạm lệch nửa màn, bấm không ăn; VÀO gửi Join khi Hub còn chờ CoBossInfo ⇒ bị chặn.
// Chạy: CLICK_SLOT=23 PGDATABASE=ninja_test node work/tools/click/scenarios/j370_coboss_invite.js --slot 23 --shots <dir>
const path = require("path");
const lib = require("../lib");
const common = require("./common");
const TO_S = `function(n){var cv=document.getElementById('gameCanvas'),r=cv.getBoundingClientRect(),vp=cc.view.getViewPortRect(),sx=cc.view.getScaleX(),sy=cc.view.getScaleY(),p=n.convertToWorldSpace(cc.p(0,0)),px=p.x*sx+vp.x,py=cv.height-(p.y*sy+vp.y);return {x:r.left+px*r.width/cv.width,y:r.top+py*r.height/cv.height};}`;
(async () => {
  const S = await common.prepare({ name: "j370_coboss_invite", fixture: { lv: 60 } });
  const { c, shots, result } = S;
  const nav = lib.nav(c);
  const invite = async () => {
    await nav.ev(`(function(){CoBoss.open();return 1})()`);
    await lib.sleep(2000);
    await nav.ev(`(function(){var C=CoBoss;C.invites=C.invites||[];C.invites.push({code:311442,diff:1,boss:"Son Goku",from:{name:"Bạn"},expireAt:Date.now()/1000+(C.offset||0)/1000+120});C.showNextInvite();
      var n=Netty.shared();if(!n.__j370){n.__j370=n.sendPackage;n.sendPackage=function(c,p){window.__s.push(c);return n.__j370.apply(n,arguments)}};window.__s=[];return 1})()`);
    await lib.sleep(1000);
    return JSON.parse(await nav.ev(`(function(){var t=${TO_S},o={};CoBoss.popup.getChildren().forEach(function(b){if(b._cobossBtn)o[b._cobossBtn]=t(b)});return JSON.stringify(o)})()`));
  };
  let pos = await invite();
  await lib.shot(c, path.join(shots, "j370_01_popup.png"));
  await nav.click(pos["TỪ CHỐI"].x, pos["TỪ CHỐI"].y); await lib.sleep(1200);
  let st = JSON.parse(await nav.ev(`JSON.stringify({popup:!!CoBoss.popup,sent:window.__s})`));
  result.check("bấm chuột vào TỪ CHỐI ⇒ đóng popup + gửi CoBossDecline", !st.popup && st.sent.indexOf("CoBossDecline") >= 0, JSON.stringify(st));
  pos = await invite();
  await nav.click(pos["VÀO"].x, pos["VÀO"].y); await lib.sleep(2500);
  st = JSON.parse(await nav.ev(`JSON.stringify({popup:!!CoBoss.popup,sent:window.__s})`));
  result.check("bấm chuột vào VÀO ⇒ đóng popup + gửi CoBossJoin (chờ CoBossInfo xong)", !st.popup && st.sent.indexOf("CoBossJoin") >= 0, JSON.stringify(st));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + ((e && e.stack) || e)); process.exit(1); });
