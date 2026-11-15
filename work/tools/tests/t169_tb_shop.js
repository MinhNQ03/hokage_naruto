// J169 — Shop Tranh Bá (shop_type 5, "Đổi thưởng") thêm ô Rương Nhẫn cụ huyền thoại: item 11030 ×1,
// giá 1500 điểm Tranh Bá (price_type 11 = ninja_point, state.js:847). 6 ô cũ shop id 25-30 giữ nguyên.
//
// GỐC: ConfigData.json KHÔNG đi qua cập nhật nóng (CLAUDE.md mục Phát hành) ⇒ hàng mới phải thêm bằng
// BẢN VÁ CÂN BẰNG `rows_add` (work/server/balance_patch.json) do sync_patch ghi vào BALANCE_PATCH của
// client (work/client/src/mainCtrl/Config.js, Config.initData:215 áp trước khi dựng bảng tra
// initShop:725-739 theo id + initBox_drop:783-803 theo box_id) và server (balance_patch.js, state.js:14
// áp cho CONFIG — zzz_shop.js:19-26 dựng chỉ mục shop/box_drop từ S.CONFIG đã vá).
//
// ĐỎ trên master trước khi sửa: patch chưa có rows_add ⇒ ShopInfo [5] chỉ 6 ô, id 55 không tồn tại.
// Chạy tay: MOCK_PORT=54300 PGDATABASE=ninja_test node work/tools/tests/t169_tb_shop.js
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const H = new Harness({
  schema: PORTS.schema("t169", process.env.T169_SCHEMA),
  mockPort: PORTS.mockPort(169, "T169_MOCK_PORT"),
});
PORTS.testDatabase(); // luật cứng: test chỉ chạy trên DB *_test
const pg = (text, params) => sql(text, params, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SERVER = path.join(__dirname, "../../server");
const CLIENT_CONFIG = path.join(__dirname, "../../client/src/mainCtrl/Config.js");
const CONF_PATH = path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json");
const PATCH = JSON.parse(fs.readFileSync(path.join(SERVER, "balance_patch.json"), "utf8"));
const SRV = require(path.join(SERVER, "balance_patch"));

const SHOP_ID = 155, BOX_ID = 70057, DROP_ID = 75627, ITEM = 11030, PRICE = 1500;
const deep = (o) => JSON.parse(JSON.stringify(o));
const asList = (v) => (Array.isArray(v) ? v : (v && typeof v === "object" ? Object.values(v).filter((x) => x && typeof x === "object") : []));
const itemAmount = (bag, id) => bag.filter((x) => Number(x.item_id) === Number(id)).reduce((a, x) => a + (Number(x.amount) || 0), 0);
const infoKeys = (r) => (r && r.data && r.data.playerShop ? Object.keys(JSON.parse(r.data.playerShop.info)) : []);

// Hàm client ĐỌC TỪ FILE (cùng đoạn engine trận dùng), không chép tay — để so với bản server.
function clientApply() {
  const txt = fs.readFileSync(CLIENT_CONFIG, "utf8");
  const i = txt.indexOf("function applyBalancePatch");
  const j = txt.indexOf("var Config = {", i);
  if (i < 0 || j < i) throw new Error("Config.js: không thấy function applyBalancePatch");
  const logs = [];
  const ctx = { console: { log: (m) => logs.push(String(m)) } };
  vm.createContext(ctx);
  vm.runInContext(txt.slice(i, j) + "\nthis.applyBalancePatch = applyBalancePatch;", ctx);
  return { fn: ctx.applyBalancePatch, logs };
}

async function pointsOf(ws) {
  const r = await H.rpc("PlayerInfo", [], ws);
  return Number((((r.data || {}).player_attr) || {}).ninja_point) || 0;
}
async function bagOf(ws) {
  const r = await H.rpc("BagInfo", [], ws);
  return asList((r.data && (r.data.items || r.data.bag)) || []);
}
async function stopWs(p) {
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  for (let i = 0; i < 40; i++) {
    const rows = await pg("SELECT online_at FROM characters WHERE id=$1", [p.characterId]);
    if (!rows.length || !rows[0].online_at) return;
    await sleep(100);
  }
}
async function relogin(p) {
  if (p.ws) await stopWs(p);
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  const login = await H.waitFor((x) => x.func_name === "Login", "reply Login", 8000, ws);
  if (!login.data || !login.data.player_id) throw new Error("Login lỗi: " + JSON.stringify(login.error || login));
  p.ws = ws;
  return ws;
}
// Điểm Tranh Bá nằm trong characters.data.attr (cùng chủ ghi với server) ⇒ sửa lúc offline rồi vào lại.
async function setPoints(p, points) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await stopWs(p);
    await sleep(600);
    const rows = await pg("SELECT data FROM characters WHERE id=$1", [p.characterId]);
    const d = rows[0].data || {};
    d.attr = d.attr || {};
    d.attr.ninja_point = points;
    await pg("UPDATE characters SET data=$1::jsonb WHERE id=$2", [JSON.stringify(d), p.characterId]);
    await relogin(p);
    if ((await pointsOf(p.ws)) === points) return;
  }
  throw new Error("nạp điểm Tranh Bá không dính (character " + p.characterId + ")");
}

