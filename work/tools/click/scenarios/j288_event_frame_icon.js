// J288 — MỤC QUÀ SỰ KIỆN phải VẼ ĐƯỢC HÌNH khung/avatar ĐỘNG (người dùng 17/11: "mốc 800$ nó không
// add hình cái khung vào mục quà sự kiện"). Id động (901..903 / 9001..9004) không có dòng ConfigData.item
// nên trước J288 ô quà là ô TRỐNG; nay ActiveItem vẽ ảnh alias của LbReward (#item_903.png).
//
//   GAME_EVENTS_FILE=/tmp/j288_events.json bash work/tools/click/env.sh up 12   # file có 903 trong rewards
//   node work/tools/click/scenarios/j288_event_frame_icon.js --slot 12 --shots work/tools/reports/T288/shots
const path = require("path");
const lib = require("../lib");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;

const TO_SCREEN = `function(n){var cv=document.getElementById('gameCanvas'),r=cv.getBoundingClientRect(),
  vp=cc.view.getViewPortRect(),sx=cc.view.getScaleX(),sy=cc.view.getScaleY(),s=n.getContentSize(),
  p=n.convertToWorldSpace(cc.p(s.width/2,s.height/2)),px=p.x*sx+vp.x,py=cv.height-(p.y*sy+vp.y);
  return {x:r.left+px*r.width/cv.width,y:r.top+py*r.height/cv.height};}`;

// Tìm ô quà khung 903 trong cây ActiveView: {found, run (đang chạy animation), mini, scale, at, visible}
const FIND_903 = `(function(){
  function walk(n,f){f(n);var ch=(n.getChildren?n.getChildren():[]).concat(n._protectedChildren||[]);for(var i=0;i<ch.length;i++)walk(ch[i],f);}
  var toScreen=${TO_SCREEN}, hit=null;
  walk(window.__v,function(n){
    if(!hit && n._lbCfg && n._lbCfg.kind==="frame" && n._lbCfg.id===903){
      var cv=document.getElementById('gameCanvas');
      hit={found:true, run:!!n._lbRun, mini:!!n._lbMini, acts:n.getNumberOfRunningActions(),
        scale:Math.round(n.getScaleX()*100)/100, w:Math.round(n.getContentSize().width*n.getScaleX()),
        h:Math.round(n.getContentSize().height*n.getScaleY()), at:toScreen(n),
        onScreen:(toScreen(n).x>0&&toScreen(n).x<cv.width&&toScreen(n).y>0&&toScreen(n).y<cv.height)};
    }
  });
  return JSON.stringify(hit);
})()`;

// Dải quà của dòng $800: đếm số ô quà (ActiveItem) cùng hộp với ô khung 903.
const STRIP_JS = `(function(){
  var sprite=null;
  (function walk(x){
    if(!sprite && x instanceof ActiveItem && x._data && x._data.item_id===903) sprite=x;
    if(sprite) return;
    var ch=(x.getChildren?x.getChildren():[]).concat(x._protectedChildren||[]); for(var i=0;i<ch.length;i++)walk(ch[i]);
  })(window.__v);
  if(!sprite) return JSON.stringify({count:0,why:"khong-co-o-903"});
  var box=sprite.parent, kids=(box&&box.getChildren&&box.getChildren())||[], n=0;
  for(var i=0;i<kids.length;i++) if(kids[i] instanceof ActiveItem) n++;
  return JSON.stringify({count:n});
})()`;

// Mở sự kiện "Nạp Mỗi Ngày" trong màn Hoạt động: nhóm của nó thuộc THẺ 4 ("Nạp Tích Lũy") nên phải
// MỞ THẺ trước (initScroll dựng lại danh sách) rồi mới tìm được nút của nhóm (như người chơi bấm thẻ).
const OPEN_NAP = `(function(){
  var v=window.__v, key=null, keys=Object.keys(v._activitys||{});
  for(var i=0;i<keys.length;i++){
    var g=v._activitys[keys[i]]||[];
    if(g.length && String(g[0].title||"").split(";")[0].trim().indexOf("N\u1ea1p M\u1ed7i Ng\u00e0y")===0){ key=keys[i]; break; }
  }
  if(key===null) return "khong-thay-nhom";
  v._expandState[4]=true;
  v.initScroll();
  var btn=v._findBtnByTag(key);
  if(!btn) return "khong-thay-nut:"+key;
  v.onSelect(btn);
  return "ok:"+key;
})()`;

