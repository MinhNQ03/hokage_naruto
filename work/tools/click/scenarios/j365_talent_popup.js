// J365 check 4b: popup nhấn giữ skill thiên phú — dòng "Cấp sau (Lv.X+1)" nằm TRONG popup. Dùng lại tài khoản của j365_talent_skill (fixture mới nếu thiếu).
const path = require("path");
const lib = require("../lib");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const OPEN = `(function(){ var hs = gamePlayer.getHeros || [], h = null; for (var i=0;i<hs.length;i++){ if (hs[i].id == 10780 || ((hs[i].config||{}).id == 10780)) h = hs[i]; } if(!h) return 'nohero'; var v = new SkillView(h); cc.director.getRunningScene().addChild(v, 20000); return 'ok'; })()`;
const PRESS = (idx) => `(function(){ var items = []; (function w(n){ if (n instanceof SkillItemTF) items.push(n); (n.getChildren?n.getChildren():[]).forEach(w); })(cc.director.getRunningScene());
  var it = items[${idx}]; if (!it) return JSON.stringify({err:'noitem'}); var wp = it.skillImg.convertToWorldSpace(cc.p(it.skillImg.width/2, it.skillImg.height/2));
  var t = new cc.Touch(wp.x, wp.y); t.setTouchInfo(0, wp.x, wp.y); var e = new cc.EventTouch([t]); e._eventCode = cc.EventTouch.EventCode.BEGAN; e.setUserData && 0; cc.eventManager.dispatchEvent(e);
  var p = it.popup; if (!p) return JSON.stringify({err:'no popup', skill: it._skill.config.id});
  var bb = function(n){ return n.getBoundingBoxToWorld(); }, P = bb(p), labels = []; (function w(n){ (n.getChildren?n.getChildren():[]).forEach(function(k){ if (k instanceof cc.LabelTTF || (cc.Label && k instanceof cc.Label)) { var b = bb(k); labels.push({ s: String(k.getString()), x: Math.round(b.x - P.x), y: Math.round(b.y - P.y), w: Math.round(b.width), h: Math.round(b.height), out: b.x < P.x - 1 || b.y < P.y - 1 || b.x + b.width > P.x + P.width + 1 || b.y + b.height > P.y + P.height + 1 }); } w(k); }); })(p);
  var r = { skill: it._skill.config.id, lv: it._skill.getLevel(), W: Math.round(P.width), H: Math.round(P.height), labels: labels };
  var e2 = new cc.EventTouch([t]); e2._eventCode = cc.EventTouch.EventCode.ENDED; window.__noSel = 1; return JSON.stringify(r); })()`;
(async () => {
  const { c, shots, result } = await common.prepare({ name: "j365_talent_popup", fixture: { lv: 70, gold: 1e7, stone: 10000, vip: 8, heroes: "10780,10030", heroLv: 70 } });
  result.check("mở Kỹ năng", (await ev(c, OPEN)) === "ok");
  await lib.sleep(1200);
  for (let i = 0; i < 2; i++) {
    const r = JSON.parse(await ev(c, PRESS(i)));
    console.log("POPUP " + JSON.stringify(r).slice(0, 900));
    if (r.err) { result.check("popup item " + i, false, JSON.stringify(r)); continue; }
    await lib.shot(c, path.join(shots, "j365_popup_" + i + ".jpg"));
    const nx = r.labels.find((l) => /^Cấp sau \(Lv\.\d+\)/.test(l.s));
    result.check("skill " + r.skill + ": có dòng 'Cấp sau (Lv." + (r.lv + 1) + ")' số thật", !!nx && new RegExp("Lv\\." + (r.lv + 1)).test(nx.s) && !/\$\{|undefined|NaN/.test(nx.s), nx && nx.s.slice(0, 80));
    result.check("skill " + r.skill + ": mọi label trong popup " + r.W + "x" + r.H, r.labels.every((l) => !l.out), JSON.stringify(r.labels.filter((l) => l.out)).slice(0, 200));
    await ev(c, `(function(){ var items=[]; (function w(n){ if (n instanceof SkillItemTF) items.push(n); (n.getChildren?n.getChildren():[]).forEach(w); })(cc.director.getRunningScene()); items.forEach(function(it){ if(it.popup){ it.popup.removeFromParent(); it.popup=null; } }); return 1; })()`);
  }
  const bad = await common.problems(c);
  result.check("không lỗi JS", bad.length === 0, bad.slice(0, 3).join(" | "));
  const s = result.summary(); process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
