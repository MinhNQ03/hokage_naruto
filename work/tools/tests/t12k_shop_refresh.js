// T12k — LÀM MỚI SHOP (bug #121, major): Shop Ninja bấm "Làm mới" ⇒ danh sách hiện hàng của shop LỤC ĐẠO.
//
// LOẠI LỖI (LESSONS "Sửa theo LOẠI lỗi"): "Bấm Làm mới ở shop A thì danh sách/nội dung nhảy sang shop B,
// hoặc trả tiền/lượt của shop khác với shop đang xem." Ba tầng gây ra được hành vi đó:
//   1. CLIENT: tab bị khoá cấp vẫn đổi `_select`/`shop_type` (rồi `return`) ⇒ lệnh sau gửi shop_id của
//      shop CŨ nhưng hỏi ShopInfo của shop MỚI (ShopNinja.js onTableSelect). ĐÂY LÀ GỐC của #121.
//   2. SERVER: cho làm mới một shop mà cấp đội chưa mở (không có điều kiện như client) ⇒ client lệch
//      tab vẫn trả tiền để nhận danh sách của shop chưa mở.
//   3. BẢNG id làm mới ↔ shop_type lệch với client (ConfigGoods2.ID_SHOP_* + ShopType.SHOP_*).
//
// Nguồn luật (KHÔNG chép tay danh sách nào trong test này):
//   - danh sách shop + hàng của shop: ConfigData.json `shop` (shop_type, id, box_id) + `box_drop`;
//   - cặp (shop_type ↔ id goods2 làm mới ↔ mốc cấp mở khoá): CHÍNH client, đọc từ
//     client/src/modules/shop/ShopNinja.js (onTableSelect) + baseConfig/ConfigGoods.js + ConfigData.global_var;
//   - giá và số lượt làm mới: ConfigData.goods2 (mỗi lượt = một dòng theo buy_count).
//
// Kiểm:
//   A. Luật client: chạy onTableSelect của client với stub cho MỌI tab — tab bị khoá KHÔNG được đổi
//      _select/shop_type/shop_id (đối chứng âm: bản client trước khi sửa phải bị bắt).
//   B. Mọi shop (tự liệt kê từ config): ShopInfo chỉ trả hàng của chính shop_type đó (row thuộc shop,
//      drop thuộc box của row).
//   C. Làm mới từng shop: trừ đúng giá của dòng goods2 theo số lượt đã dùng, lượt +1, danh sách sau làm
//      mới vẫn thuộc shop đó, và KHÔNG đổi danh sách của shop khác.
//   D. Hết lượt theo goods2 ⇒ lỗi "hết lượt", không trừ tiền.
//   E. Cấp đội chưa mở shop ⇒ làm mới trả lỗi mã 18003, không trừ tiền, không đổi danh sách (đối chứng
//      âm: server trước khi sửa cho qua ⇒ bước này FAIL).
//
// Cách chạy tay: PGDATABASE=ninja_test node work/tools/tests/t12k_shop_refresh.js
// Trong regress: cổng/schema suy ra từ MOCK_PORT qua work/tools/ports.js (schema t<MOCK_PORT>_t12k).
const path = require("path");
const cp = require("child_process");
const fs = require("fs");
const PORTS = require("../ports");
const SCHEMA = process.env.T12K_SCHEMA || PORTS.schema("t12k");
// Console GM (work/admin/api/adjust.js) mở pool riêng đọc PGOPTIONS của TIẾN TRÌNH NÀY, và
// server/db/config.js đọc biến đó MỘT LẦN lúc require — nên phải đặt TRƯỚC khi require harness, không
// thì console ghi vào schema khác (chạy trong regress: FK admin_audit_log_admin_id_fkey).
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
// J169: server đọc config ĐÃ VÁ (state.js áp balance_patch.json, từ J169 có rows_add thêm hàng
// shop/box_drop) ⇒ test cũng áp đúng bản vá đó, nếu không hàng vá bị coi là "row không thuộc shop".
require(path.join(__dirname, "../../server/balance_patch")).apply(CONF, require(path.join(__dirname, "../../server/balance_patch.json")));

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(51, "T12K_MOCK_PORT"), adminPort: PORTS.adminPort(51, "T12K_ADMIN_PORT") });

