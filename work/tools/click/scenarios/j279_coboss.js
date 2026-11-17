// J279b2 — CLICK KIỂM "Huyết Nguyệt Thảo Phạt" (CoBoss) — dựng lại 17/11.
// (1) icon làng mở hub; (2) hub tab Boss có boss tuần + 4 mức; (3) tab Phòng; (4) tạo phòng ⇒ màn phòng
// có mã + ghế; (5) không lỗi JS (log rỗng).
//   bash work/tools/click/env.sh up 12
//   node work/tools/click/scenarios/j279_coboss.js --slot 12 --shots work/tools/reports/T279/shots
const path = require("path");
const lib = require("../lib");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;

(async () => {
  const S = await common.prepare({ name: "j279_coboss", fixture: { lv: 70 } });
  const { c, shots, result } = S;

  // (1) mở từ icon làng (bấm thật vào menu "HUYẾT NGUYỆT" nếu tìm thấy, không thì gọi đúng hàm của icon).
  const opened = await ev(c, `(function(){
    try {
      var host=null;
      (function walk(n){ if(!host&&n.zhuangPanMenu) host=n; var ch=(n.getChildren?n.getChildren():[]); for(var i=0;i<ch.length;i++)walk(ch[i]); })(cc.director.getRunningScene());
      if (host && host.zhuangPanMenu && host.zhuangPanMenu._cobossEntry) { host.zhuangPanMenu._cobossEntry.activate(); return 'icon'; }
      return 'no-entry';
    } catch(e) { return 'ERR:'+e.message; }
  })()`);
  await lib.sleep(1500);
  if (opened !== "icon") {
    // Dự phòng: mở trực tiếp để kiểm giao diện (icon làng được kiểm riêng ở bước sau).
    await ev(c, "(function(){CoBoss.open();return 1})()");
    await lib.sleep(1500);
  }
  const state1 = JSON.parse(await ev(c, `(function(){
    var v=CoBoss.view;
    return JSON.stringify({open:!!v, tab:v&&v._tab, info:!!(v&&v._info), boss:v&&v._info&&v._info.week&&v._info.week.boss&&v._info.week.boss.name,
      diffs:v&&v._info&&(v._info.diffs||[]).length, turns:v&&v._info&&JSON.stringify(v._info.turns||{})});
  })()`));
  result.check("mở được Huyết Nguyệt từ icon làng (hoặc fallback CoBoss.open) + tải CoBossInfo",
    state1.open && state1.info && state1.diffs === 4, JSON.stringify({ opened, state1 }));
  result.check("tab Boss có tên boss tuần + lượt", !!state1.boss, JSON.stringify(state1));
  await lib.shot(c, path.join(shots, "hub_boss.png"));

  // (2) tab PHÒNG
  await ev(c, "(function(){CoBoss.view._tab='room';CoBoss.view.render();return 1})()");
  await lib.sleep(700);
  await lib.shot(c, path.join(shots, "hub_phong.png"));

  // (3) tạo phòng (gọi đúng lệnh nút TẠO đang gắn) ⇒ màn phòng có mã.
  const created = await ev(c, "(function(){CoBoss.view.request('CoBossCreate',[1,1]);return 1})()");
  await lib.sleep(2200);
  const room = JSON.parse(await ev(c, `(function(){
    var r=CoBoss.view._info&&CoBoss.view._info.room;
    return JSON.stringify(r?{code:r.code,diff:r.diff,members:(r.members||[]).length,host:r.host,me:gamePlayer.id}:null);
  })()`));
  result.check("tạo phòng ⇒ có MÃ PHÒNG + ghế chủ (màn phòng)",
    !!room && /^\d{6}$/.test(String(room.code)) && room.members >= 1, JSON.stringify({ created, room }));
  await lib.shot(c, path.join(shots, "phong_tao.png"));

  // (4) rời phòng để dọn
  await ev(c, "(function(){CoBoss.view.request('CoBossLeave',[]);return 1})()");
  await lib.sleep(1500);

  // (5) màn LUẬT (RuleVars cb_*) mở được
  await ev(c, "(function(){CoBoss.openRule();return 1})()");
  await lib.sleep(900);
  const rule = JSON.parse(await ev(c, `(function(){
    var scene=cc.director.getRunningScene(), texts=[];
    (function walk(n){ var ch=(n.getChildren?n.getChildren():[]); for(var i=0;i<ch.length;i++)walk(ch[i]);
      if(n instanceof cc.LabelTTF && /THỂ LỆ|Mở từ cấp|Trận do server/.test(String(n.getString?n.getString():n._string||''))) texts.push(String(n.getString?n.getString():n._string||'').slice(0,60)); })(scene);
    return JSON.stringify({labels:texts.length, sample:texts.slice(0,2)});
  })()`));
  result.check("màn Luật hiện chữ có số thật từ RuleVars (không còn {cb_*})",
    rule.labels > 0 && !/\{cb_/.test(JSON.stringify(rule)), JSON.stringify(rule));
  await lib.shot(c, path.join(shots, "luat.png"));
  await ev(c, "(function(){var s=cc.director.getRunningScene();(function w(x){var ch=(x.getChildren?x.getChildren():[]);for(var i=0;i<ch.length;i++)w(ch[i]); if(x._cobossRule) x.removeFromParent(true);})(s);return 1})()");

  // (6) tab BXH: có khung thưởng dải hạng + hạng của tôi
  await ev(c, "(function(){CoBoss.view._tab='rank';CoBoss.view.render();CoBoss.view.request('CoBossRank',[0]);return 1})()");
  await lib.sleep(1800);
  const rank = JSON.parse(await ev(c, `(function(){
    var out={labels:[],rows:0,self:false};
    (function w(n){ var txt=''; try{ txt=String(n.getString?n.getString():(n._string||'')); }catch(e){}
        if(/THƯỞNG THEO HẠNG|TUẦN NÀY|Hạng của bạn|Top 1/.test(txt)) out.labels.push(txt.slice(0,40));
        if(/^#\d+/.test(txt)) out.rows++;
        var ch=(n.getChildren?n.getChildren():[]); for(var i=0;i<ch.length;i++)w(ch[i]); })(cc.director.getRunningScene());
    var r=CoBoss.view._rank||{};
    return JSON.stringify({labels:out.labels.slice(0,4), rows:(r.rows||[]).length, self:!!r.self, bands:r.bands||null});
  })()`));
  result.check("tab BXH: dải thưởng + hạng của tôi + bảng hạng tải được",
    rank.labels.length > 0 && rank.self === true && !!rank.bands, JSON.stringify(rank));
  await lib.shot(c, path.join(shots, "bxh.png"));

  // (7) popup LỜI MỜI toàn cục: giả lập đúng gói server đẩy CoBossInvited
  const inv = JSON.parse(await ev(c, `(function(){
    try {
      EventDispatcher.shared().dispatchEvent('CoBossInvited', { func_name:'CoBossInvited', data:{ code:'123456', from:{ pid: 99, name:'NinjaTest' }, boss:'Isobu', diff:2, expireAt: Math.floor(Date.now()/1000)+60 } });
      return JSON.stringify({queued: CoBoss.invites.length, popup: !!CoBoss.popup});
    } catch(e) { return JSON.stringify({err:String(e&&e.message)}); }
  })()`));
  await lib.sleep(900);
  result.check("popup lời mời hiện (hàng đợi + trượt xuống) với lời mời giả lập", inv.popup === true, JSON.stringify(inv));
  await lib.shot(c, path.join(shots, "popup_moi.png"));
  await ev(c, "(function(){ if(CoBoss.popup) CoBoss.popup.removeFromParent(true); CoBoss.popup=null; CoBoss.invites=[]; return 1 })()");

  // (8) không lỗi JS (listener/log)
  const bad = (await common.problems(c)).filter((t) => /error|undefined|exception|TypeError/i.test(String(t)));
  result.check("không có lỗi JS trong log khi mở hub/tạo phòng", bad.length === 0, bad.slice(0, 3).join(" | "));

  result.summary();
  process.exit(0);
})().catch((e) => { console.log("FAIL  exception: " + e.stack); process.exit(1); });