(async () => {
  const S = await common.prepare({ name: "j288_event_frame_icon" });
  const { c, shots, result } = S;

  // (1) Mở màn Hoạt động — ctor tự chọn mục đầu; sau đó chọn đúng nhóm "Nạp Mỗi Ngày".
  await ev(c, `(function(){var v=new ActiveView();cc.director.getRunningScene().addChild(v,99991);window.__v=v;return 1})()`);
  await lib.sleep(1500);
  const picked = await ev(c, OPEN_NAP);
  await lib.sleep(900);
  result.check("mở được nhóm sự kiện 'Nạp Mỗi Ngày' trong màn Hoạt động", String(picked).indexOf("ok:") === 0, String(picked));

  // (2) Đưa dòng $800 vào giữa khung nhìn (dòng cuối của nhóm): dịch inner container theo đúng vị trí
  // ô khung 903 — cuộn "mù" bằng % không ổn định với các dòng cao thấp khác nhau.
  let hit = null;
  for (let i = 0; i < 6; i += 1) {
    hit = JSON.parse(await ev(c, FIND_903));
    if (hit && hit.at.y > 380 && hit.at.y < 500) break;
    const dy = hit ? Math.round(hit.at.y - 450) : 0;
    await ev(c, `(function(){var v=window.__v,s=v._activity_scroll,ic=s.getInnerContainer();
      ic.setPositionY(ic.y + ${dy});return Math.round(ic.y)})()`);
    await lib.sleep(350);
  }
  hit = JSON.parse(await ev(c, FIND_903));
  result.check("mục quà mốc $800 có ô HÌNH khung động 903 (trước J288 là ô trống)",
    !!hit && hit.found && hit.onScreen, JSON.stringify(hit));
  result.check("ô khung 903 vừa ô quà (≤100px, không tràn sang ô bên)", !!hit && hit.w <= 100 && hit.h <= 100 && hit.scale < 0.7,
    JSON.stringify(hit && { w: hit.w, h: hit.h, scale: hit.scale }));
  result.check("khung 903 trong ô quà CHẠY animation (không phải ảnh đứng im)",
    !!hit && hit.run && hit.acts > 0, JSON.stringify(hit && { run: hit.run, acts: hit.acts }));
  // Dải quà mốc $800 phải có ĐỦ 8 ô (7 vật phẩm + khung), tất cả nằm trong khung nhìn — trước J288 dải
  // này biến mất hoàn toàn trên web (8 quà ⇒ nhánh ccui.ScrollView + SCISSOR phá clip danh sách cha).
  const strip = JSON.parse(await ev(c, STRIP_JS));
  result.check("dải quà $800 hiện đủ 8 ô (7 vật phẩm + khung động 903)",
    strip.count === 8, JSON.stringify(strip));
  await lib.shot(c, path.join(shots, "muc_qua_800_co_khung_903.png"));

  // (3) Đối chứng: mốc $800 KHÔNG có ô trống lạc — số ô quà = số dòng reward server gửi (7 vật phẩm + 1 khung).
  const count = JSON.parse(await ev(c, `(function(){
    var v=window.__v,n=0;
    function walk(x){ if(x instanceof ActiveItem) n++; var ch=(x.getChildren?x.getChildren():[]).concat(x._protectedChildren||[]); for(var i=0;i<ch.length;i++)walk(ch[i]); }
    walk(window.__v); return JSON.stringify(n);
  })()`));
  result.check("màn chi tiết dựng đủ ô quà (mỗi mốc một lưới, có ô khung 903)", Number(count) >= 10, "số ô ActiveItem = " + count);

  result.summary();
  process.exit(0);
})().catch((e) => { console.log("FAIL  exception: " + e.stack); process.exit(1); });