const CLIENT = path.join(__dirname, "../../client/src");
const SHOP_FILE = path.join(CLIENT, "modules/shop/ShopNinja.js");
const GOODS_FILE = path.join(CLIENT, "baseConfig/ConfigGoods.js");
// Commit master TRƯỚC khi sửa #121: dùng làm đối chứng âm cho luật client (phải bị bắt).
const CLIENT_BEFORE_FIX = "c8575aef";

// ------------------------------------------------------------------ luật đọc từ config + client
const GV = {};
for (const r of CONF.global_var) GV[r.k] = Number(r.v_string);
const shopRows = CONF.shop;
const rowsOfType = (t) => shopRows.filter((r) => Number(r.shop_type) === Number(t));
const dropIdsOfBox = (() => {
  const m = new Map();
  for (const d of CONF.box_drop) {
    const b = Number(d.box_id);
    if (!m.has(b)) m.set(b, new Set());
    m.get(b).add(Number(d.id));
  }
  return m;
})();
// Các dòng goods2 của MỘT id, xếp theo buy_count = thứ tự lượt (lượt thứ n dùng dòng thứ n).
const goodsTiers = (id) => CONF.goods2.filter((r) => Number(r.id) === Number(id)).sort((a, b) => Number(a.buy_count) - Number(b.buy_count));
const CURRENCY = { 1: "gold", 2: "stone", 10: "arena_point", 11: "ninja_point", 12: "group_point", 13: "dark_arena_point", 14: "cs_dark_arena_point", 15: "cs_group_point", 50: "sp" };

function extractFn(src, name) {
  const i = src.indexOf(name + ":function(btn)");
  if (i < 0) return null;
  const open = src.indexOf("{", i);
  let depth = 0;
  for (let j = open; j < src.length; j += 1) {
    if (src[j] === "{") depth += 1;
    else if (src[j] === "}") { depth -= 1; if (!depth) return { body: src.slice(open + 1, j), start: i, end: j + 1 }; }
  }
  return null;
}

// Cặp (shop_type ↔ id goods2 làm mới ↔ mốc cấp) lấy từ chính chuỗi if/else của client.
function rulesFromClient(src, goodsSrc) {
  const shopType = {};
  for (const m of src.matchAll(/ShopType\.(SHOP_\w+)\s*=\s*(\d+)/g)) shopType[m[1]] = Number(m[2]);
  const goodsId = {};
  for (const m of goodsSrc.matchAll(/ConfigGoods2\.(ID_\w+)\s*=\s*(\d+)/g)) goodsId[m[1]] = Number(m[2]);
  const fn = extractFn(src, "onTableSelect");
  if (!fn) return null;
  const marks = [...fn.body.matchAll(/(?:this\.)?shop_type == ShopType\.(SHOP_\w+)/g)];
  const out = [];
  for (let k = 0; k < marks.length; k += 1) {
    const to = k + 1 < marks.length ? marks[k + 1].index : fn.body.length;
    const chunk = fn.body.slice(marks[k].index, to);
    const gv = /ConfigGlobalVar\.(\w+)/.exec(chunk);
    const gi = /this\.shop_id = ConfigGoods2\.(\w+)/.exec(chunk);
    out.push({
      shopType: shopType[marks[k][1]], name: marks[k][1],
      refreshId: gi ? goodsId[gi[1]] : null, openName: gv ? gv[1] : null,
      openLv: gv ? Number(GV[gv[1]] || 0) : 0,
    });
  }
  return { rules: out, fn: fn.body };
}

