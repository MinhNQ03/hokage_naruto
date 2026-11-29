// J135 — VÍ $ ẢO của người chơi (nạp qua chuyển khoản ngân hàng + mua gói bằng ví).
//
// NGUỒN (người dùng chốt 10/11): 1.000 VND = 4$ ví. Thẻ giá VND cố định; gói lẻ giữ giá $
// ConfigData goods.price (cent) / 100. need_vnd = ceil(usd × 1000 / 4).
//   · thẻ (3101-3105): giá VND cố định bên dưới, usd = VND × 4 / 1000;
//   · gói lẻ (1001-1007, 3001-3007): usd = goods.price / 100.
//
// Ví nằm trong `characters.data.misc.wallet` = {balance, log[]} — balance là $ (2 chữ số thập phân),
// log = [{t, usd, vnd, goods_id, kind, balance}] (một dòng/1 lần cộng hoặc trừ).
//
// Cùng MỘT chủ ghi với admin: nhân vật offline ghi thẳng `characters.data` (admin/api/rechargephoto.js),
// online đi qua delta kind 'wallet' của admin_notify.applyDeltas — cả hai gọi hàm ở file này.
const { pool } = require("./db/config");
const S = require("./state");
const GIFTS = require("./recharge_gifts");
const OV = require("./goods_override"); // J147: ghi đè tên/quà gói (bảng goods_override)
const CARD = require("./cards"); // J151: thẻ — hạn + khoá playerInfo (một nguồn)
const VIP = require("./vip_exp"); // J293: exp VIP khi mua gói/thẻ (1$ giá đơn = 100 exp)
const E = require("./errors").E;

// Bảng mốc cấp VIP (vip_level) — cùng ConfigData với state.js, dựng MỘT lần.
const VIP_ROWS = VIP.rowsOf(S.CONFIG.vip_level || []);

const RATE_VND = 1000;
const RATE_USD = 4;
// J282: mỗi GÓI KIM CƯƠNG (kind "goods") mua tối đa GOODS_PER_DAY lần trong một NGÀY server
// (goodsBoughtToday ở dưới). Hằng để rule_vars/walletInfo gửi đúng con số cho chữ "Quy tắc nạp".
const GOODS_PER_DAY = 1;

// Giá VND cố định của thẻ (người dùng chốt 10/11). Không suy từ goods.price: client bán thẻ bằng
// VND, còn goods.price là giá cent USD của kênh SDK cũ.
const CARD_VND = { 3101: 30000, 3102: 100000, 3103: 50000, 3104: 30000, 3105: 50000, 3106: 200000 };
const CARD_IDS = Object.keys(CARD_VND).map(Number);

// Cấu hình nhận chuyển khoản của admin (server_state server_id 0). Không ghi cứng trong code.
const STATE_SERVER = 0;
const STATE_NAME = "walletCfg";
const DEFAULT_BANK = "TPB"; // ngân hàng mặc định của form admin khi chưa cấu hình

const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const usdCents = (usd) => Math.round((Number(usd) || 0) * 100);
const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// ---------- ví trong state ----------
function walletOf(st, create) {
  if (!st) return null;
  const misc = st.misc || (st.misc = {});
  let w = misc.wallet;
  if ((!w || typeof w !== "object") && create) w = misc.wallet = { balance: 0, log: [] };
  return w && typeof w === "object" ? w : null;
}

function balanceOf(st) {
  const w = walletOf(st, false);
  return round2(n(w && w.balance));
}

const centsOf = (st) => Math.round(balanceOf(st) * 100);

function setCents(st, cents, entry) {
  const w = walletOf(st, true);
  w.balance = Math.max(0, Math.round(n(cents))) / 100;
  if (!Array.isArray(w.log)) w.log = [];
  if (entry) {
    const row = { t: Math.floor(n(entry.t) || Date.now() / 1000), usd: round2(entry.usd), balance: w.balance };
    if (entry.vnd !== undefined) row.vnd = Math.round(n(entry.vnd));
    if (entry.goods_id) row.goods_id = Number(entry.goods_id);
    if (entry.event_id) row.event_id = Number(entry.event_id); // T218: gói Single Recharge mua bằng ví
    row.kind = String(entry.kind || "other");
    w.log.push(row);
    // Giữ sổ gọn: 200 dòng gần nhất là quá đủ cho màn ví + đối chiếu.
    if (w.log.length > 200) w.log.splice(0, w.log.length - 200);
  }
  return w.balance;
}

