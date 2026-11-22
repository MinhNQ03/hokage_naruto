// J369 — CLICK THẬT "Đổi nhanh" ở sự kiện Đổi thưởng (types 15): Hoạt động → nhóm "Equip Exchange" → bấm Đổi
// ⇒ popup Đổi nhanh (quà × N, tiêu hao có/cần, thanh kéo, −10/−/+/+10/Tối đa) → Tối đa → Đổi ⇒ MỘT lệnh
// ReceivedEventAward [15, id, N], túi trừ/cộng đúng × N, popup quà hiện ×N.
// Chạy: CLICK_SLOT=23 PGDATABASE=ninja_test node work/tools/click/scenarios/j369_exchange_quick.js --slot 23 --shots <dir>
const path = require("path");
const lib = require("../lib");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;

// Nhóm có dòng đổi thưởng tiêu Chìa khóa vàng (10430) — chọn nhóm rồi lấy dòng đầu tiên types 15.
const OPEN_EX = `(function(){
  var v=window.__v, keys=Object.keys(v._activitys||{}), key=null;
  for(var i=0;i<keys.length;i++){ var g=v._activitys[keys[i]]||[];
    if(g.length && g[0].types==15 && String(g[0].conditions).indexOf(",10430,")>=0){ key=keys[i]; break; } }
  if(key===null) return "khong-thay-nhom-doi";
  for(var e in v._expandState) v._expandState[e]=true;
  v.initScroll();
  var btn=v._findBtnByTag(key); if(!btn) return "khong-thay-nut:"+key;
  v.onSelect(btn); return "ok:"+key; })()`;
const CLICK_ROW = `(function(){ var hit=null;
  (function walk(x){ if(hit) return; if(x instanceof ActivityItemRender && x._data && x._data.types==15 && String(x._data.conditions).indexOf(",10430,100")>=0) hit=x;
    var ch=(x.getChildren?x.getChildren():[]).concat(x._protectedChildren||[]); for(var i=0;i<ch.length;i++) walk(ch[i]); })(cc.director.getRunningScene());
  if(!hit) return JSON.stringify({ok:false,why:"khong-thay-dong"});
  window.__row=hit._data; hit.toGetReward(); return JSON.stringify({ok:true,id:hit._data.id,cond:hit._data.conditions,proc:hit._data.process}); })()`;
const POP = `(function(){ var p=null;
  (function walk(x){ if(p) return; if(x && x._lim && x._rewardBox) p=x;
    var ch=(x.getChildren?x.getChildren():[]); for(var i=0;i<ch.length;i++) walk(ch[i]); })(cc.director.getRunningScene());
  if(!p) return JSON.stringify({open:false});
  var b=p._bg, ws=cc.director.getWinSize(), bb={x:b.x-b.width/2,y:b.y-b.height/2,width:b.width,height:b.height};
  var needs=(p._needLbl||[]).map(function(l){return {t:l.getString(), g:l.getColor().g>200}});
  return JSON.stringify({open:true,n:p._n,max:p._lim.max,reason:p._lim.reason,num:p._numTxt&&p._numTxt.getString(),ok:p._okTxt&&p._okTxt.getString(),
    rewards:p._rewardBox.getChildrenCount(), needs:needs, inside: bb.x>=0 && bb.y>=0 && bb.x+bb.width<=ws.width && bb.y+bb.height<=ws.height}); })()`;
const POP_DO = (js) => `(function(){ var p=null;
  (function walk(x){ if(p) return; if(x && x._lim && x._rewardBox) p=x;
    var ch=(x.getChildren?x.getChildren():[]); for(var i=0;i<ch.length;i++) walk(ch[i]); })(cc.director.getRunningScene());
  if(!p) return "no-pop"; ${js}; return "ok"; })()`;

