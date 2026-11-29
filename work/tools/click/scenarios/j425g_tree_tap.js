// J425g — "bấm chỗ này dính chỗ kia" trên WEB: chạm THẬT (CDP) vào tâm + 4 góc trong (25%) của MỌI vùng chạm của màn
// Cây Thông (nội dung + từng popup) ⇒ đúng vùng đó nổ, đúng 1 lần, không vùng nào khác. Chạy 3 màn hình:
//   desk (1280×720 chuột) · iphone (844×390 dpr3, UA mobile, chạm) · ipad (1180×820, UA máy tính, chạm + chuột giả 300 ms sau).
// Chế độ KHÔ: hitArea bị bọc để chỉ GHI LẠI vùng nổ, không chạy hành động (không tốn KC, không đổi màn).
//   node work/tools/click/scenarios/j425g_tree_tap.js --slot 41 --shots work/tools/reports/J425g/shots [--only iphone]
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const cdp = (c, method, params) => lib.getJson("http://127.0.0.1:" + c.player + "/cdp?method=" + method + "&params=" + encodeURIComponent(JSON.stringify(params || {})), 60000);
const ymd = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
const TREE = "(function(){var s=cc.director.getRunningScene().getChildren();for(var i=0;i<s.length;i++)if(s[i] instanceof XmasTree)return s[i];return null})()";
const UA_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const UA_IPAD_DESK = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15";
const PROFILES = {
  desk: { w: 1280, h: 720, dpr: 1, mobile: false, touch: false },
  iphone: { w: 844, h: 390, dpr: 3, mobile: true, touch: true, ua: UA_IPHONE },
  ipad: { w: 1180, h: 820, dpr: 2, mobile: false, touch: true, ua: UA_IPAD_DESK, ghost: true },
};
// Bọc hitArea (KHÔ) + hàm đổi toạ độ thế giới → client (ngược convertToLocationInView + J397 _k).
const PATCH = `(function(){if(window.__j425g)return 1;window.__j425g=1;window.__hits=[];window.__orn=[];var P=XmasTree.prototype,o=P.hitArea;
P.hitArea=function(x,y,w,h,cb,parent,z,press){var key=String(cb).replace(/\\s+/g,' ').slice(0,70)+'@'+Math.round(x)+','+Math.round(y);
 var n=o.call(this,x,y,w,h,function(touch){window.__hits.push(key);if(cb&&cb.name==='pickOrn')window.__orn.push(this.nearOrn(touch))},parent,z,press);n.__key=key;return n};
window.__w2c=function(wx,wy){var v=cc.view,vp=v._viewPortRect,dpr=v._devicePixelRatio||1,cv=cc._canvas,r=cv.getBoundingClientRect();
 var k=cv.width/(r.width*dpr);if(!(k>0.25&&k<4))k=1;var X=r.left+(wx*v._scaleX+vp.x)/dpr,Y=r.top+r.height-(wy*v._scaleY+vp.y)/dpr;
 return [r.left+(X-r.left)/k, r.top+r.height-(r.top+r.height-Y)/k]};
window.__hitList=function(root){var out=[];(function w(n){var c=n.getChildren();for(var i=0;i<c.length;i++){var q=c[i];if(q.__key){var vis=true;for(var p=q;p;p=p.getParent())if(!p.isVisible()){vis=false;break}
  var s=q.getContentSize();if(vis&&s.width>4&&s.height>4){var pts=[];[[.5,.5],[.2,.25],[.8,.75]].forEach(function(f){var wp=q.convertToWorldSpace(cc.p(s.width*f[0],s.height*f[1]));pts.push(window.__w2c(wp.x,wp.y))});out.push({key:q.__key,pts:pts})}}w(q)}})(root);return out};
return 1})()`;

