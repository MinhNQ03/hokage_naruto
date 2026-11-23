// J391 — phát lại BIÊN BẢN THẬT (prod, chỉ đọc) qua đúng màn lịch sử của client, đếm lỗi JS + mô hình skin + tuyết.
//   node work/tools/click/scenarios/t391_replay_real.js --slot 41 --rep <biên bản đã giải nén {fight_data[, row]}> --view cross7v7
// Biên bản thật lấy từ prod (server_state arenaReplay:<id>, bỏ tiền tố Z1: bằng zlib) — KHÔNG commit (dữ liệu người chơi).
// view: cross7v7 (CrossNotesViewItemRender) | shadow (NotesViewItemRender) | limited (để mở rộng)
const fs = require("fs");
const path = require("path");
const lib = require("../lib");
const openMod = require("../open");
const common = require("./common");
const fixture = require("../fixture");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 41));
  const rep = path.resolve(opt("rep"));
  const view = opt("view", "cross7v7");
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  fs.mkdirSync(shots, { recursive: true });
  const result = new lib.Result("t391_replay_real " + view);
  // biên bản đặt dưới gốc client tĩnh (đọc bằng XHR) — không nhét 18 KB vào URL /eval
  const pub = path.join(lib.ROOT || path.join(__dirname, "../../.."), "client", "__t391_rep.json");
  fs.copyFileSync(rep, pub);
  try {
    const acc = await fixture.build(Object.assign({ slot: c.slot, out: path.join(shots, "acc_rep.json") }, common.BASE_FIXTURE, { lv: 30, heroes: "10010,10020" }));
    const home = await openMod.ensureHome(c, acc, {});
    result.check("đăng nhập", home.ok, home.why || "");
    const go = await ev(c, `(function(){ try{
      var x=new XMLHttpRequest(); x.open('GET','/__t391_rep.json',false); x.send(); var J=JSON.parse(x.responseText), fd=J.fight_data;
      window.__sn={calls:0,ok:0}; if(!SkinHitSnow.__h){ var o=SkinHitSnow.burst; SkinHitSnow.burst=function(){ window.__sn.calls++; var a=SkinHitSnow.aliveCount(); var r=o.apply(this,arguments); if(SkinHitSnow.aliveCount()>a) window.__sn.ok++; return r; }; SkinHitSnow.__h=1; }
      var CMD = ${JSON.stringify(view)}=='shadow' ? SVRCMD.DarkArenaFightHistoryInfo : SVRCMD.CrossDarkArenaFightHistoryInfo;
      var n=Netty.shared(), o2=n.sendPackage; n.sendPackage=function(cmd,p){ if(cmd===CMD){ setTimeout(function(){ EventDispatcher.shared().dispatchEvent(CMD, {data:{history:{fight_data:fd}}}); },50); return; } return o2.apply(this,arguments); };
      var row={id:1, atk_name:'A', def_name:'B', atk_lv:1, def_lv:1, atk_id:gamePlayer.player_id||1, viewer_is_attacker:1};
      if (${JSON.stringify(view)}=='row') { var v=new CrossNotesView(J.row); cc.director.getRunningScene().addChild(v, 999); var items=[];
        (function w(n,dp){ if(!n||dp>10) return; if(n instanceof CrossNotesViewItemRender) items.push(n); var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],dp+1); })(v,0);
        if(!items.length) return 'ERR không có ván nào trong màn lịch sử'; items[0].onVideo(); return 'ok items='+items.length; }
      if (${JSON.stringify(view)}=='limitedlive') { var rp2=JSON.parse(fd); var bm=BattleModle.getModleFromString(rp2.bm.split(",")); bm.replaydata=new ReplayData(bm); bm.replaydata.data=rp2; bm.result=rp2.result;
        bm.atk_name='A'; bm.atk_lv=1; bm.def_name='B'; bm.def_lv=1; bm.isAttackAvatar=true; bm.arenaFoeId=1; bm.arenaSeed=rp2.seed; bm.arenaSettled=true; bm.arenaReward={}; bm.resetForReplay();
        var bg='res/background/bg_1001.jpg'; Loading.loadRes(NumUnit.prepareLoadingRes([bm]).concat(res_fight).concat([bg]), function(){ var scn=new ReplayScene(); scn.setReplayData(bg,bm,true,[]); cc.director.runScene(scn); }); return 'ok '+fd.length; }
      if (${JSON.stringify(view)}=='limited') { var rp=JSON.parse(fd); ArenaLimitedView.prototype.replay.call({}, {fight_data:fd, seed:rp.seed}, {player_name:'B'}); return 'ok '+fd.length; }
      var it = ${JSON.stringify(view)}=='shadow' ? new NotesViewItemRender(0,row,[],[],1) : new CrossNotesViewItemRender(0,row,[],[],1);
      cc.director.getRunningScene().addChild(it); it.onVideo(); return 'ok '+fd.length; }catch(e){ return 'ERR '+e+' '+(e.stack||'').slice(0,300); } })()`);
    result.check("gọi onVideo với biên bản thật", /^ok/.test(String(go)), String(go));
    const inR = await lib.waitFor(async () => (/ReplayScene/.test(String(await ev(c, "(function(){var s=cc.director.getRunningScene();return (typeof ReplayScene!='undefined'&&s instanceof ReplayScene)?'ReplayScene':String(s&&s.constructor&&s.constructor.name)})()"))) ? 1 : null), "ReplayScene", 30000, 500);
    result.check("vào cảnh phát lại", !!inR);
    await sleep(3000);
    const st = await ev(c, `(function(){ try{ var arr=cc.director.getRunningScene().layer._characterLayer.getAllCharacters()||[];
      return {n:arr.length, units:arr.map(function(ch){var h=ch.data&&ch.data.hero;return h?(h.config.id+':'+(h.skinWear|0)+':'+Hero.getModelId(h)):'?'}).join(' ')}; }catch(e){return {err:String(e)}} })()`);
    console.log("nhân vật trên màn: " + JSON.stringify(st));
    result.check("có nhân vật trên màn (không đen)", st && st.n > 0, JSON.stringify(st).slice(0, 300));
    await lib.shot(c, path.join(shots, "replay_" + view + "_1.png"));
    await ev(c, "(function(){try{cc.director.getScheduler().setTimeScale(4)}catch(e){};return 1})()");
    for (let i = 0; i < 20; i++) { await sleep(1500); const s = await ev(c, "window.__sn"); if (s && s.ok > 0) break; }
    await lib.shot(c, path.join(shots, "replay_" + view + "_2.png"));
    const sn = await ev(c, "window.__sn");
    const hasSkin = /:1:\d+s1/.test(String(st && st.units));
    if (hasSkin) result.check("phát lại: tuyết tự nổ (đơn vị mặc skin)", sn && sn.ok > 0, JSON.stringify(sn));
    else console.log("không đơn vị nào mặc skin trong biên bản ⇒ bỏ kiểm tuyết; " + JSON.stringify(sn));
    const bad = (await common.problems(c)).filter((x) => !/404 .*\.mp3$/.test(x));
    result.check("không lỗi JS", bad.length === 0, bad.slice(0, 4).join(" | "));
  } finally { try { fs.unlinkSync(pub); } catch (e) {} }
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI: " + (e && e.stack || e)); process.exit(1); });
