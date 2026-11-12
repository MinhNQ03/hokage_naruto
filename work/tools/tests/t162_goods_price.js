// J162 — ADMIN SỬA ĐƯỢC GIÁ CỦA GÓI/THẺ (trang "Nạp & các gói").
//
// Trước: giá HIỂN THỊ và giá THU lệch nhau, admin không sửa được. Thẻ tháng 3101: client hiện $59.90
//        (client/src/modules/shop/ShopStoneItemRender.js:36,76 đọc goods.price/100 = 5990/100) và trang
//        Nạp cũng hiện $59.90 (recharge_packages.price_cents), nhưng ví THU $120 (server/wallet.js
//        CARD_VND[3101] = 30.000đ); cửa sổ thanh toán hiện $120 (price_usd server gửi).
// Sau:  bảng `goods_override` thêm cột `price_cents` (migration 018) — MỘT con số cho cả hai:
//        wallet.priceOf dùng nó làm giá thu (usd = cents/100, need_vnd = ceil(usd×1000/4)) và
//        client nhận `price_cents` trong gói GoodsOverride lúc Login ⇒ Config.goods[id].price.
//
// Kiểm:
//   (0) chưa sửa: priceOf mặc định — thẻ 3101 $120/30.000đ, gói lẻ 3001 $24.75/6.188đ; cột giá trang
//       Nạp hiện giá HIỆU LỰC $120 + cảnh báo "client cũ hiện $59.90"; đối chứng âm: mã ở mốc 26510563
//       KHÔNG có đường giá nào (nên trên master các kiểm (2)(4)(5) đỏ);
//   (1) admin sửa tên+quà 3101 (chưa đặt giá) rồi CHỈ đặt giá 59.90 ⇒ 200, tên/quà cũ KHÔNG mất;
//   (2) danh sách hiện $59.90 (đã sửa) và hết cảnh báo lệch;
//   (3) Login ⇒ GoodsOverride có price_cents 5990 (kèm tên/quà đã sửa);
//   (4) mua bằng ví 3101 ⇒ ví THU đúng $59.90 (need_vnd 14.975), số dư trừ đúng 59.90;
//   (5) gói lẻ 3001 đặt 19.99 ⇒ mua trừ đúng 19.99;
//   (6) XOÁ giá (ô trống) ⇒ về mặc định $120/30.000đ, GoodsOverride không còn price_cents;
//   (7) giá rác bị chặn 400; tài khoản viewer 403; có bản ghi audit.
//
// Chạy tay: MOCK_PORT=9162 node work/tools/tests/t162_goods_price.js
// (Harness tự dùng PORTS.testDatabase() + schema riêng của job.)
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql, Api } = require(path.join(__dirname, "../t7b_harness"));

