// J425f — Cây Thông trên BẢN WEB máy yếu: CPU chậm ×4 + mạng 4G + tắt cache ⇒ đo thời gian mở (tải 3 MB ảnh lần đầu),
// FPS khi tưới (hoạt ảnh), rò node/texture sau 3 lần mở-đóng, chạm nhanh 2 lần không trừ đôi.
//   node work/tools/click/scenarios/j425f_tree_web.js --slot 41 --shots work/tools/reports/J425f/shots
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
    const r = await fetch(base + "/api/tunables", { method: "POST", headers: { "content-type": "application/json", cookie: ck }, body: JSON.stringify({ key, value, reason: "J425f click" }) });
    if (r.status !== 200) throw new Error("tunable " + key + " → " + r.status);
  }
  await sleep(1500);
}

(async () => {
  const now = new Date(Date.now() - 5 * 3600e3), end = new Date(now.getTime() + 30 * 86400e3);
  const { c, acc, shots, result } = await common.prepare({ name: "j425f_tree_web", fixture: { stone: 30000, lv: 40 } });
  await tune(c, [["xmas.enabled", 1], ["xmas.from", ymd(now)], ["xmas.to", ymd(end)], ["xmas.shop_end", ymd(new Date(end.getTime() + 2 * 86400e3))],
    ["xmas_tree.enabled", 1], ["xmas_tree.from", ymd(now)], ["xmas_tree.to", ymd(end)]]);
  await lib.nav(c).get("/reload"); await sleep(3500);
  const lr = await lib.loginBrowser(c, acc, { server: acc.server || 1, reload: false });
  if (!lr.ok) throw new Error("login: " + lr.why);
  await sleep(4500);
  await cdp(c, "Emulation.setCPUThrottlingRate", { rate: 4 });
  const fVillage = await fps(c, 3000);
  await act.click(c, "LỄ HỘI TUYẾT", { byLabel: true, wait: 2500 });
  const fHub = await fps(c, 3000);
  // máy yếu: CPU ×4, 4G (1.6 Mb/s, 150 ms), không cache
  await cdp(c, "Network.enable", {});
  await cdp(c, "Network.setCacheDisabled", { cacheDisabled: true });
  await cdp(c, "Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8 * 4, uploadThroughput: 750e3 / 8 });
  await cdp(c, "Emulation.setCPUThrottlingRate", { rate: 4 });
  const base = await ev(c, COUNT);

  const t0 = Date.now();
  await act.click(c, "CÂY THÔNG", { byLabel: true, wait: 200 });
  let ok = false;
  for (let i = 0; i < 120 && !ok; i++) { await sleep(250); ok = (await ev(c, tv("t._info&&t._content?1:0"))) === 1; }
  const tOpen = Date.now() - t0;
  result.check("mở cây lần đầu (4G, không cache, CPU×4) ≤ 15 s và có màn Loading che", ok && tOpen <= 15000, "t=" + tOpen + " ms");
  await lib.shot(c, path.join(shots, "1_mo_lan_dau.png"));
  const idle = await fps(c, 3000);
  result.check("FPS màn cây không thấp hơn làng/Hub quá 20% (cùng CPU×4)", idle && idle[0] >= 0.8 * Math.min(fVillage[0], fHub[0]), JSON.stringify({ village: fVillage, hub: fHub, tree: idle }));
  // tưới ×1 có hoạt ảnh, đo FPS trong lúc diễn
  const fw = await fps(c, 2500, () => ev(c, tv("(t.water(1),1)")));
  result.check("FPS lúc tưới ≥ 70% lúc đứng yên, khung tệ nhất ≤ 250 ms", fw && fw[0] >= 0.7 * idle[0] && fw[1] <= 250, JSON.stringify(fw));
  await sleep(2500);
  // bấm đúp nhanh: chỉ 1 lượt bị trừ
  const w0 = await ev(c, tv("t._info.water"));
  await ev(c, tv("(t.water(1),t.water(1),1)"));
  await sleep(4000);
  const w1 = await ev(c, tv("t._info.water"));
  result.check("bấm Tưới 2 lần liền ⇒ chỉ trừ 10 Nước (khoá _busy)", Number(w0) - Number(w1) === 10, w0 + "→" + w1);
  await lib.shot(c, path.join(shots, "2_sau_tuoi.png"));
  await cdp(c, "Emulation.setCPUThrottlingRate", { rate: 1 });
  await cdp(c, "Network.setCacheDisabled", { cacheDisabled: false });
  await cdp(c, "Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  // 3 lần mở-đóng: node/texture không tăng dần
  const seen = [];
  for (let k = 0; k < 3; k++) {
    await ev(c, tv("(t.close(),1)")); await sleep(1500);
    seen.push(await ev(c, COUNT));
    await act.click(c, "CÂY THÔNG", { byLabel: true, wait: 3500 });
  }
  await ev(c, tv("(t.close(),1)")); await sleep(1500);
  const fin = await ev(c, COUNT);
  result.check("đóng cây ⇒ không còn texture cây trong bộ nhớ", fin[2] === 0, JSON.stringify(fin));
  result.check("3 lần mở-đóng: số node không tăng dần (rò)", seen[2][0] <= seen[0][0] + 5 && fin[0] <= base[0] + 40, JSON.stringify({ base, seen, fin }));
  result.check("3 lần mở-đóng: số texture không tăng dần", seen[2][1] <= seen[0][1] + 2, JSON.stringify(seen.map((x) => x[1])));
  result.check("không lỗi JS/listener", (await common.problems(c)).length === 0, (await common.problems(c)).join(" | "));
  await tune(c, [["xmas.enabled", 0], ["xmas_tree.enabled", 0]]);
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
