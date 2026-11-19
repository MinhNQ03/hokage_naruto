// T304 — khung động (901/902/903) KHÔNG được hiện TO rồi co lại khi dòng BXH dựng lại / mở bảng thông tin.
// Bộ ghi bọc cc.director.drawScene: mỗi khung hình ghi [t, id sprite, cạnh lớn bbox world, opacity hiệu dụng] của mọi sprite _lbCfg kind!=head đang chạy.
// ĐẠT: không khung hình nào có opacity>0 mà cạnh lớn > 1.08×S (S = cạnh lớn ở khung hình cuối); sau 1 s mọi sprite khung có opacity>0.
//   CLICK_SLOT=16 node work/tools/click/scenarios/t304_frame_flash.js --fresh
const lib = require("../lib");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const SCENE = "cc.director.getRunningScene()";
const ICONS = [90309001, 90109003, 90209001, 90309002]; // khung*100000 + avatar (903, 901, 902, 903)

const REC = `(function(){
if(window.__fr)return 1;
var R=window.__fr={log:[],ids:0,on:true,t0:Date.now()};
function walk(n,f){f(n);var ch=(n.getChildren?n.getChildren():[]).concat(n._protectedChildren||[]);for(var i=0;i<ch.length;i++)walk(ch[i],f);}
function dop(n){var o=1;while(n){o*=(n.opacity===undefined?255:n.opacity)/255;n=n.parent;}return o*255;}
function vis(n){while(n){if(!n.visible)return false;n=n.parent;}return true;}
function snap(){
 if(!R.on)return;var t=Date.now()-R.t0;
 walk(cc.director.getRunningScene(),function(n){
  if(!(n instanceof cc.Sprite)||!n._lbCfg||n._lbCfg.kind==="head"||!n.isRunning()||!vis(n))return;
  if(n.__id===undefined)n.__id=++R.ids;
  var b=n.getBoundingBoxToWorld();
  R.log.push([t,n.__id,Math.max(b.width,b.height),dop(n)]);
 });
}
var d=cc.director,o=d.drawScene;
d.drawScene=function(){var r=o.apply(this,arguments);try{snap();}catch(e){window.__frErr=String(e);}return r;};
return 1;})()`;

(async () => {
  const { c, result } = await common.prepare({
    name: "t304_frame_flash",
    fixture: { lv: 30, gold: 1000000, stone: 10000, vip: 8, heroes: [10010, 10020, 10030, 10040, 10250] },
  });
  await ev(c, `(function(){EventDispatcher.shared().dispatchEvent(SVRCMD.PlayerAttr,{data:{icon:${ICONS[0]},lb_owned:{frames:[901,902,903],heads:[9001,9002,9003,9004]}}});return 1})()`);
  await lib.sleep(500);
  await ev(c, REC);
  const rowsJs = `(function(){var lv=window.__lv,ic=${JSON.stringify(ICONS)},rows=[];
      for(var i=0;i<4;i++)rows.push({rank:i+1,id:-1-i,icon:ic[i],name:"T304",lv:30,value:777777});
      lv._tab="power";lv._pending=false;lv._message="";lv._me=null;lv._rows=rows;lv.render();return 1})()`;
  await ev(c, `(function(){var lv=new LeaderboardView();${SCENE}.addChild(lv,99990);window.__lv=lv;return 1})()`);
  await lib.sleep(1500);
  await ev(c, rowsJs);
  await lib.sleep(1500);
  for (let i = 0; i < 3; i++) {
    await ev(c, rowsJs);                       // (a) dựng lại danh sách
    await lib.sleep(1200);
    await ev(c, `(function(){var n=new PkFoeDetial({icon:${ICONS[(i + 1) % 4]},player_lv:30,player_name:"T304",team_name:"T304",player_id:-1,def_heros:[],fight_value:1,win_count:1,rank:1});${SCENE}.addChild(n,99995);window.__pk=n;return 1})()`); // (b) bảng thông tin
    await lib.sleep(1200);
    await ev(c, `(function(){var n=window.__pk;if(n)n.removeFromParent(true);window.__pk=null;return 1})()`);
    await lib.sleep(500);
  }
  await lib.sleep(1100);
  const raw = await ev(c, `JSON.stringify({log:window.__fr.log,end:Date.now()-window.__fr.t0,err:window.__frErr||null})`);
  const D = JSON.parse(raw);
  const by = {};
  D.log.forEach(([t, id, side, op]) => { (by[id] = by[id] || []).push({ t, side, op }); });
  const ids = Object.keys(by);
  let big = 0, lost = 0, worstRatio = 0;
  const lastT = Math.max.apply(null, D.log.map((x) => x[0]));
  ids.forEach((id) => {
    const a = by[id], S = a[a.length - 1].side;
    a.forEach((f) => { if (f.op > 0 && f.side > 1.08 * S) { big++; worstRatio = Math.max(worstRatio, f.side / S); } });
    const first = a[0].t, fin = a[a.length - 1];
    if (fin.t - first >= 1000 && a.filter((f) => f.t >= first + 1000).every((f) => f.op <= 0)) lost++;
  });
  console.log(`sprite khung động đã kiểm=${ids.length} khung hình=${D.log.length} hiện-to=${big} (tỉ lệ xấu nhất ${worstRatio.toFixed(2)}) bị-mất=${lost} lỗi-recorder=${D.err}`);
  result.check("có sprite khung động để kiểm (≥8: 4 dòng × dựng lại + bảng)", ids.length >= 8, "n=" + ids.length);
  result.check("không khung hình nào hiện to (>1.08×S, opacity>0)", big === 0, "big=" + big + " worst=" + worstRatio.toFixed(2));
  result.check("khung không bị mất (sau 1 s opacity>0)", lost === 0, "lost=" + lost);
  const live = await ev(c, `(function(){var bad=0,n=0;(function w(x){if(x instanceof cc.Sprite&&x._lbCfg&&x._lbCfg.kind!=="head"&&x.isRunning()){n++;if(!(x.opacity>0))bad++;}(x.getChildren?x.getChildren():[]).concat(x._protectedChildren||[]).forEach(w);})(${SCENE});return n+":"+bad})()`);
  result.check("hiện tại mọi khung đang chạy opacity>0", /^\d+:0$/.test(live), live);
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