// Chạy onTableSelect của client với stub (không cần cocos): trả state sau khi bấm tab.
const SHOP_LIST_OF = (src) => {
  const m = /shopList:\s*\[([^\]]+)\]/.exec(src);
  return m ? m[1].split(",").map((x) => Number(x.trim())) : [0];
};
function runTableSelect(fnBody, shopList, tabIndex, teamLv) {
  const prompts = [];
  const ANY = new Proxy(function () {}, {
    get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : ANY),
    apply: () => ANY,
  });
  const src = fs.readFileSync(SHOP_FILE, "utf8");
  const goodsSrc = fs.readFileSync(GOODS_FILE, "utf8");
  const ShopType = {}, ConfigGoods2 = {};
  for (const m of src.matchAll(/ShopType\.(SHOP_\w+)\s*=\s*(\d+)/g)) ShopType[m[1]] = Number(m[2]);
  for (const m of goodsSrc.matchAll(/ConfigGoods2\.(ID_\w+)\s*=\s*(\d+)/g)) ConfigGoods2[m[1]] = Number(m[2]);
  const self = {
    shopList, tabName: {}, _select: 0, shop_type: 1, shop_id: 4001,
    sprite_select: { setPosition() {}, x: 0, y: 0 }, selectedLabel: { setPosition() {}, setString() {} },
    _bg: { removeFromParent() {} }, initBg() {},
  };
  const fn = new Function("btn", "ShopType", "ConfigGoods2", "ConfigGlobalVar", "gamePlayer", "NumUnit", "LANSTR", "Cache", "Loading", "Netty", "SVRCMD",
    "return (function(btn){ " + fnBody + " }).call(this, btn);");
  const NumUnit = { prompts: (m) => prompts.push(String(m)) };
  fn.call(self, { tag: tabIndex, getPosition: () => ({ x: 0, y: 0 }) }, ShopType, ConfigGoods2, GV, { team_lv: teamLv }, NumUnit, ANY, ANY, ANY, ANY, ANY);
  return { select: self._select, shopType: self.shop_type, shopId: self.shop_id, prompts };
}

