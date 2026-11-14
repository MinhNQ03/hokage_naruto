// T187 — avatar động (9001/9002/9003) + khung động (901/902) phải CĂN CHUẨN ở mọi chỗ hiển thị (LbReward, Player.js).
// Mỗi chỗ: dựng thật trong cảnh Chrome, đo bbox world:
//   (a) avatar động vs avatar tĩnh mặc định cùng chỗ (đổi qua lại) lệch ≤ 2 px;
//   (b) T216: khung động chiếm ĐÚNG Ô của khung tĩnh thường cùng chỗ (ô = tỉ lệ khung 180x180 / avatar 100x100 đo từ MỘT khung
//       tĩnh 80110020 dựng cùng màn): hộp khung ⊂ ô (±3%), chạm ≥95% ở ít nhất một chiều, tâm LỖ = tâm avatar (≤2px);
//   (c) khung không tràn màn hơn ô khung tĩnh.
//   CLICK_SLOT=8 node work/tools/click/scenarios/t187_lb_align.js --fresh --shots work/tools/reports/T187
const path = require("path");
const lib = require("../lib");
const common = require("./common");

const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const ICON_S = 80110020, ICON_A = 90109003, ICON_B = 90209001, ICON_C = 90209002;   // khung*100000 + avatar

const HARNESS = `(function(){
function walk(n,f){f(n);var ch=(n.getChildren?n.getChildren():[]).concat(n._protectedChildren||[]);for(var i=0;i<ch.length;i++)walk(ch[i],f);}
function vis(n){while(n){if(!n.visible)return false;n=n.parent;}return true;}
function ctr(b){return {x:b.x+b.width/2,y:b.y+b.height/2};}
function own(n){return cc.rectApplyAffineTransform(cc.rect(0,0,n.width,n.height),n.getNodeToWorldTransform());}
function r(v){return Math.round(v*10)/10;}
window.__lbm=function(root,refRatio){
 var heads=[],frames=[],avs=[],statics=[],seen=[];
 walk(root,function(n){
  if(!(n instanceof cc.Sprite)||!n.isRunning()||!vis(n)||seen.indexOf(n)>=0)return;
  seen.push(n);
  if(n._lbCfg&&n._lbCfg.kind==="head")heads.push(n);
  else if(n._lbCfg)frames.push(n);
  else if(Math.round(n.width)===180&&Math.round(n.height)===180)statics.push(n);
  else if(Math.round(n.width)===100&&Math.round(n.height)===100)avs.push(n);
 });
 var out=[];
 heads.forEach(function(h){
  var b=own(h),cfg=h._lbCfg;
  h.setSpriteFrame("head_10020.jpg");var s=own(h);
  h.setSpriteFrame(cfg.alias);
  out.push({t:"head",id:cfg.id,dx:r(Math.abs(ctr(b).x-ctr(s).x)),dy:r(Math.abs(ctr(b).y-ctr(s).y)),dw:r(Math.abs(b.width-s.width)),dh:r(Math.abs(b.height-s.height)),w:r(b.width),h:r(b.height)});
  avs.push(h);
 });
 statics.forEach(function(f){var b=own(f),c=ctr(b),best=null,bd=1e9;avs.forEach(function(a){var q=ctr(own(a)),d=Math.abs(q.x-c.x)+Math.abs(q.y-c.y);if(d<bd){bd=d;best=a;}});
  if(best&&bd<=2){var a=own(best);out.push({t:"sframe",w:r(b.width),h:r(b.height),aw:r(a.width),ratio:r(b.width/a.width*100)/100,ovX:r(Math.max(0,-b.x,b.x+b.width-cc.winSize.width)),ovY:r(Math.max(0,-b.y,b.y+b.height-cc.winSize.height))});}});
 var ratio=refRatio||(out.filter(function(o){return o.t==="sframe";})[0]||{}).ratio||1.8;
 frames.forEach(function(f){
  var b=own(f),cfg=f._lbCfg,k=b.width/f.width,c=ctr(b),hole=cfg.hole;
  var off=cfg.off||[0,0],hx=c.x+off[0]*k,hy=c.y+off[1]*k,best=null,bd=1e9;
  avs.forEach(function(a){var q=ctr(own(a)),d=Math.abs(q.x-hx)+Math.abs(q.y-hy);if(d<bd){bd=d;best=a;}});
  var o={t:"frame",id:cfg.id,w:r(b.width),h:r(b.height),ratio:ratio};
  if(best&&bd<=0.5*Math.max(own(best).width,own(best).height)){var a=own(best),ac=ctr(a),S=Math.max(a.width,a.height),cell=ratio*S;
   var cl=ac.x-cell/2,cb=ac.y-cell/2,tol=0.03*cell;
   o.avW=r(a.width);o.avH=r(a.height);o.cell=r(cell);
   o.inCell=(b.x>=cl-tol&&b.y>=cb-tol&&b.x+b.width<=cl+cell+tol&&b.y+b.height<=cb+cell+tol);
   o.fill=r(Math.max(b.width,b.height)/cell*100)/100;
   o.dctr=r(Math.max(Math.abs(ac.x-hx),Math.abs(ac.y-hy)));
   o.holeW=r(hole[0]*k);o.holeH=r(hole[1]*k);
   o.ovX=r(Math.max(0,-b.x,b.x+b.width-cc.winSize.width));o.ovY=r(Math.max(0,-b.y,b.y+b.height-cc.winSize.height));
   o.cellOvX=r(Math.max(0,-cl,cl+cell-cc.winSize.width));o.cellOvY=r(Math.max(0,-cb,cb+cell-cc.winSize.height));
   o.above=(f.getLocalZOrder()>best.getLocalZOrder()||f.parent!==best.parent);
  } else o.noAv=true;
  out.push(o);
 });
 return out;
};
return 1;})()`;

