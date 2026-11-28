// J425d — màn Cây Thông Ước Nguyện (XmasTree.js): bật Lễ Hội + Cây (tunables qua console GM của slot) ⇒ Hub ⇒ tab
// CÂY THÔNG ⇒ bấm THẬT: Tưới ×1 (có hoạt ảnh), quả châu mốc 5 ⇒ NHẬN, Mua Nước KC, Tưới hết, mọi tab con + luật.
//   node work/tools/click/scenarios/j425d_tree.js --slot 41 --shots work/tools/reports/J425d/shots
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const common = require("./common");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const ymd = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
const TREE = "(function(){var s=cc.director.getRunningScene().getChildren();for(var i=0;i<s.length;i++)if(s[i] instanceof XmasTree)return s[i];return null})()";
const OR_JS = "(function(){var v=Xmas.view,o=false;for(var k in v._tabBtns){var b=v._tabBtns[k];if(b.dot&&b.dot.isVisible()&&b.hit.isVisible())o=true}return [!!(Xmas._entryDot&&Xmas._entryDot.isVisible()),o]})()";
const tv = (expr) => "(function(){var t=" + TREE + ";if(!t)return null;return " + expr + "})()";

async function tune(c, pairs) {
  const base = "http://127.0.0.1:" + c.admin;
  const lg = await fetch(base + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "click_owner", password: "click-owner-pass" }) });
  const ck = (lg.headers.getSetCookie ? lg.headers.getSetCookie() : []).map((x) => x.split(";")[0]).join("; ");
  for (const [key, value] of pairs) {
    const r = await fetch(base + "/api/tunables", { method: "POST", headers: { "content-type": "application/json", cookie: ck }, body: JSON.stringify({ key, value, reason: "J425d click" }) });
    if (r.status !== 200) throw new Error("tunable " + key + " → " + r.status + " " + (await r.text()).slice(0, 120));
  }
  await sleep(1500);
}
const cmdsOf = (r) => JSON.stringify((r && r.cmds) || []);
// Bấm đúng nhãn THUỘC màn cây (popup trước, rồi nội dung) — Hub bên dưới cũng có nhãn "NHẬN" (tab Lịch) nên bấm theo
// nhãn trần hay trúng Hub. Toạ độ /ui = thế giới × k, trục y lật (đo: k = rộng canvas / winSize.width).
async function treeClick(c, text, wait) {
  const w = await ev(c, tv("(function(){var roots=[t._pop&&t._pop.node,t._content,t._board];for(var r=0;r<roots.length;r++){var R=roots[r];if(!R)continue;var hit=null;(function walk(n){var ch=n.getChildren();for(var i=0;i<ch.length&&!hit;i++){var q=ch[i];if(q.getString&&String(q.getString())===" + JSON.stringify(text) + "&&q.isVisible()){hit=q;return}walk(q)}})(R);if(hit){var p=hit.convertToWorldSpaceAR(cc.p(0,0));return [p.x,p.y,cc.winSize.width,cc.winSize.height]}}return null})()"));
  if (!w) return { ok: false, cmds: [], why: "màn cây không có nhãn " + text };
  const nodes = await lib.findNodes(c, text);
  if (!nodes.length) return { ok: false, cmds: [], why: "/ui không thấy " + text };
  const k = nodes[0].x && w ? 1136 / w[2] : 1;
  const want = [w[0] * k, (w[3] - w[1]) * k];
  nodes.sort((a, b) => Math.hypot(a.x - want[0], a.y - want[1]) - Math.hypot(b.x - want[0], b.y - want[1]));
  return act.click(c, text, { at: [nodes[0].x, nodes[0].y], label: text, wait: wait || 1500 });
}

