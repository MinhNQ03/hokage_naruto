// T12u — bug #128 (major): web admin coi người chơi "online" theo CỬA SỔ 5 PHÚT trên
// `characters.online_at`, nhưng cột đó chỉ được đặt lúc Login ⇒ người chơi > 5 phút bị coi là offline,
// admin GHI THẲNG `characters.data` và không NOTIFY; lệnh kế tiếp của game ghi đè toàn bộ data ⇒ MẤT
// thay đổi của GM (nạp gói/bộ đếm nạp #118, cộng tiền, thêm đồ, ninja…).
//
// LUẬT MỚI (một luật cho mọi route admin): ONLINE = nhân vật đang có socket, nguồn sự thật là game —
// `characters.online_at` khác NULL. Game đặt lúc Login (trong transaction FOR UPDATE dòng characters),
// xoá khi socket CUỐI đóng và persist đã ghi xong, quét xoá online_at mồ côi lúc khởi động. Online ⇒
// admin chỉ xếp hàng `admin_pending_changes` + NOTIFY (game áp; nếu thật ra offline thì applyPending lúc
// Login); offline ⇒ ghi thẳng trong transaction đã khoá dòng.
//
// Kiểm:
//   A. Phiên chơi DÀI hơn 5 phút (đồng hồ giả: online_at cũ 37 phút, last_seen_at cũ):
//      admin vẫn thấy online; MỌI route (thư, tiền, đồ, Battle Pass, nạp gói) đi đường hàng đợi và
//      người chơi thấy ngay; quà nạp đầu nhận được NGAY; vàng/KC/thể lực không mất sau Login lại.
//   B. Offline thật: route ghi thẳng (hoặc xếp hàng "áp lúc Login" với route luôn xếp hàng) và Login
//      nhận đủ.
//   C. Tiến trình game CHẾT (SIGKILL) để lại `online_at`: admin vẫn không mất thay đổi (delta nằm chờ,
//      áp lúc Login); khởi động lại game quét sạch online_at mồ côi.
//   D. Đối chứng âm: luật CŨ (cửa sổ 5 phút) coi phiên 37 phút là offline, và đường ghi thẳng của bản
//      cũ bị lệnh kế tiếp của người chơi ghi đè ⇒ bộ đếm nạp mất, quà nạp đầu bị từ chối.
//   E. Một luật cho mọi file: không file admin nào còn tự đoán online theo `last_seen_at`/cửa sổ phút.
//
// Cách chạy tay (môi trường riêng của job):
//   PGDATABASE=ninja_test T12U_SCHEMA=j83 T12U_MOCK_PORT=28701 T12U_ADMIN_PORT=28790 \
//     node work/tools/tests/t12u_admin_online.js
// Trong regress: cổng/schema suy ra từ MOCK_PORT qua work/tools/ports.js (schema `t<MOCK_PORT>_t12u`).
const fs = require("fs");
const path = require("path");
const PORTS = require("../ports");
const { Harness, sql } = require("../t7b_harness");
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const H = new Harness({
  schema: process.env.T12U_SCHEMA || PORTS.schema("t12u"),
  mockPort: PORTS.mockPort(42, "T12U_MOCK_PORT"),
  adminPort: PORTS.adminPort(42, "T12U_ADMIN_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ADMIN_DIR = path.join(__dirname, "../../admin");

// Kỳ vọng đọc từ config, không chép tay số nào.
const GV = {};
for (const r of CONF.global_var) GV[r.k] = r.v_string;
const FIRST_BOX = Number(GV.FIRST_RECHARGE_ID);
const BOX_ROWS = CONF.box_drop.filter((d) => Number(d.box_id) === FIRST_BOX);
const FIELD_OF_TYPE = { 4: "gold", 5: "stone", 10: "sp" };   // BOXDROPTYPE: 4 vàng, 5 kim cương, 10 thể lực

// Luật CŨ (nguyên văn work/admin/lib/online.js trước #128): online = online_at trong cửa sổ 5 phút,
// hoặc (khi online_at NULL) last_seen_at trong 60 s. Giữ ở đây làm ĐỐI CHỨNG ÂM.
const OLD_WINDOW_MS = 5 * 60 * 1000;
const OLD_LOGIN_RACE_MS = 60 * 1000;
const ms = (v) => {
  const t = v instanceof Date ? v.getTime() : new Date(v).getTime();
  return Number.isFinite(t) ? t : 0;
};
function oldIsOnline(row, now) {
  if (!row) return false;
  const t = now || Date.now();
  const at = ms(row.online_at);
  if (at) return t - at <= OLD_WINDOW_MS;
  const seen = ms(row.last_seen_at);
  return seen > 0 && t - seen <= OLD_LOGIN_RACE_MS;
}

const charRow = async (id) => (await pg(
  "SELECT gold, stone, sp, online_at, last_seen_at, name, " +
  "(data#>>'{misc,recharge,count}')::int AS recharged, " +
  "COALESCE((data#>>'{attr,had_recharge_gift}')::int, 0) AS had_gift, " +
  "(data#>>'{misc,battlepass,xp}')::int AS bp_xp, " +
  "(data#>>'{misc}')::jsonb AS misc " +
  "FROM characters WHERE id = $1", [id]))[0] || {};

async function attrOf(ws) {
  return (await H.rpc("PlayerInfo", [], ws)).data.player_attr || {};
}
async function bagOf(ws) {
  const b = (await H.rpc("BagInfo", [], ws)).data || {};
  const out = {};
  for (const it of Object.values(b.items || {})) out[Number(it.item_id)] = Number(it.amount);
  return out;
}

async function waitRow(id, pred, label, msLimit) {
  const end = Date.now() + (msLimit || 10000);
  let last = null;
  while (Date.now() < end) {
    last = await charRow(id);
    if (pred(last)) return last;
    await sleep(100);
  }
  throw new Error("chờ " + label + " quá hạn: " + JSON.stringify(last));
}

async function waitPending(id, status, msLimit) {
  const end = Date.now() + (msLimit || 10000);
  let last = null;
  while (Date.now() < end) {
    const r = (await pg("SELECT id, status, error FROM admin_pending_changes WHERE id = $1", [id]))[0] || null;
    last = r;
    if (r && r.status === status) return r;
    await sleep(100);
  }
  throw new Error("dòng chờ " + id + " không thành " + status + ": " + JSON.stringify(last));
}

// "Đồng hồ giả": đẩy online_at + last_seen_at ra khỏi cửa sổ 5 phút của bản cũ, y như một phiên chơi
// đã mở 37 phút. DB là thứ admin đọc, nên đây là đúng thứ cần giả lập (game không làm mới online_at).
async function fakeLongSession(id, minutes) {
  await pg("UPDATE characters SET online_at = now() - ($2 || ' minutes')::interval, " +
    "last_seen_at = now() - ($2 || ' minutes')::interval WHERE id = $1", [id, String(minutes)]);
}

async function goOffline(p) {
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  for (let i = 0; i < 100; i += 1) {
    const r = await charRow(p.characterId);
    if (!r.online_at) return true;
    await sleep(100);
  }
  return false;
}

async function relogin(p) {
  const ws = await H.connect();
  const signin = await (await fetch(H.mock + "/auth?api=signin", {
    method: "POST", body: JSON.stringify([p.username, p.password]),
  })).json();
  ws.send(JSON.stringify({ func_name: "Login", params: [Number(signin[0]), signin[1], 1] }));
  const login = await H.waitFor((x) => x.func_name === "Login", "reply Login", 8000, ws);
  if (!login.data || !login.data.player_id) throw new Error("Login lỗi: " + JSON.stringify(login.error || login));
  await H.rpc("PlayerInfo", [], ws);
  p.ws = ws;
  return login;
}

const firstRecharge = async (ws) => H.rpc("ReceiveFirstRecharge", [], ws);
// Thư trong push MessageInfo: tiêu đề GM nằm trong `params.intro` = "Tiêu đề\nNội dung" (mail_store.view).
const mailIntros = (push) => ((push && push.data && push.data.messages) || []).map((m) => {
  let params = m.params || {};
  if (typeof params === "string") { try { params = JSON.parse(params); } catch (e) { params = {}; } }
  return String(params.intro || "");
});
const mailHas = (push, needle) => mailIntros(push).some((intro) => intro.indexOf(needle) >= 0);

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    await H.startAdmin();
    await H.loginAdmin();

    const pkgList = await H.api.get("/api/recharge");
    const pkg = (pkgList.body.packages || []).find((p) => p.grantable);
    H.check("console có gói nạp cấp tay được (dùng cho mọi kịch bản nạp)", !!pkg,
      pkg ? "gói " + pkg.id + " " + pkg.name : JSON.stringify(pkgList.body && pkgList.body.error));

    // ============================ A. PHIÊN CHƠI DÀI HƠN 5 PHÚT ============================
    const A = await H.playAs(1, "t12u_a");
    let a = await charRow(A.characterId);
    H.check("A1. game đặt characters.online_at ngay lúc Login (nguồn sự thật là socket)",
      !!a.online_at, JSON.stringify({ online_at: a.online_at }));
    const det0 = await H.api.get("/api/characters/" + A.characterId);
    H.check("A1. console thấy nhân vật đang online", det0.body && det0.body.character && det0.body.character.online === true,
      "online=" + (det0.body && det0.body.character && det0.body.character.online));

    await fakeLongSession(A.characterId, 37);
    a = await charRow(A.characterId);
    H.check("A2. đồng hồ giả: phiên đã mở 37 phút > cửa sổ 5 phút của bản cũ (online_at + last_seen_at cũ)",
      Date.now() - ms(a.online_at) > 37 * 60 * 1000 - 5000, "online_at=" + a.online_at);
    const det1 = await H.api.get("/api/characters/" + A.characterId);
    H.check("A2. phiên chơi dài vẫn được console coi là ĐANG online (bản cũ: Offline ⇒ bug #128)",
      det1.body.character.online === true, "online=" + det1.body.character.online + ", last_seen=" + a.last_seen_at);
    const accList = await H.api.get("/api/accounts?q=" + encodeURIComponent(A.username));
    const card = ((accList.body.accounts || [])[0] || { characters: [] }).characters.find((c) => Number(c.id) === A.characterId);
    H.check("A2b. thẻ nhân vật ở DANH SÁCH tài khoản cũng hiện Đang online (cùng một luật, không đoán theo giờ)",
      !!card && card.online === true, JSON.stringify(card && { id: card.id, online: card.online }));

    // --- route Hộp thư: báo online + đẩy MessageInfo ngay, không cần Login lại ---
    const mailSend = await H.api.post("/api/mail/send", {
      character_id: A.characterId, title: "T12u: thư cho phiên chơi dài", body: "Kiểm #128",
      days: 7, reason: "T12u kiểm đường online",
    });
    H.check("A3. Hộp thư: console đếm đúng 1 người nhận đang online (dù phiên > 5 phút)",
      mailSend.status === 200 && mailSend.body.online === 1, JSON.stringify(mailSend.body && { online: mailSend.body.online, sent: mailSend.body.sent }));
    let mailPush = null;
    try { mailPush = await H.waitFor((p) => p.func_name === "MessageInfo", "push MessageInfo", 8000, A.ws); }
    catch (e) { /* bỏ, kiểm dưới */ }
    H.check("A3. người chơi nhận push MessageInfo NGAY trong phiên đang chơi (không phải đăng nhập lại)",
      !!mailPush && mailHas(mailPush, "Kiểm #128"),
      mailPush ? "messages=" + mailPush.data.messages.length + " intros=" + JSON.stringify(mailIntros(mailPush)) : "không nhận được");

    // --- route Tiền & Thể lực ---
    const goldA0 = Number(a.gold);
    const adj = await H.api.post("/api/characters/" + A.characterId + "/adjust", {
      gold: 5000, reason: "T12u: cộng vàng cho phiên chơi dài",
    });
    H.check("A4. Tiền & Thể lực: phiên > 5 phút -> mode=queued (không ghi thẳng DB)",
      adj.status === 200 && adj.body.mode === "queued", "status=" + adj.status + " mode=" + (adj.body && adj.body.mode));
    let attrPush = null;
    try {
      attrPush = await H.waitFor((p) => p.func_name === "PlayerAttr" && p.data && Number(p.data.gold) === goldA0 + 5000,
        "PlayerAttr gold+5000", 8000, A.ws);
    } catch (e) { /* bỏ */ }
    H.check("A4. HUD nhận PlayerAttr vàng +5.000 NGAY (không cần đăng nhập lại)",
      !!attrPush, attrPush ? "gold=" + attrPush.data.gold : "không nhận được push");
    a = await waitRow(A.characterId, (r) => Number(r.gold) === goldA0 + 5000, "DB gold +5000");
    H.check("A4. DB giữ +5.000 vàng (game tự ghi sau khi áp delta)", Number(a.gold) === goldA0 + 5000, "gold=" + a.gold);

    // --- route Thêm / bớt đồ & ninja ---
    const cat = await H.api.get("/api/catalog?kind=item&q=keo&limit=5");
    const itemId = Number((cat.body.rows || [])[0] && cat.body.rows[0].id) || 10210;
    const bagA0 = await bagOf(A.ws);
    const bagAdd = await H.api.post("/api/characters/" + A.characterId + "/bag", {
      kind: "item", ref_id: itemId, delta: 3, reason: "T12u: thêm đồ cho phiên chơi dài",
    });
    H.check("A5. Đồ & ninja: phiên > 5 phút -> mode=queued + NOTIFY (game áp, không ghi thẳng túi)",
      bagAdd.status === 200 && bagAdd.body.mode === "queued" && Number(bagAdd.body.change.pending_id) > 0,
      JSON.stringify(bagAdd.body && (bagAdd.body.error || { mode: bagAdd.body.mode })));
    await waitPending(Number(bagAdd.body.change.pending_id), "applied");
    const bagA1 = await bagOf(A.ws);
    H.check("A5. túi trong phiên đang chơi có thêm ×3 (áp ngay bằng hàm của game)",
      Number(bagA1[itemId] || 0) === Number(bagA0[itemId] || 0) + 3,
      itemId + ": " + Number(bagA0[itemId] || 0) + " -> " + Number(bagA1[itemId] || 0));

    // --- route Quà Battle Pass ---
    const bp = await H.api.post("/api/battlepass/grant", {
      character_id: A.characterId, xp: 100, reason: "T12u: cấp XP Battle Pass cho phiên chơi dài",
    });
    H.check("A6. Battle Pass: phiên > 5 phút -> mode=queued", bp.status === 200 && bp.body.mode === "queued",
      "status=" + bp.status + " mode=" + (bp.body && bp.body.mode));
    if (bp.body && bp.body.changes && bp.body.changes[0]) await waitPending(Number(bp.body.changes[0].pending_id), "applied");
    a = await waitRow(A.characterId, (r) => Number(r.bp_xp) === 100, "DB battlepass xp=100");
    H.check("A6. DB battlepass.xp = 100 (game ghi trong state đang chạy)", Number(a.bp_xp) === 100, "xp=" + a.bp_xp);

    // --- route Nạp & các gói: bộ đếm nạp (#118) + thư GM + quà nạp đầu ---
    const grant = await H.api.post("/api/recharge/grant", {
      package_id: pkg.id, character_id: A.characterId, reason: "T12u: nạp gói cho phiên chơi dài",
    });
    H.check("A7. Nạp gói: console thấy ĐANG online và xếp hàng delta 'recharge' (bản cũ: ghi thẳng ⇒ mất)",
      grant.status === 200 && grant.body.character.online === true && grant.body.recharge.mode === "queued",
      JSON.stringify(grant.body && (grant.body.error || { online: grant.body.character.online, recharge: grant.body.recharge })));
    if (grant.body && grant.body.recharge && grant.body.recharge.pending_id) {
      await waitPending(Number(grant.body.recharge.pending_id), "applied");
    }
    a = await waitRow(A.characterId, (r) => Number(r.recharged) === 1, "misc.recharge.count = 1");
    H.check("A7. bộ đếm nạp vào state đang chạy: DB misc.recharge.count = 1 (không bị lệnh sau ghi đè)",
      Number(a.recharged) === 1, "count=" + a.recharged);
    let rechargeMailPush = null;
    try { rechargeMailPush = await H.waitFor((p) => p.func_name === "MessageInfo", "push thư nạp", 8000, A.ws); }
    catch (e) { /* bỏ */ }
    H.check("A7. thư GM kèm kim cương của gói tới NGAY trong phiên (không chờ Login lại)",
      !!rechargeMailPush && mailHas(rechargeMailPush, "T12u: nạp gói"),
      rechargeMailPush ? "messages=" + rechargeMailPush.data.messages.length + " intros=" + JSON.stringify(mailIntros(rechargeMailPush)) : "không nhận được");

    const beforeGift = await attrOf(A.ws);
    const gift = await firstRecharge(A.ws);
    H.check("A8. quà nạp đầu NHẬN ĐƯỢC NGAY trong phiên đang chơi (bug #128 làm bị từ chối)",
      !gift.error, JSON.stringify(gift.error || "ok"));
    let wantGold = 0, wantSp = 0, wantStone = 0;
    for (const r of BOX_ROWS) {
      const t = FIELD_OF_TYPE[Number(r.type)];
      if (t === "gold") wantGold += Number(r.amount) || 1;
      if (t === "sp") wantSp += Number(r.amount) || 1;
      if (t === "stone") wantStone += Number(r.amount) || 1;
    }
    const afterGift = await attrOf(A.ws);
    H.check("A8. HUD cộng đúng quà nạp đầu ngay (vàng +" + wantGold + ", thể lực +" + wantSp + ", KC +" + wantStone + ")",
      Number(afterGift.gold) - Number(beforeGift.gold) === wantGold &&
      Number(afterGift.sp) - Number(beforeGift.sp) === wantSp &&
      Number(afterGift.stone) - Number(beforeGift.stone) === wantStone,
      beforeGift.gold + "→" + afterGift.gold + ", " + beforeGift.sp + "→" + afterGift.sp + ", " + beforeGift.stone + "→" + afterGift.stone);
    a = await waitRow(A.characterId, (r) => Number(r.gold) === Number(afterGift.gold) && Number(r.had_gift) === 1,
      "DB vàng + had_recharge_gift=1");
    H.check("A8. DB cũng ghi đúng (game tự ghi + ledger), had_recharge_gift = 1",
      Number(a.gold) === Number(afterGift.gold) && Number(a.had_gift) === 1, "gold=" + a.gold + " had=" + a.had_gift);

    // --- không mất sau Login lại ---
    H.check("A9. đóng socket -> game xoá online_at (không còn cửa sổ đoán)", await goOffline(A));
    const offDet = await H.api.get("/api/characters/" + A.characterId);
    H.check("A9. console thấy Offline ngay sau khi socket cuối đóng", offDet.body.character.online === false,
      "online=" + offDet.body.character.online);
    await relogin(A);
    const infoAfter = await attrOf(A.ws);
    a = await charRow(A.characterId);
    H.check("A10. Login lại: vàng/KC/thể lực + quà nạp đầu KHÔNG mất (state DB = HUD)",
      Number(infoAfter.gold) === Number(afterGift.gold) && Number(infoAfter.stone) === Number(afterGift.stone) &&
      Number(infoAfter.sp) === Number(afterGift.sp) && Number(a.gold) === Number(afterGift.gold),
      "HUD gold=" + infoAfter.gold + ", DB gold=" + a.gold);
    H.check("A10. bộ đếm nạp vẫn 1 sau Login lại (không mất do game ghi đè)", Number(a.recharged) === 1, "count=" + a.recharged);
    const gift2 = await firstRecharge(A.ws);
    H.check("A10. bấm nhận quà nạp đầu lần 2 -> bị từ chối 'đã nhận' (đúng 1 lần)",
      !!gift2.error && Number(gift2.error.code) === 40004, JSON.stringify(gift2.error || "ok"));

    // ============================ B. OFFLINE THẬT ⇒ ÁP ĐÚNG LÚC LOGIN ============================
    const B = await H.playAs(1, "t12u_b");
    await goOffline(B);
    await sleep(300);
    const b0 = await charRow(B.characterId);
    const detB = await H.api.get("/api/characters/" + B.characterId);
    H.check("B1. offline thật: online_at NULL + console thấy Offline",
      !b0.online_at && detB.body.character.online === false,
      "online_at=" + b0.online_at + " online=" + detB.body.character.online);
    const goldB0 = Number(b0.gold);
    const adjB = await H.api.post("/api/characters/" + B.characterId + "/adjust", { gold: 7000, reason: "T12u: cộng vàng khi offline" });
    H.check("B2. offline: Tiền & Thể lực ghi THẲNG trong transaction khoá dòng (mode=direct)",
      adjB.status === 200 && adjB.body.mode === "direct", "mode=" + (adjB.body && adjB.body.mode));
    const bG = await charRow(B.characterId);
    H.check("B2. DB có +7.000 vàng ngay (không cần Login)", Number(bG.gold) === goldB0 + 7000, goldB0 + " -> " + bG.gold);
    const bpB = await H.api.post("/api/battlepass/grant", { character_id: B.characterId, xp: 50, reason: "T12u: BP khi offline" });
    H.check("B3. offline: Battle Pass ghi thẳng jsonb (mode=direct)", bpB.status === 200 && bpB.body.mode === "direct",
      "mode=" + (bpB.body && bpB.body.mode));
    const bagB = await H.api.post("/api/characters/" + B.characterId + "/bag", {
      kind: "item", ref_id: itemId, delta: 2, reason: "T12u: thêm đồ khi offline",
    });
    H.check("B3. offline: Đồ & ninja xếp hàng 'áp lúc Login' (on-login)", bagB.status === 200 && bagB.body.mode === "on-login",
      "mode=" + (bagB.body && bagB.body.mode));
    const grantB = await H.api.post("/api/recharge/grant", { package_id: pkg.id, character_id: B.characterId, reason: "T12u: nạp gói khi offline" });
    H.check("B4. offline: nạp gói ghi thẳng bộ đếm nạp (mode=direct, không có pending)",
      grantB.status === 200 && grantB.body.recharge.mode === "direct" && !grantB.body.recharge.pending_id,
      JSON.stringify(grantB.body && grantB.body.recharge));
    const bAfterDirect = await charRow(B.characterId);
    H.check("B4. DB misc.recharge.count = 1 ngay khi offline (quà nạp đầu đọc được)", Number(bAfterDirect.recharged) === 1,
      "count=" + bAfterDirect.recharged);
    await relogin(B);
    const infoB = await attrOf(B.ws);
    const bLogin = await charRow(B.characterId);
    const bagBLogin = await bagOf(B.ws);
    H.check("B5. Login: nhận đủ vàng +7.000 (ghi thẳng lúc offline) và bộ đếm nạp vẫn 1",
      Number(infoB.gold) === goldB0 + 7000 && Number(bLogin.recharged) === 1,
      "gold=" + infoB.gold + " count=" + bLogin.recharged);
    H.check("B5. Login: món xếp hàng lúc offline đã được áp (db.tools/items)",
      Number(bagBLogin[itemId] || 0) >= 2, itemId + "=" + Number(bagBLogin[itemId] || 0));
    const giftB = await firstRecharge(B.ws);
    H.check("B6. Login: quà nạp đầu nhận được NGAY (bộ đếm nạp còn nguyên sau khi game nạp state)",
      !giftB.error, JSON.stringify(giftB.error || "ok"));

    // ============================ C. TIẾN TRÌNH GAME CHẾT ĐỂ LẠI online_at ============================
    const C = await H.playAs(1, "t12u_c");
    await fakeLongSession(C.characterId, 12);
    const beforeDeath = await charRow(C.characterId);
    const goldC0 = Number(beforeDeath.gold);
    // SIGKILL: không có đường đóng socket nào chạy ⇒ online_at còn nguyên (đúng hiện tượng thật).
    await new Promise((r) => {
      const child = H.mockSvc.child;
      child.on("exit", () => r());
      child.kill("SIGKILL");
    });
    H.mockSvc = null;
    await sleep(300);
    const orphan = await charRow(C.characterId);
    H.check("C1. game chết (SIGKILL) để lại characters.online_at mồ côi", !!orphan.online_at, "online_at=" + orphan.online_at);
    const adjC = await H.api.post("/api/characters/" + C.characterId + "/adjust", {
      gold: 9000, reason: "T12u: cộng vàng khi tiến trình game đã chết",
    });
    H.check("C2. admin KHÔNG dám ghi thẳng (vẫn thấy online) -> mode=queued, thay đổi nằm chờ",
      adjC.status === 200 && adjC.body.mode === "queued", "mode=" + (adjC.body && adjC.body.mode));
    const cQueued = await charRow(C.characterId);
    H.check("C2. DB chưa đổi vàng (không ghi thẳng khi chưa chắc không có phiên)", Number(cQueued.gold) === goldC0,
      goldC0 + " -> " + cQueued.gold);
    await H.startMock();
    const swept = await waitRow(C.characterId, (r) => !r.online_at, "quét online_at mồ côi lúc khởi động");
    H.check("C3. khởi động lại game: online_at mồ côi bị quét sạch (sweepOrphans)", !swept.online_at,
      "online_at=" + swept.online_at + " | log: " +
      (H.mockSvc.logs.join("").match(/dọn \d+ dòng online_at mồ côi[^\n]*/) || ["(không thấy log)"])[0]);
    await relogin(C);
    const infoC = await attrOf(C.ws);
    const cAfter = await waitRow(C.characterId, (r) => Number(r.gold) === goldC0 + 9000, "áp delta lúc Login");
    H.check("C4. Login lại: delta chờ của admin được áp (không mất thay đổi dù tiến trình đã chết)",
      Number(cAfter.gold) === goldC0 + 9000 && Number(infoC.gold) === goldC0 + 9000,
      "gold=" + cAfter.gold + " (chờ " + goldC0 + " + 9000)");
    if (adjC.body.changes && adjC.body.changes[0]) {
      const done = (await pg("SELECT status FROM admin_pending_changes WHERE id = $1", [Number(adjC.body.changes[0].pending_id)]))[0];
      H.check("C4. dòng admin_pending của kịch bản C được đánh dấu applied", done && done.status === "applied", JSON.stringify(done));
    }

    // ============================ D. ĐỐI CHỨNG ÂM — LUẬT CŨ + ĐƯỜNG GHI THẲNG CŨ ============================
    const D = await H.playAs(1, "t12u_d");
    await fakeLongSession(D.characterId, 37);
    const dRow = await charRow(D.characterId);
    H.check("D1. đối chứng âm: luật CŨ coi phiên 37 phút là OFFLINE (⇒ bản cũ ghi thẳng, đúng bug #128)",
      oldIsOnline(dRow) === false, "oldIsOnline=" + oldIsOnline(dRow) + ", online_at=" + dRow.online_at);
    H.check("D1. luật MỚI coi cùng dòng đó là ONLINE (chỉ dựa vào online_at khác NULL)",
      require(path.join(ADMIN_DIR, "lib/online")).decide(dRow).online === true, "online_at=" + dRow.online_at);
    // Nguyên văn nhánh ghi thẳng của bản cũ (admin/api/recharge.js): UPDATE characters.data, KHÔNG NOTIFY.
    await pg(
      `UPDATE characters
          SET data = jsonb_set(jsonb_set(COALESCE(data, '{}'::jsonb), '{misc}', COALESCE(data->'misc', '{}'::jsonb), true),
                               '{misc,recharge}',
                               jsonb_build_object('count', COALESCE((data#>>'{misc,recharge,count}')::int, 0) + 1), true)
        WHERE id = $1`, [D.characterId]);
    const dDirect = await charRow(D.characterId);
    H.check("D2. đường ghi thẳng cũ đặt được misc.recharge.count = 1 trong DB", Number(dDirect.recharged) === 1,
      "count=" + dDirect.recharged);
    // Lệnh kế tiếp của NGƯỜI CHƠI: game ghi LẠI TOÀN BỘ state RAM xuống characters.data.
    await H.rpc("SetLastGuide", [13], D.ws);
    const dLost = await waitRow(D.characterId, (r) => r.recharged === null, "bộ đếm nạp bị ghi đè", 8000)
      .catch(() => charRow(D.characterId));
    H.check("D2. đối chứng âm: lệnh kế tiếp của người chơi GHI ĐÈ mất bộ đếm nạp (count = NULL) — đúng cơ chế mất dữ liệu #128",
      dLost.recharged === null || dLost.recharged === undefined,
      "count=" + JSON.stringify(dLost.recharged));
    const giftD = await firstRecharge(D.ws);
    H.check("D3. đối chứng âm: sau khi bị ghi đè, quà nạp đầu bị TỪ CHỐI (code cũ FAIL)",
      !!giftD.error && Number(giftD.error.code) === 40007, JSON.stringify(giftD.error || "ok"));

    // ============================ E. MỘT LUẬT CHO MỌI FILE ADMIN ============================
    const rules = [
      ["api/adjust.js", "decide("],
      ["api/recharge.js", "decide("],
      ["api/battlepass.js", "decide("],
      ["api/mail.js", "isOnline("],
      ["lib/character-view.js", "isOnline("],
    ];
    for (const [file, token] of rules) {
      const src = fs.readFileSync(path.join(ADMIN_DIR, file), "utf8");
      H.check("E1. " + file + " dùng chung luật online của lib/online.js (" + token + ")",
        /require\("(\.\.\/)?(\.\/)?lib\/online"\)|require\("\.\/online"\)/.test(src) && src.indexOf(token) >= 0);
    }
    const apiFiles = fs.readdirSync(path.join(ADMIN_DIR, "api")).filter((f) => f.endsWith(".js"));
    const timeGuess = [];
    for (const f of apiFiles) {
      const src = fs.readFileSync(path.join(ADMIN_DIR, "api", f), "utf8");
      if (/last_seen_at\s*>\s*now\(\)\s*-/.test(src) || /'5 minutes'/.test(src) || /ONLINE_WINDOW/.test(src)) {
        timeGuess.push("api/" + f);
      }
    }
    H.check("E2. KHÔNG file admin nào còn đoán online theo thời gian (last_seen_at/cửa sổ phút)",
      timeGuess.length === 0, timeGuess.join(", ") || "0 file");
    const overview = fs.readFileSync(path.join(ADMIN_DIR, "api/overview.js"), "utf8");
    H.check("E3. bảng Tổng quan đếm online bằng online_at IS NOT NULL (không đếm last_seen_at)",
      /count\(\*\)\s*FROM characters\s+WHERE online_at IS NOT NULL/.test(overview) && !/WHERE\s+last_seen_at\s*>/.test(overview));
    let reimpl = 0;
    for (const dir of ["api", "lib"]) {
      for (const f of fs.readdirSync(path.join(ADMIN_DIR, dir)).filter((x) => x.endsWith(".js"))) {
        const src = fs.readFileSync(path.join(ADMIN_DIR, dir, f), "utf8");
        if (/function\s+isOnline/.test(src)) reimpl += 1;
      }
    }
    H.check("E4. chỉ MỘT hàm quyết định online trong toàn bộ console (lib/online.js)", reimpl === 1,
      "số định nghĩa isOnline=" + reimpl);
    const onlineSrc = fs.readFileSync(path.join(ADMIN_DIR, "lib/online.js"), "utf8");
    H.check("E5. không còn cửa sổ thời gian/đoán theo last_seen_at trong luật online",
      !/WINDOW_MS|ONLINE_WINDOW_MIN|LOGIN_RACE_MS|last_seen_at/.test(onlineSrc.replace(/^\s*\/\/.*$/gm, "")),
      "luật = online_at khác NULL");
  } catch (e) {
    H.check("test chạy hết (không throw)", false, e.message + "\n" + (e.stack || "").split("\n").slice(1, 3).join(" "));
  } finally {
    await H.finish();
  }
})();