// Múi giờ VN (UTC+7, không DST) — chỉ dùng để HIỆN hạn thẻ; ranh giới NGÀY không dùng nó mà lấy đúng
// hàm ngày của chu kỳ sự kiện "day" (side_effects.dayKey, cùng RESET_HOUR).
const VN_OFFSET = 7 * 3600;

// Hạn thẻ → "dd/mm HH:mm" giờ VN cho lời từ chối (người dùng chốt 17/11).
function cardEndText(end) {
  const p = (x) => (x < 10 ? "0" + x : "" + x);
  const d = new Date((Math.floor(n(end)) + VN_OFFSET) * 1000);
  return p(d.getUTCDate()) + "/" + p(d.getUTCMonth() + 1) + " " + p(d.getUTCHours()) + ":" + p(d.getUTCMinutes());
}

// J284 (người dùng chốt 17/11) — THẺ NGÀY chỉ MUA GIA HẠN được khi còn ≤ N ngày (N = tunable
// wallet.card_renew_days). Còn nhiều hơn N ngày ⇒ lời từ chối dưới đây, KHÔNG trừ ví; còn ≤ N ngày ⇒ ""
// (mua được, cards.grant cộng NỐI TIẾP max(now,end)+số ngày ⇒ không mất ngày nào).
// Mốc "từ …" = end − N ngày: đúng lúc thẻ bắt đầu gia hạn được.
function cardLeftMsg(end, now, renew) {
  const left = Math.max(0, Math.floor(n(end)) - Math.floor(n(now)));
  const N = Math.max(0, Math.floor(n(renew)));
  if (left <= N * 86400) return "";
  const days = Math.ceil(left / 86400);
  return "Thẻ còn " + days + " ngày (hết " + cardEndText(end) + "). Còn ≤ " + N +
    " ngày mới gia hạn được — từ " + cardEndText(Math.floor(n(end)) - N * 86400);
}

// J282: MỐC NGÀY của một thời điểm = ĐÚNG hàm đang dùng cho chu kỳ sự kiện "day"
// (activity_store.resetIfNewCycle → side_effects.dayKey, mốc 05:00 giờ server). Không tự chế múi giờ;
// require lười để tránh vòng nạp module wallet ↔ side_effects.
function dayKeyOf(ts) {
  return require("./side_effects").dayKey(ts);
}

// J282: giờ reset ngày thật (RESET_HOUR, side_effects) — dùng cho lời từ chối gói KC.
function resetHourOf() {
  return require("./side_effects").RESET_HOUR;
}

// J282 (người dùng chốt 17/11) — thay luật "mỗi THÁNG 1 lần" của thẻ NGÀY: mỗi gói kim cương
// (priceOf kind "goods") mua tối đa 1 lần/NGÀY server, đếm theo sổ ví misc.wallet.log
// (kind "buy" + goods_id + t). Hồ sơ cũ thiếu goods_id/kind thì bỏ qua, không crash.
function goodsBoughtToday(st, goodsId, now) {
  const w = walletOf(st, false);
  const log = Array.isArray(w && w.log) ? w.log : [];
  const id = Number(goodsId);
  const day = dayKeyOf(now);
  return log.some((e) => e && String(e.kind) === "buy" && n(e.goods_id) === id && dayKeyOf(e.t) === day);
}

// Đã mua goods `goodsId` lần nào chưa (mọi thời gian) — client dùng để tắt bonus lần đầu
// (ShopStone.js:107-113 `PLAYER_GOODS_COUNT_ID_<id>`; ShopStoneItemRender.js:17-20 `bought`).
function boughtEver(st, goodsId) {
  const w = walletOf(st, false);
  const log = Array.isArray(w && w.log) ? w.log : [];
  const id = Number(goodsId);
  return log.some((e) => n(e && e.goods_id) === id && String(e.kind) === "buy");
}

