// J365 check 5b: sau trận 7v7 (j365_cross7v7.js) mở Lịch sử → xem lại ván 1 (A đội 1 có Hokage Naruto 10960 phẩm 13 triệu hồi 17060/icon 10961) ⇒ ReplayScene dựng quân, không TypeError setPosition.
const path = require("path"), fs = require("fs");
const lib = require("../lib"), act = require("../act"), openMod = require("../open"), common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const walkFind = (cls) => `(function(){ var r=[]; (function w(n){ if (n instanceof ${cls}) r.push(n); (n.getChildren?n.getChildren():[]).forEach(w); })(cc.director.getRunningScene()); return r; })()`;
(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "logs", String(c.slot))));
  const acc = JSON.parse(fs.readFileSync(path.join(shots, "acc.json"), "utf8"));
  const result = new lib.Result("j365_cross7v7_replay");
  const home = await openMod.ensureHome(c, acc, {}); result.check("vào làng", home.ok, home.why);
  await openMod.closeAll(c, { max: 12 });
  await lib.log(c); // xả log cũ (đọc = lấy mốc)
  const o = await openMod.open(c, "crossShadow", {}); result.check("mở 7v7", o.ok, o.how);
  await lib.sleep(1500);
  const h = await act.click(c, "Lịch sử", { wait: 2500 }); result.check("bấm Lịch sử", h.ok, h.reaction);
  const n1 = await ev(c, `(function(){ var items=[]; (function w(n){ if (n instanceof CrossShadowNotesItemRender) items.push(n); (n.getChildren?n.getChildren():[]).forEach(w); })(cc.director.getRunningScene()); window.__hist = items; return items.length; })()`);
  result.check("Lịch sử có dòng", n1 > 0, "dòng=" + n1);
  await lib.nav(c).press({ x: 953, y: 171 }, { wait: 3500 });
  // Dòng Lịch sử 7v7 của server chỉ có is_atk_win_1..3 + atk_heros_* rỗng ⇒ CrossNotesView (lọc theo is_atk_win_N) không có dòng ván nào;
  // nên dựng THẲNG CrossNotesViewItemRender của ván 1 từ chính dòng lịch sử rồi gọi onVideo() — đúng đường gửi CrossDarkArenaFightHistoryInfo → ReplayScene.
  const idx = Number(opt("round", 0));
  const ok = await ev(c, `(function(){ try { var row = window.__hist[0]._data; var it = new CrossNotesViewItemRender(${idx}, row, [], [], 1); window.__it = it; it.onVideo(); return 'ok'; } catch (e) { return 'ERR ' + (e && e.stack || e); } })()`);
  result.check("gọi onVideo ván " + (idx + 1), ok === "ok", String(ok).slice(0, 300));
  let rs = null;
  for (let i = 0; i < 30 && !rs; i++) { await lib.sleep(1000); const w = String(await lib.nav(c).where()); if (/Replay/i.test(w) || (await ev(c, `cc.director.getRunningScene() instanceof ReplayScene`))) rs = w; }
  result.check("vào ReplayScene", !!rs, String(rs));
  await lib.sleep(6000);
  const info = await ev(c, `(function(){ var s=cc.director.getRunningScene(); var chars=[], bad=0; (function w(n,d){ if (typeof BaseCharacter!=='undefined' && n instanceof BaseCharacter){ chars.push({ icon: n.data && n.data.hero && n.data.hero.config && n.data.hero.config.icon, q: n.data && n.data.hero && n.data.hero.quality && n.data.hero.quality.quality, vis: n.visible, x: Math.round(n.x), y: Math.round(n.y) }); } (n.getChildren?n.getChildren():[]).forEach(function(k){w(k,d+1);}); })(s,0); return JSON.stringify({ scene: s.constructor && s.constructor.name || 'scene', n: chars.length, chars: chars.slice(0,20) }); })()`);
  console.log("REPLAY " + info);
  await lib.shot(c, path.join(shots, "j365_c5_replay1.jpg"));
  const I = JSON.parse(info);
  result.check("ReplayScene dựng quân (BaseCharacter > 0)", I.n > 0, "n=" + I.n);
  await act.setTimeScale(c, 6); let seen = {};
  for (let i = 0; i < 40; i++) { await lib.sleep(1000); const cur = JSON.parse(await ev(c, `(function(){ var r=[]; (function w(n){ if (typeof BaseCharacter!=='undefined' && n instanceof BaseCharacter) r.push(n.data.hero.config.icon+'/q'+(n.data.hero.quality&&n.data.hero.quality.quality)); (n.getChildren?n.getChildren():[]).forEach(w); })(cc.director.getRunningScene()); return JSON.stringify(r); })()`)); cur.forEach((k) => { seen[k] = 1; }); if (seen["10961/q13"] || seen["10961/q12"]) break; }
  console.log("SEEN " + Object.keys(seen).join(","));
  result.check("quân triệu hồi icon 10961 (phẩm thức tỉnh) xuất hiện trong replay", Object.keys(seen).some((k) => /^10961\/q1[2-9]/.test(k)), Object.keys(seen).join(","));
  await act.setTimeScale(c, 1);
  const info2 = JSON.parse(await ev(c, `(function(){ var s=cc.director.getRunningScene(); var icons=[]; (function w(n){ if (typeof BaseCharacter!=='undefined' && n instanceof BaseCharacter) icons.push((n.data.hero.config.icon)+"/q"+(n.data.hero.quality&&n.data.hero.quality.quality)); (n.getChildren?n.getChildren():[]).forEach(w); })(s); return JSON.stringify({n:icons.length, icons:icons}); })()`));
  console.log("REPLAY after 12s@8x " + JSON.stringify(info2));
  await lib.shot(c, path.join(shots, "j365_c5_replay2.jpg"));
  const lg = await lib.log(c);
  console.log("LOG " + JSON.stringify(lg).slice(0, 600));
  const errs = (lg.events || []).concat(lg.listenerErrors || []).filter((e) => !/\.mp3|404/.test(String(e)));
  result.check("không TypeError/setPosition trong /log", !errs.some((e) => /setPosition|TypeError/.test(String(e))), errs.slice(0, 3).join(" | ").slice(0, 300));
  const s = result.summary(); process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
