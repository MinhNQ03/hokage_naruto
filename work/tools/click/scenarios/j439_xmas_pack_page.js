// J439 — tab QUÀ LỄ của Hub Lễ Hội: gói thứ 5 (Vé Cây Thông 3310, hiện khi cây mở) từng tràn ra x=1106 ngoài khung.
// Kiểm trên web: trang 1 đủ 4 thẻ trong khung, bộ chuyển trang không đè tiêu đề, bấm THẬT '>' ⇒ trang 2 có Vé ở giữa, '<' quay lại.
//   node work/tools/click/scenarios/j439_xmas_pack_page.js --slot 43 --shots work/tools/reports/J439/shots
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const ymd = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
const HUB = "(function(){var s=cc.director.getRunningScene().getChildren();for(var i=0;i<s.length;i++)if(s[i] instanceof XmasHub)return s[i];return null})()";

async function tune(c, pairs) {
  const base = "http://127.0.0.1:" + c.admin;
  const lg = await fetch(base + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "click_owner", password: "click-owner-pass" }) });
  const ck = (lg.headers.getSetCookie ? lg.headers.getSetCookie() : []).map((x) => x.split(";")[0]).join("; ");
  for (const [key, value] of pairs) {
    const r = await fetch(base + "/api/tunables", { method: "POST", headers: { "content-type": "application/json", cookie: ck }, body: JSON.stringify({ key, value, reason: "J439 click" }) });
    if (r.status !== 200) throw new Error("tunable " + key + " → " + r.status);
  }
  await sleep(1500);
}
const node = async (c, q) => (await lib.findNodes(c, q)).filter((n) => n.text === q);
const box = (n) => [n.x - n.w / 2, n.x + n.w / 2, n.y - n.h / 2, n.y + n.h / 2];
const overlap = (a, b) => a && b && a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];

(async () => {
  const now = new Date(Date.now() - 5 * 3600e3), end = new Date(now.getTime() + 30 * 86400e3);
  const { c, acc, shots, result } = await common.prepare({ name: "j439_xmas_pack_page", fixture: { lv: 40 } });
  await tune(c, [["xmas.enabled", 1], ["xmas.from", ymd(now)], ["xmas.to", ymd(end)], ["xmas.shop_end", ymd(new Date(end.getTime() + 2 * 86400e3))],
    ["xmas_tree.enabled", 1], ["xmas_tree.from", ymd(now)], ["xmas_tree.to", ymd(end)]]);
  await lib.nav(c).get("/reload"); await sleep(3500);
  const lr = await lib.loginBrowser(c, acc, { server: acc.server || 1, reload: false });
  if (!lr.ok) throw new Error("login: " + lr.why);
  await sleep(4500);
  await act.click(c, "LỄ HỘI TUYẾT", { byLabel: true, wait: 2500 });
  await act.click(c, "QUÀ LỄ", { byLabel: true, wait: 2500 });
  const names = await ev(c, "(function(){var h=" + HUB + ";return h&&h._info?h._info.packs.map(function(p){return p.name}):null})()");
  const first = await ev(c, "(function(){var h=" + HUB + ";return !!(h&&h._info.packs[0]&&h._info.packs[0].first_double)})()");
  result.check("XmasInfo có ≥5 gói (gồm Vé Cây Thông)", names && names.length >= 5, JSON.stringify(names));
  await lib.shot(c, path.join(shots, "1_trang1.png"));
  const W = 1136;
  const p1 = [];
  for (const nm of names.slice(0, 4)) p1.push((await node(c, nm))[0]);
  result.check("trang 1: 4 thẻ đầu đều hiện và nằm trọn trong màn", p1.every((n) => n && n.x - 93 > 0 && n.x + 93 < W), JSON.stringify(p1.map((n) => n && [n.text, Math.round(n.x)])));
  result.check("trang 1: gói thứ 5 KHÔNG vẽ (không tràn ra ngoài)", (await node(c, names[4])).length === 0);
  const pager = (await node(c, "1/" + Math.ceil(names.length / 4)))[0];
  const title = (await lib.findNodes(c, first ? "GÓI ĐẦU TIÊN" : "GÓI LỄ HỘI"))[0];
  const lt = (await node(c, "<"))[0], gt = (await node(c, ">"))[0];
  result.check("có bộ chuyển trang 1/N + nút < >", pager && lt && gt, JSON.stringify({ pager, lt, gt }));
  result.check("tiêu đề (" + (first ? "GÓI ĐẦU TIÊN dài" : "GÓI LỄ HỘI") + ") không đè nút < / nhãn trang",
    title && !overlap(box(title), box(lt)) && !overlap(box(title), box(pager)), JSON.stringify({ title: title && box(title), lt: lt && box(lt) }));
  const cardR = Math.max.apply(null, p1.map((n) => n.x + 93));
  result.check("nút > nằm trong khung (không vượt mép phải thẻ cuối quá 40px)", gt && gt.x + gt.w / 2 <= cardR + 40, "gt=" + JSON.stringify(gt) + " cardR=" + cardR);
  await act.click(c, ">", { byLabel: true, wait: 1500 });
  await lib.shot(c, path.join(shots, "2_trang2.png"));
  const v = (await node(c, names[4]))[0];
  result.check("bấm > ⇒ trang 2 hiện gói thứ 5 (" + names[4] + ") ở giữa khung", v && Math.abs(v.x - (p1[0].x + p1[3].x) / 2) < 10, JSON.stringify(v));
  result.check("trang 2: thẻ trang 1 đã ẩn", (await node(c, names[0])).length === 0);
  await act.click(c, "<", { byLabel: true, wait: 1500 });
  result.check("bấm < ⇒ về trang 1", (await node(c, names[0])).length === 1);
  result.check("không lỗi JS", (await common.problems(c)).length === 0, (await common.problems(c)).join(" | "));
  await tune(c, [["xmas.enabled", 0], ["xmas_tree.enabled", 0]]);
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
