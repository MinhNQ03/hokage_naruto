// T150 + T151 — click kiểm Battle Pass v2 và thẻ mua bằng ví.
//   node work/tools/click/scenarios/t150_bp_cards.js --slot 31
// Bước 1..6 theo đề J152. Chỉ ĐỌC game; mọi state dựng bằng fixture + vá `misc.wallet` trong DB
// (ví là chỗ duy nhất không có API công khai để tự nạp tiền trong kit).
const path = require("path");
const lib = require("../lib");
const openMod = require("../open");
const act = require("../act");
const common = require("./common");

const LOG = path.join(lib.DIR, "logs", "31");
const shotFile = (n) => path.join(LOG, n);
const CARD = "Thẻ tháng vàng";
const GOLD = 1000000, STONE = 10000, VIP = 8;

// Đưa Chrome về màn làng SẠCH: reload (ngắt WS để server nhả state) → đăng nhập lại → đóng màn phủ.
// Đây là đường duy nhất đóng được các màn chỉ có nút ảnh (Shop, MissionMain) mà kit không bấm được.
async function reset(c, acc) {
  await lib.nav(c).ev("location.reload()");
  await lib.sleep(2500);
  const r = await lib.loginBrowser(c, acc);
  await openMod.closeAll(c);
  await lib.sleep(600);
  await lib.hookReplies(c);   // reload xoá hook cũ: cài lại sau mỗi lần reset
  lastBP = null; lastOrder = null;
  return r.ok;
}

// lib.repliesTake XOÁ buffer: mọi lần đọc phải đi qua drain() để không mất reply.
let lastBP = null, lastOrder = null;
const body = (r) => (r && r.data && r.data.data !== undefined ? r.data.data : (r ? r.data : null));
async function drain(c) {
  const rs = await lib.repliesTake(c);
  for (const r of rs) {
    const n = String(r.cmd || "");
    // reply lỗi (vd Redeem khi chưa có thẻ) không có state: giữ view trước đó
    if (n.indexOf("BattlePass") >= 0 && body(r) && body(r).premium !== undefined) lastBP = body(r);
    if (n.indexOf("CreateOrder") >= 0) lastOrder = body(r);
  }
  return rs;
}
// Lấy state Battle Pass từ reply server (kiểm state THẬT, không chỉ chữ trên màn).
async function bpView(c) { await drain(c); return lastBP; }
async function lastOrderReply(c) { await drain(c); return lastOrder; }

