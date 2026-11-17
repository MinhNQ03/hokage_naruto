// J284 — MÀN NẠP: LUẬT GIA HẠN THẺ + ĐỒNG HỒ MUA LẠI (người dùng chốt 17/11).
//
// Luật mới (thay hẳn J282 "thẻ còn hạn ⇒ từ chối"):
//   · THẺ NGÀY (goods 3101/3103/3104/3105): còn hạn > N ngày ⇒ TỪ CHỐI, ví KHÔNG trừ, lời
//     "Thẻ còn X ngày (hết dd/mm HH:mm). Còn ≤ N ngày mới gia hạn được — từ dd/mm HH:mm";
//     còn ≤ N ngày ⇒ MUA GIA HẠN được, hạn mới = hạn cũ + số ngày gói (cards.grant max(now,end)+days,
//     KHÔNG mất ngày nào); đã hết hạn ⇒ mua được ngay, hạn mới = now + số ngày gói.
//     N = tunable `wallet.card_renew_days` (mặc định 3) — đổi N thì luật, lời từ chối và dữ liệu màn Nạp
//     đổi theo, test này bắt buộc đi qua server thật (đổi DB rồi khởi động lại mock).
//   · DỮ LIỆU MÀN NẠP: WalletInfo (goods_today / reset_at / reset_in / card_renew_days / reset_hour) và
//     ServerInfo.playerInfo (WALLET_GOODS_TODAY / WALLET_RESET_AT / WALLET_CARD_RENEW_DAYS /
//     WALLET_RESET_HOUR) — client đếm ngược tới reset_at tuyệt đối, không tự đoán 5h.
//   · Hồ sơ CŨ (thiếu misc.cards, dòng sổ rác) KHÔNG crash.
//
// Đối chứng âm: master/J282 từ chối cả thẻ còn 2 ngày ⇒ (b) ĐỎ; J282 không gửi goods_today/reset_at ⇒ (e) ĐỎ.
//
// Chạy tay: MOCK_PORT=53841 PGDATABASE=ninja_test T284_SCHEMA=j284 node work/tools/tests/t284_shop_timers.js
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const H = new Harness({
  schema: process.env.T284_SCHEMA || "j284",
  mockPort: Number(process.env.MOCK_PORT) || PORTS.mockPort(284, "T284_MOCK_PORT"),
});
PORTS.testDatabase(); // luật cứng: test chỉ chạy trên DB *_test
const pg = (text, params) => sql(text, params, H.schema);
const CONF = require("../../decoded/res_vn/res/ConfigData.json");
const SE = require("../../server/side_effects"); // RESET_HOUR — cùng nguồn server
const DAY = 86400;
const TUNE_KEY = "wallet.card_renew_days";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => Math.floor(Date.now() / 1000);
// Số ngày của một lần mua = đúng dòng goods_drop.amount (nguồn server: cards.daysOf).
const daysOf = (goodsId) => {
  const row = (CONF.goods_drop || []).find((r) => Number(r.goods_id) === Number(goodsId));
  return Number(row && row.amount) || 0;
};
const usdOf = (id) => {
  const g = (CONF.goods || []).find((r) => Number(r.id) === Number(id));
  return Math.round(Number(g && g.price) || 0) / 100;
};
// Giá ví của THẺ tính bằng VND cố định (wallet.CARD_VND) đổi theo tỉ giá — không phải goods.price.
const W = require("../../server/wallet");
const cardUsd = (id) => W.round2((Number(W.CARD_VND[id]) * W.RATE_USD) / W.RATE_VND);
// Kênh NOTIFY của tunable cho schema test — admin/game LISTEN theo tên này, phát là mock nạp lại.
const TUNE_CHANNEL = require("../../server/tunables").channelName(H.schema);
const errMsg = (r) => String((r && r.error && (r.error.msg || r.error.message)) || JSON.stringify((r && r.error) || ""));
// Lời từ chối của J284 — dựng từ N để test đổi tunable vẫn so đúng.
const denyRe = (n) => new RegExp("^Thẻ còn \\d+ ngày \\(hết \\d\\d/\\d\\d \\d\\d:\\d\\d\\)\\. Còn ≤ " + n +
  " ngày mới gia hạn được — từ \\d\\d/\\d\\d \\d\\d:\\d\\d$");

