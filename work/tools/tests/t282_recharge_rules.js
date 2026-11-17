// J282 — LUẬT MUA THẺ + GÓI KIM CƯƠNG BẰNG VÍ (chỉ server; người dùng chốt 17/11).
//
// Luật mới (thay luật "mỗi tháng chỉ mua 1 lần" của thẻ NGÀY):
//   · THẺ NGÀY (goods 3101/3103/3104/3105 = cards.TYPES 11/12/16/17): CÒN HẠN > N ngày ⇒ từ chối, KHÔNG
//     trừ ví, lời "Thẻ còn X ngày (hết <dd/mm HH:mm>). Còn ≤ N ngày mới gia hạn được — từ …" (J284 đổi từ
//     lời J282 "Thẻ còn hạn đến …" — xem t284_shop_timers.js); HẾT HẠN hoặc ≤ N ngày ⇒ mua được NGAY,
//     không chờ sang tháng sau. Thẻ trọn đời (14) giữ nguyên.
//   · GÓI KIM CƯƠNG (priceOf kind "goods"): mỗi goods_id tối đa 1 lần/NGÀY server; lần 2 cùng ngày ⇒
//     "Gói này hôm nay đã mua, <RESET_HOUR>h sáng mai mua lại được", KHÔNG trừ ví. Ranh giới ngày = ĐÚNG hàm ngày của
//     chu kỳ sự kiện "day" (activity_store.resetIfNewCycle → side_effects.dayKey, RESET_HOUR 05:00).
//     Đếm theo sổ ví misc.wallet.log (kind "buy" + goods_id + t).
//   · Gói Nạp Đơn (event pack_usd, T218) + luồng admin KHÔNG đổi; đơn gói KC vẫn ghi sổ nạp (notePaid).
//   · Hồ sơ CŨ thiếu misc.cards / dòng sổ thiếu goods_id hoặc kind: không crash.
//
// Đối chứng âm: master (trước J282) trả "Gói này mỗi tháng chỉ mua được 1 lần" ở (a) và KHÔNG chặn
// lần mua thứ 2 của gói KC trong cùng ngày ở (c) ⇒ test này ĐỎ trên master.
//
// Chạy tay: MOCK_PORT=53821 PGDATABASE=ninja_test node work/tools/tests/t282_recharge_rules.js
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const H = new Harness({
  schema: process.env.T282_SCHEMA || "j282",
  mockPort: Number(process.env.MOCK_PORT) || PORTS.mockPort(282, "T282_MOCK_PORT"),
});
PORTS.testDatabase(); // luật cứng: test chỉ chạy trên DB *_test
const pg = (text, params) => sql(text, params, H.schema);
const CONF = require("../../decoded/res_vn/res/ConfigData.json");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => Math.floor(Date.now() / 1000);
// Giá $ của gói lẻ = ConfigData goods.price (cent) / 100 — cùng nguồn wallet.priceOf.
const usdOf = (id) => {
  const g = (CONF.goods || []).find((r) => Number(r.id) === Number(id));
  return Math.round((Number(g && g.price) || 0)) / 100;
};
const errMsg = (r) => String((r && r.error && (r.error.msg || r.error.message)) || JSON.stringify((r && r.error) || ""));
const CARD_EXPIRED_MSG = /^Thẻ còn \d+ ngày \(hết \d\d\/\d\d \d\d:\d\d\)\. Còn ≤ \d+ ngày mới gia hạn được — từ \d\d\/\d\d \d\d:\d\d$/;
const GOODS_TODAY_MSG = "Gói này hôm nay đã mua, " + require(path.join(__dirname, "../../server/side_effects")).RESET_HOUR + "h sáng mai mua lại được";

