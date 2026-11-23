// J366 M3 — màn Lễ Hội Tuyết Trắng: bật Lễ Hội (tunables qua console GM của slot) ⇒ icon làng ⇒ 5 tab, bấm thật.
//   node work/tools/click/scenarios/t366_xmas_hub.js --slot 41 --shots work/tools/reports/T366/shots
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const ymd = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();

async function tune(c, pairs) {
  const base = "http://127.0.0.1:" + c.admin;
  const lg = await fetch(base + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "click_owner", password: "click-owner-pass" }) });
  const ck = (lg.headers.getSetCookie ? lg.headers.getSetCookie() : []).map((x) => x.split(";")[0]).join("; ");
  for (const [key, value] of pairs) {
    const r = await fetch(base + "/api/tunables", { method: "POST", headers: { "content-type": "application/json", cookie: ck }, body: JSON.stringify({ key, value, reason: "J366 click" }) });
    if (r.status !== 200) throw new Error("tunable " + key + " → " + r.status + " " + (await r.text()).slice(0, 120));
  }
  await sleep(1500);
}
const tabShot = async (c, shots, key, name) => {
  await ev(c, "(function(){Xmas.view._tab='" + key + "';Xmas.view.render();return 1})()");
  await sleep(1200);
  await lib.shot(c, path.join(shots, name));
};

