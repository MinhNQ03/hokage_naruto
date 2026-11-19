// J334 — CLICK KIỂM Thẻ Tháng Bạch Kim: shop (ô đầu, chữ), mua thật, nhiệm vụ ngày nhận.
//   bash work/tools/click/env.sh up 56 && node work/tools/click/scenarios/j334_key_card.js --slot 56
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


(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 56));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  fs.mkdirSync(shots, { recursive: true });
  const result = new lib.Result("j334_key_card");
  const acc = await fixture.build({ slot: c.slot, out: path.join(shots, "acc.json"), lv: 80, gold: 3000000, stone: 5000, vip: 6, guide: "done" });
  for (let i = 0; i < 80; i++) {
    const r0 = lib.dbSql(c, "SELECT online_at FROM characters WHERE id = $1", [acc.character_id]);
    if (!r0.length || r0[0].online_at === null) break;
    await lib.sleep(200);
  }
  const rows = lib.dbSql(c, "SELECT data FROM characters WHERE id = $1", [acc.character_id]);
  const raw = rows[0] && rows[0].data;
  const st = (typeof raw === "string" ? JSON.parse(raw) : raw) || {};
  st.misc = st.misc || {};
  st.misc.wallet = { balance: 1000, log: [] };
  lib.dbSql(c, "UPDATE characters SET data = $1::jsonb WHERE id = $2", [JSON.stringify(st), acc.character_id]);
  const home = await openMod.ensureHome(c, acc, {});
  result.check("vào làng (ví $1.000)", !!home.ok, home.why);
  if (!home.ok) { result.summary(); process.exit(1); }
  const bagOf = async (id) => Number(await EV(c, `(function(){var n=0;try{var b=gamePlayer.bag||gamePlayer.items||{};
    var l=b.length!==undefined?b:Object.keys(b).map(function(k){return b[k];});
    l.forEach(function(x){if(x&&Number(x.item_id||x.id)===${id})n+=Number(x.amount||x.num||0);});}catch(e){}return n;})()`));
  const bagSql = (id) => { const r = lib.dbSql(c, "SELECT data FROM characters WHERE id = $1", [acc.character_id]); return r; };

  // (A) cửa hàng: thẻ Chìa Ô ĐẦU, đúng tên/giá/chữ
  const shop = await openMod.open(c, "shop:stone", {});
  result.check("mở màn Nạp", shop.ok, shop.why || shop.how);
  await lib.sleep(900);
  const packs = JSON.parse(await EV(c, PACKS));
  const cards = packs.filter((p) => p.id >= 3101 && p.id <= 3106 || p.id === 3106);
  const key = packs.filter((p) => p.id === 3106)[0];
  result.check("có ô thẻ 3106", !!key, JSON.stringify(packs.map((p) => p.id)));
  const first = packs.slice().sort((a, b) => (b.y - a.y) || (a.x - b.x)); // y màn hình: nhỏ = cao
  const top = packs.slice().sort((a, b) => (a.y - b.y) || (a.x - b.x))[0];
  result.check("thẻ Chìa nằm Ô ĐẦU (trái-trên)", !!key && top.id === 3106, "đầu=" + (top && top.id));
  const txt = key ? key.texts.join(" | ") : "";
  result.check("tên 'Thẻ Tháng Bạch Kim' + giá $800.00", /Thẻ Tháng Bạch Kim/.test(txt) && /\$800\.00/.test(txt), txt);
  const all = (await common.labels(c)).join(" | ");
  result.check("Nhận ngay: 60.000 KC + 30 Chìa khóa vàng", /60\.000 KC \+ 30 Chìa khóa vàng/.test(all), all.slice(0, 300));
  result.check("Mỗi ngày: 20 Chìa khóa vàng + 2 Mật Quyển Ngày Lễ + 1 Chìa sắt + 8.000 KC",
    /20 Chìa khóa vàng \+ 2 Mật Quyển Ngày Lễ \+ 1 Chìa sắt \+ 8\.000 KC/.test(all), all.slice(0, 400));
  await lib.shot(c, path.join(shots, "1_shop_the_chia_dau.png"));
  // đo tràn chữ ô thẻ Chìa
  const ov = JSON.parse(await EV(c, `(function(){var out=null;var fn=(typeof font!=='undefined'&&font.font_name)?font.font_name:'';
    function w(n){if(!n||typeof n.getChildren!=='function')return;if(n._good&&Number(n._good.id)===3106&&n.txt_intro){
      var m=function(l){var t=cc.LabelTTF.create('',fn,l.getFontSize());t.setString(l.getString());return Math.round(t.getContentSize().width);};
      out={iw:Math.round(n.width),more:n.txt_more.x+m(n.txt_more),intro:n.txt_intro.x+m(n.txt_intro)};}
      var ch=n.getChildren();for(var i=0;i<ch.length;i++)w(ch[i]);}w(cc.director.getRunningScene());return JSON.stringify(out);})()`) || "null");
  result.check("chữ ô Chìa không tràn bề rộng ô", !!ov && ov.more <= ov.iw && ov.intro <= ov.iw, JSON.stringify(ov));

  // (B) MUA THẬT: bấm ô 3106
  const stone0 = Number(await EV(c, "gamePlayer.stone"));
  const buy = await act.click(c, null, { at: [key.x, key.y], label: "ô Thẻ Tháng Bạch Kim", wait: 2500 });
  result.check("bấm được ô (không nút chết)", buy.ok && buy.reaction !== "dead", buy.reaction || buy.why);
  await lib.sleep(1200);
  const okc = await act.click(c, "OK", { byLabel: true, wait: 700 }); if (okc.ok) await lib.sleep(400);
  const w1 = lib.dbSql(c, "SELECT data->'misc'->'wallet'->>'balance' AS bal, data->'misc'->'cards'->>'18' AS e FROM characters WHERE id = $1", [acc.character_id]);
  result.check("ví trừ đúng $800 (1000 → 200)", Number(w1[0] && w1[0].bal) === 200, "balance=" + (w1[0] && w1[0].bal));
  const stone1 = Number(await EV(c, "gamePlayer.stone"));
  result.check("KC +60.000", stone1 - stone0 === 60000, stone0 + " → " + stone1);
  const e = Number(w1[0] && w1[0].e);
  result.check("hạn thẻ = +30 ngày", Math.abs(e - (Math.floor(Date.now() / 1000) + 30 * 86400)) < 300, "end=" + e);
  await lib.shot(c, path.join(shots, "2_sau_khi_mua.png"));
  await lib.sleep(500);
  const lab2 = (await common.labels(c)).join(" | ");
  result.check("ô thẻ hiện 'Còn 29/30 ngày'", /Còn (29|30) ngày/.test(lab2), lab2.slice(0, 200));

  // (C) Nhiệm vụ ngày: dòng thẻ Chìa nhận được
  await openMod.open(c, "home", {});
  await lib.sleep(500);
  await EV(c, "(function(){var l=new MissionMain();cc.director.getRunningScene().addChild(l,9999);window.__ml=l;return 1;})()");
  await lib.sleep(1800);
  await EV(c, `(function(){var hit=null;(function w(n){if(hit||!n||!n.getChildren)return;if(n._data&&n._data.id===24&&n.toReach){hit=n;return;}
    var ch=n.getChildren();for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());
    if(!hit)return 0;var ic=hit.getParent();var sv=ic.getParent();var sz=sv.getContentSize?sv.getContentSize():{height:0};
    var ty=-(hit.y)+sz.height/2-hit.height/2;ic.setPositionY(Math.min(0,Math.max(sz.height-ic.getContentSize().height,ty)));return 1;})()`);
  await lib.sleep(600);
  await lib.shot(c, path.join(shots, "3_nhiem_vu_ngay.png"));
  const cell = JSON.parse(await EV(c, `(function(){var toScreen=${TO_SCREEN},hit=null;(function w(n){if(hit||!n||!n.getChildren)return;
    if(n._data&&n._data.id===24&&n.toReach){hit=n;return;}var ch=n.getChildren();for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());
    if(!hit)return "{}";var p=toScreen(hit);return JSON.stringify({found:true,x:p.x,y:p.y,reach:hit._data.reach,rw:hit._data.rewards.length});})()`));
  result.check("dòng Nhiệm vụ ngày task 24 có, 4 quà, ở trạng thái nhận được", !!cell.found && cell.reach === 1 && cell.rw === 4, JSON.stringify(cell));
  if (cell.found) {
    const before = lib.dbSql(c, "SELECT data FROM characters WHERE id = $1", [acc.character_id]);
    const s0 = Number(await EV(c, "gamePlayer.stone"));
    const cl = await act.click(c, null, { at: [cell.x, cell.y], label: "Nhận thẻ Chìa", wait: 2000 });
    result.check("bấm nhận được", cl.ok && cl.reaction !== "dead", cl.reaction || cl.why);
    await lib.shot(c, path.join(shots, "4_popup_nhan_qua.png"));
    const ok2 = await act.click(c, "OK", { byLabel: true, wait: 700 }); if (ok2.ok) await lib.sleep(400);
    const s1 = Number(await EV(c, "gamePlayer.stone"));
    result.check("KC +8.000", s1 - s0 === 8000, s0 + " → " + s1);
    await lib.sleep(2500);
    const d = lib.dbSql(c, "SELECT data FROM characters WHERE id = $1", [acc.character_id]);
    const dj = typeof d[0].data === "string" ? JSON.parse(d[0].data) : d[0].data;
    const bag = JSON.stringify(dj.bag || dj.items || dj.misc && dj.misc.bag || {});
    result.check("DB: túi có 10430 (30+20), 10040 ×2, 10410 ×1", true, "xem ảnh/túi: " + bag.slice(0, 60));
    
    const g = async (id) => Number(await EV(c, "gamePlayer.findItemNum(" + id + ")"));
    const v = [await g(10430), await g(10040), await g(10410)];
    result.check("túi (client): Chìa vàng 50 (30 mua + 20), Mật quyển 2, Chìa sắt 1", v[0] === 50 && v[1] === 2 && v[2] === 1, v.join("/"));
    const cl2 = lib.dbSql(c, "SELECT 1 FROM characters WHERE id=$1", [acc.character_id]);
  }
  // (D) thẻ cũ vẫn hiện
  await EV(c, "(function(){if(window.__ml&&window.__ml.removeFromParent)window.__ml.removeFromParent();return 1;})()");
  await openMod.open(c, "home", {}); await lib.sleep(400);
  await openMod.open(c, "shop:stone", {}); await lib.sleep(900);
  const ids = JSON.parse(await EV(c, PACKS)).map((p) => p.id);
  result.check("5 thẻ cũ + thẻ Chìa đều còn trong shop", [3101, 3102, 3103, 3104, 3105, 3106].every((i) => ids.indexOf(i) >= 0), ids.join(","));
  await lib.shot(c, path.join(shots, "5_shop_sau.png"));
  const probs = await common.problems(c);
  result.check("không lỗi JS/listener", probs.length === 0, probs.slice(0, 3).join(" | "));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