// ------------------------------------------------------------------ kiểm
function check(name, cond, detail) {
  if (cond) { H.pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { H.fail += 1; H.failures.push(name); console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
  return !!cond;
}
const info = (m) => console.log("      " + m);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rpc = (fn, params, ws) => H.rpc(fn, params, ws);
const attrOf = async (ws) => (await rpc("PlayerInfo", [], ws)).data.player_attr || {};
async function shopKeys(ws, shopType) {
  const r = await rpc("ShopInfo", [shopType], ws);
  if (r.error) return { error: r.error, keys: [] };
  return { keys: Object.keys(JSON.parse(r.data.playerShop.info)), error: null };
}
async function allShopKeys(ws, types) {
  const out = {};
  for (const t of types) out[t] = (await shopKeys(ws, t)).keys.slice().sort().join(",");
  return out;
}
const dailyCount = async (ws, id) => Number((await rpc("DailyGet", ["PLAYER_GOODS2_COUNT_ID_" + id], ws)).data.value);

// Hàng trả về phải thuộc ĐÚNG shop đó: id row thuộc shop_type, drop thuộc box của row.
function badRows(shopType, keys) {
  const rows = rowsOfType(shopType);
  const byId = new Map(rows.map((r) => [Number(r.id), Number(r.box_id)]));
  const bad = [];
  for (const k of keys) {
    const parts = String(k).split("_").map(Number);
    const box = byId.get(parts[0]);
    if (!box) { bad.push(k + " (row không thuộc shop " + shopType + ")"); continue; }
    if (!parts[1] || !(dropIdsOfBox.get(box) || new Set()).has(parts[1])) bad.push(k + " (drop không thuộc box " + box + ")");
  }
  return bad;
}

// Chạy song song nhiều job + nhiều mock: Postgres có lúc hết `max_connections` ("remaining connection
// slots are reserved..."), lỗi đó là TẠM THỜI của môi trường chứ không phải lỗi game — thử lại vài lần
// thay vì đỏ oan (bài học "chỉ đỏ khi chạy song song": tìm tài nguyên dùng chung, ở đây là connection
// slot của DB; test không giữ thêm kết nối nào sau khi dùng xong — xem pool.end() bên dưới).
async function withDbRetry(label, fn) {
  for (let i = 0; ; i += 1) {
    try { return await fn(); } catch (e) {
      const msg = String((e && e.message) || e);
      const transient = /connection slots|too many clients|ECONNREFUSED|Connection terminated|timeout exceeded when trying to connect/i.test(msg);
      if (!transient || i >= 5) throw e;
      info("(" + label + ": Postgres bận — " + msg.slice(0, 70) + " — thử lại " + (i + 1) + "/5)");
      await sleep(4000);
    }
  }
}

let adminId = 0;
async function gm(characterId, body) {
  const adjust = require(path.join(__dirname, "../../admin/api/adjust"));
  return adjust.adjust({ params: [characterId], body: Object.assign({ reason: "T12k: dựng tài khoản kiểm làm mới shop" }, body), admin: { id: adminId }, ip: "127.0.0.1" });
}

(async () => {
  // ---------------------------------------------------------------- A. LUẬT CLIENT
  const src = fs.readFileSync(SHOP_FILE, "utf8");
  const goodsSrc = fs.readFileSync(GOODS_FILE, "utf8");
  const parsed = rulesFromClient(src, goodsSrc);
  check("A1 đọc được luật client (ShopNinja.onTableSelect)", !!parsed, parsed ? parsed.rules.length + " nhánh" : "không thấy onTableSelect:function(btn)");
  if (!parsed) { console.log("\nTỔNG: 0 PASS / 1 FAIL"); process.exit(1); }
  const RULES = parsed.rules;
  const configTypes = [...new Set(shopRows.map((r) => Number(r.shop_type)))].sort((a, b) => a - b);
  const ruleTypes = RULES.map((r) => r.shopType).sort((a, b) => a - b);
  check("A2 mọi shop_type trong config đều có tab ở client", configTypes.every((t) => ruleTypes.includes(t)),
    "config " + configTypes.join(",") + " / client " + ruleTypes.join(","));
  check("A3 mỗi tab đều có id goods2 làm mới + dòng goods2 thật",
    RULES.every((r) => r.refreshId && goodsTiers(r.refreshId).length),
    RULES.map((r) => r.shopType + "→" + r.refreshId).join(" "));

  const SHOP_LIST = SHOP_LIST_OF(src);
  const tabOf = (shopType) => SHOP_LIST.indexOf(Number(shopType) - 1);
  for (const r of RULES) {
    const tab = tabOf(r.shopType);
    // (a) tab bị khoá (cấp dưới mốc): KHÔNG được đổi state
    if (r.openLv > 0) {
      const before = runTableSelect(parsed.fn, SHOP_LIST, tab, Math.max(1, r.openLv - 1));
      const ok = before.select === 0 && before.shopType === 1 && before.shopId === 4001;
      check("A4." + r.shopType + " tab " + r.name + " bị khoá (cấp " + (r.openLv - 1) + "/" + r.openLv + ") không đổi tab/shop",
        ok, ok ? "giữ shop_type 1 / shop_id 4001" : "ĐÃ ĐỔI thành shop_type " + before.shopType + " / shop_id " + before.shopId);
      // (b) đủ cấp: đổi đúng shop + đúng id làm mới của shop đó
      const after = runTableSelect(parsed.fn, SHOP_LIST, tab, r.openLv);
      check("A5." + r.shopType + " tab " + r.name + " đủ cấp mở đúng shop " + r.shopType + " + id " + r.refreshId,
        after.shopType === r.shopType && after.shopId === r.refreshId,
        "shop_type " + after.shopType + " / shop_id " + after.shopId);
    }
  }

  // Đối chứng âm: bản client TRƯỚC khi sửa phải bị bắt (nếu có commit đó trong repo).
  let oldSrc = null;
  try { oldSrc = cp.execFileSync("git", ["show", CLIENT_BEFORE_FIX + ":work/client/src/modules/shop/ShopNinja.js"], { cwd: path.join(__dirname, "../../.."), encoding: "utf8" }); } catch (e) { oldSrc = null; }
  if (oldSrc) {
    const oldParsed = rulesFromClient(oldSrc, goodsSrc);
    const oldList = SHOP_LIST_OF(oldSrc);
    let caught = 0, cases = 0;
    for (const r of oldParsed.rules) {
      if (r.openLv <= 0) continue;
      const st = runTableSelect(oldParsed.fn, oldList, oldList.indexOf(r.shopType - 1), Math.max(1, r.openLv - 1));
      cases += 1;
      if (!(st.select === 0 && st.shopType === 1 && st.shopId === 4001)) caught += 1;
    }
    check("A6 đối chứng âm: client " + CLIENT_BEFORE_FIX + " (trước khi sửa) bị bắt ở mọi tab bị khoá",
      cases > 0 && caught === cases, caught + "/" + cases + " tab bị khoá đổi state sai");
  } else {
    info("A6 SKIP — không đọc được work/client/.../ShopNinja.js ở commit " + CLIENT_BEFORE_FIX);
  }

  // ---------------------------------------------------------------- B/C/D/E. SERVER qua WS
  await withDbRetry("dựng schema", () => H.prepare("t12k-owner-pass"));
  adminId = Number((await sql("SELECT id FROM " + SCHEMA + ".admin_users WHERE username = $1", ["t7b_owner"]))[0].id);
  await H.startMock();
  const maxGate = Math.max(1, ...RULES.map((r) => r.openLv));
  const p = await H.playAs(1, "t12k");
  await withDbRetry("cấp vàng/kim cương/cấp qua console GM", () => gm(p.characterId, { level: maxGate, gold: 5000000, stone: 5000000 }));
  // Console GM đã dùng xong: trả kết nối Postgres của nó lại cho DB (mỗi job/mock đều có pool riêng).
  try { await require(path.join(__dirname, "../../admin/lib/db")).pool.end(); } catch (e) { /* không có pool */ }
  await sleep(400);
  // 9051 trả bằng điểm liên server — GM chỉ cấp được vàng/kim cương/cấp, nên dựng số dư bằng DB lúc
  // nhân vật OFFLINE (game server là chủ state của nhân vật đang online).
  p.ws.close();
  for (let i = 0; i < 100; i += 1) {
    const r = await sql("SELECT online_at FROM " + SCHEMA + ".characters WHERE id = $1", [p.characterId]);
    if (r[0] && !r[0].online_at) break;
    await sleep(100);
  }
  await sql("UPDATE " + SCHEMA + ".characters SET data = jsonb_set(data, '{attr,cs_dark_arena_point}', '100000'), last_seen_at = now() - interval '10 minutes' WHERE id = $1", [p.characterId]);
  const ws2 = await H.connect();
  ws2.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  const login = await H.waitFor((x) => x.func_name === "Login", "reply Login", 8000, ws2);
  if (!login.data || !login.data.player_id) throw new Error("Login lại lỗi: " + JSON.stringify(login.error || login));
  await rpc("PlayerInfo", [], ws2);
  const ws = ws2;

  const team_lv = Number((await attrOf(ws)).team_lv);
  check("B0 cấp đội đã đủ mọi mốc mở shop", team_lv >= maxGate, "cấp " + team_lv + " ≥ " + maxGate);

  // B. ShopInfo của từng shop chỉ chứa hàng của chính shop đó.
  const types = configTypes;
  const base = await allShopKeys(ws, types);
  let bBad = 0;
  for (const t of types) {
    const keys = base[t] ? base[t].split(",") : [];
    const bad = badRows(t, keys);
    if (!keys.length || bad.length) bBad += 1;
    check("B." + t + " ShopInfo[" + t + "] chỉ trả hàng của shop " + t, keys.length > 0 && !bad.length,
      keys.length + " dòng" + (bad.length ? " — sai: " + bad.slice(0, 3).join("; ") : ""));
  }

  // C. Làm mới từng shop: giá/lượt theo goods2, danh sách vẫn của shop đó, không đụng shop khác.
  for (const r of RULES) {
    if (!r.refreshId) continue;
    const tiers = goodsTiers(r.refreshId);
    const before = await attrOf(ws);
    const countBefore = await dailyCount(ws, r.refreshId);
    const tier = tiers[countBefore];
    const field = CURRENCY[Number(tier.price_type)];
    const buy = await rpc("BuyGoods2", [r.refreshId], ws);
    const keysAfter = await shopKeys(ws, r.shopType);
    const after = await attrOf(ws);
    const countAfter = await dailyCount(ws, r.refreshId);
    const snapshot = await allShopKeys(ws, types);
    const others = types.filter((t) => t !== r.shopType);
    const changedOthers = others.filter((t) => snapshot[t] !== base[t]);
    const paid = Number(before[field] || 0) - Number(after[field] || 0);
    const newOnes = keysAfter.keys.filter((k) => !(base[r.shopType] || "").split(",").includes(k));
    check("C1." + r.shopType + " làm mới " + r.refreshId + " thành công", !buy.error, buy.error ? JSON.stringify(buy.error) : "lượt " + countBefore + "→" + countAfter);
    check("C2." + r.shopType + " trừ ĐÚNG giá goods2 (dòng " + (countBefore + 1) + "/" + tiers.length + " = " + tier.price + " " + field + ")",
      paid === Number(tier.price), "đã trừ " + paid);
    check("C3." + r.shopType + " lượt làm mới +1", countAfter === countBefore + 1, countBefore + " → " + countAfter);
    check("C4." + r.shopType + " danh sách sau làm mới vẫn thuộc shop " + r.shopType, keysAfter.keys.length > 0 && !badRows(r.shopType, keysAfter.keys).length,
      "đổi " + newOnes.length + " dòng mới");
    check("C5." + r.shopType + " danh sách THẬT SỰ đổi sau làm mới", newOnes.length > 0, newOnes.slice(0, 3).join(" "));
    check("C6." + r.shopType + " làm mới shop này KHÔNG đổi shop khác", changedOthers.length === 0, changedOthers.join(",") || "0 shop đổi");
    base[r.shopType] = keysAfter.keys.slice().sort().join(",");
  }

  // D. Hết lượt theo goods2 ⇒ lỗi hết lượt, không trừ tiền.
  const rNinja = RULES.find((r) => r.shopType === 1);
  const tiersNinja = goodsTiers(rNinja.refreshId);
  let used = await dailyCount(ws, rNinja.refreshId);
  for (; used < tiersNinja.length; used += 1) {
    const b = await rpc("BuyGoods2", [rNinja.refreshId], ws);
    if (b.error) break;
  }
  const moneyBefore = await attrOf(ws);
  const over = await rpc("BuyGoods2", [rNinja.refreshId], ws);
  const moneyAfter = await attrOf(ws);
  check("D1 hết " + tiersNinja.length + " lượt làm mới theo goods2 ⇒ báo lỗi hết lượt",
    !!over.error && (Number(over.error.code) === 16012 || /lượt/i.test(String(over.error.msg))),
    over.error ? JSON.stringify(over.error) : "KHÔNG lỗi (đã mua quá số dòng goods2)");
  check("D2 hết lượt không trừ tiền", Number(moneyBefore.stone) === Number(moneyAfter.stone),
    moneyBefore.stone + " → " + moneyAfter.stone);

  // E. Cấp đội chưa mở shop ⇒ làm mới phải bị chặn (đối chứng âm cho tầng server).
  const low = await H.playAs(1, "t12k_low");
  const lowAttr = await attrOf(low.ws);
  const lowBase = await allShopKeys(low.ws, types);
  const lowStone = Number(lowAttr.stone || 0);
  for (const r of RULES) {
    if (!r.openLv) continue;
    const before = await attrOf(low.ws);
    const buy = await rpc("BuyGoods2", [r.refreshId], low.ws);
    const after = await attrOf(low.ws);
    const snap = await allShopKeys(low.ws, types);
    const changed = types.filter((t) => snap[t] !== lowBase[t]);
    const errCode = buy.error ? Number(buy.error.code) : 0;
    check("E." + r.shopType + " cấp " + before.team_lv + " < " + r.openLv + " ⇒ làm mới bị chặn mã 18003",
      errCode === 18003, buy.error ? buy.error.msg : "KHÔNG lỗi — trả tiền để làm mới shop chưa mở");
    check("E2." + r.shopType + " bị chặn thì không trừ tiền, không đổi danh sách nào",
      Number(before.stone) === Number(after.stone) && changed.length === 0,
      "kim cương " + before.stone + "→" + after.stone + ", shop đổi: " + (changed.join(",") || "0"));
  }
  // Shop không có mốc cấp (Ninja) vẫn phải làm mới được ở cấp thấp — cổng không được chặn bừa.
  const ninjaTier = goodsTiers(rNinja.refreshId)[0];
  const okLow = await rpc("BuyGoods2", [rNinja.refreshId], low.ws);
  check("E3 shop không có mốc cấp (Ninja) vẫn làm mới được với tài khoản cấp thấp", !okLow.error,
    okLow.error ? JSON.stringify(okLow.error) : "đã trừ " + ninjaTier.price + " " + CURRENCY[Number(ninjaTier.price_type)] + " (có " + lowStone + ")");

  await H.finish();
})().catch(async (e) => {
  console.log("FAIL  test chạy lỗi: " + (e && e.message ? e.message : e));
  try { await H.finish(); } catch (x) { process.exit(1); }
});