(async () => {
  try {
    await H.prepare();
    await H.startMock();

    // ================= (P) BẢN VÁ: hàng thêm + client/server áp GIỐNG NHAU =================
    const raw = JSON.parse(fs.readFileSync(CONF_PATH, "utf8"));
    const add = (PATCH.rows_add || {}).shop || [];
    const addDrop = (PATCH.rows_add || {}).box_drop || [];
    const shopRow = add.find((r) => Number(r.id) === SHOP_ID);
    const dropRow = addDrop.find((r) => Number(r.id) === DROP_ID);
    H.check("P1 bản vá có shop 155 (type 5, box 70057, price_type 11, giá 1500) + box_drop 75627 (11030 ×1)", !!shopRow && !!dropRow
      && Number(shopRow.shop_type) === 5 && Number(shopRow.box_id) === BOX_ID && Number(shopRow.price_type) === 11
      && Number(shopRow.price) === PRICE && Number(dropRow.box_id) === BOX_ID && Number(dropRow.type) === 1
      && Number(dropRow.item_id) === ITEM && Number(dropRow.amount) === 1, JSON.stringify(shopRow));

    // id CHƯA dùng trong config thô ⇒ thêm hàng không đè hàng cũ (master: shop id tới 54).
    const rawShopIds = new Set(raw.shop.map((r) => Number(r.id)));
    const rawDropIds = new Set(raw.box_drop.map((r) => Number(r.id)));
    H.check("P2 id 155 / 75627 chưa có trong ConfigData.json (không đè hàng cũ)", !rawShopIds.has(SHOP_ID) && !rawDropIds.has(DROP_ID),
      "shop id max " + Math.max(...rawShopIds) + ", box_drop id dùng rồi? " + rawDropIds.has(DROP_ID));

    const cl = clientApply();
    const byClient = deep(raw), byServer = deep(raw);
    cl.fn(byClient, PATCH);
    SRV.apply(byServer, PATCH);
    const pick = (c) => JSON.stringify({ shop: c.shop.filter((r) => Number(r.shop_type) === 5), drop: c.box_drop.filter((d) => Number(d.box_id) === BOX_ID) });
    H.check("P3 client applyBalancePatch (Config.js) = server apply (balance_patch.js) cho bảng shop type 5 + box_drop 70057",
      pick(byClient) === pick(byServer) && pick(byClient).includes('"id":' + SHOP_ID), pick(byClient));
    H.check("P4 áp bản vá thật KHÔNG cảnh báo bỏ qua id nào", cl.logs.length === 0, cl.logs.join(" | "));

    // Trùng id ⇒ bỏ qua + 1 dòng cảnh báo, KHÔNG ghi đè hàng cũ (cả client và server).
    const dupPatch = { rows_add: { shop: [{ id: 25, shop_type: 5, box_id: 70051, price_type: 11, price: 1 }], box_drop: [{ id: 75104, box_id: 70051, type: 1, item_id: 1, amount: 99 }] } };
    const dClient = deep(raw), dServer = deep(raw);
    const cl2 = clientApply();
    cl2.fn(dClient, dupPatch);
    SRV.apply(dServer, dupPatch);
    const rawRow25 = JSON.stringify(raw.shop.filter((r) => Number(r.id) === 25));
    const rawDrop75104 = JSON.stringify(raw.box_drop.filter((r) => Number(r.id) === 75104));
    const keep = (c) => JSON.stringify(c.shop.filter((r) => Number(r.id) === 25)) === rawRow25
      && JSON.stringify(c.box_drop.filter((r) => Number(r.id) === 75104)) === rawDrop75104;
    H.check("P5 id trùng (shop 25, box_drop 75104) ⇒ giữ nguyên hàng cũ, không đè + cảnh báo 1 dòng",
      keep(dClient) && keep(dServer) && pick(dClient) === pick(dServer) && cl2.logs.some((l) => l.includes("shop 25")),
      cl2.logs.join(" | "));

    // ================= (A) 2000 điểm: mua ô 155 =================
    const A = await H.playAs(1, "t169a");
    await setPoints(A, 2000);
    const keysA = infoKeys(await H.rpc("ShopInfo", [5, 1], A.ws));
    const oldKeys = [25, 26, 27, 28, 29, 30].map((id) => keysA.find((k) => Number(k.split("_")[0]) === id));
    H.check("A1 ShopInfo [5,1] có 7 ô: 6 ô cũ 25-30 + ô 155", keysA.length === 7 && keysA.indexOf(SHOP_ID + "_" + DROP_ID) >= 0 && oldKeys.every(Boolean),
      keysA.join(","));
    // Client cũ (không có cờ 1) chỉ nhận 6 ô cũ — không được thấy ô 155 (tránh TypeError ShopItem.js:26-27)
    const keysOld = infoKeys(await H.rpc("ShopInfo", [5], A.ws));
    H.check("A2 ShopInfo [5] (client cũ) đúng 6 ô 25-30, KHÔNG có ô 155", keysOld.length === 6 && keysOld.indexOf(SHOP_ID + "_" + DROP_ID) < 0 && [25, 26, 27, 28, 29, 30].every((id) => keysOld.some((k) => Number(k.split("_")[0]) === id)),
      keysOld.join(","));

    const bagA0 = itemAmount(await bagOf(A.ws), ITEM);
    const buyA = await H.rpc("BuyShopGoods", [SHOP_ID, 5, DROP_ID], A.ws);
    const ptsA = await pointsOf(A.ws);
    const bagA1 = itemAmount(await bagOf(A.ws), ITEM);
    H.check("A2 mua [55,5,75627] với 2000 điểm ⇒ không lỗi, còn 500 điểm, túi 11030 +1",
      !buyA.error && ptsA === 2000 - PRICE && bagA1 === bagA0 + 1,
      "điểm " + ptsA + ", 11030 " + bagA0 + "→" + bagA1 + (buyA.error ? " lỗi " + JSON.stringify(buyA.error) : ""));

    const buyA2 = await H.rpc("BuyShopGoods", [SHOP_ID, 5, DROP_ID], A.ws);
    const codeNew = buyA2.error && buyA2.error.code;
    const bagA2 = itemAmount(await bagOf(A.ws), ITEM);
    H.check("A3 mua lần 2 cùng chu kỳ ⇒ lỗi đã mua, không trừ điểm, không cộng thêm", !!codeNew && (await pointsOf(A.ws)) === 500 && bagA2 === bagA1,
      "code " + codeNew + " msg " + (buyA2.error && buyA2.error.msg));

    // ================= (B) ô cũ 25 vẫn mua được + lỗi "đã mua" giống ô mới =================
    const B = await H.playAs(1, "t169b");
    await setPoints(B, 3000);
    const keysB = infoKeys(await H.rpc("ShopInfo", [5, 1], B.ws));
    const k25 = keysB.find((k) => Number(k.split("_")[0]) === 25);
    const drop25 = Number(String(k25).split("_")[1]);
    const b1 = await H.rpc("BuyShopGoods", [25, 5, drop25], B.ws);
    const b2 = await H.rpc("BuyShopGoods", [25, 5, drop25], B.ws);
    H.check("B1 ô cũ 25 vẫn mua được: 1 lần OK trừ 1000, lần 2 lỗi 'đã mua' CÙNG mã lỗi ô 155",
      !b1.error && !!b2.error && b2.error.code === codeNew && (await pointsOf(B.ws)) === 2000,
      "1: " + JSON.stringify(b1.error || "OK") + " / 2: code " + (b2.error && b2.error.code) + " (ô 155 code " + codeNew + ")");

    // ================= (C) 1000 điểm: thiếu điểm ⇒ không trừ, túi không đổi =================
    const C = await H.playAs(1, "t169c");
    await setPoints(C, 1000);
    const bagC0 = itemAmount(await bagOf(C.ws), ITEM);
    const buyC = await H.rpc("BuyShopGoods", [SHOP_ID, 5, DROP_ID], C.ws);
    const ptsC = await pointsOf(C.ws);
    const bagC1 = itemAmount(await bagOf(C.ws), ITEM);
    H.check("C1 1000 điểm mua ô 1500 ⇒ lỗi thiếu điểm, vẫn 1000 điểm, túi 11030 không đổi",
      !!buyC.error && ptsC === 1000 && bagC1 === bagC0,
      "code " + (buyC.error && buyC.error.code) + " msg " + (buyC.error && buyC.error.msg) + " điểm " + ptsC);

    // Cùng tài khoản 1000 điểm mua ô cũ 25 (giá 1000) vẫn được — hàng thêm không phá ô cũ.
    const buyC25 = await H.rpc("BuyShopGoods", [25, 5, drop25], C.ws);
    H.check("C2 1000 điểm mua ô cũ 25 ⇒ OK, hết điểm", !buyC25.error && (await pointsOf(C.ws)) === 0,
      JSON.stringify(buyC25.error || "OK"));

    H.finish();
  } catch (e) {
    console.log("EXCEPTION: " + (e && e.stack || e));
    try { H.finish(); } catch (e2) { process.exit(1); }
  }
})();