// ---------- giá ----------
function goodsRow(goodsId) {
  const id = Number(goodsId);
  const row = (S.CONFIG.goods || []).find((g) => Number(g.id) === id) || null;
  if (row) return row;
  // J310: gói CHỈ có trong ghi đè admin (ConfigData.json không đi qua cập nhật nóng) ⇒ vẫn phải thấy
  // gói như một dòng `goods` bình thường, giá = price_cents (cent USD) admin đặt.
  const ov = OV.get(id);
  if (!ov) return null;
  return { id: id, name: ov.name || "", price: n(ov.price_cents), price_type: 3, category: 114, vip: 0 };
}

function dropRows(goodsId) {
  const id = Number(goodsId);
  // J147: gói/thẻ có ghi đè của admin (bảng goods_override) thì quà là bản đã sửa — cùng dữ liệu
  // client đang hiện trong shop, nên "quà nhận = quà hiển thị".
  const ov = OV.dropsOf(id);
  if (ov) return ov;
  return (S.CONFIG.goods_drop || [])
    .filter((r) => Number(r.goods_id) === id)
    .map((r) => ({
      type: Number(r.type), item_id: Number(r.target_id) || 0, amount: Number(r.amount) || 0,
      first_buy_extra_stone: Number(r.first_buy_extra_stone) || 0,
    }));
}

const needVndOf = (usd) => Math.ceil((usdCents(usd) * RATE_VND) / (RATE_USD * 100));

// Giá một gói: {kind:'card'|'goods', usd, need_vnd, vnd} hoặc null nếu id không bán được.
function priceOf(goodsId) {
  const id = Number(goodsId);
  if (!id) return null;
  // J366: gói Lễ Hội Tuyết Trắng (data/xmas_2026.json packs) — giá ở file mùa, kind "xmas" (giới hạn riêng
  // của mùa thay cho luật 1 lần/ngày của gói KC).
  const xp = require("./xmas").packPrice(id);
  if (xp) return { kind: "xmas", goods_id: id, usd: xp.usd, vnd: needVndOf(xp.usd), need_vnd: needVndOf(xp.usd) };
  // J162: admin ĐẶT GIÁ (goods_override.price_cents, cent USD) thì giá đó là giá THU — cho CẢ thẻ lẫn
  // gói lẻ — và cũng là đúng con số client đang hiện (Config.applyGoodsOverride ← cùng bảng). Không có
  // ghi đè thì giữ nguyên luật cũ: thẻ theo CARD_VND, gói lẻ theo goods.price.
  const ovCents = OV.priceCentsOf(id);
  if (ovCents !== null && ovCents > 0) {
    const usd = round2(ovCents / 100);
    const need = needVndOf(usd);
    return {
      kind: CARD_VND[id] ? "card" : "goods", goods_id: id, usd,
      vnd: need, need_vnd: need, price_cents: ovCents, overridden: true,
    };
  }
  if (CARD_VND[id]) {
    const vnd = CARD_VND[id];
    const usd = round2((vnd * RATE_USD) / RATE_VND);
    return { kind: "card", goods_id: id, usd, vnd, need_vnd: needVndOf(usd) };
  }
  const g = goodsRow(id);
  if (!g) return null;
  const usd = round2(n(g.price) / 100);
  if (!usd) return null;
  return { kind: "goods", goods_id: id, usd, vnd: needVndOf(usd), need_vnd: needVndOf(usd) };
}

// ---------- cấu hình nhận chuyển khoản (server_state) ----------
const cfgOf = (data) => ({
  bank: String((data && data.bank) || "").trim().toUpperCase(),
  account: String((data && data.account) || "").trim(),
  account_name: String((data && (data.account_name || data.accountName)) || "").trim(),
});

let cfgCache = null;
let cfgAt = 0;
let cfgPromise = null;

async function readCfg() {
  const { rows } = await pool.query("SELECT data FROM server_state WHERE server_id = $1 AND name = $2",
    [STATE_SERVER, STATE_NAME]);
  return Object.assign({ present: !!rows[0] }, cfgOf(rows[0] && rows[0].data));
}

// Cấu hình dùng được ngay trong handler: cache 5 s (admin sửa xong thì lệnh sau đã thấy).
function loadCfg(force) {
  const now = Date.now();
  if (!force && cfgCache && now - cfgAt < 5000) return Promise.resolve(cfgCache);
  if (cfgPromise) return cfgPromise;
  cfgPromise = readCfg()
    .then((c) => { cfgCache = c; cfgAt = Date.now(); cfgPromise = null; return c; })
    .catch((e) => { cfgPromise = null; throw e; });
  return cfgPromise;
}
function cfgNow() { return cfgCache || cfgOf({}); }

