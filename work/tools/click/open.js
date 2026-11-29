// CLICK KIT — MỞ MÀN THEO TÊN (Verify mode: mở thẳng màn, không click qua đường dài).
//
//   node work/tools/click/open.js --slot 1 --acc work/tools/click/logs/1/acc.json --screen arena
//   node work/tools/click/open.js --slot 1 --user u --pass p --screen shop:ninja
//   node work/tools/click/open.js --slot 1 --screen battlepass --shot shots/bp.png --json
//   node work/tools/click/open.js --slot 1 --screen admin:accounts      # console GM của slot
//
// Màn hỗ trợ (tên → cách mở):
//   home            về màn làng (đóng mọi màn đang mở)
//   battlepass      bảng BATTLE PASS (badge ở làng)
//   lottery         vòng quay "Số rút thưởng" (Hoạt động → vòng quay)
//   arena           Đấu Trường (PkView)
//   noend           Tháp Vô Cực (NOEndTowerView, tháp vô hạn 10)
//   shadow          Lôi Đài Kage (ShadowView — bóng tối, mở ở cấp 52 + >=15 ninja)
//   shop[:tab]      shop Ninja; tab: ninja|mystery|gold|sp|stone|boruto  (mặc định ninja)
//   bag             balô (BagMainLayer)
//   aboard          hồ sơ nhân vật (AboardView — avatar ở làng)
//   beast           Vĩ thú nâng cấp (TailsUpgrade)
//   mail            hộp thư (MailView)
//   treasure        Bảo vật (TreasureBoxView)
//   school          Học viện (SchoolView)
//   admin:<trang>   console GM: overview|accounts|mail|cycle|recharge|battlepass|settings|ledger|audit
//
// Mở bằng CLICK THẬT vào nhãn ở làng khi nhãn đó có trên màn (openFromHome của screen_nav.js);
// không có (badge ảnh, popup sự kiện) thì gọi đúng hàm mở màn của client qua /eval — đúng phạm vi
// Verify mode, hành vi cần kiểm vẫn phải là cú bấm thật của act.js.
//
// Tuỳ chọn: --slot N --acc file.json | --user U --pass P [--server N] --screen <tên> [--shot file]
//           [--json] [--timeout ms] [--by label|js|auto] [--stay] (đừng đăng nhập lại nếu đang ở làng)
const fs = require("fs");
const path = require("path");
const lib = require("./lib");

// Các hàm mở màn (goPkArea/clickBag/goEmail…) nằm trên MainSceneLayer, KHÔNG phải scene
// (work/client/src/MainScene.js:62 là layer, :2900 mới là scene) — tìm layer theo chính các hàm đó.
const FIND_LAYER = `function __ml(){ var sc=cc.director.getRunningScene(); if(!sc) return null; var f=null;
  (function w(n,d){ if(f||!n||d>4) return;
    if(typeof n.goPkArea==="function"||typeof n.clickBag==="function"||typeof n.goEmail==="function"){ f=n; return; }
    var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(sc,0);
  return f; }`;
const WRAP = (body) => `(function(){ try { var s=cc.director.getRunningScene(); if(!s) return {ok:false,why:"no-scene"};` +
  `${FIND_LAYER} var m=__ml(); ${body} return {ok:true}; } catch(e){ return {ok:false, why:String(e)}; } })()`;