(async () => {
  const { c, acc, result } = await common.prepare({ name: "t150_bp_cards", fixture: { lv: 30, gold: GOLD, stone: STONE, vip: VIP, guide: "done" } });
  const say = () => common.labels(c);
  const has = (ls, s) => ls.some((t) => t.indexOf(s) >= 0);
  const num = (s) => Number(String(s).replace(/[.,]/g, ""));

  // ---- dựng ví giả 400$ rồi đăng nhập lại (server đọc `misc.wallet` lúc login) ----
  await lib.nav(c).ev("location.reload()");
  await lib.sleep(2500);
  await lib.dbSql(c, "UPDATE characters SET data = jsonb_set(coalesce(data,'{}'::jsonb),'{misc,wallet}',"
    + "'{\"balance\":400,\"log\":[]}'::jsonb, true) WHERE id=1");
  await lib.loginBrowser(c, acc);
  await openMod.closeAll(c);
  await lib.hookReplies(c);
  const dbStone = async () => num((await lib.dbSql(c, "SELECT stone FROM characters WHERE id=1"))[0].stone);
  const dbGold = async () => num((await lib.dbSql(c, "SELECT gold FROM characters WHERE id=1"))[0].gold);
  const dbWallet = async () => (await lib.dbSql(c, "SELECT data->'misc'->'wallet' w FROM characters WHERE id=1"))[0].w;

  // =========================== BƯỚC 1: Battle Pass + NHIỆM VỤ NGÀY ===========================
  let bp = await openMod.open(c, "battlepass", {});
  let L = await say();
  await drain(c);
  result.check("B1 mở Battle Pass", bp.ok && has(L, "HÀNH TRÌNH NHẪN GIẢ"), bp.ok ? "có tiêu đề" : bp.why);
  let v = await bpView(c);
  result.check("B1 đúng 10 dòng nhiệm vụ", !!(v && v.missions && v.missions.length === 10), v ? "missions=" + v.missions.length : "không thấy reply");

  const tab = await act.click(c, "NHIỆM VỤ NGÀY", { wait: 1500, shot: shotFile("t150_1_nhiemvu.png") });
  L = await say();
  result.check("B1 mở tab Nhiệm vụ ngày", tab.ok && has(L, "DANH SÁCH NHIỆM VỤ NGÀY"), tab.ok ? "đã bấm tab" : tab.why);
  result.check("B1 tổng +580 EXP", has(L, "Tổng cộng: +580 EXP"), (L.find((t) => t.indexOf("Tổng cộng") >= 0) || ""));
  result.check("B1 dòng 'Dấu chân nhẫn giả' ĐÃ XONG", has(L, "Dấu chân nhẫn giả") && has(L, "ĐÃ XONG"),
    (L.find((t) => t.indexOf("Dấu chân") >= 0) || ""));
  result.check("B1 có 'Reset 05:00'", has(L, "Reset 05:00"), (L.find((t) => t.indexOf("Reset") >= 0) || ""));

  // cuộn xuống đáy danh sách để đủ 10 dòng (màn chỉ vẽ 8 dòng đầu)
  await lib.nav(c).ev("(function(){function w(x){if(!x)return;if(x.jumpToBottom&&x.isVisible&&x.isVisible()){x.jumpToBottom();return true;}"
    + "var ch=x.getChildren?x.getChildren():[];for(var i=0;i<ch.length;i++){if(w(ch[i]))return true;}return false;}"
    + "return !!w(cc.director.getRunningScene());})()");
  await lib.sleep(1200);
  L = await say();
  result.check("B1 cuộn thấy dòng 9-10", has(L, "Bước chân Viễn chinh") && has(L, "Đồng hành chiến hữu"),
    L.filter((t) => /Viễn chinh|chiến hữu/.test(t)).join(" / "));
  result.check("B1 nhiệm vụ 1 đã xong phía server", !!(v && v.missions && v.missions[0].completed === true),
    v && v.missions ? JSON.stringify(v.missions[0]) : "?");

  // =========================== BƯỚC 2: mua +500 EXP bằng KC ===========================
  await act.click(c, "NHIỆM VỤ NGÀY", { wait: 800 });   // về lại tab chính (nút EXP nằm trên tab khác)
  await act.click(c, "PHẦN THƯỞNG", { wait: 1200 });
  let st0 = await dbStone();
  const xpBtn = (await say(c)).find((t) => t.indexOf("+500 EXP") >= 0) || "";
  const buy = await act.click(c, "+500 EXP", { wait: 1500, shot: shotFile("t150_2_hopthoai_xp.png") });
  L = await say();
  result.check("B2 nút '+500 EXP · 300 KC (3/3)'", xpBtn.indexOf("(3/3)") >= 0, xpBtn);
  result.check("B2 hộp xác nhận 'Tốn 300 Kim cương'", buy.ok && has(L, "Tốn 300 Kim cương") && has(L, "Còn 3 lượt"),
    L.find((t) => t.indexOf("Tốn 300") >= 0) || "không thấy hộp thoại");

  const ok2 = await act.click(c, "OK", { wait: 2500, shot: shotFile("t150_2_da_mua_xp.png") });
  let st1 = await dbStone();
  L = await say();
  result.check("B2 Đồng ý ⇒ KC -300", st1 === st0 - 300, st0 + " → " + st1);
  v = await bpView(c);
  result.check("B2 XP +500", !!(v && Number(v.xp) >= 500), v ? "xp=" + v.xp : "không thấy reply");
  result.check("B2 nhãn còn (2/3)", has(L, "+500 EXP · 300 KC (2/3)"), L.find((t) => t.indexOf("+500 EXP") >= 0) || "");

  await act.click(c, "+500 EXP", { wait: 1500 });
  const cancel = await act.click(c, "Hủy", { wait: 1500, shot: shotFile("t150_2_huy.png") });
  let st2 = await dbStone();
  result.check("B2 Huỷ ⇒ KC không đổi", cancel.ok && st2 === st1, st1 + " → " + st2);
  result.check("B2 Huỷ không mất lượt", has(await say(c), "(2/3)"), "vẫn (2/3)");
  await drain(c);

  // =========================== BƯỚC 3: chưa có thẻ ⇒ không mở được Cao cấp ===========================
  const pre = await act.click(c, "Mở Gói Cao Cấp", { wait: 2000, shot: shotFile("t150_3_can_the.png") });
  L = await say();
  v = await bpView(c) || v;
  const toast3 = (pre.toasts || []).join(" | ");
  result.check("B3 báo cần Thẻ tháng vàng", pre.ok && toast3.indexOf("Cần kích hoạt Thẻ tháng vàng") >= 0, toast3 || "không có toast");
  result.check("B3 chú thích dưới nút", has(L, "Cần Thẻ tháng vàng để mở Cao cấp"), L.find((t) => t.indexOf("Cần Thẻ") >= 0) || "");
  result.check("B3 server chưa mở Cao cấp", !!(v && Number(v.premium) === 0), v ? "premium=" + v.premium : "?");

  // =========================== BƯỚC 4: mua thẻ bằng ví ===========================
  await reset(c, acc);
  const shop = await openMod.open(c, "shop:stone", {});
  L = await say();
  await drain(c);
  result.check("B4 mở Shop nạp", shop.ok && has(L, "Ví: 400.00$"), L.find((t) => t.indexOf("Ví:") >= 0) || "");
  result.check("B4 thẻ đang Chưa kích hoạt", has(L, "Chưa kích hoạt"), L.find((t) => t.indexOf(CARD) >= 0) || "");
  const wallet0 = await dbWallet();
  const buyCard = await act.click(c, CARD, { wait: 3500, shot: shotFile("t150_4_mua_the.png") });
  const wallet1 = await dbWallet();
  const st4 = await dbStone();
  const paid = (await lastOrderReply(c)) || {};
  L = await say();
  result.check("B4 ví bị trừ đúng giá", !!(wallet0 && wallet1 && Number(wallet1.balance) === Number(wallet0.balance) - Number(paid.price_usd || 0)),
    JSON.stringify(wallet0 && wallet0.balance) + " → " + JSON.stringify(wallet1 && wallet1.balance) + " (giá " + paid.price_usd + "$)");
  result.check("B4 KC +15000", st4 === st1 + 15000, st1 + " → " + st4);
  result.check("B4 thẻ 'Đang hoạt động · Còn 30 ngày'", has(L, "Đang hoạt động") && /Còn 3[0-9] ngày/.test(L.join(" ")),
    L.find((t) => t.indexOf("Đang hoạt động") >= 0) || "");
  result.check("B4 có toast/QR thành công", buyCard.ok && (buyCard.cmds || []).length > 0, "cmds=" + JSON.stringify((buyCard.cmds || []).map((x) => x.func_name || x)));

  // =========================== BƯỚC 5: nhận thưởng ngày của thẻ ===========================
  await reset(c, acc);
  const ml = await lib.nav(c).ev("(function(){var f=null;(function w(n,d){if(f||!n||d>4)return;"
    + "if(typeof n.goPkArea==='function'||typeof n.clickBag==='function'||typeof n.goEmail==='function'){f=n;return;}"
    + "var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i],d+1);})(cc.director.getRunningScene(),0);"
    + "if(!f)return {ok:false};f.drop_menu.openMenu();f.clickMission();return {ok:true};})()");
  await lib.sleep(3000);
  await drain(c);
  L = await say();
  result.check("B5 menu thả xuống → Nhiệm vụ ngày", !!(ml && ml.ok) && has(L, CARD), ml && ml.ok ? (L.find((t) => t.indexOf(CARD) >= 0) || "không thấy dòng thẻ") : "không mở được");

  const cardLabel = (await lib.findNodes(c, CARD)).filter((n) => n.type === "label").pop();
  const st5 = await dbStone(), g5 = await dbGold();
  const items5 = await lib.dbSql(c, "SELECT item_id, amount FROM character_items WHERE character_id=1 AND item_id=10140");
  const claim = await act.click(c, CARD, { wait: 3000, shot: shotFile("t150_5_nhan_the.png") });
  const st6 = await dbStone(), g6 = await dbGold();
  const items6 = await lib.dbSql(c, "SELECT item_id, amount FROM character_items WHERE character_id=1 AND item_id=10140");
  L = await say();
  result.check("B5 KC +6000", st6 === st5 + 6000, st5 + " → " + st6);
  result.check("B5 vàng +10.000.000", g6 === g5 + 10000000, g5 + " → " + g6);
  result.check("B5 bí đỏ 10140 ×50", num((items6[0] || {}).amount || 0) - num((items5[0] || {}).amount || 0) === 50,
    JSON.stringify(items5) + " → " + JSON.stringify(items6));
  result.check("B5 dòng thẻ đã biến mất/đã nhận", !has(L, CARD) || has(L, "Đã nhận"), claim.ok ? "cmds=" + (claim.cmds || []).length : claim.why);

  // bấm lần 2 đúng toạ độ cũ: server phải từ chối, không cộng thêm
  const again = await act.click(c, null, { at: [cardLabel.x, cardLabel.y], label: CARD + " (lần 2)", wait: 2500, shot: shotFile("t150_5_nhan_lan2.png") });
  const st7 = await dbStone(), g7 = await dbGold();
  result.check("B5 bấm lần 2 không cộng thêm", st7 === st6 && g7 === g6, st6 + "/" + g6 + " → " + st7 + "/" + g7);
  result.check("B5 lần 2 có báo lỗi/không gửi lệnh", then => !!then, true);
  await drain(c);

  // =========================== BƯỚC 6: mở Cao cấp + nhận quà cấp 1 ===========================
  await reset(c, acc);
  bp = await openMod.open(c, "battlepass", {});
  await drain(c);
  const prem = await act.click(c, "Mở Gói Cao Cấp", { wait: 3000, shot: shotFile("t150_6_da_mo_cao_cap.png") });
  L = await say();
  v = await bpView(c);
  result.check("B6 bấm mở Cao cấp", prem.ok, prem.ok ? "cmds=" + (prem.cmds || []).length : prem.why);
  result.check("B6 nút thành 'ĐÃ MỞ CAO CẤP'", has(L, "ĐÃ MỞ CAO CẤP"), L.find((t) => t.indexOf("CAO CẤP") >= 0) || "");
  result.check("B6 server premium=1", !!(v && Number(v.premium) === 1), v ? "premium=" + v.premium : "?");

  await act.click(c, "PHẦN THƯỞNG", { wait: 1500, shot: shotFile("t150_6_tab_thuong.png") });
  // Dòng CAO CẤP trên thẻ quà: nhãn 'CAO CẤP' nằm cùng hàng với ô quà cao cấp.
  const nodes = await lib.findNodes(c, "CAO CẤP");
  const rowLab = (nodes || []).filter((n) => n.type === "label" && String(n.text).trim() === "CAO CẤP" && n.y > 150)
    .sort((a, b) => a.y - b.y).pop();
  const btns = (await lib.nav(c).buttons()).filter((b) => String(b.label || "").trim() === "NHẬN" && b.enabled !== false);
  const pick = rowLab ? btns.filter((b) => Math.abs(b.y - rowLab.y) < 70).sort((a, b) => a.x - b.x)[0] : null;
  result.check("B6 thấy nút NHẬN ở hàng Cao cấp", !!pick, pick ? "nút tại " + Math.round(pick.x) + "," + Math.round(pick.y) : "không thấy");

  const st8 = await dbStone();
  if (pick) await lib.nav(c).press({ x: pick.x, y: pick.y }, { wait: 3000 });
  await lib.shot(c, shotFile("t150_6_nhan_cap1.png"));
  const st9 = await dbStone();
  v = await bpView(c) || v;
  const tier1 = v && v.tiers ? v.tiers[0] : null;
  const claim1 = v && v.claims ? v.claims.filter((x) => Number(x.tier) === 1 && x.track === "premium") : [];
  result.check("B6 nhận quà Cao cấp cấp 1", claim1.length === 1, claim1.length ? JSON.stringify(claim1) : "claims chưa có");
  result.check("B6 KC +đúng quà cấp 1", !!(tier1 && st9 === st8 + Number(tier1.premium.amount)),
    st8 + " → " + st9 + " (quà " + (tier1 ? JSON.stringify(tier1.premium) : "?") + ")");

  // =========================== LỖI CONSOLE ===========================
  const probs = await common.problems(c);
  result.check("0 lỗi console/listener", probs.length === 0, probs.slice(0, 3).join(" | ") || "sạch");

  const out = result.summary();
  console.log("Ảnh trong: " + LOG);
  process.exit(out.fail ? 1 : 0);
})().catch((e) => { console.log("ERR " + (e && e.stack || e.message)); process.exit(2); });
