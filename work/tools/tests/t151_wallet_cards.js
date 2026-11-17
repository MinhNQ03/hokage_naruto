// J151 — THẺ: mua bằng ví $ → hạn đúng theo TỪNG loại thẻ → quà NGÀY của thẻ nhận được (1 lần/ngày).
//
// Bốn lỗi gốc (đối chứng âm: test này ĐỎ trên master 9bac1d01):
//   (a) goods_override.js:99-100 cộng MỌI thẻ (type 11/12/16/17) vào CÙNG `st.attr.card_time` tính từ
//       0 ⇒ hạn ra năm 1970 ⇒ client hiện "Đã hết hạn" (ShopStoneItemRender.js:7-10); thẻ vàng/tuần
//       không có hạn riêng.
//   (b) zz_events.js:158-160 (dailyCount) + z_seed_shop.js:53 (ServerInfo.playerInfo) chỉ hồ sơ ADMIN
//       mới có khoá thẻ ⇒ người mua thẻ THẬT không thấy dòng thẻ trong Nhiệm vụ ngày
//       (MissionMain.js:52-53) và Shop không có hạn.
//   (c) zz_events.js DailyTaskAward: dòng thẻ (task_type 0/1/19/21/23) có `amount` = 0 nên kiểm tiến độ
//       luôn đạt ⇒ ai cũng nhận 6.000 KC + 10tr vàng/ngày dù chưa mua thẻ.
//   (d) "số hiện = số nhận": client hiện first_buy_extra_stone là KC "Nhận ngay"
//       (ShopStoneItemRender.js:19-20) nhưng wallet.rewardsOf chỉ trao số ngày thẻ.
//
// Chạy tay: MOCK_PORT=9151 node work/tools/tests/t151_wallet_cards.js
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const H = new Harness({
  schema: PORTS.schema("t151", process.env.T151_SCHEMA),
  mockPort: PORTS.mockPort(151, "T151_MOCK_PORT"),
});
PORTS.testDatabase(); // luật cứng: test chỉ chạy trên DB *_test
const pg = (text, params) => sql(text, params, H.schema);
const CONF = require("../../decoded/res_vn/res/ConfigData.json");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => Math.floor(Date.now() / 1000);

// Số client HIỆN (cùng nguồn ConfigData.goods_drop mà ShopStoneItemRender.js:19-20 đọc).
const firstBuy = (id) => Number(((CONF.goods_drop || []).find((r) => Number(r.goods_id) === Number(id)) || {}).first_buy_extra_stone) || 0;
const rewardRows = (taskType) => {
  const t = CONF.daily_task.find((x) => Number(x.task_type) === Number(taskType)) || {};
  const out = [];
  for (let i = 1; i <= 3; i++) {
    if (Number(t["award_type_" + i])) {
      out.push({ type: Number(t["award_type_" + i]), item_id: Number(t["award_id_" + i]) || 0, amount: Number(t["award_amount_" + i]) || 0 });
    }
  }
  return out;
};
const sumBy = (rows, type) => rows.filter((r) => r.type === type).reduce((a, r) => a + r.amount, 0);