async function walletBal(ws) { return Number(((await H.rpc("WalletInfo", [], ws)).data || {}).balance); }
async function relogin(p) {
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  const login = await H.waitFor((x) => x.func_name === "Login", "reply Login", 8000, ws);
  if (!login.data || !login.data.player_id) throw new Error("Login lỗi: " + JSON.stringify(login.error || login));
  p.ws = ws;
  return ws;
}
// Nhân vật offline (server đã nhả `online_at`) rồi sửa `characters.data` — cùng chủ ghi với admin.
async function stopWs(p) {
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  for (let i = 0; i < 40; i++) {
    const rows = await pg("SELECT online_at FROM characters WHERE id=$1", [p.characterId]);
    if (!rows.length || !rows[0].online_at) return;
    await sleep(100);
  }
}
async function dataOf(id) {
  const rows = await pg("SELECT data FROM characters WHERE id=$1", [id]);
  return (rows[0] && rows[0].data) || {};
}
async function patchData(p, fn) {
  const d = await dataOf(p.characterId);
  fn(d);
  await pg("UPDATE characters SET data=$1::jsonb WHERE id=$2", [JSON.stringify(d), p.characterId]);
}
// Nạp $ ví = fixture DB (đường "Nạp ảnh" của admin đã có test riêng t83_wallet.js).
async function topup(p, usd) {
  await stopWs(p);
  await patchData(p, (d) => {
    d.misc = d.misc || {};
    d.misc.wallet = d.misc.wallet || { balance: 0, log: [] };
    d.misc.wallet.balance = usd;
  });
  await relogin(p);
}