(async () => {
  const S = await common.prepare({ name: "j369_exchange_quick", fixture: { items: "10430:350" } });
  const { c, acc, shots, result } = S;
  const bag = (id) => Number(((lib.dbSql(c, "SELECT COALESCE(sum(amount),0) AS n FROM character_items WHERE character_id=$1 AND item_id=$2", [Number(acc.character_id), id]))[0] || {}).n || 0);
  const k0 = bag(10430), r0 = bag(11010);

  await ev(c, `(function(){var v=new ActiveView();cc.director.getRunningScene().addChild(v,99991);window.__v=v;return 1})()`);
  await lib.sleep(2500);
  const g = await ev(c, OPEN_EX);
  await lib.sleep(1500);
  result.check("mở nhóm sự kiện Đổi thưởng (tiêu Chìa khóa vàng)", /^ok/.test(String(g)), String(g));
  await lib.shot(c, path.join(shots, "j369_01_danh_sach.png"));

  const row = JSON.parse(await ev(c, CLICK_ROW) || "{}");
  await lib.sleep(1000);
  let p = JSON.parse(await ev(c, POP) || "{}");
  await lib.shot(c, path.join(shots, "j369_02_popup_x1.png"));
  result.check("bấm Đổi ⇒ mở popup Đổi nhanh (không còn hộp xác nhận cũ)", row.ok && p.open, JSON.stringify({ row, p }).slice(0, 220));
  result.check("mặc định ×1 (không lỡ tay tiêu hết), Tối đa = 3 (350 chìa / 100)", p.n === 1 && p.max === 3 && p.num === "×1", JSON.stringify(p));
  result.check("popup nằm trọn trong màn, có ô quà + dòng tiêu hao xanh (đủ)", p.inside && p.rewards >= 1 && p.needs.length >= 1 && p.needs.every((x) => x.g) && /350 \/ 100/.test(p.needs[0].t),
    JSON.stringify({ inside: p.inside, rewards: p.rewards, needs: p.needs }));

  await ev(c, POP_DO("p._setN(p._n+1,true)"));
  p = JSON.parse(await ev(c, POP) || "{}");
  result.check("bấm + ⇒ ×2, tiêu hao 350 / 200, nút 'Đổi ×2'", p.n === 2 && /350 \/ 200/.test(p.needs[0].t) && /×2/.test(p.ok), JSON.stringify(p));
  await ev(c, POP_DO("p._setN(p._n+10,true)"));
  p = JSON.parse(await ev(c, POP) || "{}");
  result.check("+10 vượt tối đa ⇒ kẹp ở 3", p.n === 3 && /350 \/ 300/.test(p.needs[0].t), JSON.stringify(p));
  await lib.shot(c, path.join(shots, "j369_03_popup_toi_da.png"));

  await ev(c, `(function(){ var n=Netty.shared(); if(!n.__j369){ n.__j369=n.sendPackage; window.__sent=[];
    n.sendPackage=function(cmd,params){ window.__sent.push([cmd,params]); return n.__j369.apply(n,arguments); }; } window.__sent=[]; return 1; })()`);
  await ev(c, POP_DO("p._okBtn.activate()"));
  await lib.sleep(2500);
  const cmds = JSON.parse(await ev(c, "JSON.stringify(window.__sent.filter(function(x){return x[0]=='ReceivedEventAward'}))") || "[]");
  await lib.shot(c, path.join(shots, "j369_04_qua_x3.png"));
  let k1 = k0, r1 = r0;
  for (let i = 0; i < 30 && (k1 === k0 || r1 === r0); i += 1) { await lib.sleep(200); k1 = bag(10430); r1 = bag(11010); }
  result.check("bấm Đổi ×3 ⇒ đúng MỘT lệnh ReceivedEventAward [15, id, 3]", cmds.length === 1 && cmds[0][1][2] === 3, JSON.stringify(cmds));
  result.check("túi: -300 Chìa khóa vàng, +30 Rương Nhẫn cụ (×3)", k0 - k1 === 300 && r1 - r0 === 30, JSON.stringify({ k0, k1, r0, r1 }));
  const labels = (await common.labels(c)).join(" | ");
  result.check("popup quà hiện ×3", /×3/.test(labels) || /×30/.test(labels), labels.slice(0, 200));

  // Mở lại khi chỉ còn 50 chìa ⇒ Tối đa 0, nút Đổi xám + lý do.
  // Đóng popup quà (chỉ nó) rồi mở lại màn Hoạt động mới.
  await ev(c, `(function(){ (function walk(x){ var ch=(x.getChildren?x.getChildren().slice():[]); for(var i=0;i<ch.length;i++){ if(ch[i] instanceof ExchangeRewardView) ch[i].removeFromParent(); else walk(ch[i]); } })(cc.director.getRunningScene());
    if(window.__v && window.__v.getParent()) window.__v.removeFromParent(); var v=new ActiveView(); cc.director.getRunningScene().addChild(v,99991); window.__v=v; return 1; })()`);
  await lib.sleep(2500);
  await ev(c, OPEN_EX); await lib.sleep(1500);
  await ev(c, CLICK_ROW); await lib.sleep(1000);
  p = JSON.parse(await ev(c, POP) || "{}");
  await lib.shot(c, path.join(shots, "j369_05_khong_du.png"));
  result.check("còn 50 chìa ⇒ popup báo 'Không đủ Chìa khóa vàng', không đổi được", p.open && p.max === 0 && /Không đủ/.test(p.reason), JSON.stringify(p));

  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + ((e && e.stack) || e)); process.exit((e && e.exitCode) || 1); });
