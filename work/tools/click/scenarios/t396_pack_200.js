// J396 — GÓI 20.000 Kim cương $200 (goods 3009, goods_override) trong CỬA HÀNG KIM CƯƠNG + 7 mốc Single Recharge
// ≤ $199.99 (mốc mới id 1830112) — mốc $200 phải HIỆN giữa $149.99 và $500 (client xếp theo pack_usd); NHẬN bằng cú bấm THẬT.
// Ảnh gói: atlas không có pay_3009 ⇒ phải dùng ảnh gói 3003 (không sprite null — văng native).
//   GAME_EVENTS_FILE=<events đã áp single_recharge.json 12 mốc> bash work/tools/click/env.sh up 17
//   node work/tools/click/scenarios/t396_pack_200.js --slot 17
// Ví $ được cấp TRƯỚC khi Chrome đăng nhập (state nạp lúc Login) để đơn 3008 trừ đúng ví thật.
const fs = require("fs");
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const fixture = require("../fixture");

const EV = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const TO_SCREEN = `function(n){var cv=document.getElementById('gameCanvas'),r=cv.getBoundingClientRect(),
  vp=cc.view.getViewPortRect(),sx=cc.view.getScaleX(),sy=cc.view.getScaleY(),s=n.getContentSize(),
  p=n.convertToWorldSpace(cc.p(s.width/2,s.height/2)),px=p.x*sx+vp.x,py=cv.height-(p.y*sy+vp.y);
  return {x:Math.round(r.left+px*r.width/cv.width),y:Math.round(r.top+py*r.height/cv.height)};}`;

// Mọi ô gói KC đang vẽ: id, vị trí, các dòng chữ, tên sprite ảnh (pay_<id>.png).
const PACKS = `(function(){var v=cc.director.getRunningScene(),toScreen=${TO_SCREEN},out=[];
  function txt(n){var a=[];(function w2(m){if(!m)return;if(m.getString){var s=String(m.getString()||"");if(s)a.push(s);}
    var ch=(m.getChildren?m.getChildren():[])||[];for(var i=0;i<ch.length;i++)w2(ch[i]);})(n);return a;}
  function frames(n){var a=[];(function w2(m){if(!m)return;try{var f=m.getSpriteFrame&&m.getSpriteFrame();
    if(f&&f.getName)a.push(String(f.getName()));}catch(e){}
    var ch=(m.getChildren?m.getChildren():[])||[];for(var i=0;i<ch.length;i++)w2(ch[i]);})(n);return a;}
  (function w(n){if(!n)return;if(n._good&&n._owner!==undefined||n._good&&n.getParent&&n.getParent()){var p=toScreen(n);
    out.push({id:Number(n._good.id),y:p.y,x:p.x,texts:txt(n).slice(0,6),frames:frames(n)});return;}
    var ch=(n.getChildren?n.getChildren():[])||[];for(var i=0;i<ch.length;i++)w(ch[i]);})(v);
  return JSON.stringify(out);})()`;

// Màn Hoạt động: tìm ActiveView đang mở, mở đủ thẻ nhóm, chọn nhóm "Single Recharge".
const OPEN_SINGLE = `(function(){
  var v=null;(function w(n){if(!n||v)return;if(n._activitys&&n.initScroll&&n._findBtnByTag){v=n;return;}
    var ch=(n.getChildren?n.getChildren():[])||[];for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());
  if(!v) return "khong-thay-ActiveView";
  window.__v=v; var key=null;
  Object.keys(v._activitys||{}).forEach(function(k){var g=v._activitys[k]||[];
    if(g.length&&String(g[0].title||"").split(";")[0].trim().indexOf("Single Recharge")===0) key=k;});
  if(key===null) return "khong-thay-nhom";
  for(var t in v._expandState) v._expandState[t]=true;
  v.initScroll();
  var btn=v._findBtnByTag(key);
  if(!btn) return "khong-thay-nut:"+key;
  v.onSelect(btn);
  return "ok:"+key;})()`;