(async () => {
  try {
    await H.prepare();
    await H.startMock();

    const p = await H.playAs(1, "t282a");
    await topup(p, 3000);

    // ============ (a) THẺ TUẦN 3104 hết hạn TRONG CÙNG THÁNG ⇒ mua lại được NGAY ============
    const a0 = await walletBal(p.ws);
    const buy1 = await H.rpc("CreateOrder", [3104], p.ws);
    const a1 = await walletBal(p.ws);
    H.check("(a) mua thẻ tuần 3104 bằng ví: paid = 1, trừ đúng giá ($120)",
      Number(buy1.data && buy1.data.paid) === 1 && Math.abs((a0 - a1) - 120) < 1e-6,
      JSON.stringify(buy1.data || buy1.error).slice(0, 160) + " " + a0 + " -> " + a1);
    // Tua hạn thẻ về QUÁ KHỨ (vẫn cùng tháng dương lịch) — master sẽ chặn vì "đã mua trong tháng".
    await stopWs(p);
    await patchData(p, (d) => {
      d.misc = d.misc || {};
      d.misc.cards = d.misc.cards || {};
      d.misc.cards["16"] = now() - 60; // 3104 = cards.TYPES 16
    });
    await relogin(p);
    const buy2 = await H.rpc("CreateOrder", [3104], p.ws);
    const a2 = await walletBal(p.ws);
    H.check("(a) thẻ 3104 ĐÃ HẾT HẠN (cùng tháng) ⇒ mua được ngay (bỏ luật 1 lần/tháng)",
      Number(buy2.data && buy2.data.paid) === 1 && Math.abs((a1 - a2) - 120) < 1e-6,
      errMsg(buy2).slice(0, 160) + " " + a1 + " -> " + a2);

    // ============ (b) THẺ CÒN HẠN ⇒ từ chối, ví KHÔNG đổi ============
    const b0 = await walletBal(p.ws);
    const buy3 = await H.rpc("CreateOrder", [3104], p.ws);
    const b1 = await walletBal(p.ws);
    H.check("(b) thẻ còn hạn > N ngày ⇒ lời đúng 'Thẻ còn X ngày (hết …). Còn ≤ N ngày mới gia hạn được — từ …' (J284)",
      CARD_EXPIRED_MSG.test(errMsg(buy3)), errMsg(buy3).slice(0, 160));
    H.check("(b) bị từ chối thì ví KHÔNG bị trừ", b0 === b1, b0 + " -> " + b1);

    // ============ (c) GÓI KC 3001: 1 lần/NGÀY, qua ngày mua lại được ============
    const u1 = usdOf(3001);
    const c0 = await walletBal(p.ws);
    const g1 = await H.rpc("CreateOrder", [3001], p.ws);
    const c1 = await walletBal(p.ws);
    H.check("(c) mua gói KC 3001 lần đầu: paid = 1, trừ đúng giá ($" + u1 + ")",
      Number(g1.data && g1.data.paid) === 1 && Math.abs((c0 - c1) - u1) < 1e-6,
      JSON.stringify(g1.data || g1.error).slice(0, 160) + " " + c0 + " -> " + c1);
    const g2 = await H.rpc("CreateOrder", [3001], p.ws);
    const c2 = await walletBal(p.ws);
    H.check("(c) mua gói KC 3001 lần 2 CÙNG NGÀY ⇒ lời đúng, từ chối",
      errMsg(g2) === GOODS_TODAY_MSG, errMsg(g2).slice(0, 160));
    H.check("(c) bị từ chối lần 2 thì ví KHÔNG bị trừ", c1 === c2, c1 + " -> " + c2);
    // Qua ngày: lùi dòng sổ "buy" của 3001 đúng 1 ngày (ranh giới ngày đọc từ chính t trong sổ).
    await stopWs(p);
    await patchData(p, (d) => {
      const log = (d.misc && d.misc.wallet && d.misc.wallet.log) || [];
      for (const e of log) {
        if (e && String(e.kind) === "buy" && Number(e.goods_id) === 3001) e.t = Number(e.t) - 86400;
      }
    });
    await relogin(p);
    const g3 = await H.rpc("CreateOrder", [3001], p.ws);
    const c3 = await walletBal(p.ws);
    H.check("(c) qua ngày (sổ lùi 1 ngày) ⇒ mua lại được, trừ đúng giá",
      Number(g3.data && g3.data.paid) === 1 && Math.abs((c2 - c3) - u1) < 1e-6,
      errMsg(g3).slice(0, 160) + " " + c2 + " -> " + c3);

    // ============ (d) GÓI KC KHÁC goods_id CÙNG NGÀY ⇒ mua được ============
    const u2 = usdOf(3002);
    const d0 = await walletBal(p.ws);
    const g4 = await H.rpc("CreateOrder", [3002], p.ws);
    const d1 = await walletBal(p.ws);
    H.check("(d) gói KC khác goods_id (3002) cùng ngày ⇒ mua được, trừ đúng giá ($" + u2 + ")",
      Number(g4.data && g4.data.paid) === 1 && Math.abs((d0 - d1) - u2) < 1e-6,
      errMsg(g4).slice(0, 160) + " " + d0 + " -> " + d1);

    // ============ (f) ĐƠN GÓI KC VẪN GHI SỔ NẠP (notePaid) để mở quà Nạp Đơn ============
    const dp = await dataOf(p.characterId);
    const rec = (dp.misc && dp.misc.recharge) || {};
    const recLog = Array.isArray(rec.log) ? rec.log : [];
    // notePaid ghi $ LÀM TRÒN (T218: 24.75 -> 25) — đúng số sự kiện Tổng nạp/Nạp Đơn đọc.
    H.check("(f) sổ nạp có đơn gói KC (usd = $" + Math.round(u1) + ") — notePaid vẫn gọi sau khi mua",
      recLog.some((e) => Number(e && e.usd) === Math.round(u1)),
      JSON.stringify(recLog.slice(-3)));

    // ============ (e) HỒ SƠ CŨ: thiếu misc.cards + dòng sổ thiếu goods_id/kind ⇒ không crash ============
    const q = await H.playAs(1, "t282e");
    await topup(q, 500);
    await stopWs(q);
    await patchData(q, (d) => {
      // Sổ ví kiểu cũ: có t/usd/balance, KHÔNG goods_id, KHÔNG kind; chưa từng có misc.cards/cardsMigrated.
      const bal = Number(d.misc && d.misc.wallet && d.misc.wallet.balance) || 500;
      d.misc = { wallet: { balance: bal, log: [
        { t: now() - 7200, usd: -1, vnd: -1000, balance: bal - 1 },
        { t: now() - 3600, usd: -2, vnd: -2000, balance: bal - 3 },
      ] } };
    });
    await relogin(q);
    let si = null, crash = "";
    try { si = await H.rpc("ServerInfo", [], q.ws); } catch (e) { crash = String(e && e.message || e); }
    H.check("(e) hồ sơ cũ: ServerInfo không crash (di trú thẻ đọc sổ thiếu goods_id)",
      !crash && !!(si && si.data), crash || String(JSON.stringify(si && si.error)).slice(0, 160));
    const e0 = await walletBal(q.ws);
    const eq = await H.rpc("CreateOrder", [3001], q.ws);
    const e1 = await walletBal(q.ws);
    H.check("(e) hồ sơ cũ: mua gói KC vẫn chạy (paid = 1), không vướng dòng sổ rác",
      Number(eq.data && eq.data.paid) === 1 && Math.abs((e0 - e1) - u1) < 1e-6,
      errMsg(eq).slice(0, 160) + " " + e0 + " -> " + e1);
    try { q.ws.close(); } catch (e) { /* đã đóng */ }

    await H.finish();
  } catch (e) {
    console.log("LỖI TEST: " + (e && e.stack || e));
    try { await H.finish(); } catch (e2) { process.exit(1); }
  }
})();