// nhãn (nếu có trên màn làng) + hàm mở màn của client + nhãn chứng minh màn đã vẽ xong
const SCREENS = {
  home: { markers: ["Cốt Truyện"] },
  battlepass: {
    markers: ["PHẦN THƯỞNG", "HÀNH TRÌNH NHẪN GIẢ"],
    js: WRAP(`s.addChild(new BattlePassDevView(),9999);`),
  },
  lottery: {
    markers: ["Quy tắc", "Số rút thưởng", "Vòng quay"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; m.goItemZhuan();`),
  },
  // Tháp Vô Cực (tháp vô hạn số 10): MainScene.goWujinTower mở thẳng NOEndTowerView
  // (MainScene.js:2623-2645), không qua màn chọn độ khó ⇒ gọi đúng hàm mở màn của client.
  noend: {
    markers: ["Làm mới", "Quy tắc"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; m.goWujinTower();`),
  },
  // J338b: Tháp Mở rộng độ khó 11 (goods2 19001) — MainScene.goWujinTowerEX đọc
  // NOEndTowerView.SelectDiffcult rồi mở NOEndTowerView; đặt đúng độ khó trước khi gọi.
  noendex11: {
    markers: ["Làm mới", "Quy tắc"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; NOEndTowerView.SelectDiffcult = 11; m.goWujinTowerEX();`),
  },
  // J424: tháp mở rộng 12–14 (đo lag tháp 13)
  noendex12: {
    markers: ["Làm mới", "Quy tắc"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; NOEndTowerView.SelectDiffcult = 12; m.goWujinTowerEX();`),
  },
  noendex13: {
    markers: ["Làm mới", "Quy tắc"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; NOEndTowerView.SelectDiffcult = 13; m.goWujinTowerEX();`),
  },
  noendex14: {
    markers: ["Làm mới", "Quy tắc"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; NOEndTowerView.SelectDiffcult = 14; m.goWujinTowerEX();`),
  },
  // Đấu trường: làng → màn CHỌN CHẾ ĐỘ → "VÀO ĐẤU TRƯỜNG" (PkView xếp hạng)
  arena: {
    label: "Đấu Trường",
    markers: ["Khiêu chiến", "Lịch sử", "Bảng XH"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; m.goPkArea();`),
    then: ["VÀO ĐẤU TRƯỜNG"],
  },
  // Lôi Đài Kage (bóng tối) — J63/#137: màn `modules/Shadow/ShadowView.js`. Nhãn nút lấy từ LANSTR
  // (PkView_explain/rank/notes: "Quy tắc"/"Bảng XH"/"Lịch sử"), "Đổi thưởng" + "Khiêu chiến" của màn này.
  shadow: {
    markers: ["Quy tắc", "Bảng XH", "Lịch sử", "Đổi thưởng"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; m.goShadowPkArea();`),
  },
  // Liên server 1v1 + 7v7 (J109): màn `modules/crossPK/CrossPkView.js` (3 đối thủ + "Khiêu chiến" +
  // "Lịch sử") và `modules/crossShadow/CrossShadowView.js`. J116 đã mở cổng thật (CrossServerStatus
  // enabled:true khi đủ cấp, handlers/zzz_cross_arena.js); ở đây vẫn mở thẳng bằng đúng hàm dựng màn
  // của client để khỏi phụ thuộc màn làng/đường bấm.
  cross: {
    markers: ["Quy tắc", "Bảng XH", "Khiêu chiến", "Lịch sử"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; var l = new CrossPkView(m, []); m.addChild(l, tagMain.NINJA_MAIN_LAYER, m.popupTag);`),
  },
  crossShadow: {
    markers: ["Quy tắc", "Bảng XH", "Khiêu chiến", "Lịch sử"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; var l = new CrossShadowView(m, []); m.addChild(l, tagMain.NINJA_MAIN_LAYER, m.popupTag);`),
  },
  // Liên server 3v3 (J274): `modules/cross3v3/Cross3v3View.js` — bố cục như 7v7 nhưng 3 đội × 5 ninja
  // thức tỉnh, lệnh `Cross3v3Arena*`.
  cross3v3: {
    markers: ["Quy tắc", "Bảng XH", "Khiêu chiến", "Lịch sử"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; var l = new Cross3v3View(m, []); m.addChild(l, tagMain.NINJA_MAIN_LAYER, m.popupTag);`),
  },
  // Bảng CHỌN chế độ Liên server (`modules/crossPK/CrossBattleChoose.js`) — đúng màn mà vùng chạm
  // CROSS_SHADOW ở làng mở ra (MainScene.js:839 → `goCossShadow`). J116 kiểm CỔNG CrossServerStatus
  // (Netty.js:390-404) bằng cách bấm THẬT nút "Chuyển đến" của 1v1/7v7 trong màn này.
  crossChoose: {
    // 16/11: bố cục "Chương" — chữ "Chuyển đến" nằm TRONG ảnh nút (không có nhãn) ⇒ chờ bằng readyJs: màn có đủ nút.
    markers: ["Chuyển đến"],
    readyJs: `(function(){try{var s=cc.director.getRunningScene(),hit=null;(function w(n,d){if(!n||d>3||hit)return;var ch=n.getChildren();for(var i=0;i<ch.length;i++){if(typeof CrossBattleChoose!=="undefined"&&ch[i] instanceof CrossBattleChoose)hit=ch[i];w(ch[i],d+1);}})(s,0);return {ok:!!(hit&&hit._btn_1v1&&hit._btn_3v3&&hit._btn_7v7&&hit._btn_boss)};}catch(e){return {ok:false,why:String(e)};}})()`,
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; m.goCossShadow();`),
  },
  // Hồ sơ nhân vật (AboardView) — J86: bấm avatar ở làng là `MainSceneLayer.showPlayer()`
  // (MainScene.js:998 nút ảnh không có nhãn chữ), nên mở bằng đúng hàm của client.
  aboard: {
    markers: ["Cấp đội", "EXP đội", "ID"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; m.showPlayer();`),
  },
  // Trại Lính của bang (#180) — `MainSceneLayer.goUnion()` (MainScene.js:2448) mở UnionView, rồi bấm
  // THẬT nút "Trại Lính" (`UnionView.js:239-241` → `toHireGround` → `GetPlayerHireEx → GetGroupHires →
  // GetPlayerHires` → `MercenaryCampView`). Cần tài khoản ĐÃ CÓ BANG (chưa có bang thì UnionView chỉ vẽ
  // nút gia nhập/lập bang). Nhãn mốc: hai tab "Lính"/"Tất cả" (LANSTR.MercenaryCampView_tabName01/02)
  // + dòng "Số lượng Lính đã phái đi:" (MercenaryCampView_yipaichu).
  camp: {
    markers: ["Tất cả", "Lính đã phái đi"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; m.goUnion();`),
    then: ["Trại Lính"],
  },
  // Màn Bang (đã có bang) — chỉ `goUnion()`, không bấm nút con nào (T183b: kiểm nút "Boss Guild").
  union: {
    markers: ["Trại Lính"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; m.goUnion();`),
  },
  // Cứ Điểm (mỏ khoáng) — màn `modules/mineral/MineralView.js`, mở bằng `MainSceneLayer.goMineral()`
  // (MainScene.js:2530). Màn này KHÔNG có nhãn toà nhà ở làng (mở qua badge ảnh) và client chặn khi
  // đội cấp < `ConfigGlobalVar.TREASURE_OPEN_LV` = 30 ⇒ fixture phải dựng `--lv` ≥ 30.
  mineral: {
    markers: ["Số cứ điểm đang chiếm", "Tổng tích lũy", "Quy tắc"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; m.goMineral();`),
  },
  // BagMainLayer — nhãn mốc là TÊN 6 TAB (LANSTR.BagMainLayer_tabName01..06, language/vn.json):
  // "Trang bị"/"Túi" cũ KHÔNG có trên màn này nên J92 báo FAIL dù túi đã mở đúng (J93).
  bag: {
    markers: ["Toàn bộ", "Tiêu hao", "Mảnh"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; m.clickBag();`),
  },
  // Màn NGỌC (khảm/gỡ/ghép) — `modules/ninjas/PartnerGem.js`, trong game mở từ màn ninja
  // (`PartnerMain.goGemLayer`, PartnerMain.js:1324) khi `team_lv >= global_var.GEM_OPEN_LV = 80`
  // (PartnerMain.js:163). Làng KHÔNG có nút này ⇒ dựng thẳng lớp client (Verify mode), còn khảm/gỡ/
  // ghép vẫn phải bấm THẬT bằng act.js. Nhãn mốc: "Khảm"/"Hợp thành" (LANSTR.GemEquip/SchoolView_hecheng).
  gem: {
    markers: ["Khảm", "Hợp thành"],
    js: WRAP(`var hs=gamePlayer.getHeros; if(!hs||!hs.length) return {ok:false,why:"no-hero"};
      s.addChild(new PartnerGem(hs,0),9999);`),
  },
  beast: {
    markers: ["Vĩ thú", "Hồn"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; m.goMonster();`),
  },
  mail: {
    label: "Thư",
    markers: ["Người gửi", "Thư"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; m.goEmail();`),
  },
  treasure: {
    label: "Hòm",
    markers: ["Bảo vật", "Mở"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; m.goTreasureBox();`),
  },
  school: {
    label: "Học Viện Ninja",
    markers: ["Học viện", "Học Viện"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; m.goSchool();`),
  },
  // Hoạt động (màn `modules/active/ActiveView.js`) — badge ẢNH `icon_activity` ở làng không có nhãn chữ
  // (MainScene.js:1042) nên mở bằng đúng hàm của client. Nhãn đọc được: tiêu đề từng sự kiện (chép từ
  // ảnh game thật trong data/events.json) + "Đang cập nhật" của các mục chờ ảnh.
  activity: {
    markers: ["VIP Pack", "Đang cập nhật", "Nạp Mỗi Ngày", "7D Login"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; m.goActivity();`),
  },
  // shop:x — hàm mở shop theo loại (ShopNinja và các shop riêng của làng)
  shop: {
    markers: ["Làm mới", "Bán", "Mua"],
    js: WRAP(`if(!m) return {ok:false,why:"no-main-layer"}; m.goShopNinja();`),
    tabs: {
      ninja: `if(!m) return {ok:false,why:"no-main-layer"}; m.goShopNinja();`,
      mystery: `if(!m) return {ok:false,why:"no-main-layer"}; m.goMystery();`,
      gold: `if(!m) return {ok:false,why:"no-main-layer"}; m.buyGold();`,
      sp: `if(!m) return {ok:false,why:"no-main-layer"}; m.buySp();`,
      stone: `if(!m) return {ok:false,why:"no-main-layer"}; m.buyStone();`,
      boruto: `if(!m) return {ok:false,why:"no-main-layer"}; m.goBoRen();`,
    },
  },
};

const ADMIN_PAGES = new Set(["overview", "accounts", "mail", "cycle", "recharge", "battlepass", "settings", "ledger", "audit", "errors", "characters", "pending"]);

const adminGet = (url, cookie) => fetch(url, { headers: cookie ? { cookie } : {} });
async function openAdmin(c, page, timeoutMs) {
  const st = lib.loadState(c.slot);
  const owner = st.owner || { user: "click_owner", pass: "click-owner-pass" };
  const base = "http://127.0.0.1:" + c.admin;
  const r = await fetch(base + "/api/login", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: owner.user, password: owner.pass }),
  });
  const setCookie = r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get("set-cookie")];
  const cookie = String((setCookie || []).filter(Boolean).join("; ")).split(";")[0];
  if (!r.ok) return { ok: false, why: "đăng nhập console lỗi " + r.status, url: base };
  const url = base + "/api/" + page;
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs || 15000);
  try {
    const resp = await adminGet(url, cookie);
    const txt = await resp.text();
    let body = null;
    try { body = JSON.parse(txt); } catch (e) { body = txt.slice(0, 200); }
    const size = Array.isArray(body) ? body.length : body && Array.isArray(body.rows) ? body.rows.length : null;
    return { ok: resp.ok, status: resp.status, url, rows: size, sample: JSON.stringify(body).slice(0, 300) };
  } finally { clearTimeout(t); }
}

async function ensureHome(c, acc, opts) {
  const nav = lib.nav(c);
  // Chrome có thể đang đăng nhập MỘT TÀI KHOẢN KHÁC (kịch bản trước, hoặc cùng slot dùng lại):
  // hồ sơ fixture chỉ có nghĩa khi đúng nhân vật ⇒ tải lại trang để quay về form đăng nhập.
  if (acc && acc.character_id) {
    const cur = await lib.currentPlayerId(c);
    if (cur && Number(cur) !== Number(acc.character_id)) {
      await nav.get("/reload");
      await lib.sleep(4000);
    }
  }
  if (await nav.atHome()) return { ok: true, why: "đã ở màn làng" };
  if (!acc) return { ok: false, why: "chưa đăng nhập và không có tài khoản (--acc/--user)" };
  if (!(await nav.ui().catch(() => [])).some((n) => n.type === "editbox")) {
    await nav.get("/reload");
    await lib.sleep(3000);
  }
  const r = await lib.loginBrowser(c, acc, { server: acc.server || opts.server || 1, reload: false });
  return { ok: r.ok, why: r.why };
}

// Số màn PHỦ đang mở: mọi lớp con của BaseLayer đều có `_bgLayer` (tấm chắn addMark,
// work/client/src/utils/BaseLayer.js:26). Lớp làng thì không — nên đếm được đúng "còn màn phủ nào".
const OVERLAY_JS = `(function(){ var n=0; (function w(x){ if(!x||n>20) return;
  if(x._bgLayer && x.isVisible && x.isVisible()) n++;
  var ch=x.getChildren?x.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i]); })(cc.director.getRunningScene());
  return n; })()`;
const CLOSE_WORDS = ["Đóng", "Quay lại", "Trở về", "Trở lại", "Thoát", "Hủy", "Huỷ", "Xong", "Đóng lại", "Back", "OK"];
const CLOSE_SPOTS = [[943, 64], [50, 45], [1099, 44], [1023, 37], [1088, 37], [48, 40]];

// Nút ĐÓNG của màn đang mở: mọi màn của game dùng sprite `UiRes.button_close_*`
// (NumUnit.initBtnClose), nên dò theo TÊN KHUNG HÌNH thay vì đoán toạ độ. Trả toạ độ CSS.
const CLOSE_NODES_JS = `(function(){
  var cv=document.getElementById('gameCanvas'), r=cv.getBoundingClientRect();
  var vp=cc.view.getViewPortRect(), sx=cc.view.getScaleX(), sy=cc.view.getScaleY();
  function toScreen(bx,by){ var px=bx*sx+vp.x, py=(cv.height-(by*sy+vp.y));
    return { x: Math.round(r.left + px * r.width / cv.width), y: Math.round(r.top + py * r.height / cv.height) }; }
  var hits=[];
  (function w(n){ if(!n) return;
    var vis = n.isVisible ? n.isVisible() : true;
    if (vis && n.getSpriteFrame) { var sf = n.getSpriteFrame();
      if (sf && sf.getName && /close/i.test(String(sf.getName()))) {
        var bb = n.getBoundingBoxToWorld();
        hits.push({ x: bb.x + bb.width/2, y: bb.y + bb.height/2, name: String(sf.getName()) }); } }
    var ch = n.getChildren ? n.getChildren() : []; for (var i=0;i<ch.length;i++) w(ch[i]); })(cc.director.getRunningScene());
  return hits.slice(-3).reverse().map(function(h){ var p=toScreen(h.x,h.y); p.name=h.name; return p; });
})()`;

async function closeButtons(c) {
  const r = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(CLOSE_NODES_JS));
  return (r && r.value) || [];
}

// Dự phòng khi màn không có nút đóng theo nhãn/khung hình: lấy các node BẤM ĐƯỢC nhỏ (<=120 px)
// trong màn phủ TRÊN CÙNG, xếp theo hướng GÓC PHẢI TRÊN (nút X của game luôn ở đó) — trả toạ độ CSS.
const CLOSE_CANDIDATES_JS = `(function(){
  var cv=document.getElementById('gameCanvas'), r=cv.getBoundingClientRect();
  var vp=cc.view.getViewPortRect(), sx=cc.view.getScaleX(), sy=cc.view.getScaleY();
  function ts(bb){ var px=(bb.x+bb.width/2)*sx+vp.x, py=(cv.height-((bb.y+bb.height/2)*sy+vp.y));
    return { x: Math.round(r.left + px*r.width/cv.width), y: Math.round(r.top + py*r.height/cv.height) }; }
  var pops=[]; (function w(n){ if(!n) return; if(n._bgLayer && (!n.isVisible || n.isVisible())) pops.push(n);
    var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i]); })(cc.director.getRunningScene());
  if (!pops.length) return [];
  var top = pops[pops.length-1], out=[];
  (function w2(n){ if(!n) return;
    var on = (n.isTouchEnabled && n.isTouchEnabled()) || (cc.MenuItem && n instanceof cc.MenuItem);
    var bb = n.getBoundingBoxToWorld ? n.getBoundingBoxToWorld() : null;
    if (on && bb && bb.width >= 30 && bb.width <= 120 && bb.height >= 30 && bb.height <= 120) {
      var p = ts(bb); p.score = p.x - p.y; out.push(p); }
    var ch = n.getChildren ? n.getChildren() : []; for (var i=0;i<ch.length;i++) w2(ch[i]); })(top);
  out.sort(function(a,b){ return b.score - a.score; });
  return out.slice(0, 5);
})()`;

async function closeCandidates(c) {
  const r = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(CLOSE_CANDIDATES_JS));
  return (r && r.value) || [];
}

// Hộp thoại xác nhận của game (vd "Làm mới cần 10 Kim cương — Tiếp tục?") được addChild thẳng vào
// SCENE ở z cao (không phải BaseLayer) nên `overlayCount` không thấy; nó vẫn nuốt mọi cú bấm.
const SCENE_POPUPS_JS = `(function(){ var s=cc.director.getRunningScene(); if(!s) return 0;
  var n=0, ch=s.getChildren(); for (var i=0;i<ch.length;i++) if (ch[i].getLocalZOrder && ch[i].getLocalZOrder() >= 100) n++;
  return n; })()`;

async function scenePopups(c) {
  const r = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(SCENE_POPUPS_JS));
  return Number((r && r.value) || 0);
}

async function overlayCount(c) {
  const r = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(OVERLAY_JS));
  return Number((r && r.value) || 0) + await scenePopups(c);
}

// Đóng MỌI màn phủ cho tới khi chỉ còn làng (dùng chung cho mọi kịch bản: mỗi kịch bản phải bắt đầu
// từ trạng thái sạch, không phụ thuộc kịch bản trước để lại màn gì).
async function closeAll(c, opts) {
  const o = opts || {};
  const nav = lib.nav(c);
  const max = o.max || 8;
  let left = await overlayCount(c);
  for (let i = 0; left > 0 && i < max; i += 1) {
    const btns = (await nav.buttons()) || [];
    const close = btns.find((b) => b.enabled && CLOSE_WORDS.some((w) => b.label === w));
    const sprite = close ? null : (await closeButtons(c))[0];
    const cand = close || sprite ? null : ((await closeCandidates(c))[0] || null);
    if (close) await nav.click(close.x, close.y);
    else if (sprite) await nav.click(sprite.x, sprite.y);
    else if (cand) await nav.click(cand.x, cand.y);
    else {
      const spot = CLOSE_SPOTS[i % CLOSE_SPOTS.length];
      await nav.click(spot[0], spot[1]);
    }
    await lib.sleep(900);
    left = await overlayCount(c);
  }
  return left === 0;
}

// Mở màn: ưu tiên CLICK THẬT nhãn ở làng, không có thì gọi hàm mở màn của client.
async function open(c, name, opts) {
  const o = opts || {};
  const [head, sub] = String(name || "").split(":");
  if (head === "admin") return Object.assign({ screen: name }, await openAdmin(c, sub || "overview", o.timeout));
  const spec = SCREENS[head];
  if (!spec) throw new Error("không biết màn '" + name + "'. Có: " + Object.keys(SCREENS).join(", ") + ", admin:<trang>");

  const nav = lib.nav(c);
  const already = await nav.atHome();
  let how = "at-home";
  let notHome = false;

  if (head === "home") {
    const closed = await closeAll(c);
    const labels = await lib.labels(c);
    return { screen: name, ok: closed, how: "closeAll", labels };
  }

  // Mỗi lần mở màn: dọn màn phủ còn sót của lần trước trước (tránh lớp cũ nuốt click).
  await closeAll(c, { max: 6 });

  if (!already) return { screen: name, ok: false, why: "chưa về được màn làng (dùng --acc để đăng nhập)" };

  // 1. click thật vào nhãn toà nhà (nếu có) — đường người chơi thật đi
  if (spec.label && o.by !== "js") {
    const hit = await lib.waitFor(async () => (await lib.findNodes(c, spec.label)).find((n) => n.type === "label"), spec.label, 3000, 300);
    if (hit) {
      // Ưu tiên NÚT của toà nhà (screen_nav.buttons trả node bấm được + nhãn gần nhất): bấm đúng
      // tâm nút. Heuristic "nhãn lùi lên 38 px" của openFromHome chỉ là dự phòng — nó bấm trượt sang
      // popup khác khi bố cục làng đổi (gặp thật: mở nhầm bảng thông tin nhân vật).
      const btn = ((await nav.buttons()) || []).find((b) => b.enabled !== false &&
        String(b.label || "").trim().toLowerCase() === String(spec.label).trim().toLowerCase());
      const before = await lib.labels(c);
      if (btn) await nav.press({ x: btn.x, y: btn.y }, { wait: 2500 });
      else await require("../screen_nav").openFromHome(nav, spec.label);
      const after = await lib.labels(c);
      const opened = (await overlayCount(c)) > 0 || after.length !== before.length;
      if (opened) { how = btn ? "click nút toà '" + spec.label + "'" : "click nhãn '" + spec.label + "'"; notHome = true; }
    }
  }

  // 2. gọi đúng hàm mở màn của client (badge ảnh / màn không có nhãn ở làng)
  if (!notHome && (spec.js || (spec.tabs && spec.tabs[sub]))) {
    if (o.by === "label") return { screen: name, ok: false, why: "chỉ mở bằng nhãn nhưng không thấy nhãn" };
    const body = head === "shop" && spec.tabs ? spec.tabs[sub || "ninja"] : null;
    if (head === "shop" && !body) throw new Error("shop:" + (sub || "") + " không có — chọn " + Object.keys(spec.tabs).join("|"));
    const expr = body ? WRAP(body) : spec.js;
    const r = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(expr));
    const v = (r && r.value) || {};
    if (!v.ok) return { screen: name, ok: false, why: "gọi hàm mở màn lỗi: " + (v.why || JSON.stringify(v)) };
    how = "gọi hàm mở màn của client";
  }

  // Màn có bước trung gian (vd CHỌN CHẾ ĐỘ ĐẤU TRƯỜNG → VÀO ĐẤU TRƯỜNG): bấm thật nút đó.
  for (const label of spec.then || []) {
    await lib.waitFor(async () => (await lib.findNodes(c, label))[0], label, 5000, 300);
    const r = await require("./act").click(c, label, { wait: 2500 });
    if (!r.ok) return { screen: name, ok: false, why: "không bấm được '" + label + "' — " + r.why, how };
    how += " → '" + label + "'";
    await lib.sleep(1200);
  }

  if (spec.readyJs) {
    const t0 = Date.now();
    while (Date.now() - t0 < (o.timeout || 15000)) {
      const r = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(spec.readyJs));
      if (r && r.value && r.value.ok) return { screen: name, ok: true, how, labels: ["readyJs"] };
      await lib.sleep(300);
    }
    return { screen: name, ok: false, why: "màn không vẽ xong (readyJs chưa đạt)", how };
  }
  const labels = await lib.waitDrawn(c, spec.markers, o.timeout || 15000);
  if (!labels) return { screen: name, ok: false, why: "màn không vẽ xong (không thấy nhãn " + spec.markers.join("/") + ")", how };
  return { screen: name, ok: true, how, labels };
}

module.exports = { open, ensureHome, closeAll, overlayCount, closeButtons, closeCandidates, SCREENS };

if (require.main === module) {
  const args = process.argv.slice(2);
  const opt = (name, def) => {
    const i = args.findIndex((a) => a === "--" + name);
    if (i < 0) return def;
    const v = args[i + 1];
    return v === undefined || String(v).startsWith("--") ? true : v;
  };
  const flag = (name) => opt(name, false) === true;

  (async () => {
    const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 1));
    const accFile = opt("acc");
    let acc = null;
    if (accFile && accFile !== true) {
      const p = path.resolve(accFile);
      acc = JSON.parse(fs.readFileSync(p, "utf8"));
    } else if (opt("user") && opt("user") !== true) {
      acc = { user: opt("user"), pass: opt("pass"), server: Number(opt("server", 1)) };
    }
    const screen = opt("screen", "home");
    const login = await ensureHome(c, acc, { server: Number(opt("server", 1)) });
    if (!login.ok) { console.error("LỖI open: " + login.why); process.exit(1); }
    const r = await open(c, screen, {
      by: opt("by", "auto"), timeout: Number(opt("timeout", 15000)),
    });
    if (opt("shot") && opt("shot") !== true) r.shot = await lib.shot(c, path.resolve(opt("shot")));
    r.labels = r.labels || (await lib.labels(c));
    if (flag("json")) process.stdout.write(JSON.stringify(r) + "\n");
    else {
      console.log((r.ok ? "PASS  " : "FAIL  ") + "mở màn '" + screen + "'" + (r.how ? " (" + r.how + ")" : "") +
        (r.why ? " — " + r.why : "") + " · " + (r.labels || []).length + " nhãn");
      console.log("  nhãn: " + JSON.stringify((r.labels || []).slice(0, 40)));
      if (r.shot) console.log("  ảnh: " + r.shot);
      if (r.status) console.log("  HTTP " + r.status + " · " + r.url + (r.rows !== null ? " · " + r.rows + " dòng" : ""));
    }
    process.exit(r.ok ? 0 : 1);
  })().catch((e) => { console.error("LỖI open: " + (e && e.message)); process.exit((e && e.exitCode) || 1); });
}