async function tune(c, pairs) {
  const base = "http://127.0.0.1:" + c.admin;
  const lg = await fetch(base + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "click_owner", password: "click-owner-pass" }) });
  const ck = (lg.headers.getSetCookie ? lg.headers.getSetCookie() : []).map((x) => x.split(";")[0]).join("; ");
  for (const [key, value] of pairs) {
    const r = await fetch(base + "/api/tunables", { method: "POST", headers: { "content-type": "application/json", cookie: ck }, body: JSON.stringify({ key, value, reason: "J425g click" }) });
    if (r.status !== 200) throw new Error("tunable " + key + " → " + r.status);
  }
  await sleep(1500);
}
async function tap(c, pf, x, y) {
  if (pf.touch) {
    await cdp(c, "Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
    await sleep(60);
    await cdp(c, "Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    if (pf.ghost) {   // iPad Safari: chuột "giả" ~300 ms sau cùng chỗ
      await sleep(300);
      await cdp(c, "Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
      await cdp(c, "Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
    }
  } else {
    await cdp(c, "Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await cdp(c, "Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await sleep(40);
    await cdp(c, "Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  }
  await sleep(pf.ghost ? 120 : 80);
}
// Quét một gốc (nội dung hoặc popup): mỗi vùng × 5 điểm
async function sweep(c, pf, rootExpr, where, result, W, H) {
  const list = await ev(c, "(function(){var t=" + TREE + ";var R=" + rootExpr + ";return R?window.__hitList(R):null})()");
  if (!list) { result.check(where + ": có vùng chạm", false, "không có gốc"); return; }
  const bad = [], offscreen = [];
  let n = 0;
  for (const h of list) {
    for (let i = 0; i < h.pts.length; i++) {
      const [x, y] = h.pts[i];
      if (x < 1 || y < 1 || x > W - 1 || y > H - 1) { if (i === 0) offscreen.push(h.key); continue; }
      await ev(c, "(window.__hits.length=0,1)");
      await tap(c, pf, Math.round(x * 10) / 10, Math.round(y * 10) / 10);
      const got = await ev(c, "window.__hits.slice()");
      n++;
      if (!(got.length === 1 && got[0] === h.key)) bad.push({ want: h.key.slice(-60), pt: i, got: got.map((g) => g.slice(-60)) });
    }
  }
  console.log("[sweep] " + where + " vùng=" + list.length + " chạm=" + n + " sai=" + bad.length + " " + JSON.stringify(bad.slice(0, 4)));
  result.check(where + ": " + list.length + " vùng × 3 điểm (" + n + " chạm) — đúng vùng, đúng 1 lần", bad.length === 0, JSON.stringify(bad.slice(0, 6)));
  result.check(where + ": không vùng nào nằm ngoài màn hình", offscreen.length === 0, JSON.stringify(offscreen.slice(0, 4)));
}

// Châu: chạm tâm + 4 hướng (0.6 bán kính) của TỪNG châu ⇒ đúng mốc của châu đó
async function sweepOrn(c, pf, where, result) {
  const pts = await ev(c, "(function(){var t=" + TREE + ";var O=t&&t._orn;if(!O)return null;var out=[];O.pts.forEach(function(q){var nn=1e9;O.pts.forEach(function(z){if(z!==q)nn=Math.min(nn,Math.hypot(z[0]-q[0],z[1]-q[1]))});var r=Math.min(O.rad*0.6,nn*0.45),ps=[[0,0],[r,0],[-r,0],[0,r],[0,-r]].map(function(d){var w=t._content.convertToWorldSpace(cc.p(q[0]+d[0],q[1]+d[1]));return window.__w2c(w.x,w.y)});out.push({k:q[2],ps:ps})});return out})()");
  if (!pts) { result.check(where + ": có châu", false); return; }
  const bad = []; let n = 0;
  for (const o of pts) for (const [x, y] of o.ps) {
    await ev(c, "(window.__orn.length=0,window.__hits.length=0,1)");
    await tap(c, pf, x, y); n++;
    const got = await ev(c, "window.__orn.slice()");
    if (!(got.length === 1 && got[0] === o.k)) bad.push({ k: o.k, got });
  }
  console.log("[sweep] " + where + " châu=" + pts.length + " chạm=" + n + " sai=" + bad.length + " " + JSON.stringify(bad.slice(0, 4)));
  result.check(where + ": " + pts.length + " châu × 5 điểm (lệch ≤45% tới châu kề) — mở ĐÚNG mốc châu được chạm", bad.length === 0 && pts.length === 12, JSON.stringify(bad.slice(0, 6)));
}

(async () => {
  const now = new Date(Date.now() - 5 * 3600e3), end = new Date(now.getTime() + 30 * 86400e3);
  const { c, acc, shots, result } = await common.prepare({ name: "j425g_tree_tap", fixture: { stone: 30000, lv: 40 } });
  const only = (process.argv.indexOf("--only") > 0) ? process.argv[process.argv.indexOf("--only") + 1] : null;
  await tune(c, [["xmas.enabled", 1], ["xmas.from", ymd(now)], ["xmas.to", ymd(end)], ["xmas.shop_end", ymd(new Date(end.getTime() + 2 * 86400e3))],
    ["xmas_tree.enabled", 1], ["xmas_tree.from", ymd(now)], ["xmas_tree.to", ymd(end)]]);
  for (const name of Object.keys(PROFILES)) {
    if (only && only !== name) continue;
    const pf = PROFILES[name];
    await cdp(c, "Emulation.setDeviceMetricsOverride", { width: pf.w, height: pf.h, deviceScaleFactor: pf.dpr, mobile: pf.mobile });
    await cdp(c, "Emulation.setTouchEmulationEnabled", { enabled: pf.touch, maxTouchPoints: pf.touch ? 5 : 0 });
    if (pf.ua) await cdp(c, "Emulation.setUserAgentOverride", { userAgent: pf.ua, platform: pf.mobile ? "iPhone" : "MacIntel" });
    else await cdp(c, "Emulation.setUserAgentOverride", { userAgent: "" });
    await lib.getJson("http://127.0.0.1:" + c.player + "/touchmode?on=" + (pf.touch ? 1 : 0));
    await lib.nav(c).get("/reload"); await sleep(3500);
    const lr = await lib.loginBrowser(c, acc, { server: acc.server || 1, reload: false });
    if (!lr.ok) { result.check(name + ": đăng nhập", false, lr.why); continue; }
    await sleep(4500);
    const env = await ev(c, "[cc.sys.isMobile,!!cc.sys.capabilities.touches,cc.winSize.width,cc.winSize.height,innerWidth,innerHeight]");
    result.check(name + ": môi trường đúng (isMobile, touch, khung)", env && env[0] === pf.mobile && env[1] === pf.touch, JSON.stringify(env));
    await ev(c, PATCH);
    await act.click(c, "LỄ HỘI TUYẾT", { byLabel: true, wait: 2500 });
    await ev(c, "(XmasTree.open(Xmas.view),1)");
    await sleep(4000);
    await lib.shot(c, path.join(shots, name + "_tree.png"));
    await sweep(c, pf, "t&&t._content", name + " màn cây", result, pf.w, pf.h);
    await sweepOrn(c, pf, name + " quả châu", result);
    for (const [fn, label] of [["openBuy()", "Mua Nước"], ["openHelp()", "Tưới giúp"], ["openPass()", "Vé Cây"], ["openStar()", "Hái Sao"],
      ["openRank()", "BXH"], ["openRule()", "Luật"], ["openVillage()", "Cây Làng"], ["openMilestone(0)", "Mốc 1"]]) {
      await ev(c, "(function(){var t=" + TREE + ";t." + fn + ";return 1})()");
      await sleep(2200);
      await lib.shot(c, path.join(shots, name + "_" + fn.replace(/\W/g, "") + ".png"));
      await sweep(c, pf, "t&&t._pop&&t._pop.node", name + " popup " + label, result, pf.w, pf.h);
      await ev(c, "(function(){var t=" + TREE + ";t.closePop();return 1})()");
    }
    await ev(c, "(function(){var t=" + TREE + ";if(t)t.close();if(Xmas.view)Xmas.view.close();return 1})()");
    await ev(c, "(function(){var P=XmasTree.prototype;return 1})()");
  }
  await lib.getJson("http://127.0.0.1:" + c.player + "/touchmode?on=0");
  await cdp(c, "Emulation.clearDeviceMetricsOverride", {});
  await cdp(c, "Emulation.setTouchEmulationEnabled", { enabled: false });
  await cdp(c, "Emulation.setUserAgentOverride", { userAgent: "" });
  result.check("không lỗi JS/listener", (await common.problems(c)).length === 0, (await common.problems(c)).join(" | "));
  await tune(c, [["xmas.enabled", 0], ["xmas_tree.enabled", 0]]);
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
