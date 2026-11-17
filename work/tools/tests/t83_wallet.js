// J135 — VÍ $ ẢO: nạp qua CHUYỂN KHOẢN (ảnh CK do GM xác nhận) + mua gói bằng ví.
//
// Hợp đồng với client (J136): 1.000 VND = 4$ ví.
//   WalletInfo []  → {balance, content:"NR<id> <tên đăng nhập> S<server>", rate_text:"1.000 VND = 4$"}
//   CreateOrder [goodsId] → ví đủ: {paid:1, balance, rewards}; thiếu: {paid:0, balance, price_usd,
//   need_vnd, content, qr_url} (KHÔNG phải lỗi).
// Thẻ (3101-3105) giá VND cố định: 3101 30.000 ⇒ 120$; gói lẻ giữ giá $ ConfigData goods.price/100
// (1001 = 4.95$ ⇒ need_vnd = ceil(4.95 × 250) = 1238).
//
// Kiểm (mỗi phép có đối chứng âm):
//   (1) ví mới: 0$, cú pháp CK đúng, tỉ lệ đúng;
//   (2) thiếu tiền: 3101 need_vnd 30.000 + 1001 need_vnd 1.238, KHÔNG phải lỗi, QR rỗng khi chưa cấu hình;
//   (3) cấu hình TK nhận tiền ⇒ qr_url VietQR đúng tham số;
//   (4) nạp ảnh 30.000 VND nội dung ĐÚNG ⇒ ví +120$;
//   (5) nội dung SAI TÊN / SAI SERVER ⇒ 400, ví KHÔNG đổi;
//   (6) nạp lại CÙNG ẢNH ⇒ 409; cùng nội dung+số tiền nhưng ẢNH KHÁC ⇒ 200, cộng thêm 120$ (balance 240);
//   (7) mua thẻ 3101 bằng ví: paid 1, quà thẻ ĐÚNG goods_drop (30 ngày), sổ nạp +120;
//   (8) mua lại 3101 khi thẻ CÒN HẠN ⇒ lỗi "Thẻ còn hạn đến …", ví KHÔNG trừ thêm (luật J282);
//   (9) nhân vật OFFLINE: nạp ảnh vẫn cộng (ghi thẳng DB), đăng nhập lại thấy đúng số dư.
//
// Cách chạy tay:
//   PGDATABASE=ninja_test T83_SCHEMA=t8899_t83 T83_MOCK_PORT=13491 T83_ADMIN_PORT=13492 \
//     node work/tools/tests/t83_wallet.js
const path = require("path");
const fs = require("fs");
const PORTS = require("../ports");
const { Harness, sql } = require("../t7b_harness");

