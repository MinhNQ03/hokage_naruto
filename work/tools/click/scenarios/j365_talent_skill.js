// J365 check 4: kỹ năng thiên phú (SkillItemTF) — bấm (+) ⇒ ConfirmNew có "Hiện tại Lv.X:" + "Lên Lv.X+1:" số thật, chữ nằm trong khung; popup nhấn giữ có "Cấp sau".
const path = require("path");
const lib = require("../lib");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;

const OPEN = (hid) => `(function(){ try { var hs = gamePlayer.getHeros || [], h = null; for (var i=0;i<hs.length;i++){ var u = hs[i].getUnzipObj ? hs[i].getUnzipObj() : hs[i]; if ((u.config||{}).id == ${hid} || hs[i].id == ${hid}) { h = hs[i]; break; } }
  if (!h) return 'nohero ' + hs.length; (function w(n){ var ch=(n.getChildren?n.getChildren():[]).slice(); for (var i=0;i<ch.length;i++){ if (ch[i] instanceof SkillView || ch[i] instanceof ConfirmNew) ch[i].removeFromParent(); else w(ch[i]); } })(cc.director.getRunningScene());
  var v = new SkillView(h); cc.director.getRunningScene().addChild(v, 20000); window.__sv = v; return 'ok'; } catch (e) { return 'ERR ' + (e && e.stack || e); } })()`;
const PRESS = (idx) => `(function(){ var items = []; (function w(n){ if (n instanceof SkillItemTF) items.push(n); (n.getChildren?n.getChildren():[]).forEach(w); })(cc.director.getRunningScene());
  if (!items[${idx}]) return JSON.stringify({err:'no item ${idx}', n: items.length}); var it = items[${idx}];
  var m = null; it.getChildren().forEach(function(k){ if (k instanceof cc.Menu) m = k; }); var b = m.getChildren()[0]; b.activate();
  return JSON.stringify({ n: items.length, skill: it._skill.config.id, name: it._skill.config.name, lv: it._skill.getLevel() }); })()`;
const MEASURE = `(function(){ var cf = null; (function w(n){ if (n instanceof ConfirmNew) cf = n; (n.getChildren?n.getChildren():[]).forEach(w); })(cc.director.getRunningScene());
  if (!cf) return JSON.stringify({err:'no ConfirmNew'}); var bb = function(n){ return n.getBoundingBoxToWorld ? n.getBoundingBoxToWorld() : n.getBoundingBox(); };
  var labels = [], bg = null; (function w(n){ if (n !== cf) { if (n instanceof cc.LabelTTF || (cc.Label && n instanceof cc.Label)) labels.push({ s: String(n.getString()), b: bb(n), v: n.visible }); else if (n.width > 300 && n.height > 200 && (!bg || n.width*n.height > bg.width*bg.height) && !(n instanceof cc.LayerColor && n.width > 900)) bg = n; } (n.getChildren?n.getChildren():[]).forEach(w); })(cf);
  var B = bg ? bb(bg) : null, out = { bg: B && { x: Math.round(B.x), y: Math.round(B.y), w: Math.round(B.width), h: Math.round(B.height), cls: bg.constructor && bg.constructor.name }, lines: [] , outside: 0 };
  labels.forEach(function(l){ var o = l.b.x < B.x || l.b.y < B.y || l.b.x + l.b.width > B.x + B.width || l.b.y + l.b.height > B.y + B.height; if (o) out.outside++; out.lines.push({ s: l.s, x: Math.round(l.b.x), y: Math.round(l.b.y), w: Math.round(l.b.width), h: Math.round(l.b.height), out: o }); });
  return JSON.stringify(out); })()`;
const CLOSE = `(function(){ (function w(n){ var ch=(n.getChildren?n.getChildren():[]).slice(); for (var i=0;i<ch.length;i++){ if (ch[i] instanceof ConfirmNew) ch[i].removeFromParent(); else w(ch[i]); } })(cc.director.getRunningScene()); return 1; })()`;

(async () => {
  const { c, shots, result } = await common.prepare({ name: "j365_talent_skill", fixture: { lv: 70, gold: 1e7, stone: 10000, vip: 8, heroes: "10780,10030,10010,10650", heroLv: 70 } });
  for (const hid of [10780, 10030, 10650]) {
    const o = await ev(c, OPEN(hid));
    result.check("mở Kỹ năng hero " + hid, o === "ok", String(o).slice(0, 200));
    await lib.sleep(1200);
    for (let idx = 0; idx < 2; idx++) {
      const p = JSON.parse(await ev(c, PRESS(idx)));
      if (p.err) { result.check("bấm + item " + idx, false, JSON.stringify(p)); continue; }
      await lib.sleep(500);
      const m = JSON.parse(await ev(c, MEASURE));
      const txt = (m.lines || []).map((l) => l.s).join(" ¦ ");
      console.log("HERO " + hid + " item " + idx + " skill " + p.skill + " '" + p.name + "' lv " + p.lv + " bg " + JSON.stringify(m.bg) + "\n  TEXT: " + txt.replace(/\n/g, " / ").slice(0, 600) + "\n  boxes: " + JSON.stringify((m.lines || []).filter((l) => l.w > 60).map((l) => [l.x, l.y, l.w, l.h])));
      const L = p.lv, hasCur = new RegExp("Hiện tại Lv\\." + L + ":").test(txt), hasNext = new RegExp("Lên Lv\\." + (L + 1) + ":").test(txt);
      result.check("hero " + hid + "/" + p.skill + ": có 'Hiện tại Lv." + L + ":' & 'Lên Lv." + (L + 1) + ":'", hasCur && hasNext, txt.slice(0, 120));
      result.check("hero " + hid + "/" + p.skill + ": không ${ / undefined / NaN", !/\$\{|undefined|NaN/.test(txt), "");
      result.check("hero " + hid + "/" + p.skill + ": mọi dòng nằm trong khung " + (m.bg && (m.bg.w + "x" + m.bg.h)), m.bg && m.outside === 0, "outside=" + m.outside);
      await lib.shot(c, path.join(shots, "j365_talent_" + hid + "_" + idx + ".jpg"));
      await ev(c, CLOSE);
    }
  }
  const bad = await common.problems(c);
  result.check("không lỗi JS", bad.length === 0, bad.slice(0, 3).join(" | "));
  const s = result.summary(); process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