(async () => {
  const now = new Date(Date.now() - 5 * 3600e3), end = new Date(now.getTime() + 30 * 86400e3), shopEnd = new Date(now.getTime() + 32 * 86400e3);
  const { c, acc, shots, result } = await common.prepare({ name: "j425d_tree", fixture: { stone: 30000, lv: 40 } });
  await tune(c, [["xmas.enabled", 1], ["xmas.from", ymd(now)], ["xmas.to", ymd(end)], ["xmas.shop_end", ymd(shopEnd)],
    ["xmas_tree.enabled", 1], ["xmas_tree.from", ymd(now)], ["xmas_tree.to", ymd(end)]]);
  await lib.nav(c).get("/reload"); await sleep(3500);
  const lr = await lib.loginBrowser(c, acc, { server: acc.server || 1, reload: false });
  if (!lr.ok) throw new Error("login: " + lr.why);
  await sleep(4500);
  const ed0 = await ev(c, "Xmas._entryDot?[Xmas._entryDot.isVisible(),Xmas._entryDot.getParent()===Xmas._entryHost._xmasEntry]:null");
  result.check("icon LỄ HỘI TUYẾT ngoài làng có chấm đỏ (ảnh icon_red, gắn vào icon)", !!ed0 && ed0[0] === true && ed0[1] === true, JSON.stringify(ed0));
  await lib.shot(c, path.join(shots, "00_lang_cham_do.png"));
  await act.click(c, "LỄ HỘI TUYẾT", { byLabel: true, wait: 2500 });
  const eq1 = await ev(c, OR_JS);
  result.check("chấm ngoài = có tab trong Hub đỏ (lúc mở Hub)", !!eq1 && eq1[0] === eq1[1], JSON.stringify(eq1));
  let labs = await common.labels(c);
  result.check("Hub có tab CÂY THÔNG (XmasInfo.tree)", labs.indexOf("CÂY THÔNG") >= 0, labs.slice(0, 16).join(" | "));
  await lib.shot(c, path.join(shots, "0_hub_tab.png"));
  const dot = await ev(c, "Xmas.view._tabBtns.tree.dot.isVisible()");
  result.check("tab CÂY THÔNG có chấm đỏ (có Nước đăng nhập để tưới — XmasInfo.tree_red)", dot === true, "dot=" + dot);

  // 1) mở màn cây bằng tab thật
  const o = await act.click(c, "CÂY THÔNG", { byLabel: true, wait: 3500 });
  result.check("bấm tab ⇒ XmasTreeInfo", /XmasTreeInfo/.test(cmdsOf(o)), cmdsOf(o).slice(0, 200));
  labs = await common.labels(c);
  result.check("màn cây: tiêu đề + Cây Làng + Nước hôm nay + 3 nút tưới + 5 tab con",
    ["CÂY THÔNG ƯỚC NGUYỆN", "CÂY LÀNG · cả server", "NƯỚC HÔM NAY", "TƯỚI ×1", "TƯỚI ×10", "MUA NƯỚC", "TƯỚI GIÚP", "VÉ CÂY", "HÁI SAO", "BXH", "QUÀ KHI TƯỚI"].every((t) => labs.indexOf(t) >= 0),
    labs.slice(0, 40).join(" | "));
  result.check("không nhãn undefined/NaN/null", !labs.some((t) => /undefined|NaN|null/.test(t)), labs.filter((t) => /undefined|NaN|null/.test(t)).join(" | "));
  const w0 = await ev(c, tv("t._info.water")), lv0 = await ev(c, tv("t._info.level"));
  result.check("Hub bị ẩn khi mở cây (không vẽ thừa)", (await ev(c, "Xmas.view.isVisible()")) === false);
  result.check("Nước đăng nhập đã vào (≥ 20)", Number(w0) >= 20, "water=" + w0 + " lv=" + lv0);
  await lib.shot(c, path.join(shots, "1_cay.png"));

  // 2) Tưới ×1 có hoạt ảnh (chụp giữa chừng)
  await ev(c, tv("(t._skip=false,1)"));
  const wr = act.click(c, "TƯỚI ×1", { byLabel: true, wait: 300 });
  await sleep(900);
  await lib.shot(c, path.join(shots, "2a_dang_tuoi.png"));
  const r1 = await wr;
  await sleep(1800);
  result.check("Tưới ×1 ⇒ XmasTreeWater", /XmasTreeWater/.test(cmdsOf(r1)), cmdsOf(r1));
  const w1 = await ev(c, tv("t._info.water")), lv1 = await ev(c, tv("t._info.level")), busy = await ev(c, tv("t._busy"));
  result.check("trừ đúng 10 Nước, cây lên cấp, hết khoá chạm", Number(w0) - Number(w1) === 10 && Number(lv1) > Number(lv0) && busy === false, w0 + "→" + w1 + " lv " + lv0 + "→" + lv1 + " busy=" + busy);
  await lib.shot(c, path.join(shots, "2b_sau_tuoi.png"));

  // 3) Tưới tiếp ×1 (bỏ qua hoạt ảnh) ⇒ đạt cấp 5 ⇒ quả châu mốc 5 sáng ⇒ bấm ⇒ NHẬN
  await act.click(c, "Bỏ qua hoạt ảnh", { byLabel: true, wait: 800 });
  const skip = await ev(c, tv("t._skip"));
  result.check("tick 'Bỏ qua hoạt ảnh' bật", skip === true);
  await act.click(c, "TƯỚI ×1", { byLabel: true, wait: 1500 });
  const lv2 = await ev(c, tv("t._info.level"));
  result.check("cây ≥ cấp 5", Number(lv2) >= 5, "lv=" + lv2);
  const k0 = await ev(c, "gamePlayer.findItemNum(10410)");
  await treeClick(c, "NHẬN", 1200);   // nhãn "NHẬN" dưới quả châu mốc 5 đang sáng (chưa mở popup ⇒ tìm trong nội dung)
  labs = await common.labels(c);
  result.check("bấm quả châu ⇒ popup MỐC CẤP 5", labs.some((t) => t.indexOf("MỐC CẤP 5") === 0), labs.slice(0, 12).join(" | "));
  await lib.shot(c, path.join(shots, "3a_moc5.png"));
  const rc = await treeClick(c, "NHẬN", 1800);
  const k1 = await ev(c, "gamePlayer.findItemNum(10410)");
  result.check("NHẬN mốc 5 ⇒ XmasTreeClaim, Chìa sắt +3", /XmasTreeClaim/.test(cmdsOf(rc)) && Number(k1) - Number(k0) === 3, k0 + "→" + k1 + " " + cmdsOf(rc));
  const cl = await ev(c, tv("t._info.milestones[0].claimed"));
  result.check("mốc 5 đánh dấu đã nhận", cl === true);
  labs = await common.labels(c);
  result.check("không còn nhãn 'undefined' sau tưới/nhận", !labs.some((t) => /undefined|NaN/.test(t)), labs.filter((t) => /undefined|NaN/.test(t)).join(" | "));
  await lib.shot(c, path.join(shots, "3b_moc5_da_nhan.png"));
  await ev(c, tv("(t.closePop(),1)"));
  labs = await common.labels(c);
  result.check("chưa có Vé ⇒ icon VÉ hiện '+1 quà chờ' (mốc Vé 5 đã đạt)", labs.indexOf("+1 quà chờ") >= 0, labs.filter((t) => /quà chờ/.test(t)).join(" | "));

  // 4) Mua Nước bằng KC
  await act.click(c, "MUA NƯỚC", { byLabel: true, wait: 1200 });
  labs = await common.labels(c);
  result.check("popup MUA NƯỚC TUYẾT có 2 hàng KC/vàng", labs.indexOf("MUA NƯỚC TUYẾT") >= 0 && labs.some((t) => /^KIM CƯƠNG/.test(t)) && labs.some((t) => /^VÀNG/.test(t)), labs.slice(0, 14).join(" | "));
  await lib.shot(c, path.join(shots, "4a_mua.png"));
  const s0 = await ev(c, "gamePlayer.stone"), wb0 = await ev(c, tv("t._info.water"));
  const rb = await treeClick(c, "MUA 100 KC", 1800);
  const s1 = await ev(c, "gamePlayer.stone"), wb1 = await ev(c, tv("t._info.water"));
  result.check("MUA ⇒ XmasTreeBuy, −100 KC, +10 Nước", /XmasTreeBuy/.test(cmdsOf(rb)) && Number(wb1) - Number(wb0) === 10 && Number(s0) - Number(s1) === 100, "KC " + s0 + "→" + s1 + " nước " + wb0 + "→" + wb1);
  labs = await common.labels(c);
  result.check("popup vẽ lại: lượt hôm nay 1/10", labs.some((t) => /lượt hôm nay 1\/10/.test(t)), labs.filter((t) => /lượt hôm nay/.test(t)).join(" | "));
  await lib.shot(c, path.join(shots, "4b_mua_xong.png"));
  await ev(c, tv("(t.closePop(),1)"));

  // 5) các tab con + luật
  const pops = [["TƯỚI GIÚP", "TƯỚI GIÚP CÙNG BANG", "5_tuoi_giup.png"], ["VÉ CÂY", "VÉ CÂY THÔNG", "6_ve.png"], ["HÁI SAO", "HÁI SAO ƯỚC", "7_hai_sao.png"],
    ["BXH", "BXH GÓP NƯỚC (server)", "8_bxh.png"]];
  for (const [btn, title, shot] of pops) {
    await act.click(c, btn, { byLabel: true, wait: 1800 });
    labs = await common.labels(c);
    result.check("[" + btn + "] mở popup '" + title + "'", labs.indexOf(title) >= 0, labs.slice(0, 10).join(" | "));
    result.check("[" + btn + "] không nhãn undefined/NaN", !labs.some((t) => /undefined|NaN/.test(t)), labs.filter((t) => /undefined|NaN/.test(t)).join(" | "));
    await lib.shot(c, path.join(shots, shot));
    await ev(c, tv("(t.closePop(),1)"));
  }
  const rk = await ev(c, tv("t._rank && t._rank.mine"));
  result.check("BXH: mình có hạng (đã góp Nước hoạt động)", Number(rk) >= 1, "mine=" + rk);
  await act.click(c, "CÂY LÀNG · cả server", { byLabel: true, wait: 1200 });
  labs = await common.labels(c);
  result.check("[Cây Làng] popup 5 mốc", labs.indexOf("CÂY LÀNG — quà chung cả server") >= 0 && labs.filter((t) => /^Mốc \d/.test(t)).length === 5, labs.filter((t) => /^Mốc/.test(t)).join(" | "));
  await lib.shot(c, path.join(shots, "9_cay_lang.png"));
  await ev(c, tv("(t.closePop(),1)"));
  await act.click(c, "?", { byLabel: true, wait: 1000 });
  labs = await common.labels(c);
  result.check("[Luật] mở", labs.indexOf("LUẬT CÂY THÔNG ƯỚC NGUYỆN") >= 0);
  await lib.shot(c, path.join(shots, "10_luat.png"));
  await ev(c, tv("(t.closePop(),1)"));

  // 6) Tưới hết (bỏ qua hoạt ảnh) ⇒ nước còn < 10
  const rh = await act.click(c, "TƯỚI HẾT", { byLabel: true, wait: 2000 });
  if (!/XmasTreeWater/.test(cmdsOf(rh))) { labs = await common.labels(c); const lb = labs.find((t) => /^TƯỚI HẾT/.test(t)); if (lb) await act.click(c, lb, { byLabel: true, wait: 2000 }); }
  const wl = await ev(c, tv("t._info.water"));
  result.check("TƯỚI HẾT ⇒ Nước còn < 10", Number(wl) < 10, "water=" + wl);
  await lib.shot(c, path.join(shots, "11_tuoi_het.png"));
  await ev(c, tv("(t.closePop(),1)"));

  // 7) đóng màn cây ⇒ Hub vẫn mở, không lỗi
  await treeClick(c, "X", 1500);
  const still = await ev(c, TREE + "?1:0");
  result.check("X đóng màn cây (Hub còn)", Number(still) === 0 && (await ev(c, "Xmas.view?1:0")) === 1);
  result.check("đóng cây ⇒ Hub hiện lại", (await ev(c, "Xmas.view.isVisible()")) === true);
  result.check("đóng cây ⇒ trả texture cây", (await ev(c, "cc.textureCache.getTextureForKey('res/xmas/tree/stage1.png')?1:0")) === 0);
  await sleep(1500);
  const dot2 = await ev(c, "Xmas.view._tabBtns.tree.dot.isVisible()");
  result.check("hết Nước + đã nhận mốc ⇒ chấm đỏ tab tắt", dot2 === false, "dot=" + dot2);
  // mở lại lần 2 (texture đã trả ⇒ nạp lại) vẫn vẽ đủ
  await act.click(c, "CÂY THÔNG", { byLabel: true, wait: 3500 });
  labs = await common.labels(c);
  result.check("mở lại cây sau khi trả texture vẫn đủ màn", labs.indexOf("NƯỚC HÔM NAY") >= 0 && (await ev(c, TREE + "?1:0")) === 1);
  await lib.shot(c, path.join(shots, "12_mo_lai.png"));
  await treeClick(c, "X", 1500);
  await sleep(1500);
  const eq2 = await ev(c, OR_JS);
  result.check("sau nhận quà/tưới hết: chấm ngoài vẫn = OR chấm tab", !!eq2 && eq2[0] === eq2[1], JSON.stringify(eq2));
  // đường tắt: info không còn mục đỏ ⇒ chấm ngoài tắt; info thật ⇒ bật lại đúng như Hub
  const off = await ev(c, "(Xmas.noteInfo({phase:'open',calendar:[{state:2}],tasks:[{state:0}],wheel:{milestones:[]},recharge:{tiers:[]},race_me:{weeks:[{ms:[{state:2}]}]},tree:'open',tree_red:false}),Xmas._entryDot.isVisible())");
  result.check("không còn mục đỏ ⇒ chấm ngoài TẮT", off === false, "vis=" + off);
  const on = await ev(c, "(Xmas.noteInfo({phase:'open',race_me:{weeks:[{ms:[{state:2}]},{ms:[{state:1}]}]}}),Xmas._entryDot.isVisible())");
  result.check("Đua Tuyết tuần cũ còn quà ⇒ chấm ngoài BẬT", on === true, "vis=" + on);
  await ev(c, "(Xmas.view.close(),1)"); await sleep(800);
  const r = await ev(c, "(function(){var h=Xmas._entryHost;h._xmasRefAt=0;Xmas.refreshEntry(h,false);return h._xmasRefreshing?1:0})()");
  await sleep(2000);
  const eq3 = await ev(c, "[Xmas._entryDot.isVisible(),Xmas._entryHost._xmasRefreshing?1:0]");
  result.check("về làng ⇒ hỏi lại XmasInfo, chấm cập nhật lại", r === 1 && !!eq3 && eq3[1] === 0 && eq3[0] === true, "r=" + r + " " + JSON.stringify(eq3));
  await lib.shot(c, path.join(shots, "13_lang_sau.png"));
  result.check("không lỗi JS/listener suốt kịch bản", (await common.problems(c)).length === 0, (await common.problems(c)).join(" | "));
  await tune(c, [["xmas.enabled", 0], ["xmas_tree.enabled", 0]]);
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