// Cú pháp chuyển khoản: "NR<character_id> <tên đăng nhập> S<server_id>".
function contentOf(st) {
  const p = (st && st.player) || {};
  return "NR" + n(p.id) + " " + String(p.user_name || "") + " S" + n(st && st.server_id);
}

function qrUrl(cfg, needVnd, content) {
  const c = cfg || {};
  if (!c.bank || !c.account) return ""; // chưa cấu hình ⇒ client tự nhập tay
  const base = "https://img.vietqr.io/image/" + c.bank + "-" + c.account + "-compact2.png";
  let url = base + "?amount=" + Math.round(n(needVnd)) + "&addInfo=" + encodeURIComponent(String(content || ""));
  if (c.account_name) url += "&accountName=" + encodeURIComponent(c.account_name);
  return url;
}

// ---------- trao quà gói (dùng chung bảng goods_drop, không chép số) ----------
function rewardsOf(goodsId, st, firstTime) {
  const xd = require("./xmas").packDrops(st, goodsId);
  if (xd) return xd.filter((r) => r.amount);
  const rows = dropRows(goodsId);
  const out = rows.filter((r) => r.amount || r.type === 14)
    .map((r) => ({ type: r.type, item_id: r.item_id, amount: r.amount }));
  // J151 "số hiện = số nhận" (client là chuẩn, ShopStoneItemRender.js:19-20):
  //   · THẺ hiện first_buy_extra_stone là KC "Nhận ngay" — LUÔN trao (không phụ thuộc lần đầu);
  //   · gói thường hiện amount (đã có trong goods_drop) + first_buy_extra_stone khi CHƯA mua lần nào.
  // J166: KC "Nhận ngay" = first_buy_stone của dòng GHI ĐÈ — KHÔNG phụ thuộc còn dòng drop nào (dữ
  // liệu cũ: admin chỉ đặt giá ⇒ drops []); không có ghi đè thì cộng first_buy_extra_stone của ConfigData.
  const ovFirst = OV.firstBuyOf(goodsId);
  const first = ovFirst !== null ? n(ovFirst) : rows.reduce((a, r) => a + n(r.first_buy_extra_stone), 0);
  // firstTime: đã tính TRƯỚC khi ghi sổ ví (createOrder); thiếu thì tự tính (đường khác gọi).
  const isFirst = firstTime !== undefined ? firstTime : !boughtEver(st, goodsId);
  if (first && (CARD.typeOfGoods(goodsId) || isFirst)) {
    out.push({ type: 5, item_id: 0, amount: first }); // 5 = kim cương (KC) theo ActiveItem
  }
  return out;
}

// Trao quà vào state: kim cương cộng thẳng; thẻ (11/12/16/17 = số NGÀY, 14 = trọn đời) cộng vào
// card_time/is_card_forever — đúng hai trường client đọc (baseModel/Player.js:37-38); vật phẩm thì
// vào túi. Trả lại danh sách quà đã trao cho reply CreateOrder.
function grantToState(st, goodsId, firstTime) {
  const rewards = rewardsOf(goodsId, st, firstTime);
  // J147: quy tắc trao (kim cương / số ngày thẻ / thẻ trọn đời / vật phẩm) chuyển sang
  // goods_override.applyDrops để admin Cấp tay + quà ngày của thẻ dùng CHUNG một bản, không chép lại.
  OV.applyDrops(st, rewards);
  return rewards;
}

// ---------- ghi đơn nạp bằng ví (DB) ----------
// Dùng đúng bảng recharge_orders như admin cấp tay; `raw` giữ đường thanh toán của đơn.
async function recordOrder(opts) {
  const o = opts || {};
  const raw = {
    source: o.source || "wallet", goods_id: n(o.goods_id), event_id: o.event_id ? n(o.event_id) : undefined, usd: round2(o.usd), vnd: n(o.vnd),
    balance_after: round2(o.balance), rewards_of: "goods_drop",
  };
  const { rows } = await pool.query(
    `INSERT INTO recharge_orders (account_id, package_id, status, paid_at, raw)
     VALUES ($1, $2, 'paid', now(), $3::jsonb) RETURNING id, paid_at`,
    [o.account_id, n(o.package_id || o.goods_id), JSON.stringify(raw)]
  );
  return { order_id: Number(rows[0].id), paid_at: rows[0].paid_at };
}

