// T305 — GIỮ TAY trên khung động (901/902/903) KHÔNG được làm khung to ra (thả mới co lại).
// Dựng đúng bố cục thật: (1) dòng Đấu trường/Lôi Đài/liên server (PkFoeItemRender: avatar 0.75 + initButtonUI(khung) 0.75),
// (2) dòng chat (ChatContentItemRender: avatar 0.52 + initButtonUI(khung) 0.52), (3) avatar làng (MainScene: cc.MenuItemImage(khung, khung)).
// Giả lập giữ tay: ccui.Button._onPressStateChangedToPressed / MenuItem.selected(), đo 0,6 s rồi thả.
// Đo mọi sprite ĐANG HIỆN (opacity hiệu dụng > 0) có sprite frame khung động: cạnh lớn khi giữ ≤ 1,15 × cạnh lớn khi thả
// (khung thường cũng phóng 10 % khi bấm), và khi giữ vẫn thấy khung (không mất).
//   CLICK_SLOT=16 node work/tools/click/scenarios/t305_frame_press.js --fresh
const lib = require("../lib");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const SCENE = "cc.director.getRunningScene()";
const FRAMES = [901, 902, 903];

// Cạnh lớn (world) lớn nhất của các sprite khung động đang hiện bên trong node gốc `root`.
const MEASURE = `window.__frTex=function(){var T=[],k,c,f,i,nm;for(k in LbReward.CFG){c=LbReward.CFG[k];if(c.kind==="head")continue;
  f=cc.spriteFrameCache.getSpriteFrame(c.alias);if(f&&T.indexOf(f.getTexture())<0)T.push(f.getTexture());
  for(i=0;i<c.n;i++){nm=c.n===1?c.prefix+".png":c.prefix+(i<10?"0":"")+i+".png";f=cc.spriteFrameCache.getSpriteFrame(nm);if(f&&T.indexOf(f.getTexture())<0)T.push(f.getTexture());}}
  return T;};
window.__frMax=function(root){var best=0,n=0,T=window.__frTex();
 function op(x){var o=1;while(x){o*=(x.opacity===undefined?255:x.opacity)/255;x=x.parent;}return o;}
 function vis(x){while(x){if(!x.visible)return false;x=x.parent;}return true;}
 (function w(x){
  if(x instanceof cc.Sprite&&x.getTexture&&T.indexOf(x.getTexture())>=0&&vis(x)&&op(x)>0.02){var b=x.getBoundingBoxToWorld();best=Math.max(best,b.width,b.height);n++;}
  (x.getChildren?x.getChildren():[]).concat(x._protectedChildren||[]).forEach(w);})(root);
 return {side:best,n:n};};1`;

(async () => {
  const { c, result } = await common.prepare({
    name: "t305_frame_press",
    fixture: { lv: 30, gold: 1000000, stone: 10000, vip: 8, heroes: [10010, 10020, 10030, 10040, 10250] },
  });
  await ev(c, `(function(){EventDispatcher.shared().dispatchEvent(SVRCMD.PlayerAttr,{data:{icon:90310020,lb_owned:{frames:[901,902,903],heads:[9001,9002,9003,9004]}}});return 1})()`);
  await lib.sleep(500);
  await ev(c, MEASURE);
  for (const fid of FRAMES) {
    const icon = fid * 100000 + 10020;
    const kinds = [["dong Dau truong/Loi Dai", 0.75], ["dong chat", 0.52]];
    for (const [label, sc] of kinds) {
      await ev(c, `(function(){var L=new cc.Layer();${SCENE}.addChild(L,99990);window.__L=L;
        var h=NumUnit.initImage(400,300,gamePlayer.getIcon(${icon}),L);h.scale=${sc};
        var fr=gamePlayer.getFrame(${icon});var b=NumUnit.initButtonUI(fr,fr,function(){},L);b.setPosition(h.x,h.y);b.scale=${sc};L.addChild(b);window.__B=b;return 1})()`);
      await lib.sleep(1200);                                   // khớp cỡ xong
      const rel = await ev(c, `JSON.stringify(window.__frMax(window.__L))`);
      await ev(c, `(function(){var b=window.__B;b._onPressStateChangedToPressed();return 1})()`);
      let worst = 0, minN = 99, maxN = 0;
      for (let k = 0; k < 6; k++) { await lib.sleep(100); const m = JSON.parse(await ev(c, `JSON.stringify(window.__frMax(window.__L))`)); worst = Math.max(worst, m.side); minN = Math.min(minN, m.n); maxN = Math.max(maxN, m.n); }
      await ev(c, `(function(){var b=window.__B;b._onPressStateChangedToNormal();return 1})()`);
      // Trên điện thoại (JSB) ảnh của nút có CỠ GỐC ảnh (to hơn khung đã khớp) ⇒ lộ bất kỳ ảnh nút nào = khung to ra.
      result.check(`[${fid} ${label}] chỉ ĐÚNG 1 khung hiện (không lộ ảnh tĩnh của nút) lúc nghỉ và lúc giữ tay`, JSON.parse(rel).n === 1 && maxN === 1, "nghỉ n=" + JSON.parse(rel).n + " giữ maxN=" + maxN);
      await lib.sleep(300);
      const after = JSON.parse(await ev(c, `JSON.stringify(window.__frMax(window.__L))`));
      const R = JSON.parse(rel);
      result.check(`[${fid} ${label}] giữ tay: khung không to ra (giữ ${worst.toFixed(0)} / thả ${R.side.toFixed(0)})`, R.side > 0 && worst <= R.side * 1.15, "rel=" + rel);
      result.check(`[${fid} ${label}] giữ tay vẫn thấy khung, thả ra cỡ như cũ`, minN >= 1 && Math.abs(after.side - R.side) <= R.side * 0.05, "minN=" + minN + " after=" + JSON.stringify(after));
      await ev(c, `(function(){window.__L.removeFromParent(true);return 1})()`);
    }
    // avatar làng: cc.MenuItemImage(khung, khung) + cc.Menu, avatar 0.8 (MainScene.js:995)
    await ev(c, `(function(){var L=new cc.Layer();${SCENE}.addChild(L,99990);window.__L=L;
      var h=NumUnit.initImage(400,300,gamePlayer.getIcon(${icon}),L);h.scale=0.8;
      var fr=gamePlayer.getFrame(${icon});var it=new cc.MenuItemImage(fr,fr,function(){},L);it.scale=0.8;var m=new cc.Menu(it);m.setPosition(h.x,h.y);L.addChild(m);window.__I=it;return 1})()`);
    await lib.sleep(1200);
    const rel = JSON.parse(await ev(c, `JSON.stringify(window.__frMax(window.__L))`));
    await ev(c, `(function(){window.__I.selected();return 1})()`);
    let worst = 0, minN = 99;
    for (let k = 0; k < 6; k++) { await lib.sleep(100); const m = JSON.parse(await ev(c, `JSON.stringify(window.__frMax(window.__L))`)); worst = Math.max(worst, m.side); minN = Math.min(minN, m.n); }
    await ev(c, `(function(){window.__I.unselected();window.__L.removeFromParent(true);return 1})()`);
    result.check(`[${fid} avatar làng MenuItem] giữ tay: khung không to ra, vẫn thấy (giữ ${worst.toFixed(0)} / thả ${rel.side.toFixed(0)})`, rel.side > 0 && worst <= rel.side * 1.15 && minN >= 1, "minN=" + minN);
  }
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