const H = new Harness({
  schema: PORTS.schema("t162", process.env.T162_SCHEMA),
  mockPort: PORTS.mockPort(162, "T162_MOCK_PORT"),
  adminPort: PORTS.adminPort(162, "T162_ADMIN_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CARD = 3101;      // thẻ tháng — ConfigData goods.price 5990 = $59.90, ví CARD_VND 30.000đ = $120
const PACK = 3001;      // gói lẻ — ConfigData 2475 = $24.75
const NEW_NAME = "Thẻ tháng (admin sửa giá)";
const WORK = path.join(__dirname, "../../..");

// Nhân vật offline rồi sửa characters.data (cùng chủ ghi với admin) để nạp sẵn $ ví.
async function stopWs(p) {
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  for (let i = 0; i < 40; i++) {
    const rows = await pg("SELECT online_at FROM characters WHERE id=$1", [p.characterId]);
    if (!rows.length || !rows[0].online_at) return;
    await sleep(100);
  }
}
async function topup(p, usd) {
  // Đóng ws ⇒ server ghi state xuống DB. Phải ĐỢI nhịp ghi đó xong rồi mới vá, không thì bị ghi đè.
  for (let attempt = 0; attempt < 3; attempt++) {
    await stopWs(p);
    await sleep(600);
    const rows = await pg("SELECT data FROM characters WHERE id=$1", [p.characterId]);
    const d = rows[0].data || {};
    d.misc = d.misc || {};
    d.misc.wallet = d.misc.wallet || { balance: 0, log: [] };
    d.misc.wallet.balance = usd;
    await pg("UPDATE characters SET data=$1::jsonb WHERE id=$2", [JSON.stringify(d), p.characterId]);
    await relogin(p);
    const bal = await pg("SELECT (data->'misc'->'wallet'->>'balance')::numeric AS b FROM characters WHERE id=$1", [p.characterId]);
    if (bal.length && Math.abs(Number(bal[0].b) - usd) < 1e-9) return;
  }
  throw new Error("nạp ví không dính (character " + p.characterId + ")");
}
// Đăng nhập lại, giữ luôn gói GoodsOverride (Login gửi ngay sau reply).
// PHẢI đóng socket cũ + đợi server nhả phiên: bỏ socket cũ mở thì server vẫn coi nhân vật online và
// lần ghi state sau đó sẽ đè mất số dư ví vừa vá trong DB.
async function relogin(p) {
  if (p.ws) await stopWs(p);
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  const login = await H.waitFor((x) => x.func_name === "Login", "reply Login", 8000, ws);
  if (!login.data || !login.data.player_id) throw new Error("Login lỗi: " + JSON.stringify(login.error || login));
  p.ws = ws;
  let ov = null;
  try {
    ov = await H.waitFor((x) => x.func_name === "GoodsOverride", "GoodsOverride", 4000, ws);
  } catch (e) { ov = null; }
  await H.rpc("PlayerInfo", [], ws);
  p.goodsOverride = ov;
  return ws;
}
const ovOf = (p, id) => {
  const list = (p.goodsOverride && p.goodsOverride.data && p.goodsOverride.data.goods) || [];
  return list.find((g) => Number(g.id) === Number(id)) || null;
};
// Giá server THU: CreateOrder với ví 0 trả price_usd + need_vnd (chưa mua được).
async function quote(p, id) {
  const r = await H.rpc("CreateOrder", [id], p.ws);
  const d = (r && r.data) || {};
  if (r.error) return { error: String((r.error && (r.error.msg || r.error.message)) || JSON.stringify(r.error)) };
  return { paid: Number(d.paid) || 0, usd: Number(d.price_usd), need_vnd: Number(d.need_vnd), balance: Number(d.balance) };
}
const priceCell = async () => {
  const d = await H.api.get("/api/recharge?limit=30");
  if (d.status !== 200) throw new Error("GET /api/recharge " + d.status);
  const m = new Map();
  for (const p of d.body.packages) m.set(Number(p.id), p);
  return m;
};
const ovRow = async (id) => (await pg("SELECT name, drops, price_cents FROM goods_override WHERE goods_id=$1", [id]))[0] || null;

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    await H.startAdmin();
    await H.loginAdmin();

    // ================= (0) GIÁ MẶC ĐỊNH + ĐỐI CHỨNG ÂM =================
    const p = await H.playAs(1, "t162a");
    const q0 = await quote(p, CARD);
    H.check("(0) mặc định thẻ 3101: ví thu $120 / 30.000đ (CARD_VND, chưa sửa giá)",
      q0.usd === 120 && q0.need_vnd === 30000, JSON.stringify(q0));
    const q0b = await quote(p, PACK);
    H.check("(0) mặc định gói lẻ 3001: $24.75 / 6.188đ (goods.price ConfigData)",
      q0b.usd === 24.75 && q0b.need_vnd === 6188, JSON.stringify(q0b));
    const cells0 = await priceCell();
    const c0 = cells0.get(CARD);
    H.check("(0) trang Nạp hiện giá HIỆU LỰC $120.00 cho 3101 (không phải $59.90 của ConfigData)",
      c0 && c0.price === "120.00" && c0.price_overridden === false, JSON.stringify(c0 && { price: c0.price, ov: c0.price_overridden }));
    H.check("(0) trang Nạp CẢNH BÁO client cũ hiện $59.90 (lệch giá hiệu lực)",
      c0 && c0.price_client === "59.90" && c0.price_client_differs === true,
      JSON.stringify(c0 && { client: c0.price_client, diff: c0.price_client_differs }));

    // Đối chứng âm: mã ở mốc 26510563 (master trước J162) không có đường giá nào ⇒ kiểm (2)(4)(5) đỏ.
    const base = "26510563";
    const oldWallet = execFileSync("git", ["show", base + ":work/server/wallet.js"], { cwd: WORK, encoding: "utf8" });
    const oldCfg = execFileSync("git", ["show", base + ":work/client/src/mainCtrl/Config.js"], { cwd: WORK, encoding: "utf8" });
    H.check("(0) đối chứng âm: wallet.js@26510563 KHÔNG đọc goods_override.price_cents (bug còn đó ⇒ test đỏ)",
      !/priceCentsOf|price_cents/.test(oldWallet), "base=" + base);
    H.check("(0) đối chứng âm: Config.js@26510563 KHÔNG gán giá client (bug còn đó ⇒ test đỏ)",
      !/price_cents/.test(oldCfg), "base=" + base);

    // ================= (1) admin sửa tên+quà, RỒI CHỈ sửa giá =================
    const saveName = await H.api.post("/api/recharge/override", {
      goods_id: CARD, name: NEW_NAME, first_buy_stone: 0,
      drops: [{ type: 11, item_id: 0, amount: 30 }, { type: 5, item_id: 0, amount: 1000 }], daily: [],
      price_usd: "", reason: "t162 đặt tên + quà",
    });
    H.check("(1) admin lưu tên + quà 3101 ⇒ 200 (ô giá trống = chưa đổi giá)", saveName.status === 200,
      JSON.stringify(saveName.body).slice(0, 200));
    const savePrice = await H.api.post("/api/recharge/override", {
      goods_id: CARD, price_usd: "59.90", reason: "t162 chỉ sửa giá",
    });
    H.check("(1) CHỈ sửa giá 3101 = 59.90 ⇒ 200", savePrice.status === 200, JSON.stringify(savePrice.body).slice(0, 200));
    const row1 = await ovRow(CARD);
    H.check("(1) tên + quà GHI ĐÈ TRƯỚC ĐÓ không mất khi chỉ sửa giá",
      row1 && row1.name === NEW_NAME && Array.isArray(row1.drops) && row1.drops.length === 2
        && Number(row1.drops[1].amount) === 1000 && Number(row1.price_cents) === 5990,
      JSON.stringify(row1));

    // ================= (2) danh sách hiện giá hiệu lực mới =================
    const cells1 = await priceCell();
    const c1 = cells1.get(CARD);
    H.check("(2) danh sách 3101 = $59.90 + nhãn đã sửa + hết cảnh báo lệch",
      c1 && c1.price === "59.90" && c1.price_overridden === true && c1.price_client_differs === false,
      JSON.stringify(c1 && { price: c1.price, ov: c1.price_overridden, client: c1.price_client, diff: c1.price_client_differs }));
    // ================= (3) Login ⇒ GoodsOverride có price_cents =================
    await relogin(p);
    const ovp = ovOf(p, CARD);
    H.check("(3) GoodsOverride lúc Login có price_cents 5990 + giữ tên/quà đã sửa",
      ovp && Number(ovp.price_cents) === 5990 && ovp.name === NEW_NAME
        && Array.isArray(ovp.drops) && ovp.drops.length === 2 && Number(ovp.drops[1].amount) === 1000,
      JSON.stringify(ovp).slice(0, 240));
    const cfgSrc = fs.readFileSync(path.join(WORK, "work/client/src/mainCtrl/Config.js"), "utf8");
    const applySrc = cfgSrc.slice(cfgSrc.indexOf("applyGoodsOverride"), cfgSrc.indexOf("applyGoodsOverride") + 2200);
    // Cache ghi đè nạp ở Login (đường J147) nên giá THU cũng đổi từ đây.
    const q2 = await quote(p, CARD);
    H.check("(2) sau Login, giá thu 3101 = $59.90 / 14.975đ", q2.usd === 59.9 && q2.need_vnd === 14975,
      JSON.stringify(q2));
    H.check("(3) client applyGoodsOverride gán goods.price từ ov.price_cents (ES5)",
      /good\.price\s*=\s*Number\(ov\.price_cents\)/.test(applySrc), 'có "price_cents" trong applyGoodsOverride');

    // ================= (4) ví THU đúng 59.90 khi mua thật =================
    await topup(p, 400);
    const buy = await H.rpc("CreateOrder", [CARD], p.ws);
    const bd = (buy.data || {});
    H.check("(4) mua 3101 bằng ví: paid = 1 (đủ tiền)", Number(bd.paid) === 1, JSON.stringify(bd).slice(0, 200));
    H.check("(4) ví TRỪ ĐÚNG $59.90 (400 → 340.10), không phải $120",
      Number(bd.price_usd) === 59.9 && Math.abs(Number(bd.balance) - 340.1) < 1e-9,
      "price_usd=" + bd.price_usd + " balance=" + bd.balance);

    // ================= (5) gói LẺ cũng đổi giá được =================
    const s5 = await H.api.post("/api/recharge/override", {
      goods_id: PACK, name: "Gói lẻ (admin sửa giá)", first_buy_stone: 0,
      drops: [{ type: 5, item_id: 0, amount: 100 }], daily: [],
      price_usd: "0.00", reason: "t162 gói lẻ",
    });
    H.check("(5) giá 0 bị chặn 400", s5.status === 400, JSON.stringify(s5.body).slice(0, 160));
    const s5a = await H.api.post("/api/recharge/override", {
      goods_id: PACK, name: "Gói lẻ (admin sửa giá)", first_buy_stone: 0,
      drops: [{ type: 5, item_id: 0, amount: 100 }], daily: [], reason: "t162 gói lẻ",
    });
    H.check("(5) tạo ghi đè tên cho 3001 ⇒ 200", s5a.status === 200, JSON.stringify(s5a.body).slice(0, 160));
    const s5b = await H.api.post("/api/recharge/override", { goods_id: PACK, price_usd: "19.99", reason: "t162 gói lẻ" });
    H.check("(5) chỉ sửa giá 3001 = 19.99 ⇒ 200", s5b.status === 200, JSON.stringify(s5b.body).slice(0, 160));
    const q1 = await H.playAs(1, "t162b");
    await topup(q1, 100);
    const buyP = await H.rpc("CreateOrder", [PACK], q1.ws);
    H.check("(5) mua 3001 bằng ví trừ đúng $19.99 (100 → 80.01)",
      Number(buyP.data && buyP.data.paid) === 1 && Number(buyP.data && buyP.data.price_usd) === 19.99
        && Math.abs(Number(buyP.data && buyP.data.balance) - 80.01) < 1e-9,
      JSON.stringify(buyP.data || buyP.error).slice(0, 200));

    // ================= (6) XOÁ GIÁ ⇒ về mặc định =================
    const del = await H.api.post("/api/recharge/override", { goods_id: CARD, price_usd: "", reason: "t162 xoá giá" });
    H.check("(6) xoá giá 3101 ⇒ 200", del.status === 200, JSON.stringify(del.body).slice(0, 160));
    const row6 = await ovRow(CARD);
    H.check("(6) price_cents = NULL nhưng tên + quà vẫn còn",
      row6 && row6.price_cents === null && row6.name === NEW_NAME && row6.drops.length === 2, JSON.stringify(row6));
    const r6 = await H.playAs(1, "t162c");
    await relogin(r6);
    const q6 = await quote(r6, CARD);
    H.check("(6) về mặc định: ví thu lại $120 / 30.000đ", q6.usd === 120 && q6.need_vnd === 30000, JSON.stringify(q6));
    H.check("(6) GoodsOverride không còn price_cents (client về giá ConfigData)",
      ovOf(r6, CARD) && ovOf(r6, CARD).price_cents === undefined,
      JSON.stringify(ovOf(r6, CARD)).slice(0, 160));

    // ================= (7) chặn lỗi + quyền + audit =================
    const bad = await H.api.post("/api/recharge/override", { goods_id: CARD, price_usd: "abc", reason: "t162 giá rác" });
    H.check("(7) giá không phải số ⇒ 400", bad.status === 400, JSON.stringify(bad.body).slice(0, 160));
    const noRow = await H.api.post("/api/recharge/override", { goods_id: 3102, price_usd: "10.00", reason: "t162 chưa có ghi đè" });
    H.check("(7) đặt giá cho gói CHƯA có ghi đè ⇒ 400 (bảng cần name NOT NULL)", noRow.status === 400,
      JSON.stringify(noRow.body).slice(0, 160));

    // viewer: tạo tài khoản quyền viewer rồi thử sửa giá.
    const VPASS = "t162-viewer-1234";
    execFileSync(process.execPath, [path.join(WORK, "work/admin/create_admin.js"), "t162_viewer", "viewer"], {
      env: H.env({ ADMIN_PASSWORD: VPASS }), encoding: "utf8", timeout: 60000,
    });
    const vapi = new Api(H.adminBase);
    const vlogin = await vapi.post("/api/login", { username: "t162_viewer", password: VPASS });
    const vpost = await vapi.post("/api/recharge/override", { goods_id: CARD, price_usd: "5.00", reason: "t162 viewer" });
    H.check("(7) tài khoản viewer KHÔNG sửa được giá (403)", vlogin.status === 200 && vpost.status === 403,
      "login=" + vlogin.status + " post=" + vpost.status);
    const audit = await pg(
      "SELECT reason FROM admin_audit_log WHERE action='recharge_override_save' AND after->>'price_cents'='5990' ORDER BY id DESC LIMIT 1");
    H.check("(7) có bản ghi audit lưu giá 5990", audit.length === 1, JSON.stringify(audit).slice(0, 160));
  } catch (e) {
    console.log("LỖI TEST: " + (e && e.stack ? e.stack : e));
    H.fail = (H.fail || 0) + 1;
  } finally {
    try { await H.finish(); } catch (e) { console.log("finish lỗi: " + e); process.exit(1); }
  }
})();