// Ghi nhận một lần vừa trừ ví mua gói vào sổ nạp (quà nạp đầu + sự kiện Tổng nạp đọc chúng).
function notePaid(st, usd, at) {
  GIFTS.setRechargeCount(st, GIFTS.rechargeCountOf(st) + 1);
  // T218 (14/11): mỗi đơn tính $ LÀM TRÒN (0.99 -> 1, 4.99 -> 5, 149.99 -> 150), không cắt xuống.
  GIFTS.appendRechargeLog(st, Math.max(0, Math.round(n(usd))), at);
}

// Đơn mua bằng ví đã quyết định xong (đủ tiền): trả context để handler trao quà + trả data.
async function prepare(st, goodsId) {
  const price = priceOf(goodsId);
  const cfg = await loadCfg().catch(() => cfgNow());
  return { price, cfg, drops: price ? dropRows(goodsId) : [] };
}

// Tạo đơn: đủ tiền ⇒ trừ ví + trao quà + ghi đơn/sổ nạp; thiếu ⇒ trả cú pháp CK + QR, KHÔNG lỗi.
// HÀM ĐỒNG BỘ (state RAM) — handler phải gọi nó trong `done`, sau khi index.js đã chụp `cap2`; nếu
// sửa state trước `done` thì snapshot cuối trùng state hiện tại và index.js coi như "không đổi" ⇒
// mất lần ghi DB (T5b: state đổi sau reply).
function createOrder(st, goodsId, opts) {
  const o = opts || {};
  const price = priceOf(goodsId);
  if (!price) return E.invalidMsg("Gói này không bán bằng ví");
  // J166: thẻ TRỌN ĐỜI (14) đã kích hoạt ⇒ từ chối, KHÔNG trừ ví (khác thẻ NGÀY bên dưới).
  // Nguồn: cards.TYPES[14].forever + cards.active (cùng bảng với client).
  const cardType = CARD.typeOfGoods(goodsId);
  if (cardType && CARD.TYPES[cardType] && CARD.TYPES[cardType].forever &&
      CARD.active(st, cardType, o.now)) {
    return E.invalidMsg("Thẻ trọn đời đã kích hoạt, không cần mua lại");
  }
  const at = Math.floor(n(o.now) || Date.now() / 1000);
  // J284 (người dùng chốt 17/11, THAY luật J282 "còn hạn ⇒ từ chối luôn"): thẻ NGÀY còn hạn > N ngày ⇒
  // từ chối, KHÔNG trừ ví; còn ≤ N ngày ⇒ MUA GIA HẠN được; hết hạn ⇒ mua được ngay. Hạn từ cards.endOf,
  // N từ cards.renewDays (tunable) — cùng nguồn với dữ liệu màn Nạp và chữ "Quy tắc nạp".
  if (cardType && CARD.TYPES[cardType] && !CARD.TYPES[cardType].forever && CARD.active(st, cardType, at)) {
    const deny = cardLeftMsg(CARD.endOf(st, cardType), at, CARD.renewDays());
    if (deny) return E.invalidMsg(deny);
  }
  // J282: gói kim cương (kind "goods") mua tối đa 1 lần/NGÀY server. Gói Nạp Đơn (event pack_usd,
  // T218) đi đường riêng (handlers/zz_events.js buyPack), không qua đây.
  if (price.kind === "goods" && goodsBoughtToday(st, goodsId, at)) {
    return E.invalidMsg("Gói này hôm nay đã mua, " + resetHourOf() + "h sáng mai mua lại được");
  }
  if (price.kind === "xmas") {
    const deny = require("./xmas").packDeny(st, goodsId);
    if (deny) return E.invalidMsg(deny);
  }
  const content = contentOf(st);
  const balance = balanceOf(st);
  const cents = centsOf(st);
  const need = usdCents(price.usd);
  if (cents < need) {
    return {
      paid: 0, balance, price_usd: price.usd, need_vnd: price.need_vnd,
      content, qr_url: qrUrl(o.cfg || cfgNow(), price.need_vnd, content),
    };
  }
  // Phải tính TRƯỚC setCents: sổ ví ghi dòng kind:"buy" ngay, khi đó boughtEver luôn đúng (đã mua).
  const firstTime = !boughtEver(st, goodsId);
  const after = setCents(st, cents - need, {
    t: at, usd: -price.usd, vnd: -price.vnd, goods_id: goodsId, kind: "buy",
  });
  // J293 (người dùng chốt 17/11): MUA gói/thẻ cộng EXP VIP theo GIÁ ĐƠN — 1$ = 100 exp (vip_exp.js).
  // Cộng TRƯỚC grantToState để gói có trao KC/thẻ cũng gộp chung gói PlayerAttr đó; push thêm một
  // PlayerAttr ngay trước RechargeSuccess để màn Nạp vẽ lại thanh VIP bằng số MỚI (client nghe
  // RechargeSuccess → ShopStone.updateVip đọc gamePlayer.vip_exp, mà PlayerAttr tự động chỉ tới SAU
  // reply của index.js).
  const vipGain = VIP.expForUsd(price.usd);
  const vip = VIP.addExp(st.attr, vipGain, VIP_ROWS);
  require("./ninja_vip_bonus").note(st);   // T306: ngày lên VIP10 thêm lượt Bắt đầu lại Tranh Bá
  const rewards = grantToState(st, goodsId, firstTime);
  if (price.kind === "xmas") require("./xmas").notePack(st, goodsId);
  if (vipGain) st.push("PlayerAttr", st.attr);
  notePaid(st, price.usd, at);
  // Client chờ push này để hiện thông báo nạp thành công (Command.js:336 → MainScene toast).
  st.push("RechargeSuccess", { balance: after, goods_id: Number(goodsId), usd: price.usd });
  // Ghi đơn nạp là việc của DB, không được làm hỏng lệnh người chơi đã thấy thành công.
  recordOrder({
    // J448: đơn của bot ghi source "bot_wallet" — báo cáo doanh thu loại ra (cùng accounts.is_bot).
    source: require("./bots").isBot(st) ? "bot_wallet" : undefined,
    account_id: n(st.player && st.player.user_id), goods_id: goodsId,
    usd: price.usd, vnd: price.vnd, balance: after,
  }).catch(() => null);
  return {
    paid: 1, balance: after, price_usd: price.usd, goods_id: Number(goodsId),
    rewards, vip: { gain: vip.gain, lv: vip.after.lv, exp: vip.after.exp },
    content, qr_url: "", rate_text: rateText(),
  };
}

