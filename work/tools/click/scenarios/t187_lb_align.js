// T187 — avatar động (9001/9002/9003) + khung động (901/902) phải CĂN CHUẨN ở mọi chỗ hiển thị (LbReward, Player.js).
// Mỗi chỗ: dựng thật trong cảnh Chrome, đo bbox world:
//   (a) avatar động vs avatar tĩnh mặc định cùng chỗ (đổi qua lại) lệch ≤ 2 px;
//   (b) bbox LỖ khung (cfg.hole, mini = 100x100, nhân tỉ lệ hiển thị) chứa bbox avatar;
//   (c) khung nằm trong màn và trong dòng cha (BXH/chat/danh sách).
//   CLICK_SLOT=8 node work/tools/click/scenarios/t187_lb_align.js --fresh --shots work/tools/reports/T187
const path = require("path");
const lib = require("../lib");
const common = require("./common");

const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const ICON_A = 90109003, ICON_B = 90209001, ICON_C = 90209002;   // khung*100000 + avatar

const HARNESS = `(function(){
function walk(n,f){f(n);var ch=(n.getChildren?n.getChildren():[]).concat(n._protectedChildren||[]);for(var i=0;i<ch.length;i++)walk(ch[i],f);}
function vis(n){while(n){if(!n.visible)return false;n=n.parent;}return true;}
function ctr(b){return {x:b.x+b.width/2,y:b.y+b.height/2};}
function own(n){return cc.rectApplyAffineTransform(cc.rect(0,0,n.width,n.height),n.getNodeToWorldTransform());}
function r(v){return Math.round(v*10)/10;}
window.__lbm=function(root){
 var heads=[],frames=[],avs=[];
 walk(root,function(n){
  if(!(n instanceof cc.Sprite)||!n.isRunning()||!vis(n))return;
  if(n._lbCfg&&n._lbCfg.kind==="head")heads.push(n);
  else if(n._lbCfg)frames.push(n);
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
 frames.forEach(function(f){
  var b=own(f),cfg=f._lbCfg,k=b.width/f.width,c=ctr(b),hole=f._lbMini?[100,100]:cfg.hole;
  var best=null,bd=1e9;avs.forEach(function(a){var d=Math.abs(ctr(own(a)).x-c.x)+Math.abs(ctr(own(a)).y-c.y);if(d<bd){bd=d;best=a;}});
  var o={t:"frame",id:cfg.id,mini:!!f._lbMini,w:r(b.width),h:r(b.height),inScreen:LbReward._inRect(b,cc.rect(0,0,cc.winSize.width,cc.winSize.height),1)};
  var row=LbReward._rowOf(f);o.row=row?r(own(row).height):null;o.inRow=row?LbReward._inRect(b,own(row),1):true;
  if(best&&bd<=6){var a=own(best);var hw=hole[0]*k,hh=hole[1]*k;
   o.holeW=r(hw);o.holeH=r(hh);o.avW=r(a.width);o.avH=r(a.height);
   o.holeHasAv=(Math.max(a.width,a.height)>=0.98*Math.max(hw,hh)&&a.x>=b.x-1&&a.x+a.width<=b.x+b.width+1&&a.y>=b.y-1&&a.y+a.height<=b.y+b.height+1);   // T211: avatar phủ kín lỗ (>=98%) và không vượt khung
   o.slack=r(Math.max(hw-a.width,hh-a.height));}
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
  const measure = async (label, rootJs, shotName) => {
    await lib.sleep(700);
    const list = await ev(c, "JSON.stringify(window.__lbm(" + rootJs + "))");
    const L = JSON.parse(list || "[]");
    result.check(label + ": có avatar/khung động để đo", L.length > 0, "n=" + L.length);
    L.forEach((o) => {
      rows.push([label, o]);
      if (o.t === "head") result.check(label + ": avatar " + o.id + " lệch tĩnh ≤2px", o.dx <= 2 && o.dy <= 2 && o.dw <= 2 && o.dh <= 2, JSON.stringify(o));
      else {
        result.check(label + ": khung " + o.id + (o.mini ? " (mini)" : "") + " trong màn", o.inScreen, JSON.stringify(o));
        result.check(label + ": khung " + o.id + " trong dòng cha", o.inRow, JSON.stringify(o));
        if (o.holeHasAv !== undefined) result.check(label + ": avatar phủ kín lỗ khung " + o.id + " và không vượt khung", o.holeHasAv, JSON.stringify(o));
      }
    });
    if (shotName) await lib.shot(c, path.join(shots, shotName)).catch(() => null);
  };
  const addTmp = async (js) => { const v = await ev(c, `(function(){try{var n=${js};${SCENE_JS}.addChild(n,99990);window.__t187=n;return 1}catch(e){return 'ERR '+e.message+' '+(e.stack||'').split('\\n')[1]}})()`); if (v !== 1) console.log('addTmp: ' + v); };
  const dropTmp = async () => { await ev(c, `(function(){if(window.__t187){window.__t187.removeFromParent(true);window.__t187=null;}return 1})()`); };

  // ---- dữ liệu: nhân vật được cấp quà tuần (misc.lbReward) rồi vào lại làng với khung 901 + avatar 9003 ----
  // Máy chủ test giữ state trong RAM (sửa DB không ăn) ⇒ đẩy gói PlayerAttr y như server gửi: client dựng lại góc trái màn chính.
  await ev(c, HARNESS);
  await ev(c, `(function(){EventDispatcher.shared().dispatchEvent(SVRCMD.PlayerAttr,{data:{icon:${ICON_A},lb_owned:{frames:[901,902],heads:[9001,9002,9003]}}});return 1})()`);
  await lib.sleep(500);
  const own = await ev(c, "JSON.stringify([gamePlayer.icon, gamePlayer.lb_owned])");
  result.check("client biết sở hữu + icon", /90109003/.test(own || ""), own);

  // 1) màn chính, góc trái
  await measure("main (góc trái)", SCENE_JS, "main_corner.png");
  // 2) màn thông tin người chơi (AboardView)
  await ev(c, `(function(){var m=${mainFind};if(m)m.showPlayer();return 1})()`);
  await measure("thông tin (Aboard)", SCENE_JS, "player_info.png");
  // 3) Chọn avatar / Đổi khung
  await ev(c, `${SCENE_JS}.addChild(new SelectHeadView(),99991);window.__t187=${SCENE_JS}.getChildren()[${SCENE_JS}.getChildren().length-1];1`);
  await measure("Chọn avatar", "window.__t187", "select_head.png");
  await dropTmp();
  await ev(c, `${SCENE_JS}.addChild(new SelectFrameView(),99991);window.__t187=${SCENE_JS}.getChildren()[${SCENE_JS}.getChildren().length-1];1`);
  await measure("Đổi khung", "window.__t187", "select_frame.png");
  await dropTmp();
  // 4) BXH Nạp + Lực chiến: thêm dòng giả (cùng hàm row()) cho 3 cặp khung/avatar
  for (const tab of ["recharge", "power"]) {
    await ev(c, `(function(){var lv=new LeaderboardView();${SCENE_JS}.addChild(lv,99990);window.__t187=lv;window.__lv=lv;return 1})()`);
    await lib.sleep(2000);
    await ev(c, `(function(){var lv=window.__lv,ic=[${ICON_A},${ICON_B},${ICON_C}],rows=[];
      for(var i=0;i<3;i++)rows.push({rank:i+1,id:-1-i,icon:ic[i],name:"T187",lv:30,value:777777});
      lv._tab=${JSON.stringify(tab)};lv._pending=false;lv._message="";lv._me=null;lv._rows=rows;lv.render();return 1})()`);
    await measure("BXH " + (tab === "power" ? "Lực chiến" : "Nạp"), "window.__t187", "bxh_" + tab + ".png");
    await ev(c, `(function(){var lv=window.__lv;if(lv)lv.removeFromParent(true);window.__lv=null;return 1})()`);
  }
  // 5) chat (thế giới + riêng) — dòng chat thật với dữ liệu giả
  await addTmp(`(function(){var l=new ccui.Layout();l.setContentSize(cc.size(700,260));l.setPosition(200,300);
    [${ICON_A},${ICON_B},${ICON_C}].forEach(function(ic,i){var it=new ChatContentItemRender({player_icon:ic,player_name:"T187",player_lv:30,player_vip:5,msg:"xin chao",create_time:1700000000,type:1,player_id:-1-i},null);it.setPosition(350,200-i*86);l.addChild(it);});return l;})()`);
  await measure("chat thế giới/bang", "window.__t187", "chat.png");
  await dropTmp();
  // 6) danh sách thành viên bang (LastOnlineItemRender)
  await addTmp(`(function(){var l=new ccui.Layout();l.setContentSize(cc.size(700,260));l.setPosition(200,300);
    [${ICON_A},${ICON_B},${ICON_C}].forEach(function(ic,i){var it=new LastOnlineItemRender({},{icon:ic,team_lv:30,team_name:"T187",last_online:0,player_id:-1-i});it.setPosition(350,200-i*86);l.addChild(it);});return l;})()`);
  await measure("thành viên bang", "window.__t187", "guild_members.png");
  await dropTmp();
  // 7) xem thông tin người khác (PkFoeDetial)
  await addTmp(`new PkFoeDetial({icon:${ICON_A},player_lv:30,player_name:"T187",team_name:"T187",player_id:-1,def_heros:[],fight_value:1,win_count:1,rank:1})`);
  await measure("xem người khác (PkFoeDetial)", "window.__t187", "foe_detail.png");
  await dropTmp();

  // ---- bảng đo ----
  console.log("\nBẢNG ĐO (px world)");
  rows.forEach(([lab, o]) => console.log(
    lab.padEnd(30) + (o.t === "head"
      ? " avatar " + o.id + " cỡ " + o.w + "x" + o.h + " lệch-tĩnh dx" + o.dx + " dy" + o.dy + " dw" + o.dw + " dh" + o.dh
      : " khung  " + o.id + (o.mini ? " mini" : " full") + " " + o.w + "x" + o.h + " lỗ " + o.holeW + "x" + o.holeH + " av " + o.avW + "x" + o.avH + " dư " + o.slack + (o.row ? " dòng " + o.row : ""))));
  result.check("không lỗi JS/listener", (await common.problems(c)).length === 0);
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
