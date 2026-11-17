// J293 — MUA GÓI/THẺ PHẢI CỘNG EXP VIP (người dùng chốt 17/11: 1$ giá đơn = 100 exp VIP).
//
// Trước J293 (đo được bằng probe 17/11): nạp ví, mua thẻ tháng, mua gói KC đều để vip_lv/vip_exp
// đứng im (8/0) vì ví chỉ trao `goods_drop`, không nhánh nào gọi addVipExp. Test này ghim luật mới:
//   · MUA (ví) và CẤP TAY (console) đều +exp theo GIÁ ĐƠN, nạp tiền vào ví thì KHÔNG cộng;
//   · quy đổi cấp theo `vip_level[N].upg_vip_exp` (mốc để RỜI cấp N), dư chuyển tiếp;
//   · thanh VIP nhận PlayerAttr TRƯỚC RechargeSuccess (màn Nạp vẽ lại bằng số mới, không cần mở lại);
//   · online đi hàng đợi delta 'vip_exp' của admin, offline ghi thẳng DB rồi Login thấy đúng.
//
// Chạy tay:
//   PGDATABASE=ninja_test T293_SCHEMA=t8899_t293 T293_MOCK_PORT=13493 T293_ADMIN_PORT=13494 \
//     node work/tools/tests/t293_vip_exp_recharge.js
const path = require("path");
const PORTS = require("../ports");
const { Harness, sql } = require("../t7b_harness");