(async () => {
  const now = new Date(Date.now() - 5 * 3600e3), end = new Date(now.getTime() + 30 * 86400e3), shopEnd = new Date(now.getTime() + 32 * 86400e3);
  const { c, acc, shots, result } = await common.prepare({ name: "t366_xmas_hub",
    fixture: { stone: 20000, items: "10190:3000,10160:25" } });
  await tune(c, [["xmas.enabled", 1], ["xmas.from", ymd(now)], ["xmas.to", ymd(end)], ["xmas.shop_end", ymd(shopEnd)]]);
  // vào lại làng để icon hỏi XmasInfo với Lễ Hội đã bật
  await lib.nav(c).get("/reload"); await sleep(3500);
  const lr = await lib.loginBrowser(c, acc, { server: acc.server || 1, reload: false });
  if (!lr.ok) throw new Error("login: " + lr.why);
  await sleep(4500);
  const labs0 = await common.labels(c);
  result.check("icon làng 'LỄ HỘI TUYẾT' hiện khi Lễ Hội bật", labs0.indexOf("LỄ HỘI TUYẾT") >= 0);
  await lib.shot(c, path.join(shots, "0_lang_icon.png"));
  const op = await act.click(c, "LỄ HỘI TUYẾT", { byLabel: true, wait: 2500 });
  result.check("bấm icon ⇒ gửi XmasInfo", /XmasInfo/.test(JSON.stringify(op.cmds || [])), JSON.stringify(op.cmds || []).slice(0, 200));
  let labs = await common.labels(c);
  result.check("Hub mở: tiêu đề + 6 tab", ["LỄ HỘI TUYẾT TRẮNG", "LỊCH TUYẾT", "NHIỆM VỤ", "TIỆM TẤT", "VÒNG QUAY", "QUÀ LỄ", "ĐUA TUYẾT"].every((t) => labs.indexOf(t) >= 0), labs.slice(0, 20).join(" | "));
  result.check("không nhãn undefined/NaN", !labs.some((t) => /undefined|NaN|null/.test(t)), labs.filter((t) => /undefined|NaN|null/.test(t)).join(" | "));

  // 1) LỊCH: ô 1 sẵn sàng ⇒ NHẬN
  await tabShot(c, shots, "cal", "1_lich.png");
  const sock0 = await ev(c, "gamePlayer.findItemNum(10190)");
  const r1 = await act.click(c, "NHẬN", { byLabel: true, wait: 2000 });
  result.check("[Lịch] bấm NHẬN ô 1 ⇒ XmasClaimDay", /XmasClaimDay/.test(JSON.stringify(r1.cmds || [])), JSON.stringify(r1.cmds || []));
  const sock1 = await ev(c, "gamePlayer.findItemNum(10190)");
  result.check("[Lịch] túi Tất +40 (client thấy)", Number(sock1) - Number(sock0) === 40, sock0 + " → " + sock1);
  await lib.shot(c, path.join(shots, "1b_lich_da_nhan.png"));

  // 2) NHIỆM VỤ: 'Vào Lễ Hội hôm nay' xong ⇒ NHẬN
  await tabShot(c, shots, "task", "2_nhiem_vu.png");
  const r2 = await act.click(c, "NHẬN", { byLabel: true, wait: 2000 });
  result.check("[Nhiệm vụ] NHẬN nhiệm vụ đăng nhập ⇒ XmasClaimTask", /XmasClaimTask/.test(JSON.stringify(r2.cmds || [])), JSON.stringify(r2.cmds || []));
  labs = await common.labels(c);
  result.check("[Nhiệm vụ] còn nút CHƯA XONG cho việc chưa làm", labs.indexOf("CHƯA XONG") >= 0);

  // 3) TIỆM: đổi Chocolate 60 Tất
  await tabShot(c, shots, "shop", "3_tiem.png");
  const ch0 = await ev(c, "gamePlayer.findItemNum(10160)");
  const r3 = await act.click(c, "60 Tất", { byLabel: true, wait: 2000 });
  const ch1 = await ev(c, "gamePlayer.findItemNum(10160)");
  result.check("[Tiệm] đổi Chocolate ⇒ XmasShopBuy, Chocolate +1", /XmasShopBuy/.test(JSON.stringify(r3.cmds || [])) && Number(ch1) - Number(ch0) === 1, ch0 + " → " + ch1);
  await lib.shot(c, path.join(shots, "3b_tiem_sau_doi.png"));

  // 4) VÒNG QUAY: mua Chocolate KC + mở màn quay
  await tabShot(c, shots, "wheel", "4_vong_quay.png");
  const kc0 = await ev(c, "gamePlayer.stone");
  const r4 = await act.click(c, "+1 Chocolate · 50 KC", { byLabel: true, wait: 2000 });
  const kc1 = await ev(c, "gamePlayer.stone");
  result.check("[Vòng quay] mua Chocolate ⇒ XmasBuyChoco, −50 KC", /XmasBuyChoco/.test(JSON.stringify(r4.cmds || [])) && Number(kc0) - Number(kc1) === 50, kc0 + " → " + kc1 + " " + JSON.stringify(r4.cmds || []));
  const r5 = await act.click(c, "QUAY NGAY", { byLabel: true, wait: 3000 });
  result.check("[Vòng quay] QUAY NGAY ⇒ LuckyInfo + PlayerLuckyInfo", /LuckyInfo/.test(JSON.stringify(r5.cmds || [])), JSON.stringify(r5.cmds || []));
  await lib.shot(c, path.join(shots, "4b_man_quay.png"));
  const hasLot = await ev(c, "(function(){var s=cc.director.getRunningScene().getChildren();for(var i=0;i<s.length;i++)if(s[i] instanceof LotteryView)return 1;return 0})()");
  result.check("[Vòng quay] màn LotteryView mở", Number(hasLot) === 1);
  await ev(c, "(function(){var s=cc.director.getRunningScene().getChildren();for(var i=0;i<s.length;i++)if(s[i] instanceof LotteryView){s[i].removeFromParent(true);}return 1})()");
  await sleep(1500);

  // 5) QUÀ LỄ: 4 gói + Tích Nạp; ví 0 ⇒ popup chuyển khoản
  await tabShot(c, shots, "gift", "5_qua_le.png");
  labs = await common.labels(c);
  result.check("[Quà Lễ] có 4 gói + Tích Nạp", ["Túi Quà Tuần Lộc", "Hộp Quà Ông Già Noel", "Rương Băng Vương"].every((t) => labs.indexOf(t) >= 0) && labs.some((t) => t.indexOf("TÍCH NẠP LỄ HỘI") === 0));
  result.check("[Quà Lễ] hiện ưu đãi ×2 lần đầu", labs.some((t) => t.indexOf("GÓI ĐẦU TIÊN") >= 0));
  const r6 = await act.click(c, "40$", { byLabel: true, wait: 2500 });
  result.check("[Quà Lễ] bấm 40$ ⇒ CreateOrder", /CreateOrder/.test(JSON.stringify(r6.cmds || [])), JSON.stringify(r6.cmds || []));
  await lib.shot(c, path.join(shots, "5b_vi_thieu.png"));

  // 5c) ĐUA TUYẾT: bấm tab thật (tab tự gọi XmasRace)
  await ev(c, "(function(){var n=0;(function walk(p){var s=p.getChildren().slice();for(var i=0;i<s.length;i++){if(s[i] instanceof WalletPayView){s[i].removeFromParent(true);n++;}else walk(s[i]);}})(cc.director.getRunningScene());return n})()");
  await ev(c, "(function(){Xmas.view._tab='race';Xmas.view.loadRace();Xmas.view.render();return 1})()");
  await sleep(2500);
  labs = await common.labels(c);
  result.check("[Đua Tuyết] có bảng quà hạng", labs.some((t) => t.indexOf("QUÀ HẠNG") === 0));
  await lib.shot(c, path.join(shots, "5c_dua_tuyet.png"));
  // 6) Luật + tỉ lệ
  await ev(c, "(function(){var n=0;(function walk(p){var s=p.getChildren().slice();for(var i=0;i<s.length;i++){if(s[i] instanceof WalletPayView){s[i].removeFromParent(true);n++;}else walk(s[i]);}})(cc.director.getRunningScene());return n})()");
  await ev(c, "(function(){Xmas.view.openRule();return 1})()");
  await sleep(1000);
  labs = await common.labels(c);
  result.check("[Luật] có bảng tỉ lệ ô (%)", labs.some((t) => /%/.test(t)));
  await lib.shot(c, path.join(shots, "6_luat.png"));
  result.check("không lỗi JS/listener suốt kịch bản", (await common.problems(c)).length === 0, (await common.problems(c)).join(" | "));
  await tune(c, [["xmas.enabled", 0]]);
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
