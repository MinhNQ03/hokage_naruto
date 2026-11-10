// T12h — QUÀ NẠP ĐẦU (bug #118): chỉ trao khi nhân vật ĐÃ CÓ ít nhất một lần nạp THÀNH CÔNG.
//
// Người chơi báo: "tài khoản nào cũng nhận được quà nạp đầu dù CHƯA nạp". Gốc: claimFirst()
// (server/recharge_gifts.js) chỉ kiểm `had_recharge_gift` (đã nhận chưa). Client không kiểm được
// (GiftView.js:117-134 luôn cho bấm "Nhận" rồi để server quyết), nên luật nằm ở server.
//
// Nguồn "đã nạp" = bộ đếm nạp THẬT `misc.recharge.count` của nhân vật, ghi DUY NHẤT ở chỗ ghi nhận
// nạp thành công (admin/api/recharge.js khi đơn nạp thành 'paid'); KHÔNG dùng vip_exp/vip_lv.
// Test chạy đúng đường hệ thống dùng: đăng ký tài khoản thật -> Login WS -> admin console cấp một gói
// nạp (gói "kim cương" — loại duy nhất cấp tay được) -> game áp delta vào state -> nhận quà.
//
// Kiểm:
//   (1) tài khoản mới CHƯA nạp: ReceiveFirstRecharge lỗi tiếng Việt, không trao gì, had_recharge_gift = 0,
//       DailyGet FIRST_RECHARGE = 0;
//   (2) nạp một gói THẬT qua console: nhận được ĐÚNG 1 lần, đủ mọi dòng rương box_drop[FIRST_RECHARGE_ID];
//   (3) nhận lần 2 = lỗi "đã nhận", không trao thêm;
//   (4) nhân vật OFFLINE: admin ghi thẳng DB (mode direct), Login lại vẫn nhận được (cùng một luật);
//   (5) J133: quà VIP KHÔNG còn đòi quà nạp đầu trước — tài khoản mới (vip INIT_VIP=8, quà nạp đầu
//       CHƯA nhận) nhận được bậc 5; nhận lại bị từ chối.
//
// Cách chạy tay (cổng/schema riêng của job):
//   PGDATABASE=ninja_test T12H_SCHEMA=j98 T12H_MOCK_PORT=13461 T12H_ADMIN_PORT=13462 \
//     node work/tools/tests/t12h_first_recharge.js
// Trong regress: cổng suy ra từ MOCK_PORT qua work/tools/ports.js, schema `t<MOCK_PORT>_t12h`.
const path = require("path");
const PORTS = require("../ports");
const { Harness, sql } = require("../t7b_harness");
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const H = new Harness({
  schema: process.env.T12H_SCHEMA || PORTS.schema("t12h"),
  mockPort: PORTS.mockPort(41, "T12H_MOCK_PORT"),
  adminPort: PORTS.adminPort(41, "T12H_ADMIN_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Kỳ vọng đọc từ config, không chép tay số nào.
const GV = {};
for (const r of CONF.global_var) GV[r.k] = r.v_string;
const FIRST_BOX = Number(GV.FIRST_RECHARGE_ID);
const BOX_ROWS = CONF.box_drop.filter((d) => Number(d.box_id) === FIRST_BOX);
const FIELD_OF_TYPE = { 4: "gold", 5: "stone", 10: "sp" };   // BOXDROPTYPE: 4 vàng, 5 kim cương, 10 thể lực

const attrOf = async (ws) => (await H.rpc("PlayerInfo", [], ws)).data.player_attr || {};
const bagOf = async (ws) => {
  const b = (await H.rpc("BagInfo", [], ws)).data || {};
  const out = {};
  for (const it of Object.values(b.items || {})) out[Number(it.item_id)] = Number(it.amount);
  return out;
};
const dailyOf = async (ws, key) => Number((await H.rpc("DailyGet", [key], ws)).data.value);
// Thực trạng trong DB (nguồn bền): cờ đã nhận + bộ đếm nạp.
const dbRow = async (id) => (await pg(
  "SELECT gold, stone, sp, (data#>>'{attr,had_recharge_gift}')::int AS had, (data#>>'{misc,recharge,count}')::int AS recharged FROM characters WHERE id = $1",
  [id]))[0] || {};
async function relogin(p) {
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  const login = await H.waitFor((x) => x.func_name === "Login", "reply Login", 8000, ws);
  if (!login.data || !login.data.player_id) throw new Error("Login lỗi: " + JSON.stringify(login.error || login));
  await H.rpc("PlayerInfo", [], ws);
  p.ws = ws;
  return login;
}
// Đóng socket rồi chờ game xoá `characters.online_at` (dấu hiệu nhân vật offline).
async function goOffline(p) {
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  for (let i = 0; i < 100; i += 1) {
    const r = await pg("SELECT online_at FROM characters WHERE id = $1", [p.characterId]);
    if (r[0] && !r[0].online_at) break;
    await sleep(100);
  }
  // T12u: OFFLINE ⇔ characters.online_at NULL (game xoá sau khi lần ghi cuối của phiên xuống DB), nên
  // online_at NULL là đủ. Vẫn chờ lượt ghi "Disconnect" xong rồi đọc lại cho chắc (không đoán theo giờ).
  for (let i = 0; i < 10; i += 1) {
    await sleep(200);
    const r = await pg("SELECT online_at FROM characters WHERE id = $1", [p.characterId]);
    if (r[0] && !r[0].online_at) return true;
  }
  return false;
}

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    await H.startAdmin();
    await H.loginAdmin();
    const player = await H.playAs(1, "t12h");

    // ============ (1) TÀI KHOẢN MỚI — CHƯA NẠP ============
    const a0 = await attrOf(player.ws);
    const b0 = await bagOf(player.ws);
    const deny = await H.rpc("ReceiveFirstRecharge", [], player.ws);
    const a1 = await attrOf(player.ws);
    const b1 = await bagOf(player.ws);
    H.check("(1) chưa nạp: ReceiveFirstRecharge bị TỪ CHỐI, câu tiếng Việt nêu đúng lý do (qua server/errors.js)",
      !!deny.error && /nạp lần đầu/.test(String(deny.error.msg || "")) && Number(deny.error.code) === 40007,
      JSON.stringify(deny.error || deny.data));
    H.check("(1) chưa nạp: KHÔNG trao gì (vàng / kim cương / thể lực không đổi)",
      Number(a1.gold) === Number(a0.gold) && Number(a1.stone) === Number(a0.stone) && Number(a1.sp) === Number(a0.sp),
      "vàng " + a0.gold + "→" + a1.gold + ", KC " + a0.stone + "→" + a1.stone + ", thể lực " + a0.sp + "→" + a1.sp);
    const boxItemIds = BOX_ROWS.map((r) => Number(r.item_id)).filter(Boolean);
    H.check("(1) chưa nạp: KHÔNG có món nào của rương " + FIRST_BOX + " vào túi (hồn " + boxItemIds.join(",") + ")",
      boxItemIds.every((id) => Number(b1[id] || 0) === Number(b0[id] || 0)),
      boxItemIds.map((id) => id + " " + (b0[id] || 0) + "→" + (b1[id] || 0)).join(" · "));
    H.check("(1) chưa nạp: had_recharge_gift vẫn 0 (PlayerAttr + DB)",
      Number(a1.had_recharge_gift) === 0 && Number((await dbRow(player.characterId)).had || 0) === 0,
      "PlayerAttr=" + a1.had_recharge_gift + ", DB=" + (await dbRow(player.characterId)).had);
    H.check("(1) chưa nạp: DailyGet FIRST_RECHARGE = 0 (icon quà nạp đầu vẫn sáng, không giả 'đã nhận')",
      (await dailyOf(player.ws, "FIRST_RECHARGE")) === 0, "");

    // ============ (2) NẠP MỘT GÓI THẬT QUA CONSOLE ============
    const list = await H.api.get("/api/recharge");
    const pkg = (list.body.packages || []).find((p) => p.grantable);
    H.check("(2) console có gói nạp cấp tay được (goods_drop toàn kim cương)", !!pkg,
      pkg ? "gói " + pkg.id + " " + pkg.name + " (+" + pkg.stone + " KC)" : JSON.stringify(list.body && list.body.error));
    const grant = await H.api.post("/api/recharge/grant", {
      package_id: pkg.id, character_id: player.characterId, reason: "T12h: kiểm quà nạp đầu",
    });
    H.check("(2) admin cấp gói nạp -> 200, đơn 'paid', bộ đếm nạp xếp hàng cho game (nhân vật online)",
      grant.status === 200 && grant.body.order.status === "paid" && grant.body.recharge.mode === "queued" &&
      Number(grant.body.recharge.pending_id) > 0,
      JSON.stringify(grant.body.error || { order: grant.body.order, recharge: grant.body.recharge }));
    let applied = null;
    for (let i = 0; i < 100; i += 1) {
      const r = await pg("SELECT status, error FROM admin_pending_changes WHERE id = $1", [Number(grant.body.recharge.pending_id)]);
      applied = r[0] || null;
      if (applied && applied.status !== "pending") break;
      await sleep(100);
    }
    H.check("(2) game áp bộ đếm nạp vào state đang chạy (hàng đợi 'applied', không 'rejected')",
      !!applied && applied.status === "applied", JSON.stringify(applied));
    H.check("(2) bộ đếm nạp trong DB = 1 (misc.recharge.count)", Number((await dbRow(player.characterId)).recharged) === 1,
      "DB=" + (await dbRow(player.characterId)).recharged);

    const g0 = await attrOf(player.ws);
    const p0 = await bagOf(player.ws);
    const first = await H.rpc("ReceiveFirstRecharge", [], player.ws);
    const g1 = await attrOf(player.ws);
    const p1 = await bagOf(player.ws);
    H.check("(2) sau khi nạp: ReceiveFirstRecharge THÀNH CÔNG (trao quà nạp đầu)",
      !first.error, JSON.stringify(first.error || "ok"));
    const got = [];
    let allOk = true;
    for (const r of BOX_ROWS) {
      const want = Number(r.amount) || 1;
      const field = FIELD_OF_TYPE[Number(r.type)];
      const before = field ? Number(g0[field]) : Number(p0[Number(r.item_id)] || 0);
      const after = field ? Number(g1[field]) : Number(p1[Number(r.item_id)] || 0);
      const ok = after - before === want;
      if (!ok) allOk = false;
      got.push("type" + r.type + " " + (field || r.item_id) + " " + before + "→" + after + (ok ? "" : " (cần +" + want + ")"));
    }
    H.check("(2) quà nạp đầu trao ĐỦ mọi dòng box_drop[" + FIRST_BOX + "] (" + BOX_ROWS.length + " dòng)", allOk, got.join(" · "));
    H.check("(2) had_recharge_gift = 1 (PlayerAttr + DB) và DailyGet FIRST_RECHARGE = 1",
      Number(g1.had_recharge_gift) === 1 && Number((await dbRow(player.characterId)).had) === 1 &&
      (await dailyOf(player.ws, "FIRST_RECHARGE")) === 1,
      "PlayerAttr=" + g1.had_recharge_gift + ", DB=" + (await dbRow(player.characterId)).had);

    // ============ (3) NHẬN LẦN 2 ============
    const h0 = await attrOf(player.ws);
    const q0 = await bagOf(player.ws);
    const again = await H.rpc("ReceiveFirstRecharge", [], player.ws);
    const h1 = await attrOf(player.ws);
    const q1 = await bagOf(player.ws);
    H.check("(3) nhận quà nạp đầu lần 2 = lỗi 'đã nhận', không trao thêm (không nhân đôi phần thưởng)",
      !!again.error && /đã nhận/.test(String(again.error.msg || "")) &&
      Number(h1.gold) === Number(h0.gold) && Number(h1.stone) === Number(h0.stone) &&
      boxItemIds.every((id) => Number(q1[id] || 0) === Number(q0[id] || 0)),
      JSON.stringify(again.error || "không có lỗi!"));

    // ============ (4) NẠP KHI NHÂN VẬT OFFLINE ============
    const off = await H.playAs(1, "t12h_off");
    H.check("(4) tài khoản thứ hai: chưa nạp thì cũng bị từ chối (luật áp cho mọi tài khoản)",
      !!(await H.rpc("ReceiveFirstRecharge", [], off.ws)).error, "");
    await goOffline(off);
    const grantOff = await H.api.post("/api/recharge/grant", {
      package_id: pkg.id, character_id: off.characterId, reason: "T12h: nạp lúc nhân vật offline",
    });
    H.check("(4) nhân vật offline: admin ghi thẳng DB (mode direct), không xếp hàng",
      grantOff.status === 200 && grantOff.body.recharge.mode === "direct" && !grantOff.body.recharge.pending_id,
      JSON.stringify(grantOff.body.error || grantOff.body.recharge));
    H.check("(4) nhân vật offline: bộ đếm nạp trong DB = 1", Number((await dbRow(off.characterId)).recharged) === 1,
      "DB=" + (await dbRow(off.characterId)).recharged);
    await relogin(off);
    const oa0 = await attrOf(off.ws);
    const offFirst = await H.rpc("ReceiveFirstRecharge", [], off.ws);
    const oa1 = await attrOf(off.ws);
    H.check("(4) Login lại: nhận được quà nạp đầu (vàng +" +
      BOX_ROWS.filter((r) => Number(r.type) === 4).reduce((a, r) => a + Number(r.amount), 0) + ")",
      !offFirst.error && Number(oa1.gold) - Number(oa0.gold) ===
        BOX_ROWS.filter((r) => Number(r.type) === 4).reduce((a, r) => a + Number(r.amount), 0),
      JSON.stringify(offFirst.error || ("vàng " + oa0.gold + "→" + oa1.gold)));

    // ============ (5) QUÀ VIP KHÔNG CÒN ĐÒI QUÀ NẠP ĐẦU (J133) ============
    // Người dùng chốt 10/11: lần mở đầu phiên hiện quà VIP dù quà nạp đầu chưa nhận ⇒ server bỏ điều
    // kiện hadFirst. Tài khoản mới có vip_lv = INIT_VIP (8) nên nhận được bậc 5; nhận lại vẫn bị từ chối.
    const vipOnNew = await H.playAs(1, "t12h_vip");
    const vipNoFirst = await H.rpc("ReceiveVipGiftBag", [5], vipOnNew.ws);
    H.check("(5) J133: nhận bậc 5 KHÔNG còn đòi quà nạp đầu trước (tài khoản mới, first chưa nhận)",
      !vipNoFirst.error, JSON.stringify(vipNoFirst.error || "không có lỗi"));
    const vipAgain = await H.rpc("ReceiveVipGiftBag", [5], vipOnNew.ws);
    H.check("(5) nhận LẠI bậc 5 = BỊ TỪ CHỐI (mỗi bậc một lần)",
      !!vipAgain.error, JSON.stringify(vipAgain.error || "không có lỗi!"));

    await H.finish();
  } catch (e) {
    console.log("FAIL  test không chạy hết: " + (e && e.message));
    try { await H.finish(); } catch (e2) { process.exit(1); }
  }
})();
