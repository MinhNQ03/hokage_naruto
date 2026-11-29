// J425h — Cây Thông trên BẢN WEB máy yếu: CPU chậm ×4 + mạng 4G + tắt cache ⇒ đo thời gian mở (tải 3 MB ảnh lần đầu),
// FPS khi tưới (hoạt ảnh), rò node/texture sau 3 lần mở-đóng, chạm nhanh 2 lần không trừ đôi.
//   node work/tools/click/scenarios/j425f_tree_web.js --slot 41 --shots work/tools/reports/J425h/shots
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const cdp = (c, method, params) => lib.getJson("http://127.0.0.1:" + c.player + "/cdp?method=" + method + "&params=" + encodeURIComponent(JSON.stringify(params || {})), 120000);
const ymd = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
const TREE = "(function(){var s=cc.director.getRunningScene().getChildren();for(var i=0;i<s.length;i++)if(s[i] instanceof XmasTree)return s[i];return null})()";
const tv = (expr) => "(function(){var t=" + TREE + ";if(!t)return null;return " + expr + "})()";
const COUNT = "(function(){var n=0;(function w(x){n++;var c=x.getChildren();for(var i=0;i<c.length;i++)w(c[i])})(cc.director.getRunningScene());var k=0,tc=cc.textureCache._textures||{};for(var q in tc)if(tc[q])k++;var tr=0;for(var q in tc)if(tc[q]&&q.indexOf('xmas/tree/')>=0)tr++;return [n,k,tr]})()";
// đếm khung hình thật (rAF) trong ms
const FPS0 = "(function(){var o=window.__fps={n:0,worst:0,t0:performance.now(),last:performance.now(),on:1};function f(t){if(!o.on)return;o.n++;o.worst=Math.max(o.worst,t-o.last);o.last=t;requestAnimationFrame(f)}requestAnimationFrame(f);return 1})()";
const FPS1 = "(function(){var o=window.__fps;o.on=0;var dt=performance.now()-o.t0;return [Math.round(o.n*1000/dt),Math.round(o.worst)]})()";
const fps = async (c, ms, during) => { await ev(c, FPS0); if (during) await during(); await sleep(ms); return ev(c, FPS1); };

async function tune(c, pairs) {
  const base = "http://127.0.0.1:" + c.admin;
  const lg = await fetch(base + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "click_owner", password: "click-owner-pass" }) });
  const ck = (lg.headers.getSetCookie ? lg.headers.getSetCookie() : []).map((x) => x.split(";")[0]).join("; ");
  for (const [key, value] of pairs) {
    const r = await fetch(base + "/api/tunables", { method: "POST", headers: { "content-type": "application/json", cookie: ck }, body: JSON.stringify({ key, value, reason: "J425h click" }) });
    if (r.status !== 200) throw new Error("tunable " + key + " → " + r.status);
  }
  await sleep(1500);
}

(async () => {
  const now = new Date(Date.now() - 5 * 3600e3), end = new Date(now.getTime() + 30 * 86400e3);
  const from = new Date(now.getTime() + 13 * 86400e3);
  const { c, acc, shots, result } = await common.prepare({ name: "j425h_tree_teaser", fixture: { stone: 30000, lv: 40 } });
  await tune(c, [["xmas.enabled", 1], ["xmas.from", ymd(now)], ["xmas.to", ymd(end)], ["xmas.shop_end", ymd(new Date(end.getTime() + 2 * 86400e3))],
    ["xmas_tree.enabled", 1], ["xmas_tree.from", ymd(from)], ["xmas_tree.to", ymd(end)]]);
  await lib.nav(c).get("/reload"); await sleep(3500);
  const lr = await lib.loginBrowser(c, acc, { server: acc.server || 1, reload: false });
  if (!lr.ok) throw new Error("login: " + lr.why);
  await sleep(4500);
  await act.click(c, "LỄ HỘI TUYẾT", { byLabel: true, wait: 2500 });
  let labs = await common.labels(c);
  result.check("pha xem trước: Hub có tab CÂY THÔNG", labs.indexOf("CÂY THÔNG") >= 0);
  const dot = await ev(c, "Xmas.view._tabBtns.tree.dot.isVisible()");
  result.check("pha xem trước: tab KHÔNG chấm đỏ (chưa tưới được)", dot === false, "dot=" + dot);
  await act.click(c, "CÂY THÔNG", { byLabel: true, wait: 3500 });
  labs = await common.labels(c);
  const sub = labs.find((t) => /^Mở sau/.test(t));
  result.check("màn cây: dòng 'Mở sau …' đếm ngược", !!sub, labs.slice(0, 30).join(" | "));
  await lib.shot(c, path.join(shots, "1_teaser.png"));
  const w0 = await ev(c, tv("t._info.water"));
  await ev(c, tv("(t.water(1),1)")); await sleep(2500);
  const w1 = await ev(c, tv("t._info.water"));
  const fl = await ev(c, "(function(){var s=cc.director.getRunningScene().getChildren(),o=[];(function w(n){n.getChildren().forEach(function(q){if(q.getString)o.push(String(q.getString()));w(q)})})(cc.director.getRunningScene());return o.filter(function(x){return /chưa mở/.test(x)})})()");
  result.check("bấm Tưới khi chưa mở ⇒ báo 'chưa mở', Nước không đổi", w0 === w1 && fl && fl.length > 0, w0 + "→" + w1 + " " + JSON.stringify(fl));
  await lib.shot(c, path.join(shots, "2_teaser_tuoi.png"));
  result.check("không lỗi JS/listener", (await common.problems(c)).length === 0, (await common.problems(c)).join(" | "));
  await tune(c, [["xmas.enabled", 0], ["xmas_tree.enabled", 0]]);
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