// Một mốc trong danh sách: nút NHẬN (bấm được) / ĐÃ NHẬN, và toạ độ màn hình của chính nút.
const CELL = (id) => `(function(){var v=window.__v,toScreen=${TO_SCREEN},hit=null;
  (function w(n){if(!n||hit)return;if(n._data&&Number(n._data.id)===${id}&&n._get_btn){hit=n;return;}
    var ch=(n.getChildren?n.getChildren():[])||[];for(var i=0;i<ch.length;i++)w(ch[i]);})(v);
  if(!hit) return "{}";
  var vis=function(b){return !!(b&&(b.isVisible?b.isVisible():b.visible));};
  var item=function(m){var k=m&&m.getChildren?m.getChildren():[];return (m instanceof cc.Menu&&k.length)?k[0]:m;};
  var c=toScreen(hit), b=toScreen(item(hit._get_btn));
  return JSON.stringify({found:true,x:b.x,y:b.y,cellY:c.y,canGet:vis(hit._get_btn),got:vis(hit._yetGet_btn)});})()`;
const SCROLL = (dy) => `(function(){var s=window.__v._activity_scroll,ic=s.getInnerContainer();
  ic.setPositionY(ic.y+(${dy}));return Math.round(ic.y);})()`;

(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 17));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  fs.mkdirSync(shots, { recursive: true });
  const result = new lib.Result("t396_pack_200");

  // (1) Hồ sơ: ví $2.000 (cấp trong DB trước khi Chrome Login) + 5.000 KC sẵn có.
  const acc = await fixture.build({ slot: c.slot, out: path.join(shots, "acc.json"),
    lv: 80, gold: 3000000, stone: 5000, vip: 6, guide: "done" });
  // Đợi lần ghi khi ngắt kết nối của fixture xong (online_at null) rồi mới vá — như t284_shop_timers.
  for (let i = 0; i < 80; i++) {
    const r0 = lib.dbSql(c, "SELECT online_at FROM characters WHERE id = $1", [acc.character_id]);
    if (!r0.length || r0[0].online_at === null) break;
    await lib.sleep(200);
  }
  const rows = lib.dbSql(c, "SELECT data FROM characters WHERE id = $1", [acc.character_id]);
  const raw = rows[0] && rows[0].data;
  const st = (typeof raw === "string" ? JSON.parse(raw) : raw) || {};
  st.misc = st.misc || {};
  st.misc.wallet = { balance: 2000, log: [] };
  lib.dbSql(c, "UPDATE characters SET data = $1::jsonb WHERE id = $2", [JSON.stringify(st), acc.character_id]);
  const home = await openMod.ensureHome(c, acc, {});
  result.check("vào làng bằng tài khoản hồ sơ (ví $2.000)", !!home.ok, home.why);
  if (!home.ok) { result.summary(); process.exit(1); }

  // (2) CỬA HÀNG KIM CƯƠNG: gói $800 phải có thật, đúng tên/giá/icon, và xếp ĐÚNG THỨ TỰ GIÁ.
  const shop = await openMod.open(c, "shop:stone", {});
  result.check("mở màn cửa hàng kim cương", shop.ok, shop.why || shop.how);
  await lib.sleep(700);
  const packs = JSON.parse(await EV(c, PACKS));
  const p800 = packs.filter((p) => p.id === 3009)[0];
  result.check("cửa hàng có ô gói 3009", !!p800, JSON.stringify(packs.map((p) => p.id)));
  result.check("ô 3009 ghi đúng tên '20.000 Kim cương'",
    !!p800 && p800.texts.some((t) => t.indexOf("20.000 Kim cương") >= 0), p800 && p800.texts.join(" | "));
  result.check("ô 3009 ghi đúng giá $200.00",
    !!p800 && p800.texts.some((t) => t.indexOf("$200.00") >= 0), p800 && p800.texts.join(" | "));
  // Ảnh ô = sprite tạo từ frame '#pay_<id>.png' (ShopStoneItemRender.js:193): frame phải có trong cache
  // (pay.plist) và ô 3008 phải có sprite dùng đúng texture/rect của frame đó.
  const icon = JSON.parse(await EV(c, `(function(){var f=cc.spriteFrameCache.getSpriteFrame('pay_3003.png');var miss=!cc.spriteFrameCache.getSpriteFrame('pay_3009.png');if(!f)return '{"frame":false}';
    var r=f.getRect(),ok=false;(function w(n){if(!n||ok)return;if(n._good&&Number(n._good.id)!==3009)return;
    if(n.getTextureRect&&n.getTexture&&n.getTexture()===f.getTexture()){var t=n.getTextureRect();if(t.x===r.x&&t.y===r.y&&t.width===r.width)ok=true;}
    var ch=(n.getChildren?n.getChildren():[])||[];for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());
    return JSON.stringify({frame:true,used:ok,pay3009Missing:miss});})()`));
  result.check("ô 3009: atlas không có pay_3009 ⇒ dùng icon pay_3003 (không sprite null)", icon.frame && icon.used && icon.pay3009Missing, JSON.stringify(icon));
  const priceOf = (p) => { const t = p.texts.filter((x) => /^\$/.test(x))[0] || ""; return Number(t.replace(/[^0-9.]/g, "")) || 0; };
  // Chỉ GÓI KC LẺ (3001-3008) phải tăng theo giá; thẻ giữ thứ tự cũ của bản đang chạy.
  const ordered = packs.filter((p) => p.id >= 3001 && p.id <= 3099 && priceOf(p) > 0)
    .sort((a, b) => (a.y - b.y) || (a.x - b.x));
  const prices = ordered.map(priceOf);
  const sorted = prices.slice().sort((a, b) => a - b);
  result.check("gói xếp theo GIÁ tăng dần ($128 < $200 < $252)",
    JSON.stringify(prices) === JSON.stringify(sorted) && prices.indexOf(200) > 0 &&
    prices.indexOf(200) < prices.length - 1, JSON.stringify(prices));
  await lib.shot(c, path.join(shots, "cua_hang_co_goi_200.png"));

  // (3) MUA THẬT bằng cú bấm vào ô 3008 ⇒ trừ ví $800, túi +80.000 KC (+80.000 KC lần đầu).
  const stone0 = Number(await EV(c, "gamePlayer.stone"));
  // Ô 3008 là ô thứ 10 (hàng 5) ⇒ nằm dưới vùng nhìn thấy: cuộn danh sách tới ô rồi đo LẠI toạ độ.
  await EV(c, `(function(){var v=null;(function w(n){if(v||!n)return;if(n.scrollView&&n.rechargeLayer){v=n;return;}
    var ch=(n.getChildren?n.getChildren():[])||[];for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());
    if(v)v.scrollView.jumpToPercentVertical(50);return !!v;})()`);
  await lib.sleep(500);
  const packs2 = JSON.parse(await EV(c, PACKS));
  const q800 = packs2.filter((p) => p.id === 3009)[0] || p800;
  await lib.shot(c, path.join(shots, "cuon_toi_goi_200.png"));
  const buy = await act.click(c, null, { at: [q800.x, q800.y], label: "ô gói 20.000 Kim cương", wait: 2500 });
  result.check("bấm được ô gói 3009 (không nút chết)", buy.ok && buy.reaction !== "dead", buy.reaction || buy.why);
  await lib.sleep(1200);
  if (buy.reaction !== "dead") {
    const okClose = await act.click(c, "OK", { byLabel: true, wait: 700 });
    if (okClose.ok) await lib.sleep(400);
  }
  const w1 = lib.dbSql(c, "SELECT data->'misc'->'wallet'->>'balance' AS bal FROM characters WHERE id = $1", [acc.character_id]);
  const bal = Number(w1[0] && w1[0].bal);
  result.check("ví bị trừ đúng $200 (2.000 → 1.800)", bal === 1800, "balance=" + bal);
  const stone1 = Number(await EV(c, "gamePlayer.stone"));
  result.check("túi +40.000 KC (20.000 của gói + 20.000 lần đầu)", stone1 - stone0 === 40000, stone0 + " → " + stone1);
  await lib.shot(c, path.join(shots, "sau_khi_mua_200.png"));

  // (4) HOẠT ĐỘNG → Single Recharge: 8 mốc đầu mở, mốc $1.252 còn khoá.
  const actv = await openMod.open(c, "activity", {});
  result.check("mở màn Hoạt động", actv.ok, actv.why || actv.how);
  await lib.sleep(1200);
  const picked = await EV(c, OPEN_SINGLE);
  await lib.sleep(900);
  result.check("chọn được nhóm Single Recharge", String(picked).indexOf("ok:") === 0, String(picked));

  const IDS = [1830101, 1830102, 1830103, 1830104, 1830105, 1830106, 1830112];
  const state = {};
  async function cell(id) {
    let hit = null;
    for (let i = 0; i < 8; i += 1) {
      hit = JSON.parse(await EV(c, CELL(id)) || "{}");
      if (!hit.found) return hit;
      // Canh theo NÚT (ô vẽ dưới gốc toạ độ, tâm ô không phải hàng nhìn thấy).
      if (hit.y > 260 && hit.y < 470) return hit;
      await EV(c, SCROLL(hit.y - 370));
      await lib.sleep(300);
    }
    return hit;
  }
  for (const id of IDS) state[id] = await cell(id);
  // J396: THỨ TỰ HIỆN — đo y của ô trong nội dung cuộn (y lớn = ở trên): $149.99 > $200 > $500.
  const ys = JSON.parse(await EV(c, `(function(){var v=window.__v,out={};(function w(n){if(!n)return;
    if(n._data&&n._get_btn&&[1830106,1830112,1830107].indexOf(Number(n._data.id))>=0)out[n._data.id]=n.getPosition().y;
    var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i]);})(v);return JSON.stringify(out);})()`) || "{}");
  result.check("mốc $200 hiện GIỮA $149.99 và $500", ys[1830106] > ys[1830112] && ys[1830112] > ys[1830107], JSON.stringify(ys));
  const open = IDS.filter((id) => state[id] && state[id].canGet);
  result.check("7 mốc $200 trở xuống đều mở nút NHẬN", open.length === 7,
    open.length + "/7 · " + JSON.stringify(IDS.map((i) => state[i] && state[i].canGet)));
  const m9 = await cell(1830107);
  result.check("mốc $500 CHƯA mở (đơn $200 < $499.75)", !!m9.found && !m9.canGet && !m9.got,
    JSON.stringify({ canGet: m9.canGet, got: m9.got }));
  await lib.shot(c, path.join(shots, "single_recharge_7_moc_mo.png"));

  // (5) NHẬN từng mốc bằng cú bấm THẬT vào nút Nhận (đóng popup bằng nút OK thật sau mỗi lần).
  let claimed = 0;
  for (const id of IDS) {
    // Danh sách chỉ hiện ~3 mốc: cuộn tới mốc (thứ tự id) rồi đo lại toạ độ nút THẬT (MenuItem).
    // Cuộn sao cho NÚT Nhận (toạ độ thế giới) về giữa vùng danh sách: ô vẽ nội dung dưới gốc toạ độ
    // của nó nên không cuộn theo % hay theo tâm ô được.
    await EV(c, `(function(){var v=window.__v,s=v._activity_scroll,ic=s.getInnerContainer(),hit=null;
      (function w(n){if(!n||hit)return;if(n._data&&Number(n._data.id)===${id}&&n._get_btn){hit=n;return;}
        var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i]);})(v);
      if(!hit)return 0;var mid=s.convertToWorldSpace(cc.p(0,s.getContentSize().height/2)).y;
      var by=hit._get_btn.convertToWorldSpaceAR(cc.p(0,0)).y;ic.setPositionY(ic.y+(mid-by));return 1;})()`);
    await lib.sleep(300);
    let hit = await cell(id);
    if (!hit || !hit.canGet) { result.check("mốc " + id + " có nút Nhận để bấm", false, JSON.stringify(hit)); continue; }
    const r = await act.click(c, null, { at: [hit.x, hit.y], label: "Nhận mốc " + id, wait: 1400 });
    if (!r.ok || r.reaction === "dead") { result.check("bấm Nhận mốc " + id, false, r.reaction || r.why); continue; }
    console.log("  · nhận " + id + " tại " + hit.x + "," + hit.y + " ⇒ " + r.reaction + " " + JSON.stringify(r.cmds || []));
    claimed += 1;
    const cl = await act.click(c, "OK", { byLabel: true, wait: 900 });
    if (cl.ok) await lib.sleep(350);
    const after = await cell(id);
    result.check("mốc " + id + " chuyển ĐÃ NHẬN", !!after.found && after.got && !after.canGet,
      JSON.stringify({ got: after.got, canGet: after.canGet }));
  }
  result.check("nhận đủ 7 mốc bằng cú bấm thật", claimed === 7, claimed + "/7");

  const stone2 = Number(await EV(c, "gamePlayer.stone"));
  result.check("túi +34.600 KC đúng tổng quà 7 mốc", stone2 - stone1 === 34600, stone1 + " → " + stone2);
  const again = await cell(1830112);
  result.check("không nhận lại được (nút Nhận tắt)", !!again.found && !again.canGet && again.got, JSON.stringify(again));
  await lib.shot(c, path.join(shots, "da_nhan_7_moc.png"));

  const probs = await common.problems(c);
  result.check("không lỗi JS/listener trong suốt lượt kiểm", probs.length === 0, probs.join(" | ").slice(0, 200));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