const H = new Harness({
  schema: process.env.T83_SCHEMA || PORTS.schema("t83", "T83_SCHEMA"),
  mockPort: PORTS.mockPort(83, "T83_MOCK_PORT"),
  adminPort: PORTS.adminPort(83, "T83_ADMIN_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 1×1 PNG hợp lệ (đủ để server kiểm chữ ký file + băm sha256).
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
  "base64"
);
const b64 = (buf, mime) => "data:" + (mime || "image/png") + ";base64," + buf.toString("base64");

async function waitData(characterId, pred, label) {
  for (let i = 0; i < 100; i += 1) {
    const rows = await pg("SELECT data FROM characters WHERE id = $1", [characterId]);
    const d = (rows[0] && rows[0].data) || {};
    if (rows[0] && pred(d)) return d;
    await sleep(80);
  }
  throw new Error("chờ DB không thấy: " + label);
}

async function waitPending(id) {
  for (let i = 0; i < 100; i += 1) {
    const r = (await pg("SELECT status FROM admin_pending_changes WHERE id = $1", [Number(id)]))[0];
    if (r && r.status !== "pending") return r.status;
    await sleep(80);
  }
  return "pending";
}

async function goOffline(p) {
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  for (let i = 0; i < 100; i += 1) {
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

const contentOf = (p) => "NR" + p.characterId + " " + p.username + " S1";

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    await H.startAdmin();
    await H.loginAdmin();
    const p = await H.playAs(1, "t83");

    // ============ (1) VÍ MỚI ============
    const info = await H.rpc("WalletInfo", [], p.ws);
    H.check("(1) ví mới: 0$", info.data && Number(info.data.balance) === 0, JSON.stringify(info.data || info.error));
    H.check("(1) cú pháp CK = NR<id> <tên đăng nhập> S<server>",
      info.data && info.data.content === contentOf(p), "content=" + (info.data && info.data.content));
    H.check("(1) tỉ lệ 1.000 VND = 4$", info.data && info.data.rate_text === "1.000 VND = 4$",
      "rate_text=" + (info.data && info.data.rate_text));

    // ============ (2) THIẾU TIỀN ============
    const card = await H.rpc("CreateOrder", [3101], p.ws);
    H.check("(2) thiếu tiền mua thẻ 3101: paid 0, need_vnd 30000, price_usd 120, KHÔNG phải lỗi",
      !card.error && card.data && Number(card.data.paid) === 0 && Number(card.data.need_vnd) === 30000 &&
      Number(card.data.price_usd) === 120 && card.data.content === contentOf(p),
      JSON.stringify(card.error || card.data));
    H.check("(2) chưa cấu hình TK nhận tiền ⇒ qr_url rỗng",
      !!(card.data && card.data.qr_url === ""), "qr_url=" + (card.data && card.data.qr_url));
    const loose = await H.rpc("CreateOrder", [1001], p.ws);
    H.check("(2) gói lẻ 1001 (4.95$) ⇒ need_vnd = ceil(4.95 × 250) = 1238",
      !loose.error && loose.data && Number(loose.data.need_vnd) === 1238,
      JSON.stringify(loose.error || loose.data));

    // ============ (3) CẤU HÌNH TK NHẬN TIỀN ============
    const cfg = await H.api.post("/api/rechargephoto/cfg", {
      bank: "TPB", account: "0000123456789", account_name: "NGUYEN VAN A", reason: "T83: cấu hình TK test",
    });
    H.check("(3) lưu cấu hình TK nhận tiền", cfg.status === 200 && cfg.body.ok === true,
      cfg.status + " " + JSON.stringify(cfg.body));
    const qr = await H.rpc("CreateOrder", [3101], p.ws);
    const expectQr = "https://img.vietqr.io/image/TPB-0000123456789-compact2.png?amount=30000&addInfo=" +
      encodeURIComponent(contentOf(p)) + "&accountName=" + encodeURIComponent("NGUYEN VAN A");
    H.check("(3) qr_url VietQR đúng ngân hàng / số tiền / nội dung / tên chủ TK",
      qr.data && qr.data.qr_url === expectQr, "qr_url=" + (qr.data && qr.data.qr_url));

    // ============ (4) NẠP ẢNH ĐÚNG ============
    const up = await H.api.post("/api/rechargephoto", {
      image_base64: b64(PNG), content: contentOf(p), amount_vnd: 30000, reason: "T83: khách CK 30.000đ",
    });
    const item = up.body && up.body.item;
    H.check("(4) nạp ảnh 30.000 VND đúng nội dung: +120$ cho đúng nhân vật",
      up.status === 200 && item && Number(item.usd) === 120 && Number(item.character.id) === p.characterId,
      up.status + " " + JSON.stringify(up.body));
    H.check("(4) đơn nạp ảnh lưu ảnh + sha256, nhân vật online ⇒ xếp hàng cho game",
      !!item && item.mode === "queued" && Number(item.pending_id) > 0 && /^[0-9a-f]{64}$/.test(String(item.sha256)) &&
      fs.existsSync(path.join(__dirname, "../../admin/data/recharge_photos", item.image)),
      JSON.stringify(item && { mode: item.mode, pending: item.pending_id, image: item.image }));
    H.check("(4) hàng đợi 'wallet' được game áp", (await waitPending(item.pending_id)) === "applied", "pending");
    const afterUp = await H.rpc("WalletInfo", [], p.ws);
    H.check("(4) ví sau khi nạp = 120$", afterUp.data && Number(afterUp.data.balance) === 120,
      "balance=" + (afterUp.data && afterUp.data.balance));

    // ============ (5) NỘI DUNG SAI ============
    const wrongName = await H.api.post("/api/rechargephoto", {
      image_base64: b64(Buffer.concat([PNG, Buffer.from("name")])),
      content: "NR" + p.characterId + " " + p.username + "_sai S1", amount_vnd: 30000, reason: "T83: sai tên",
    });
    H.check("(5) nội dung SAI TÊN ĐĂNG NHẬP ⇒ 400", wrongName.status === 400, wrongName.status + " " + JSON.stringify(wrongName.body));
    const wrongServer = await H.api.post("/api/rechargephoto", {
      image_base64: b64(Buffer.concat([PNG, Buffer.from("server")])),
      content: "NR" + p.characterId + " " + p.username + " S2", amount_vnd: 30000, reason: "T83: sai server",
    });
    H.check("(5) nội dung SAI SERVER ⇒ 400", wrongServer.status === 400, wrongServer.status + " " + JSON.stringify(wrongServer.body));
    const still = await H.rpc("WalletInfo", [], p.ws);
    H.check("(5) hai lần sai KHÔNG cộng đồng nào", still.data && Number(still.data.balance) === 120,
      "balance=" + (still.data && still.data.balance));

    // ============ (6) CHỐNG NẠP LẠI ============
    const dupImage = await H.api.post("/api/rechargephoto", {
      image_base64: b64(PNG), content: contentOf(p), amount_vnd: 40000, reason: "T83: nạp lại cùng ảnh",
    });
    H.check("(6) cùng ẢNH (khác số tiền) ⇒ 409", dupImage.status === 409, dupImage.status + " " + JSON.stringify(dupImage.body));
    const sameContentAmount = await H.api.post("/api/rechargephoto", {
      image_base64: b64(Buffer.concat([PNG, Buffer.from("dup2")])),
      content: contentOf(p), amount_vnd: 30000, reason: "T83: cùng nội dung + số tiền, ảnh khác",
    });
    H.check("(6) cùng nội dung + số tiền nhưng ẢNH KHÁC ⇒ 200", sameContentAmount.status === 200,
      sameContentAmount.status + " " + JSON.stringify(sameContentAmount.body));
    const still2 = await H.rpc("WalletInfo", [], p.ws);
    H.check("(6) ảnh khác được cộng thêm 120$ (balance 240)", still2.data && Number(still2.data.balance) === 240,
      "balance=" + (still2.data && still2.data.balance));

    // ============ (7) MUA THẺ BẰNG VÍ ============
    const buy = await H.rpc("CreateOrder", [3101], p.ws);
    H.check("(7) đủ tiền mua thẻ 3101: paid 1, ví còn 120$ (240 - 120)",
      !buy.error && buy.data && Number(buy.data.paid) === 1 && Number(buy.data.balance) === 120,
      JSON.stringify(buy.error || buy.data));
    // J151: thẻ trao thêm KC = first_buy_extra_stone — ĐÚNG số client hiện "Nhận ngay"
    // (ShopStoneItemRender.js:19-20), nên 3101 = 30 ngày + 6.000 KC.
    H.check("(7) quà thẻ = đúng goods_drop của 3101 (30 ngày) + 6.000 KC client hiện",
      buy.data && Array.isArray(buy.data.rewards) && buy.data.rewards.length === 2 &&
      Number(buy.data.rewards[0].type) === 11 && Number(buy.data.rewards[0].amount) === 30 &&
      Number(buy.data.rewards[1].type) === 5 && Number(buy.data.rewards[1].amount) === 6000,
      JSON.stringify(buy.data && buy.data.rewards));
    const push = await H.waitFor((x) => x.func_name === "PlayerAttr" && x.data && Number(x.data.card_time) >= 30 * 86400,
      "push PlayerAttr card_time", 5000, p.ws);
    H.check("(7) thẻ có hiệu lực: card_time +30 ngày, client được push PlayerAttr",
      Number(push.data.card_time) >= 30 * 86400, "card_time=" + push.data.card_time);
    const st = await waitData(p.characterId, (d) => {
      const w = d.misc && d.misc.wallet;
      return w && w.log && w.log.some((e) => e.goods_id === 3101);
    }, "sổ ví có dòng mua 3101");
    const rec = (st.misc && st.misc.recharge) || {};
    H.check("(7) sổ nạp +120$ (đơn mua bằng ví tính là một lần nạp)",
      Array.isArray(rec.log) && rec.log.some((e) => Number(e.usd) === 120) && Number(rec.count) === 1,
      JSON.stringify(rec));
    // Đơn nạp ghi SAU reply (việc DB không được làm hỏng lệnh người chơi đã thấy thành công) — chờ vài nhịp.
    let order = null;
    for (let i = 0; i < 60 && !order; i += 1) {
      order = (await pg("SELECT status, package_id FROM recharge_orders WHERE account_id = $1 AND package_id = 3101",
        [p.accountId]))[0];
      if (!order) await sleep(80);
    }
    H.check("(7) đơn nạp ghi bảng recharge_orders (status paid)", !!order && order.status === "paid", JSON.stringify(order));

    // ============ (8) THẺ CÒN NHIỀU HẠN (J284: chỉ gia hạn được khi còn ≤ N ngày) ============
    const again = await H.rpc("CreateOrder", [3101], p.ws);
    H.check("(8) mua lại thẻ 3101 khi còn ~30 ngày ⇒ lỗi 'Thẻ còn X ngày (hết …). Còn ≤ N ngày mới gia hạn được — từ …'",
      !!again.error && /^Thẻ còn \d+ ngày \(hết \d\d\/\d\d \d\d:\d\d\)\. Còn ≤ \d+ ngày mới gia hạn được — từ \d\d\/\d\d \d\d:\d\d$/.test(String(again.error.msg || "")),
      JSON.stringify(again.error || again.data));
    const still3 = await H.rpc("WalletInfo", [], p.ws);
    H.check("(8) bị chặn thì ví KHÔNG bị trừ thêm", still3.data && Number(still3.data.balance) === 120,
      "balance=" + (still3.data && still3.data.balance));

    // ============ (9) NHÂN VẬT OFFLINE ============
    const off = await H.playAs(1, "t83off");
    H.check("(9) nhân vật thứ hai đang offline", await goOffline(off), "vẫn online");
    const upOff = await H.api.post("/api/rechargephoto", {
      image_base64: b64(Buffer.concat([PNG, Buffer.from("offline")])),
      content: contentOf(off), amount_vnd: 30000, reason: "T83: nạp cho nhân vật offline",
    });
    const itemOff = upOff.body && upOff.body.item;
    H.check("(9) nhân vật offline: nạp ảnh ghi THẲNG DB (mode direct) +120$",
      upOff.status === 200 && itemOff && itemOff.mode === "direct" && Number(itemOff.usd) === 120 &&
      Number(itemOff.balance) === 120, upOff.status + " " + JSON.stringify(upOff.body));
    await relogin(off);
    const offInfo = await H.rpc("WalletInfo", [], off.ws);
    H.check("(9) đăng nhập lại thấy đúng 120$ trong ví",
      offInfo.data && Number(offInfo.data.balance) === 120, "balance=" + (offInfo.data && offInfo.data.balance));

    // ============ (10) LỊCH SỬ + TRANG CONSOLE ============
    const hist = await H.api.get("/api/rechargephoto?limit=50");
    H.check("(10) lịch sử nạp ảnh: đủ 3 đơn (ảnh 1, ảnh khác cùng nội dung, offline), có số $ đã cộng",
      hist.status === 200 && Number(hist.body.total) === 3 && hist.body.items.length === 3 &&
      Number(hist.body.items[0].usd) === 120,
      hist.status + " " + JSON.stringify(hist.body && { total: hist.body.total }));
    H.check("(10) cấu hình TK nhận tiền đọc lại đúng ngân hàng đã lưu",
      hist.body.bank === "TPB", "bank=" + (hist.body && hist.body.bank));
    const pageSrc = fs.readFileSync(path.join(__dirname, "../../admin/public/rechargephoto.js"), "utf8");
    const indexSrc = fs.readFileSync(path.join(__dirname, "../../admin/public/index.html"), "utf8");
    H.check("(10) console có trang 'Nạp qua ảnh CK': script tự đăng ký + được nhúng vào index.html",
      /T7B_PAGES\.rechargephoto\s*=/.test(pageSrc) && /rechargephoto\.js/.test(indexSrc), "thiếu đăng ký/nhúng");

    await H.finish();
  } catch (e) {
    console.log("FAIL  test không chạy hết: " + (e && e.message));
    try { await H.finish(); } catch (e2) { process.exit(1); }
  }
})();
