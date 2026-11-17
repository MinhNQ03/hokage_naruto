// J279c — KIỂM BỐ CỤC: không có 2 nút nào chồng lên nhau ở Hub (4 tab), Phòng, Kết quả, Popup mời.
// Mỗi nút được CoBossHub.button()/tabButton()/openResult/mkBtn gắn `_cobossBtn`; ở đây tính bao hình
// thế giới rồi báo cặp giao nhau > 4px. Chạy: node work/tools/click/scenarios/j279_coboss_layout.js --slot 12
const lib = require("../lib");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;

const AUDIT = `(function(){
  var s=CoBoss.auditRoot || cc.director.getRunningScene(), btns=[];
  (function w(n){
    if(n._cobossBtn){
      var sz=n.getContentSize(); var w2=sz.width||n._cobossBtnW||0, h2=sz.height||n._cobossBtnH||0;
      var p1=n.convertToWorldSpace(cc.p(0,0)), p2=n.convertToWorldSpace(cc.p(w2,h2));
      btns.push({t:String(n._cobossBtn),x1:Math.min(p1.x,p2.x),y1:Math.min(p1.y,p2.y),x2:Math.max(p1.x,p2.x),y2:Math.max(p1.y,p2.y)});
    }
    var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++)w(ch[i]);
  })(s);
  var ov=[];
  for(var i=0;i<btns.length;i++)for(var j=i+1;j<btns.length;j++){
    var a=btns[i],b=btns[j];
    var ix=Math.min(a.x2,b.x2)-Math.max(a.x1,b.x1), iy=Math.min(a.y2,b.y2)-Math.max(a.y1,b.y1);
    if(ix>4&&iy>4) ov.push(a.t+' X '+b.t+' ('+Math.round(ix)+'x'+Math.round(iy)+')');
  }
  return JSON.stringify({n:btns.length, ov:ov});
})()`;

(async () => {
  const { c, shots, result } = await common.prepare({ name: "j279_coboss_layout", fixture: { lv: 70, heroes: [10010, 10020] } });
  const audit = async (label) => {
    const a = JSON.parse(await ev(c, AUDIT));
    result.check(label + " — không nút nào chồng nhau (" + a.n + " nút)", a.ov.length === 0, a.ov.slice(0, 4).join(" | "));
    return a;
  };
  await ev(c, "(function(){CoBoss.open();return 1})()");
  await lib.sleep(1800);
  await audit("Hub tab BOSS");
  await ev(c, "(function(){CoBoss.view._tab='room';CoBoss.view.render();return 1})()");
  await lib.sleep(900);
  await audit("Hub tab PHÒNG (danh sách)");
  await ev(c, "(function(){CoBoss.view.request('CoBossLeave',[]);return 1})()");
  await lib.sleep(1200);
  await ev(c, "(function(){CoBoss.view.request('CoBossCreate',[1,1]);return 1})()");
  await lib.sleep(2000);
  await audit("Màn PHÒNG (3 ghế)");
  await lib.shot(c, require("path").join(shots, "layout_phong.png"));
  await ev(c, `(function(){CoBoss.openResult({win:true,bossHpPct:73,rows:[{pid:gamePlayer.id,name:'Tôi',dmg:1234567,pct:62.5,mvp:true},{pid:999,name:'Đồng đội',dmg:740000,pct:37.5}],rewards:{}});return 1})()`);
  await lib.sleep(800);
  await audit("Màn KẾT QUẢ");
  await ev(c, "(function(){var s=cc.director.getRunningScene();(function w(n){var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i]);if(n._cobossRule)n.removeFromParent(true);})(s);return 1})()");
  await ev(c, "(function(){CoBoss.invites=[{code:'123456',from:{pid:1,name:'NinjaTest'},boss:'Isobu',diff:2,expireAt:Math.floor(Date.now()/1000)+60}];CoBoss.popup=null;CoBoss.showNextInvite();return 1})()");
  await lib.sleep(900);
  await audit("Popup LỜI MỜI");
  await lib.shot(c, require("path").join(shots, "layout_popup.png"));
  const bad = (await common.problems(c)).filter((t) => /error|undefined|exception|TypeError/i.test(String(t)));
  result.check("không lỗi JS khi duyệt các màn", bad.length === 0, bad.slice(0, 3).join(" | "));
  result.summary();
  process.exit(0);
})().catch((e) => { console.log("FAIL  exception: " + e.stack); process.exit(1); });