async function attrOf(ws) { const r = await H.rpc("PlayerInfo", [], ws); return (r.data && r.data.player_attr) || {}; }
const asList = (v) => (Array.isArray(v) ? v : (v && typeof v === "object" ? Object.values(v).filter((x) => x && typeof x === "object") : []));
async function bagOf(ws) { const r = await H.rpc("BagInfo", [], ws); return asList((r.data && (r.data.items || r.data.bag)) || []); }
const itemAmount = (bag, id) => bag.filter((x) => Number(x.item_id) === Number(id)).reduce((a, x) => a + (Number(x.amount) || 0), 0);
const daily = async (ws) => ((await H.rpc("DailyInfo", [], ws)).data || {}).dailyCount || {};
const errMsg = (r) => String((r && r.error && (r.error.msg || r.error.message)) || JSON.stringify((r && r.error) || ""));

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
async function patchData(p, fn) {
  const rows = await pg("SELECT data FROM characters WHERE id=$1", [p.characterId]);
  const d = rows[0].data || {};
  fn(d);
  await pg("UPDATE characters SET data=$1::jsonb WHERE id=$2", [JSON.stringify(d), p.characterId]);
}
// Nạp $ ví = fixture DB (đường "Nạp ảnh" của admin đã có test riêng t83_wallet.js (4)).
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

    // ================= (0) tài khoản mới: KHÔNG có thẻ nào =================
    const p = await H.playAs(1, "t151a");
    await topup(p, 400);
    const d0 = await daily(p.ws);
    H.check("(0) tài khoản mới không có hạn thẻ nào (bug b: trước đây chỉ ADMIN mới có)",
      d0.PLAYER_CARD_EXPIRE_TIME === undefined && d0.PLAYER_GOLD_CARD_EXPIRE_TIME === undefined
        && d0.MONTH_CARD_FOREVER === undefined, JSON.stringify(d0).slice(0, 200));

    // ================= (1) mua thẻ tháng VÀNG 3103 bằng ví =================
    const a0 = await attrOf(p.ws);
    const buy = await H.rpc("CreateOrder", [3103], p.ws);
    const a1 = await attrOf(p.ws);
    H.check("(1) mua thẻ bằng ví: paid = 1", !!(buy.data && Number(buy.data.paid) === 1),
      JSON.stringify(buy.data || buy.error).slice(0, 200));
    H.check("(1) KC nhận = số client hiện (first_buy_extra_stone = " + firstBuy(3103) + ", bug d)",
      Number(a1.stone) - Number(a0.stone) === firstBuy(3103), a0.stone + " -> " + a1.stone);
    const d1 = await daily(p.ws);
    const endGold = d1.PLAYER_GOLD_CARD_EXPIRE_TIME;
    H.check("(1) hạn thẻ tháng vàng = now + 30 ngày (bug a: trước đây = 1970)",
      Math.abs(Number(endGold) - (now() + 30 * 86400)) <= 180, "end=" + endGold);
    H.check("(1) thẻ vàng KHÔNG dùng chung hạn với thẻ tháng", d1.PLAYER_CARD_EXPIRE_TIME === undefined,
      JSON.stringify(d1).slice(0, 200));
    const si = await H.rpc("ServerInfo", [], p.ws);
    const pi = (si.data && si.data.playerInfo) || {};
    H.check("(1) ServerInfo.playerInfo có hạn thẻ + cờ đã mua (bug b)",
      Number(pi.PLAYER_GOLD_CARD_EXPIRE_TIME) === Number(endGold) && Number(pi["PLAYER_GOODS_COUNT_ID_3103"]) === 1,
      JSON.stringify(pi).slice(0, 240));

    // ================= (2) quà NGÀY của thẻ vàng (task_type 1) =================
    const t1 = rewardRows(1);
    const b0 = await attrOf(p.ws);
    const bag0 = await bagOf(p.ws);
    const claim = await H.rpc("DailyTaskAward", [1], p.ws);
    H.check("(2) nhận quà ngày của thẻ vàng: không lỗi", !claim.error, errMsg(claim));
    const b1 = await attrOf(p.ws);
    const bag1 = await bagOf(p.ws);
    H.check("(2) KC đúng dòng thưởng (type 5 = " + sumBy(t1, 5) + ")",
      Number(b1.stone) - Number(b0.stone) === sumBy(t1, 5), b0.stone + " -> " + b1.stone);
    H.check("(2) vàng đúng dòng thưởng (type 4 = " + sumBy(t1, 4) + ")",
      Number(b1.gold) - Number(b0.gold) === sumBy(t1, 4), b0.gold + " -> " + b1.gold);
    for (const r of t1.filter((x) => x.type === 1)) {
      H.check("(2) vật phẩm " + r.item_id + " ×" + r.amount,
        itemAmount(bag1, r.item_id) - itemAmount(bag0, r.item_id) === r.amount,
        itemAmount(bag0, r.item_id) + " -> " + itemAmount(bag1, r.item_id));
    }
    const again = await H.rpc("DailyTaskAward", [1], p.ws);
    H.check("(2) nhận lần 2 trong cùng ngày bị từ chối", !!again.error, JSON.stringify(again.data || "").slice(0, 120));

    // ================= (3) tài khoản KHÔNG có thẻ: mọi dòng thẻ bị từ chối (bug c) =================
    const q = await H.playAs(1, "t151b");
    const c0 = await attrOf(q.ws);
    for (const tt of [0, 1, 19, 21, 23]) {
      const r = await H.rpc("DailyTaskAward", [tt], q.ws);
      H.check("(3) không có thẻ ⇒ từ chối task_type " + tt + " (bug c)",
        !!r.error && /thẻ/i.test(errMsg(r)) && /hết hạn/i.test(errMsg(r)), errMsg(r).slice(0, 160));
    }
    const c1 = await attrOf(q.ws);
    H.check("(3) KC/vàng của tài khoản không có thẻ KHÔNG đổi",
      Number(c1.stone) === Number(c0.stone) && Number(c1.gold) === Number(c0.gold),
      c0.stone + "/" + c0.gold + " -> " + c1.stone + "/" + c1.gold);

    // ================= (4) thẻ HẾT HẠN: không nhận được, Shop vẫn thấy hạn cũ =================
    await topup(q, 400);
    const wbuy = await H.rpc("CreateOrder", [3104], q.ws); // thẻ tuần vàng, type 16, task_type 21
    H.check("(4) mua thẻ tuần vàng 3104: paid = 1", !!(wbuy.data && Number(wbuy.data.paid) === 1),
      JSON.stringify(wbuy.data || wbuy.error).slice(0, 160));
    const dWeek = await daily(q.ws);
    H.check("(4) hạn thẻ tuần vàng = now + 7 ngày (tách khỏi thẻ tháng/vàng)",
      Math.abs(Number(dWeek.PLAYER_WEEK_CARD_EXPIRE_TIME) - (now() + 7 * 86400)) <= 180
        && dWeek.PLAYER_GOLD_CARD_EXPIRE_TIME === undefined, JSON.stringify(dWeek).slice(0, 240));
    const past = now() - 10;
    await stopWs(q);
    await patchData(q, (d) => {
      d.misc = d.misc || {};
      d.misc.cards = d.misc.cards || {};
      d.misc.cards[16] = past; // hết hạn 10 giây trước
      d.misc.cardsMigrated = 1; // không cho di trú dựng lại hạn từ sổ ví
    });
    await relogin(q);
    const exp = await H.rpc("DailyTaskAward", [21], q.ws);
    H.check("(4) thẻ hết hạn ⇒ từ chối nhận quà ngày", !!exp.error && /hết hạn/i.test(errMsg(exp)),
      errMsg(exp).slice(0, 160));
    const dExp = await daily(q.ws);
    H.check("(4) Shop vẫn thấy hạn ĐÃ QUA để hiện 'Đã hết hạn'", Number(dExp.PLAYER_WEEK_CARD_EXPIRE_TIME) === past,
      "week=" + dExp.PLAYER_WEEK_CARD_EXPIRE_TIME);

    // ================= (5) DI TRÚ hồ sơ cũ (card_time = số ngày) =================
    const T0 = now() - 5 * 86400; // mua thẻ vàng 5 ngày trước
    await stopWs(q);
    await patchData(q, (d) => {
      d.attr = d.attr || {};
      d.attr.card_time = 2592000; // 30 ngày kiểu cũ (cộng dồn từ 0) — hạn thật nằm trong sổ ví
      d.misc = d.misc || {};
      delete d.misc.cards;
      delete d.misc.cardsMigrated;
      d.misc.wallet = { balance: d.misc.wallet ? d.misc.wallet.balance : 400, log: [{ t: T0, usd: 59.96, vnd: 14990, goods_id: 3103, kind: "buy", balance: 340 }] };
    });
    await relogin(q);
    const dMig = await daily(q.ws);
    const aMig = await attrOf(q.ws);
    H.check("(5) di trú: hạn thẻ vàng dựng lại = lúc mua + 30 ngày (bug a)",
      Number(dMig.PLAYER_GOLD_CARD_EXPIRE_TIME) === T0 + 30 * 86400, "end=" + dMig.PLAYER_GOLD_CARD_EXPIRE_TIME);
    H.check("(5) di trú: bỏ hạn 1970 ở card_time (không mua thẻ tháng)",
      Number(aMig.card_time) === 0 && dMig.PLAYER_CARD_EXPIRE_TIME === undefined, "card_time=" + aMig.card_time);


    // ================= (6) gói KC THƯỜNG 3001: bonus lần đầu chỉ lần đầu (bug: đã-mua tính sau khi ghi sổ) =================
    // 3001 = gói kim cương (goods.price 2475 ⇒ $24.75), goods_drop amount 2500 + first_buy_extra_stone 2500.
    const GOOD = 3001;
    const amountOf = (id) => Number(((CONF.goods_drop || []).find((r) => Number(r.goods_id) === Number(id)) || {}).amount) || 0;
    const r6 = await H.playAs(1, "t151c");
    await topup(r6, 400);
    const k0 = await attrOf(r6.ws);
    const k1o = await H.rpc("CreateOrder", [GOOD], r6.ws);
    const k1 = await attrOf(r6.ws);
    H.check("(6) mua gói KC 3001 lần 1: paid = 1", !!(k1o.data && Number(k1o.data.paid) === 1),
      JSON.stringify(k1o.data || k1o.error).slice(0, 160));
    H.check("(6) lần 1 KC = amount + first_buy_extra_stone (" + amountOf(GOOD) + " + " + firstBuy(GOOD) + ")",
      Number(k1.stone) - Number(k0.stone) === amountOf(GOOD) + firstBuy(GOOD), k0.stone + " -> " + k1.stone);
    // J282 (người dùng chốt 17/11): gói KC mua tối đa 1 lần/NGÀY server — lần 2 CÙNG NGÀY bị từ chối,
    // KHÔNG trừ ví. Muốn kiểm "bonus lần đầu không lặp lại" thì phải lùi dòng sổ sang NGÀY trước.
    await topup(r6, 400);
    const k2o = await H.rpc("CreateOrder", [GOOD], r6.ws);
    const k2 = await attrOf(r6.ws);
    const GOODS_TODAY_MSG = "Gói này hôm nay đã mua, " + require(path.join(__dirname, "../../server/side_effects")).RESET_HOUR + "h sáng mai mua lại được";
    H.check("(6) mua gói KC 3001 lần 2 CÙNG NGÀY ⇒ J282 từ chối '" + GOODS_TODAY_MSG + "'",
      errMsg(k2o) === GOODS_TODAY_MSG, errMsg(k2o).slice(0, 160));
    H.check("(6) bị từ chối thì KC KHÔNG đổi", Number(k2.stone) === Number(k1.stone), k1.stone + " -> " + k2.stone);
    await stopWs(r6);
    await patchData(r6, (d) => {
      const log = (d.misc && d.misc.wallet && d.misc.wallet.log) || [];
      for (const e of log) if (e && String(e.kind) === "buy" && Number(e.goods_id) === GOOD) e.t = Number(e.t) - 86400;
    });
    await relogin(r6);
    const k3o = await H.rpc("CreateOrder", [GOOD], r6.ws);
    const k3 = await attrOf(r6.ws);
    H.check("(6) qua ngày: mua gói KC 3001 lần nữa được (paid = 1)",
      !!(k3o.data && Number(k3o.data.paid) === 1), JSON.stringify(k3o.data || k3o.error).slice(0, 160));
    H.check("(6) lần sau KC = amount (bonus lần đầu KHÔNG lặp lại)",
      Number(k3.stone) - Number(k2.stone) === amountOf(GOOD), k2.stone + " -> " + k3.stone);
    H.finish();
  } catch (e) {
    console.log("EXCEPTION: " + (e && e.stack || e));
    try { H.finish(); } catch (e2) { process.exit(1); }
  }
})();