const H = new Harness({
  schema: process.env.T293_SCHEMA || PORTS.schema("t293", "T293_SCHEMA"),
  mockPort: PORTS.mockPort(93, "T293_MOCK_PORT"),
  adminPort: PORTS.adminPort(93, "T293_ADMIN_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
  "base64"
);
const b64 = (buf) => "data:image/png;base64," + buf.toString("base64");
const contentOf = (p) => "NR" + p.characterId + " " + p.username + " S1";

async function attrOf(ws) {
  const r = await H.rpc("PlayerInfo", [], ws);
  return (r.data && r.data.player_attr) || {};
}
const vipOf = (a) => ({ lv: Number(a.vip_lv) || 0, exp: Number(a.vip_exp) || 0 });
const showVip = (v) => v.lv + "/" + v.exp;

async function waitPending(id) {
  for (let i = 0; i < 120; i += 1) {
    const r = (await pg("SELECT status, error FROM admin_pending_changes WHERE id = $1", [Number(id)]))[0];
    if (r && r.status !== "pending") return r;
    await sleep(80);
  }
  return { status: "pending" };
}

async function waitDbVip(characterId, pred, label) {
  for (let i = 0; i < 120; i += 1) {
    const r = (await pg("SELECT vip_lv, data->'attr'->>'vip_exp' AS vip_exp FROM characters WHERE id = $1",
      [characterId]))[0];
    if (r && pred({ lv: Number(r.vip_lv) || 0, exp: Number(r.vip_exp) || 0 })) return { lv: Number(r.vip_lv) || 0, exp: Number(r.vip_exp) || 0 };
    await sleep(80);
  }
  throw new Error("chờ DB VIP không thấy: " + label);
}

async function goOffline(p) {
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  for (let i = 0; i < 120; i += 1) {
    const r = await pg("SELECT online_at FROM characters WHERE id = $1", [p.characterId]);
    if (r[0] && !r[0].online_at) return true;
    await sleep(100);
  }
  return false;
}

async function relogin(p) {
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  const login = await H.waitFor((x) => x.func_name === "Login", "reply Login", 8000, ws);
  if (!login.data || !login.data.player_id) throw new Error("Login lỗi: " + JSON.stringify(login.error || login));
  await H.rpc("PlayerInfo", [], ws);
  p.ws = ws;
  return login;
}

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    await H.startAdmin();
    await H.loginAdmin();

    // ============ (1) TÀI KHOẢN MỚI + NẠP TIỀN VÀO VÍ (KHÔNG phải mua) ============
    const p = await H.playAs(1, "t293");
    const a0 = await attrOf(p.ws);
    H.check("(1) tài khoản mới: VIP " + showVip(vipOf(a0)) + " (INIT_VIP 8, exp 0)",
      vipOf(a0).lv === 8 && vipOf(a0).exp === 0, JSON.stringify(vipOf(a0)));

    await H.api.post("/api/rechargephoto/cfg", { bank: "TPB", account: "0000123456789", account_name: "NGUYEN VAN A", reason: "T293: cấu hình TK" });
    const up = await H.api.post("/api/rechargephoto", {
      image_base64: b64(PNG), content: contentOf(p), amount_vnd: 100000, reason: "T293: nạp ví 400$",
    });
    H.check("(1) nạp 100.000đ vào ví = 400$ (đơn nạp thành công)", up.status === 200 && Number((up.body.item || {}).usd) === 400,
      up.status + " " + JSON.stringify(up.body && (up.body.item || up.body.error)));
    await waitPending(up.body.item.pending_id);
    const a1 = await attrOf(p.ws);
    H.check("(1) nạp TIỀN VÀO VÍ không cộng exp VIP (chỉ MUA mới cộng): vẫn " + showVip(vipOf(a1)),
      vipOf(a1).lv === vipOf(a0).lv && vipOf(a1).exp === vipOf(a0).exp, JSON.stringify(vipOf(a1)));

    // ============ (2) MUA THẺ THÁNG 3101 (120$ ⇒ +12.000 exp: 8 → 11, dư 7.000) ============
    const buyCard = await H.rpc("CreateOrder", [3101], p.ws);
    H.check("(2) mua thẻ 3101: paid 1, reply `vip` = +12.000 exp (1$ = 100 exp)",
      !buyCard.error && buyCard.data && Number(buyCard.data.paid) === 1 &&
      buyCard.data.vip && Number(buyCard.data.vip.gain) === 12000,
      JSON.stringify(buyCard.error || (buyCard.data && buyCard.data.vip)));
    const a2 = await attrOf(p.ws);
    H.check("(2) sau thẻ: VIP 11, exp 7.000 (mốc rời 8=500, 9=1.500, 10=3.000 — dư chuyển tiếp)",
      vipOf(a2).lv === 11 && vipOf(a2).exp === 7000, showVip(vipOf(a2)));
    // Thanh VIP trong màn Nạp đọc gamePlayer.vip_exp ngay khi nhận RechargeSuccess ⇒ server phải đẩy
    // PlayerAttr (số MỚI) TRƯỚC gói RechargeSuccess. Gói tự động của index.js chỉ tới SAU reply.
    await sleep(150);
    const msgs = p.ws.messages;
    const iVip = msgs.findIndex((m) => m.func_name === "PlayerAttr" && m.data && Number(m.data.vip_lv) === 11 && Number(m.data.vip_exp) === 7000);
    const iRech = msgs.findIndex((m) => m.func_name === "RechargeSuccess");
    H.check("(2) PlayerAttr (VIP 11/7.000) tới TRƯỚC RechargeSuccess ⇒ thanh VIP đổi ngay khi mua",
      iVip >= 0 && iRech >= 0 && iVip < iRech, "PlayerAttr@" + iVip + ", RechargeSuccess@" + iRech);
    const dbCard = await waitDbVip(p.characterId, (v) => v.lv === 11 && v.exp === 7000, "thẻ 3101");
    H.check("(2) DB đã ghi vip_lv/vip_exp (persist sau reply)", dbCard.lv === 11 && dbCard.exp === 7000, showVip(dbCard));

    // ============ (3) MUA GÓI KIM CƯƠNG 3001 (24,75$ ⇒ +2.475) ============
    const buy1 = await H.rpc("CreateOrder", [3001], p.ws);
    H.check("(3) mua gói 3001: +2.475 exp (24,75$ × 100), ví trừ đúng 24,75$",
      !buy1.error && Number(buy1.data.paid) === 1 && Number(buy1.data.vip && buy1.data.vip.gain) === 2475 &&
      Number(buy1.data.balance) === 400 - 120 - 24.75,
      JSON.stringify(buy1.error || { vip: buy1.data && buy1.data.vip, balance: buy1.data && buy1.data.balance }));
    const a3 = await attrOf(p.ws);
    H.check("(3) sau gói 3001: VIP 11, exp 9.475 (7.000 + 2.475)", vipOf(a3).lv === 11 && vipOf(a3).exp === 9475, showVip(vipOf(a3)));

    // ============ (4) MUA GÓI 3002 (124,75$ ⇒ +12.475, ĐỦ MỐC 12 = 10.000) ============
    const buy2 = await H.rpc("CreateOrder", [3002], p.ws);
    H.check("(4) mua gói 3002: +12.475 exp", !buy2.error && Number(buy2.data.vip && buy2.data.vip.gain) === 12475,
      JSON.stringify(buy2.error || (buy2.data && buy2.data.vip)));
    const a4 = await attrOf(p.ws);
    H.check("(4) sau gói 3002: VIP 12, exp 11.950 (9.475 + 12.475 − 10.000)", vipOf(a4).lv === 12 && vipOf(a4).exp === 11950, showVip(vipOf(a4)));

    // ============ (5) ĐỐI CHỨNG ÂM: mua HỤT / bị TỪ CHỐI thì không cộng exp ============
    const denyCard = await H.rpc("CreateOrder", [3101], p.ws);
    const a5 = await attrOf(p.ws);
    H.check("(5) mua lại thẻ 3101 khi còn hạn ⇒ lỗi, exp KHÔNG đổi",
      !!denyCard.error && vipOf(a5).lv === 12 && vipOf(a5).exp === 11950,
      JSON.stringify(denyCard.error || "không có lỗi!") + " · " + showVip(vipOf(a5)));
    const denyDay = await H.rpc("CreateOrder", [3001], p.ws);
    const a6 = await attrOf(p.ws);
    H.check("(5) mua lại 3001 trong cùng ngày ⇒ lỗi 'đã mua hôm nay', exp KHÔNG đổi",
      !!denyDay.error && vipOf(a6).lv === 12 && vipOf(a6).exp === 11950,
      JSON.stringify(denyDay.error || "không có lỗi!") + " · " + showVip(vipOf(a6)));
    const poor = await H.playAs(1, "t293_poor");
    const poorBuy = await H.rpc("CreateOrder", [3001], poor.ws);
    const poorAttr = await attrOf(poor.ws);
    H.check("(5) ví thiếu tiền (paid 0, mở popup CK) ⇒ không trừ, không cộng exp VIP",
      !poorBuy.error && Number(poorBuy.data.paid) === 0 &&
      vipOf(poorAttr).lv === 8 && vipOf(poorAttr).exp === 0,
      JSON.stringify(poorBuy.error || { paid: poorBuy.data && poorBuy.data.paid }) + " · " + showVip(vipOf(poorAttr)));

    // ============ (6) ADMIN CẤP TAY, NHÂN VẬT ONLINE: delta 'vip_exp' ============
    const grantOn = await H.api.post("/api/recharge/grant", {
      package_id: 3004, character_id: p.characterId, reason: "T293: cấp tay gói 3004 (499,75$)",
    });
    H.check("(6) admin cấp tay 3004: trả `vip.gain` = 49.975 (499,75$ × 100) + hàng đợi riêng",
      grantOn.status === 200 && Number(grantOn.body.vip && grantOn.body.vip.gain) === 49975 &&
      Number(grantOn.body.vip.pending_id) > 0,
      grantOn.status + " " + JSON.stringify((grantOn.body && grantOn.body.vip) || (grantOn.body && grantOn.body.error)));
    const pendVip = await waitPending(grantOn.body.vip.pending_id);
    H.check("(6) game áp delta 'vip_exp' cho nhân vật online (hàng đợi 'applied', không 'rejected')",
      pendVip.status === "applied", JSON.stringify(pendVip));
    const a7 = await attrOf(p.ws);
    H.check("(6) sau cấp tay 3004: VIP 13, exp 11.925 (11.950 + 49.975 − 50.000)",
      vipOf(a7).lv === 13 && vipOf(a7).exp === 11925, showVip(vipOf(a7)));

    // ============ (7) ADMIN CẤP TAY, NHÂN VẬT OFFLINE: ghi thẳng DB ============
    H.check("(7) nhân vật đã offline", await goOffline(p), "");
    const grantOff = await H.api.post("/api/recharge/grant", {
      package_id: 3101, character_id: p.characterId, reason: "T293: cấp tay thẻ tháng lúc offline",
    });
    H.check("(7) admin cấp tay 3101 lúc offline: mode direct, trả VIP sau khi ghi (13/23.925)",
      grantOff.status === 200 && grantOff.body.vip.mode === "direct" &&
      Number(grantOff.body.vip.gain) === 12000 && Number(grantOff.body.vip.lv) === 13 &&
      Number(grantOff.body.vip.exp) === 23925,
      grantOff.status + " " + JSON.stringify((grantOff.body && grantOff.body.vip) || (grantOff.body && grantOff.body.error)));
    const dbVip = await waitDbVip(p.characterId, (v) => v.lv === 13 && v.exp === 23925, "offline 3101");
    H.check("(7) DB offline: cột vip_lv = 13, data.attr.vip_exp = 23.925", dbVip.lv === 13 && dbVip.exp === 23925, showVip(dbVip));
    await relogin(p);
    const a8 = await attrOf(p.ws);
    H.check("(7) Login lại: VIP 13, exp 23.925 (state đọc từ DB, không cộng hai lần)",
      vipOf(a8).lv === 13 && vipOf(a8).exp === 23925, showVip(vipOf(a8)));

    await H.finish();
  } catch (e) {
    console.log("FAIL  test không chạy hết: " + (e && (e.stack || e.message)));
    try { await H.finish(); } catch (e2) { process.exit(1); }
  }
})();