async function walletInfo(ws) { return ((await H.rpc("WalletInfo", [], ws)).data) || {}; }
async function walletBal(ws) { return Number((await walletInfo(ws)).balance); }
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
async function topup(p, usd) {
  await stopWs(p);
  await patchData(p, (d) => {
    d.misc = d.misc || {};
    d.misc.wallet = d.misc.wallet || { balance: 0, log: [] };
    d.misc.wallet.balance = usd;
  });
  await relogin(p);
}
// Đặt hạn thẻ `type` (11/12/16/17) về đúng mốc giây — cùng chỗ ghi admin: characters.data.misc.cards.
async function setCard(p, type, endSec) {
  await stopWs(p);
  await patchData(p, (d) => {
    d.misc = d.misc || {};
    d.misc.cards = d.misc.cards || {};
    d.misc.cardsMigrated = 1; // đã là dạng mốc tuyệt đối, đừng để ensure() di trú lại
    d.misc.cards[String(type)] = endSec;
  });
  await relogin(p);
}
async function resetAtFromServer(ws) { return Number((await walletInfo(ws)).reset_at) || 0; }

(async () => {
  try {
    await H.prepare();
    await H.startMock();

    const p = await H.playAs(1, "t284a");
    await topup(p, 3000);

    // ============ (a) THẺ TUẦN 3104 còn 5 NGÀY (> N = 3) ⇒ TỪ CHỐI, ví KHÔNG đổi ============
    const exp5 = now() + 5 * DAY;
    await setCard(p, 16, exp5); // 3104 = cards.TYPES 16
    const a0 = await walletBal(p.ws);
    const buy1 = await H.rpc("CreateOrder", [3104], p.ws);
    const a1 = await walletBal(p.ws);
    H.check("(a) thẻ 3104 còn 5 ngày ⇒ lời đúng 'Thẻ còn X ngày (hết …). Còn ≤ 3 ngày mới gia hạn được — từ …'",
      denyRe(3).test(errMsg(buy1)), errMsg(buy1).slice(0, 200));
    H.check("(a) bị từ chối thì ví KHÔNG bị trừ", a0 === a1, a0 + " -> " + a1);

    // ============ (b) còn 2 NGÀY (≤ N) ⇒ MUA GIA HẠN được, hạn mới NỐI TIẾP ============
    const exp2 = now() + 2 * DAY;
    await setCard(p, 16, exp2);
    const b0 = await walletBal(p.ws);
    const buy2 = await H.rpc("CreateOrder", [3104], p.ws);
    const b1 = await walletBal(p.ws);
    const weekPrice = cardUsd(3104);
    H.check("(b) còn 2 ngày ⇒ mua được (paid = 1, trừ đúng giá $" + weekPrice + ")",
      Number(buy2.data && buy2.data.paid) === 1 && Math.abs((b0 - b1) - weekPrice) < 1e-6,
      errMsg(buy2) + " " + b0 + " -> " + b1);
    const expAfter2 = Number(((await dataOf(p.characterId)).misc.cards || {})["16"]) || 0;
    H.check("(b) hạn mới = hạn CŨ + " + daysOf(3104) + " ngày (nối tiếp, không mất ngày nào)",
      Math.abs(expAfter2 - (exp2 + daysOf(3104) * DAY)) <= 5, exp2 + " -> " + expAfter2 + " (lệch " +
      (expAfter2 - exp2) + ", cần " + daysOf(3104) * DAY + ")");

    // ============ (c) ĐÃ HẾT HẠN ⇒ mua được NGAY, hạn mới = now + số ngày gói ============
    await setCard(p, 16, now() - 3600);
    const buy3 = await H.rpc("CreateOrder", [3104], p.ws);
    const expAfter3 = Number(((await dataOf(p.characterId)).misc.cards || {})["16"]) || 0;
    H.check("(c) thẻ hết hạn ⇒ mua được, hạn mới = bây giờ + " + daysOf(3104) + " ngày",
      Number(buy3.data && buy3.data.paid) === 1 && Math.abs(expAfter3 - (now() + daysOf(3104) * DAY)) <= 10,
      errMsg(buy3) + " hạn " + expAfter3 + " so với " + (now() + daysOf(3104) * DAY));

    // ============ (e) DỮ LIỆU MÀN NẠP: gói KC đã mua hôm nay + mốc reset kế tiếp ============
    const u1 = usdOf(3001);
    const g0 = await walletBal(p.ws);
    const gbuy = await H.rpc("CreateOrder", [3001], p.ws);
    const g1 = await walletBal(p.ws);
    H.check("(e) mua gói KC 3001 bằng ví: paid = 1, trừ đúng giá", Number(gbuy.data && gbuy.data.paid) === 1 &&
      Math.abs((g0 - g1) - u1) < 1e-6, errMsg(gbuy) + " " + g0 + " -> " + g1);
    const wi = await walletInfo(p.ws);
    const today = (wi.goods_today || []).map(Number);
    H.check("(e) WalletInfo.goods_today có 3001 ngay sau khi mua (client hiện đồng hồ, không cần vào lại màn)",
      today.indexOf(3001) >= 0, JSON.stringify(wi).slice(0, 240));
    H.check("(e) reset_at là mốc tuyệt đối TRONG TƯƠNG LAI và ≤ 1 ngày; reset_in = reset_at - now",
      Number(wi.reset_at) > now() && Number(wi.reset_at) - now() <= DAY + 5 &&
      Math.abs(Number(wi.reset_in) - (Number(wi.reset_at) - now())) <= 3,
      "reset_at=" + wi.reset_at + " reset_in=" + wi.reset_in + " now=" + now());
    const rh = new Date(Number(wi.reset_at) * 1000);
    H.check("(e) reset_at đúng mốc RESET_HOUR (" + SE.RESET_HOUR + "h) giờ địa phương",
      rh.getHours() === Number(SE.RESET_HOUR) && rh.getMinutes() === 0 && rh.getSeconds() === 0,
      rh.toString());
    H.check("(e) WalletInfo có card_renew_days = 3 và reset_hour = " + SE.RESET_HOUR,
      Number(wi.card_renew_days) === 3 && Number(wi.reset_hour) === Number(SE.RESET_HOUR), JSON.stringify(wi).slice(0, 200));

    const si = await H.rpc("ServerInfo", [], p.ws);
    const pi = (si.data && si.data.playerInfo) || {};
    H.check("(e) ServerInfo.playerInfo mang cùng dữ liệu (WALLET_GOODS_TODAY / WALLET_RESET_AT / WALLET_CARD_RENEW_DAYS)",
      (pi.WALLET_GOODS_TODAY || []).map(Number).indexOf(3001) >= 0 && Number(pi.WALLET_RESET_AT) > now() &&
      Number(pi.WALLET_CARD_RENEW_DAYS) === 3 && Number(pi.WALLET_RESET_HOUR) === Number(SE.RESET_HOUR) &&
      Math.abs(Number(pi.WALLET_RESET_AT) - Number(wi.reset_at)) <= 3,
      JSON.stringify({ t: pi.WALLET_GOODS_TODAY, at: pi.WALLET_RESET_AT, n: pi.WALLET_CARD_RENEW_DAYS }));
    H.check("(e) hạn thẻ vẫn đi cùng gói playerInfo (client vẽ ô thẻ từ đây)",
      Number(pi.PLAYER_WEEK_CARD_EXPIRE_TIME) === expAfter3,
      "PLAYER_WEEK_CARD_EXPIRE_TIME=" + pi.PLAYER_WEEK_CARD_EXPIRE_TIME + " cần " + expAfter3);

    // Qua mốc reset (đẩy dòng sổ mua về HÔM QUA) ⇒ hết "đã mua hôm nay", KHÔNG cần đổi code client.
    await stopWs(p);
    await patchData(p, (d) => {
      const log = (d.misc.wallet && d.misc.wallet.log) || [];
      for (const e of log) if (e && Number(e.goods_id) === 3001) e.t = Number(e.t) - DAY;
    });
    await relogin(p);
    const wi2 = await walletInfo(p.ws);
    H.check("(e) dòng sổ mua lùi 1 ngày ⇒ goods_today KHÔNG còn 3001 (mua lại được ngay sau reset)",
      (wi2.goods_today || []).map(Number).indexOf(3001) < 0 && Number(wi2.reset_at) > now(),
      JSON.stringify(wi2).slice(0, 240));

    // ============ (d) ĐỔI TUNABLE N = 10 ⇒ luật + lời từ chối đổi theo ============
    // Ghi DB rồi pg_notify đúng kênh (admin cũng đi đường này) ⇒ mock LISTEN và nạp lại tunable,
    // KHÔNG phải khởi động lại server (không làm mất phiên đăng nhập).
    await pg("DELETE FROM server_tunables WHERE key=$1", [TUNE_KEY]);
    await pg("INSERT INTO server_tunables (server_id, key, value) VALUES (0,$1,$2)", [TUNE_KEY, 10]);
    await pg("SELECT pg_notify($1,'t284')", [TUNE_CHANNEL]);
    await sleep(800);
    const wi3 = await walletInfo(p.ws);
    H.check("(d) đổi tunable " + TUNE_KEY + " = 10 ⇒ WalletInfo.card_renew_days = 10",
      Number(wi3.card_renew_days) === 10, "card_renew_days=" + wi3.card_renew_days);

    const exp5b = now() + 5 * DAY;
    await setCard(p, 16, exp5b);
    const d1 = await H.rpc("CreateOrder", [3104], p.ws);
    const expAfterD = Number(((await dataOf(p.characterId)).misc.cards || {})["16"]) || 0;
    H.check("(d) N = 10 ⇒ thẻ còn 5 ngày MUA ĐƯỢC (luật đi theo tunable), hạn nối tiếp",
      Number(d1.data && d1.data.paid) === 1 && Math.abs(expAfterD - (exp5b + daysOf(3104) * DAY)) <= 5,
      errMsg(d1) + " " + exp5b + " -> " + expAfterD);

    await setCard(p, 16, now() + 20 * DAY);
    const d2 = await H.rpc("CreateOrder", [3104], p.ws);
    H.check("(d) N = 10 ⇒ thẻ còn 20 ngày vẫn bị từ chối, và lời nhắc ghi '≤ 10 ngày'",
      denyRe(10).test(errMsg(d2)), errMsg(d2).slice(0, 200));

    // Trả môi trường về mặc định (test khác / chạy lại không bị dính N = 10).
    await pg("DELETE FROM server_tunables WHERE key=$1", [TUNE_KEY]);
    await H.stopMock();
    await H.startMock();

    // ============ (f) HỒ SƠ CŨ: thiếu misc.cards + dòng sổ rác ⇒ không crash ============
    const q = await H.playAs(1, "t284b"); // cùng server id với relogin() bên dưới
    await sleep(1200); // để server ghi xong hồ sơ mới tạo rồi mới sửa tay (tránh bị flush đè)
    await stopWs(q);
    await patchData(q, (d) => {
      d.misc = d.misc || {};
      delete d.misc.cards;
      delete d.misc.cardsMigrated;
      d.misc.wallet = d.misc.wallet || { balance: 0, log: [] };
      d.misc.wallet.log = [{ t: now() - 3 * DAY, amount: 100 }]; // dòng sổ kiểu cũ, thiếu kind/goods_id
    });
    await relogin(q);
    const siQ = await H.rpc("ServerInfo", [], q.ws);
    const wiQ = await walletInfo(q.ws);
    H.check("(f) hồ sơ cũ: ServerInfo + WalletInfo không crash, vẫn có đủ khoá đồng hồ",
      !!(siQ.data && siQ.data.playerInfo) && Array.isArray(wiQ.goods_today) &&
      Number(wiQ.card_renew_days) === 3 && Number(wiQ.reset_at) > now(),
      JSON.stringify(wiQ).slice(0, 200));
    await topup(q, 600); // nạp ví sau khi hồ sơ đã ở dạng cũ (đường nạp của admin, như t282)
    const e0 = await walletBal(q.ws);
    const buyQ = await H.rpc("CreateOrder", [3001], q.ws);
    const e1 = await walletBal(q.ws);
    H.check("(f) hồ sơ cũ mua gói KC vẫn chạy (paid = 1), không vướng dòng sổ rác",
      Number(buyQ.data && buyQ.data.paid) === 1 && Math.abs((e0 - e1) - u1) < 1e-6,
      errMsg(buyQ) + " " + e0 + " -> " + e1);
    try { q.ws.close(); } catch (e) { /* đã đóng */ }

    await H.finish();
  } catch (e) {
    console.log("LỖI TEST: " + (e && e.stack || e));
    try { await H.finish(); } catch (e2) { process.exit(1); }
  }
})();
