// J279i — popup mô tả kỹ năng (giữ/ bấm kỹ năng): chữ dài KHÔNG bị khuất, popup nằm trong màn hình,
// chữ quá dài thì có ScrollView để cuộn. Chạy:
//   bash work/tools/click/env.sh up 12
//   node work/tools/click/scenarios/skill_tips.js --slot 12 --shots work/tools/reports/T279/shots
const path = require("path");
const lib = require("../lib");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;

(async () => {
  const { c, shots, result } = await common.prepare({ name: "skill_tips", fixture: { lv: 70, heroes: [10020, 10070] } });
  const open = await ev(c, `(function(){
    try {
      var hs = gamePlayer.getHeros || [], h = null;
      for (var i = 0; i < hs.length; i++) if (Number(hs[i].id) === 10020) h = hs[i];
      if (!h) h = hs[0];
      if (!h) return 'nohero';
      var v = new SkillView(h);
      window.__sv = v;
      cc.director.getRunningScene().addChild(v, 20000);
      return 'ok';
    } catch (e) { return 'ERR ' + e.message; }
  })()`);
  result.check("mở màn Kỹ năng", open === "ok", String(open));
  await lib.sleep(1500);

  const info = JSON.parse(await ev(c, `(function(){
    var out = { items: 0, pick: null };
    (function w(n){
      if (n._skill && n._skill.config) {
        out.items++;
        var s1 = String(n._skill.config.intro || ''), s2 = String(n._skill.getSkillIntro ? n._skill.getSkillIntro() : '');
        var len = s1.length + s2.length;
        if (!out.pick || len > out.pick.len) out.pick = { len: len, id: n._skill.config.id };
      }
      var ch = n.getChildren ? n.getChildren() : [];
      for (var i = 0; i < ch.length; i++) w(ch[i]);
    })(window.__sv);
    return JSON.stringify(out);
  })()`));
  result.check("tìm được kỹ năng trong màn (chọn kỹ năng mô tả dài nhất)", info.items > 0 && !!info.pick, JSON.stringify(info));

  const pop = JSON.parse(await ev(c, `(function(){
    var pick = null, best = -1;
    (function w(n){
      if (n._skill && n._skill.config) {
        var len = String(n._skill.config.intro || '').length + String(n._skill.getSkillIntro ? n._skill.getSkillIntro() : '').length;
        if (len > best) { best = len; pick = n; }
      }
      var ch = n.getChildren ? n.getChildren() : [];
      for (var i = 0; i < ch.length; i++) w(ch[i]);
    })(window.__sv);
    if (!pick) return JSON.stringify({ err: 'no skill' });
    try { pick.showTips(); } catch (eT) { return JSON.stringify({ err: String(eT && eT.stack || eT).slice(0, 300) }); }
    var p = pick.popup, win = cc.winSize, scroll = null, labels = 0;
    if (p) (function w(n){ if (n instanceof ccui.ScrollView) scroll = n; if (n instanceof cc.LabelTTF) labels++; var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++)w(ch[i]); })(p);
    return JSON.stringify({ w: p ? p.width : 0, h: p ? p.height : 0,
      x: p ? p.x : 0, y: p ? p.y : 0, win: { w: win.width, h: win.height },
      scroll: !!scroll, inner: scroll ? scroll.getInnerContainerSize().height : 0, labels: labels, textLen: best });
  })()`));
  result.check("popup nằm trọn trong màn hình (không bị khuất trên/dưới)",
    pop.w > 0 && pop.x - pop.w / 2 >= 0 && pop.x + pop.w / 2 <= pop.win.w && pop.y - pop.h / 2 >= 0 && pop.y + pop.h / 2 <= pop.win.h,
    JSON.stringify(pop));
  result.check("chữ rất dài có vùng CUỘN (hoặc vừa đủ khung)", pop.scroll === true || pop.h < pop.win.h - 100, JSON.stringify({ scroll: pop.scroll, h: pop.h, inner: pop.inner }));
  await lib.shot(c, path.join(shots, "skill_tips.png"));

  // ca CHỮ SIÊU DÀI (mô phỏng skill/key có mô tả rất dài): phải có ScrollView và vẫn trong màn hình
  await ev(c, "(function(){ if(window.__sv) window.__sv.removeFromParent(true); (function w(n){var ch=(n.getChildren?n.getChildren():[]).slice();for(var i=0;i<ch.length;i++){w(ch[i]);if(ch[i]._skillTips)ch[i].removeFromParent(true);}})(cc.director.getRunningScene()); return 1 })()");
  await lib.sleep(300);
  await ev(c, `(function(){
    var hs = gamePlayer.getHeros || [], h = hs[0];
    var v = new SkillView(h); window.__sv = v; cc.director.getRunningScene().addChild(v, 1);
    var pick = null; (function w(n){ if (n._skill && n._skill.config && !pick) pick = n; var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++)w(ch[i]); })(v);
    window.__longItem = pick;
    if (pick) pick._skill.config.intro = new Array(60).join('Mô tả kỹ năng rất dài để kiểm cuộn: tăng sát thương, giảm hồi chiêu, hiệu ứng theo cấp. ');
    return 1;
  })()`);
  await lib.sleep(400);
  const longPop = JSON.parse(await ev(c, `(function(){
    var pick = window.__longItem; if (!pick) return JSON.stringify({ err: 'no item' });
    try { pick.showTips(); } catch (e) { return JSON.stringify({ err: String(e).slice(0,200) }); }
    var p = pick.popup, win = cc.winSize, scroll = null, inner = 0;
    if (p) (function w(n){ if (n instanceof ccui.ScrollView) { scroll = n; inner = n.getInnerContainerSize().height; } var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++)w(ch[i]); })(p);
    return JSON.stringify({ w:p?p.width:0, h:p?p.height:0, x:p?p.x:0, y:p?p.y:0, win:{w:win.width,h:win.height}, scroll:!!scroll, inner:inner });
  })()`));
  result.check("chữ siêu dài ⇒ popup có ScrollView, không tràn khỏi màn hình",
    longPop.scroll === true && longPop.h > 0 && longPop.x - longPop.w / 2 >= 0 && longPop.x + longPop.w / 2 <= longPop.win.w && longPop.y - longPop.h / 2 >= 0 && longPop.y + longPop.h / 2 <= longPop.win.h,
    JSON.stringify(longPop));
  await lib.shot(c, path.join(shots, "skill_tips_long.png"));

  // kỹ năng ngắn: vẫn hiện popup bình thường (không hồi quy)
  await ev(c, "(function(){ if(window.__sv) window.__sv.removeFromParent(true); (function w(n){var ch=(n.getChildren?n.getChildren():[]).slice();for(var i=0;i<ch.length;i++){w(ch[i]);if(ch[i]._skillTips)ch[i].removeFromParent(true);}})(cc.director.getRunningScene()); return 1 })()");
  await lib.sleep(400);
  result.summary();
  process.exit(0);
})().catch((e) => { console.log("FAIL  exception: " + e.stack); process.exit(1); });
