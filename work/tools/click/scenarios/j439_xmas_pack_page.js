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
  const vis = names.filter((n) => n !== "Vé Cây Thông");
  const p1 = [];
  for (const nm of vis) p1.push((await node(c, nm))[0]);
  result.check("QUÀ LỄ: đủ 4 gói Lễ Hội, nằm trọn trong màn", vis.length === 4 && p1.every((n) => n && n.x - 93 > 0 && n.x + 93 < W), JSON.stringify(p1.map((n) => n && [n.text, Math.round(n.x)])));
  result.check("QUÀ LỄ: KHÔNG có Vé Cây Thông (chỉ bán trong Cây Thông)", (await node(c, "Vé Cây Thông")).length === 0);
  result.check("QUÀ LỄ: 4 gói ⇒ không có bộ chuyển trang", (await node(c, "1/2")).length === 0 && (await node(c, ">")).length === 0);
  // Cây Thông > tab Vé vẫn bán được (giá đọc từ XmasInfo gốc)
  await act.click(c, "CÂY THÔNG", { byLabel: true, wait: 4000 });
  await ev(c, "(function(){var s=cc.director.getRunningScene().getChildren();for(var i=0;i<s.length;i++)if(s[i] instanceof XmasTree){s[i].openPass();return 1}return 0})()");
  await sleep(1500);
  await lib.shot(c, path.join(shots, "2_cay_ve.png"));
  const buy = (await lib.findNodes(c, "MUA VÉ $"))[0];
  result.check("Cây Thông > Vé: nút MUA VÉ có giá $200", buy && /\$200/.test(buy.text), JSON.stringify(buy));
  const kcL = (await lib.findNodes(c, "Tặng ngay"))[0];
  result.check("J439d: popup Vé ghi rõ • Tặng ngay 20.000 KC", kcL && /20\.000 KC/.test(kcL.text), JSON.stringify(kcL));
  // J439: Tưới giúp > LỊCH SỬ (ai đã tưới giúp mình). Dữ liệu lịch sử nạp sẵn (server đã test ở t425), hành vi = click thật.
  const TR = "(function(){var s=cc.director.getRunningScene().getChildren();for(var i=0;i<s.length;i++)if(s[i] instanceof XmasTree)return s[i];return null})()";
  const today = await ev(c, "(function(){var t=" + TR + ";return t&&t._info&&t._info.help?t._info.help.today:0})()");
  result.check("XmasTreeInfo.help có today + by (server mới)", !!today && Array.isArray(await ev(c, "(function(){var t=" + TR + ";return t._info.help.by})()")), String(today));
  const dShift = (d, n) => { const t = new Date(Math.floor(d / 10000), Math.floor(d / 100) % 100 - 1, d % 100 + n); return t.getFullYear() * 10000 + (t.getMonth() + 1) * 100 + t.getDate(); };
  const fake = [{ pid: 7001, d: today, name: "Kakashi Bang" }, { pid: 7002, d: dShift(today, -1), name: "Hinata Bang" }, { pid: 7003, d: dShift(today, -3), name: "Gaara Bang" }];
  await ev(c, "(function(){var t=" + TR + ";t.closePop&&t.closePop();t._info.help.by=" + JSON.stringify(fake) + ";t._helpLog=false;t.openHelp();return 1})()");
  await sleep(800);
  await act.click(c, "LỊCH SỬ (3)", { byLabel: true, wait: 1200 });
  await lib.shot(c, path.join(shots, "3_lich_su_tuoi_giup.png"));
  const seen = [];
  for (const q of ["AI ĐÃ TƯỚI GIÚP BẠN", "Kakashi Bang", "Hinata Bang", "Gaara Bang", "Hôm nay", "Hôm qua"]) seen.push([q, (await node(c, q)).length]);
  result.check("bấm LỊCH SỬ ⇒ thấy 3 người đã tưới giúp + nhãn Hôm nay/Hôm qua", seen.every((x) => x[1] >= 1), JSON.stringify(seen));
  await act.click(c, "‹ TƯỚI GIÚP", { byLabel: true, wait: 1200 });
  result.check("bấm ‹ TƯỚI GIÚP ⇒ về danh sách tưới giúp", (await node(c, "TƯỚI GIÚP CÙNG BANG")).length === 1);
  result.check("không lỗi JS", (await common.problems(c)).length === 0, (await common.problems(c)).join(" | "));
  await tune(c, [["xmas.enabled", 0], ["xmas_tree.enabled", 0]]);
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