const SCENE_JS = "cc.director.getRunningScene()";
const mainFind = `(function(){var f=null;(function w(n){if(f)return;if(n.showPlayer&&n.goPkArea){f=n;return;}(n.getChildren?n.getChildren():[]).forEach(w);})(${SCENE_JS});return f;})()`;

(async () => {
  const { c, acc, shots, result } = await common.prepare({
    name: "t187_lb_align",
    fixture: { lv: 30, gold: 1000000, stone: 10000, vip: 8, heroes: [10010, 10020, 10030, 10040, 10250] },
  });
  const rows = [];
  let lastRatio = null;
  const checkList = (label, L, cellFixed) => {
    L.forEach((o) => {
      rows.push([label, o]);
      if (o.t === "sframe") { lastRatio = o.ratio; result.check(label + ": khung tĩnh 180x180 = 1.8× avatar", Math.abs(o.ratio - 1.8) <= 0.05, JSON.stringify(o)); }
      else if (o.t === "head") result.check(label + ": avatar " + o.id + " lệch tĩnh ≤2px", o.dx <= 2 && o.dy <= 2 && o.dw <= 2 && o.dh <= 2, JSON.stringify(o));
      else if (o.noAv && cellFixed) {
        const m = Math.max(o.w, o.h);
        result.check(label + ": khung " + o.id + " đúng ô khung tĩnh " + cellFixed + " (±3%, chạm ≥95%)", m <= cellFixed * 1.03 && m >= cellFixed * 0.95, JSON.stringify(o));
      } else {
        result.check(label + ": khung " + o.id + " có avatar", !o.noAv, JSON.stringify(o));
        if (o.noAv) return;
        result.check(label + ": khung " + o.id + " nằm trong ô khung tĩnh (±3%)", o.inCell, JSON.stringify(o));
        result.check(label + ": khung " + o.id + " chạm ≥95% ô ở ≥1 chiều", o.fill >= 0.95, JSON.stringify(o));
        result.check(label + ": khung " + o.id + " tâm lỗ = tâm avatar ≤2px", o.dctr <= 2, JSON.stringify(o));
        result.check(label + ": khung " + o.id + " không tràn màn hơn ô tĩnh", o.ovX <= o.cellOvX + 0.03 * o.cell + 1 && o.ovY <= o.cellOvY + 0.03 * o.cell + 1, JSON.stringify(o));
        result.check(label + ": khung " + o.id + " vẽ trên avatar", o.above, JSON.stringify(o));
      }
    });
  };
  const measure = async (label, rootJs, shotName, opts) => {
    opts = opts || {};
    await lib.sleep(700);
    const list = await ev(c, "JSON.stringify(window.__lbm(" + rootJs + (opts.ref ? "," + opts.ref : "") + "))");
    const L = JSON.parse(list || "[]");
    result.check(label + ": có avatar/khung động để đo", L.length > 0, "n=" + L.length);
    checkList(label, L, opts.cell);
    if (shotName) await lib.shot(c, path.join(shots, shotName)).catch(() => null);
    return L;
  };
  const addTmp = async (js) => { const v = await ev(c, `(function(){try{var n=${js};${SCENE_JS}.addChild(n,99990);window.__t187=n;return 1}catch(e){return 'ERR '+e.message+' '+(e.stack||'').split('\\n')[1]}})()`); if (v !== 1) console.log('addTmp: ' + v); };
  const dropTmp = async () => { await ev(c, `(function(){if(window.__t187){window.__t187.removeFromParent(true);window.__t187=null;}return 1})()`); };
  const setIcon = async (ic) => { await ev(c, `(function(){EventDispatcher.shared().dispatchEvent(SVRCMD.PlayerAttr,{data:{icon:${ic},lb_owned:{frames:[901,902],heads:[9001,9002,9003]}}});return 1})()`); await lib.sleep(500); };
  // Đo MỘT lần bằng khung tĩnh (ref) rồi dựng lại bằng khung động. build() dựng màn + trả root JS; drop() dọn.
  const pair = async (label, ic, build, drop, shotName) => {
    await setIcon(ICON_S); const r0 = await build(ICON_S);
    const L0 = await measure(label + " [tĩnh]", r0, shotName && ("old_" + shotName));
    await drop(); const ref = (L0.filter((o) => o.t === "sframe")[0] || {}).ratio;
    await setIcon(ic); const r1 = await build(ic);
    await measure(label, r1, shotName, { ref });
    await drop();
  };

  // ---- dữ liệu: nhân vật được cấp quà tuần (misc.lbReward) ----
  await ev(c, HARNESS);
  await setIcon(ICON_A);
  const own = await ev(c, "JSON.stringify([gamePlayer.icon, gamePlayer.lb_owned])");
  result.check("client biết sở hữu + icon", /90109003/.test(own || ""), own);

  // 1) màn chính, góc trái (HUD): tĩnh rồi động 901/9003, rồi 902/9001
  for (const ic of [ICON_A, ICON_B]) {
    await pair("main (góc trái) " + ic, ic, async () => SCENE_JS, async () => {}, "main_" + ic + ".png");
  }
  // 2) màn thông tin người chơi (AboardView)
  let infoN = 0;
  for (const ic of [ICON_A, ICON_B]) {
    await pair("thông tin (Aboard) " + ic, ic, async () => {
      infoN = await ev(c, `${SCENE_JS}.getChildren().length`);
      await ev(c, `(function(){var m=${mainFind};if(m)m.showPlayer();return 1})()`);
      return SCENE_JS;
    }, async () => { await ev(c, `(function(){var s=${SCENE_JS},ch=s.getChildren();while(ch.length>${infoN}){ch[ch.length-1].removeFromParent(true);ch=s.getChildren();}return 1})()`); }, "info_" + ic + ".png");
  }
  // dọn popup thông tin còn mở (dùng onClose của chính nó) để các ảnh sau không bị đè
  await ev(c, `(function(){var o=[];(function w(n,d){if(d>3)return;if(typeof n.onClose==='function'&&n.visible)o.push(n);(n.getChildren?n.getChildren():[]).forEach(function(q){w(q,d+1)})})(${SCENE_JS},0);o.forEach(function(n){try{n.onClose()}catch(e){}});return o.length})()`);
  await lib.sleep(500);
  // 3) Chọn avatar / Đổi khung
  await ev(c, `${SCENE_JS}.addChild(new SelectHeadView(),99991);window.__t187=${SCENE_JS}.getChildren()[${SCENE_JS}.getChildren().length-1];1`);
  await measure("Chọn avatar", "window.__t187", "select_head.png");
  await dropTmp();
  await ev(c, `${SCENE_JS}.addChild(new SelectFrameView(),99991);window.__t187=${SCENE_JS}.getChildren()[${SCENE_JS}.getChildren().length-1];1`);
  await measure("Đổi khung", "window.__t187", "select_frame.png", { cell: 144 });
  await dropTmp();
  // 4) BXH Nạp + Lực chiến: dòng giả (cùng hàm row()) cho 3 cặp động + 1 hàng khung tĩnh làm chuẩn
  for (const tab of ["recharge", "power"]) {
    await ev(c, `(function(){var lv=new LeaderboardView();${SCENE_JS}.addChild(lv,99990);window.__t187=lv;window.__lv=lv;return 1})()`);
    await lib.sleep(2000);
    await ev(c, `(function(){var lv=window.__lv,ic=[${ICON_S},${ICON_A},${ICON_B},${ICON_C}],rows=[];
      for(var i=0;i<4;i++)rows.push({rank:i+1,id:-1-i,icon:ic[i],name:"T187",lv:30,value:777777});
      lv._tab=${JSON.stringify(tab)};lv._pending=false;lv._message="";lv._me=null;lv._rows=rows;lv.render();return 1})()`);
    await measure("BXH " + (tab === "power" ? "Lực chiến" : "Nạp"), "window.__t187", "bxh_" + tab + ".png");
    await ev(c, `(function(){var lv=window.__lv;if(lv)lv.removeFromParent(true);window.__lv=null;return 1})()`);
  }
  // 5) chat (thế giới + riêng) — dòng chat thật với dữ liệu giả (hàng đầu = khung tĩnh làm chuẩn)
  await addTmp(`(function(){var l=new ccui.Layout();l.setContentSize(cc.size(700,260));l.setPosition(200,330);
    [${ICON_S},${ICON_A},${ICON_B},${ICON_C}].forEach(function(ic,i){var it=new ChatContentItemRender({player_icon:ic,player_name:"T187",player_lv:30,player_vip:5,msg:"xin chao",create_time:1700000000,type:1,player_id:-1-i},null);it.setPosition(350,230-i*100);l.addChild(it);});return l;})()`);
  await measure("chat thế giới/bang", "window.__t187", "chat.png");
  await dropTmp();
  // 6) danh sách thành viên bang (LastOnlineItemRender)
  await addTmp(`(function(){var l=new ccui.Layout();l.setContentSize(cc.size(700,260));l.setPosition(200,330);
    [${ICON_S},${ICON_A},${ICON_B},${ICON_C}].forEach(function(ic,i){var it=new LastOnlineItemRender({},{icon:ic,team_lv:30,team_name:"T187",last_online:0,player_id:-1-i});it.setPosition(350,230-i*100);l.addChild(it);});return l;})()`);
  await measure("thành viên bang", "window.__t187", "guild_members.png");
  await dropTmp();
  // 7) xem thông tin người khác (PkFoeDetial)
  await pair("xem người khác (PkFoeDetial)", ICON_A, async (ic) => {
    await addTmp(`new PkFoeDetial({icon:${ic},player_lv:30,player_name:"T187",team_name:"T187",player_id:-1,def_heros:[],fight_value:1,win_count:1,rank:1})`); return "window.__t187"; }, dropTmp, "foe_detail.png");

  // ---- bảng đo ----
  console.log("\nBẢNG ĐO (px world)");
  rows.forEach(([lab, o]) => console.log(
    lab.padEnd(34) + (o.t === "head"
      ? " avatar " + o.id + " cỡ " + o.w + "x" + o.h + " lệch-tĩnh dx" + o.dx + " dy" + o.dy
      : o.t === "sframe" ? " khung TĨNH " + o.w + "x" + o.h + " avatar " + o.aw + " tỉ lệ " + o.ratio
      : " khung  " + o.id + " " + o.w + "x" + o.h + " ô " + o.cell + " lấp " + o.fill + " lỗ " + o.holeW + "x" + o.holeH + " av " + o.avW + "x" + o.avH + " tâm-lệch " + o.dctr)));
  result.check("không lỗi JS/listener", (await common.problems(c)).length === 0);
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
