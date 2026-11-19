// J334 — Thẻ Tháng Bạch Kim (goods 3106, task_type 24): mua, quà nhận ngay, quà ngày ×2, hết hạn, gia hạn, thẻ cũ.
// Chạy: node work/tools/tests/t334_key_card.js
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const H = new Harness({
  schema: PORTS.schema("t334", process.env.T334_SCHEMA),
  mockPort: PORTS.mockPort(334, "T334_MOCK_PORT"),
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


const GOODS = 3106, TASK = 24, KEY = 10430, MAT = 10040, IRON = 10410;
const DAILY = [{ id: KEY, n: 20 }, { id: MAT, n: 2 }, { id: IRON, n: 1 }];
const stoneOf = async (ws) => Number((await attrOf(ws)).stone);
const nextDay = async (p, shiftCardsDays) => { // "đồng hồ giả": lùi mốc ngày + hạn thẻ/sổ ví đi N ngày ⇒ như thể N ngày trôi qua
  await stopWs(p);
  await patchData(p, (d) => {
    d.misc.sideDaily = { day: "", progress: {}, done: {}, sp: {} };
    if (shiftCardsDays) for (const k of Object.keys(d.misc.cards || {})) d.misc.cards[k] = Number(d.misc.cards[k]) - shiftCardsDays * 86400;
  });
  await relogin(p);
};
(async () => {
  try {
    await H.prepare();
    await H.startMock();
    const p = await H.playAs(1, "t334a");
    await topup(p, 1000);

    // (0) cấu hình: hàng thêm qua rows_add có mặt, id không trùng
    const S = require(path.join(__dirname, "../../server/state"));
    const gd = (S.CONFIG.goods_drop || []).filter((r) => Number(r.goods_id) === GOODS);
    const dt = (S.CONFIG.daily_task || []).filter((r) => Number(r.task_type) === TASK);
    H.check("(0) goods 3106 + 2 dòng goods_drop + 1 dòng daily_task đúng 1 lần",
      (S.CONFIG.goods || []).filter((r) => r.id === GOODS).length === 1 && gd.length === 2 && dt.length === 1,
      gd.length + "/" + dt.length);
    H.check("(0) giá = $800 (200.000đ × 4/1000)", require("../../server/wallet").priceOf(GOODS).usd === 800);

    // (1) cửa sổ chưa có thẻ: daily bị từ chối
    const none = await H.rpc("DailyTaskAward", [TASK], p.ws);
    H.check("(1) chưa mua thẻ ⇒ DailyTaskAward 24 bị từ chối", !!none.error, errMsg(none).slice(0, 100));

    // (2) mua: trừ ví $800, KC 60.000 + 30 Chìa vàng nhận 1 lần, hạn +30 ngày
    const a0 = await stoneOf(p.ws), bag0 = await bagOf(p.ws);
    const w0 = (await H.rpc("WalletInfo", [], p.ws)).data;
    const buy = await H.rpc("CreateOrder", [GOODS], p.ws);
    H.check("(2) mua paid=1", !!(buy.data && Number(buy.data.paid) === 1), JSON.stringify(buy.data || buy.error).slice(0, 160));
    const a1 = await stoneOf(p.ws), bag1 = await bagOf(p.ws);
    const w1 = (await H.rpc("WalletInfo", [], p.ws)).data;
    H.check("(2) ví giảm đúng $800", Math.abs(Number(w0.balance) - Number(w1.balance) - 800) < 0.01, w0.balance + " -> " + w1.balance);
    H.check("(2) KC nhận ngay = 60.000", a1 - a0 === 60000, a0 + " -> " + a1);
    H.check("(2) 30 Chìa vàng nhận ngay (đúng 1 lần)", itemAmount(bag1, KEY) - itemAmount(bag0, KEY) === 30,
      itemAmount(bag0, KEY) + " -> " + itemAmount(bag1, KEY));
    const d2 = await daily(p.ws);
    const end0 = Number(d2.PLAYER_KEY_CARD_EXPIRE_TIME);
    H.check("(2) hạn = now + 30 ngày, khoá riêng, không đụng thẻ khác",
      Math.abs(end0 - (now() + 30 * 86400)) <= 180 && d2.PLAYER_GOLD_CARD_EXPIRE_TIME === undefined && d2.PLAYER_CARD_EXPIRE_TIME === undefined,
      JSON.stringify(d2).slice(0, 200));
    const si = (await H.rpc("ServerInfo", [], p.ws)).data.playerInfo || {};
    H.check("(2) ServerInfo có hạn thẻ Chìa + cờ đã mua", Number(si.PLAYER_KEY_CARD_EXPIRE_TIME) === end0 && Number(si.PLAYER_GOODS_COUNT_ID_3106) === 1);

    // (3) quà ngày ×2 ngày: đúng 20 Chìa vàng + 2 Mật quyển + 1 Chìa sắt + 8.000 KC; lần 2 cùng ngày từ chối
    for (let day = 1; day <= 2; day++) {
      const s0 = await stoneOf(p.ws), b0 = await bagOf(p.ws);
      const c = await H.rpc("DailyTaskAward", [TASK], p.ws);
      H.check("(3) ngày " + day + " nhận không lỗi", !c.error, errMsg(c));
      const s1 = await stoneOf(p.ws), b1 = await bagOf(p.ws);
      H.check("(3) ngày " + day + " KC +8.000", s1 - s0 === 8000, s0 + " -> " + s1);
      for (const it of DAILY) H.check("(3) ngày " + day + " item " + it.id + " ×" + it.n,
        itemAmount(b1, it.id) - itemAmount(b0, it.id) === it.n, itemAmount(b0, it.id) + " -> " + itemAmount(b1, it.id));
      const again = await H.rpc("DailyTaskAward", [TASK], p.ws);
      H.check("(3) ngày " + day + " nhận lần 2 cùng ngày bị từ chối", !!again.error);
      if (day === 1) await nextDay(p, 1);
    }
    // quà ngày khớp hàng client hiển thị (promised = received)
    const row = dt[0];
    H.check("(3) hàng daily_task hiển thị = số trao (20/2/1 vật phẩm + 8.000 KC)",
      row.award_id_1 === KEY && row.award_amount_1 === 20 && row.award_id_2 === MAT && row.award_amount_2 === 2
      && row.award_id_3 === IRON && row.award_amount_3 === 1 && row.award_type_4 === 5 && row.award_amount_4 === 8000);

    // (4) gia hạn: còn > 3 ngày từ chối (ví không đổi); ≤ 3 ngày được, hạn nối tiếp
    const wBefore = Number((await H.rpc("WalletInfo", [], p.ws)).data.balance);
    const deny = await H.rpc("CreateOrder", [GOODS], p.ws);
    const wAfterDeny = Number((await H.rpc("WalletInfo", [], p.ws)).data.balance);
    H.check("(4) còn ~28 ngày ⇒ mua lại bị từ chối, ví không đổi", !!deny.error && wBefore === wAfterDeny, errMsg(deny).slice(0, 120));
    const cur = Number((await daily(p.ws)).PLAYER_KEY_CARD_EXPIRE_TIME);
    await stopWs(p);
    await patchData(p, (d) => { d.misc.cards[18] = now() + 2 * 86400; d.misc.cardsMigrated = 1; });
    await relogin(p);
    await topup(p, 1000);
    const endNear = Number((await daily(p.ws)).PLAYER_KEY_CARD_EXPIRE_TIME);
    const ok = await H.rpc("CreateOrder", [GOODS], p.ws);
    H.check("(4) còn 2 ngày ⇒ gia hạn được (paid=1)", !!(ok.data && Number(ok.data.paid) === 1), JSON.stringify(ok.data || ok.error).slice(0, 140));
    const endRenew = Number((await daily(p.ws)).PLAYER_KEY_CARD_EXPIRE_TIME);
    H.check("(4) hạn mới = hạn cũ + 30 ngày (max(now,end)+30d)", endRenew === endNear + 30 * 86400, endNear + " -> " + endRenew);

    // (5) hết hạn ⇒ không nhận quà ngày
    await stopWs(p);
    await patchData(p, (d) => { d.misc.cards[18] = now() - 10; d.misc.cardsMigrated = 1; d.misc.sideDaily = { day: "", progress: {}, done: {}, sp: {} }; });
    await relogin(p);
    const ex = await H.rpc("DailyTaskAward", [TASK], p.ws);
    H.check("(5) thẻ hết hạn ⇒ từ chối quà ngày", !!ex.error && /hết hạn/i.test(errMsg(ex)), errMsg(ex).slice(0, 120));

    // (6) thẻ cũ không ảnh hưởng: mua thẻ vàng 3103, không đụng hạn Chìa; quà ngày task 1 vẫn nhận
    await topup(p, 1000);
    const g = await H.rpc("CreateOrder", [3103], p.ws);
    const dg = await daily(p.ws);
    H.check("(6) thẻ vàng 3103 vẫn mua được, hạn Chìa không đổi", !!(g.data && Number(g.data.paid) === 1)
      && Math.abs(Number(dg.PLAYER_GOLD_CARD_EXPIRE_TIME) - (now() + 30 * 86400)) <= 180
      && Number(dg.PLAYER_KEY_CARD_EXPIRE_TIME) < now(), JSON.stringify(dg).slice(0, 200));
    const gc = await H.rpc("DailyTaskAward", [1], p.ws);
    H.check("(6) quà ngày thẻ vàng (task 1) vẫn nhận", !gc.error, errMsg(gc));

    // (7) client gói override: goods_override của 3106 áp được (tên/quà admin sửa)
    const OV = require("../../server/goods_override");
    H.check("(7) CARD_TASK có 3106 → 24", OV.CARD_TASK[3106] === 24);
    H.finish();
  } catch (e) {
    console.log("EXCEPTION: " + (e && e.stack || e));
    try { H.finish(); } catch (e2) { process.exit(1); }
  }
})();