const rateText = () => "1.000 VND = 4$";

function walletInfo(st, now) {
  // J284: màn Nạp cần thêm "gói KC đã mua hôm nay" + mốc reset kế tiếp + N ngày gia hạn để hiện
  // đồng hồ đếm ngược và chữ Quy tắc; cùng nguồn với playerInfo (cards.rechargeKeys).
  const rk = CARD.rechargeKeys(st, now);
  return {
    balance: balanceOf(st), content: contentOf(st), rate_text: rateText(),
    rate_vnd: RATE_VND, rate_usd: RATE_USD, goods_per_day: GOODS_PER_DAY,
    goods_today: rk.WALLET_GOODS_TODAY, reset_at: rk.WALLET_RESET_AT, reset_in: rk.WALLET_RESET_IN,
    card_renew_days: rk.WALLET_CARD_RENEW_DAYS, reset_hour: rk.WALLET_RESET_HOUR,
  };
}

module.exports = {
  RATE_VND, RATE_USD, GOODS_PER_DAY, CARD_VND, CARD_IDS, STATE_SERVER, STATE_NAME, DEFAULT_BANK,
  round2, usdCents, VN_OFFSET, cardEndText, cardLeftMsg, dayKeyOf, goodsBoughtToday,
  walletOf, balanceOf, centsOf, setCents,
  priceOf, needVndOf, readCfg, loadCfg, cfgNow, cfgOf, contentOf, qrUrl, rateText,
  goodsRow, dropRows,
  rewardsOf, boughtEver, grantToState, recordOrder, notePaid, prepare, createOrder, walletInfo,
};
