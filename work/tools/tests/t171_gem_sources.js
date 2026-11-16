// J171 — nguồn 3 đá mới: (A) shop id 156/157/158 (rows_add), (B) cổng gems.new_enabled, (C) rương Tranh Bá d4/d5.
// Chạy: MOCK_PORT=60200 PGDATABASE=ninja_test node work/tools/tests/t171_gem_sources.js
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const SCHEMA = PORTS.schema("t171");
process.env.PGDATABASE = PORTS.testDatabase();
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));
const SERVER = path.join(__dirname, "../../server");
const TUNE = require(path.join(SERVER, "tunables"));
const H = new Harness({
  schema: SCHEMA,
  mockPort: PORTS.mockPort(171, "T171_MOCK_PORT"),
  adminPort: PORTS.adminPort(171, "T171_ADMIN_PORT"),
});
const MOCK = H.mock;
const check = (cond, name, detail) => H.check(name, cond, detail);
const D = (p) => (p && p.data) || {};
const ERR = (p) => (p && p.error) || null;
const errText = (p) => (p && p.error ? "lỗi " + p.error.code + ": " + p.error.msg : "ok");
const PATCH = require(path.join(SERVER, "balance_patch.json")).rows_add;
const SHOPS = {
  156: { type: 5, cur: "ninja_point", price: 2000, equip: 40403, drop: 75628 },
  157: { type: 4, cur: "arena_point", price: 800, equip: 40503, drop: 75629 },
  158: { type: 6, cur: "group_point", price: 1000, equip: 40603, drop: 75630 },
};

async function auth(api, args) {
  const r = await fetch(MOCK + "/auth?api=" + api, { method: "POST", body: JSON.stringify(args) });
  try { return await r.json(); } catch (e) { return null; }
}
async function account(tag) {
  const user = "t171_" + tag + "_" + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
  const re0 = await auth("signup", [user, "pw_t171_1234"]);
  if (!Array.isArray(re0)) throw new Error("signup lỗi: " + JSON.stringify(re0));
  return login(user, "pw_t171_1234");
}
async function login(user, pass) {
  const re = await auth("signin", [user, pass]);
  const ws = await H.connect();
  const r = await H.rpc("Login", [Number(re[0]), re[1], 1], ws);
  if (ERR(r) || !D(r).player_id) throw new Error("Login: " + JSON.stringify(r.error || r));
  await H.rpc("PlayerInfo", [], ws);
  return { user, pass, ws, charId: Number(D(r).player_id) };
}
// Fixture: đặt điểm 3 loại (attr) rồi vào lại.
async function withPoints(acc, pts) {
  acc.ws.close();
  await H.sleep(800);
  const row = (await sql("SELECT data FROM characters WHERE id = $1", [acc.charId], H.schema))[0] || {};
  const data = Object.assign({}, row.data || {});
  data.attr = Object.assign({}, data.attr || {}, pts);
  await sql("UPDATE characters SET data = $2 WHERE id = $1", [acc.charId, JSON.stringify(data)], H.schema);
  return login(acc.user, acc.pass);
}
const asks = (acc, fn, params) => H.rpc(fn, params, acc.ws);
const attrOf = async (acc, k) => Number((D(await asks(acc, "PlayerInfo", [])).player_attr || {})[k]) || 0;
const infoKeys = async (acc, t) => {
  const r = await asks(acc, "ShopInfo", [t, 1]);
  return D(r).playerShop ? Object.keys(JSON.parse(D(r).playerShop.info)).map((k) => Number(k.split("_")[0])) : [];
};
const gemCount = async (acc, eq) => ((D(await asks(acc, "GetSecrets", [])).secrets || []).filter((r) => Number(r.equip_id) === eq).length);
async function setTune(key, value) {
  const r = await H.api.post("/api/tunables", { key, value, reason: "T171 " + key });
  if (r.status !== 200) throw new Error("đặt " + key + " lỗi " + r.status + ": " + JSON.stringify(r.body));
  await H.sleep(700);
}

async function sectionShop() {
  const pts = { ninja_point: 100000, arena_point: 100000, group_point: 100000 };
  const A = await withPoints(await account("a"), pts);
  // dữ liệu: đúng giá/loại/thứ tự trong balance_patch
  for (const [id, s] of Object.entries(SHOPS)) {
    const row = PATCH.shop.find((r) => r.id === Number(id));
    const dr = PATCH.box_drop.find((r) => r.id === s.drop);
    check(row && row.shop_type === s.type && row.price === s.price && row.box_id === dr.box_id && dr.type === 2 && dr.item_id === s.equip,
      "d" + id + " rows_add đúng loại/giá/rương/đá " + s.equip);
  }
  // T268: ô 160 (Đá Skin) cố ý đặt ô ĐẦU shop 5 (sort -1) nên 155/156 lùi 1 bậc; 157/158 vẫn đầu shop 4/6.
  check(PATCH.shop.find((r) => r.id === 160).sort === -1 && PATCH.shop.find((r) => r.id === 155).sort === 0
    && PATCH.shop.find((r) => r.id === 156).sort === 1 && PATCH.shop.find((r) => r.id === 157).sort === 0
    && PATCH.shop.find((r) => r.id === 158).sort === 0, "d0 sort: 160=-1,155=0,156=1,157=0,158=0 (160 đầu shop 5)");

  // ---- TẮT
  for (const [id, s] of Object.entries(SHOPS)) {
    const keys = await infoKeys(A, s.type);
    check(!keys.includes(Number(id)), "off" + id + " tắt: ShopInfo [" + s.type + ",1] không có ô " + id + " (" + keys + ")");
    const before = await attrOf(A, s.cur);
    const r = await asks(A, "BuyShopGoods", [Number(id), s.type, s.drop]);
    check(ERR(r) && /Đá mới chưa mở/.test(r.error.msg), "off" + id + " tắt: Buy ô " + id + " ⇒ " + errText(r));
    check((await attrOf(A, s.cur)) === before, "off" + id + " tắt: điểm " + s.cur + " không đổi");
    check((await gemCount(A, s.equip)) === 0, "off" + id + " tắt: kho không có " + s.equip);
  }
  // đối chứng âm: ô 25 (shop 5), 155 vẫn mua được
  const k5 = await infoKeys(A, 5);
  check(k5.includes(25) && k5.includes(155), "neg: tắt ⇒ ShopInfo [5,1] vẫn có ô 25 và 155 (" + k5 + ")");
  const b0 = await attrOf(A, "ninja_point");
  const r25 = await asks(A, "BuyShopGoods", [25, 5, Number(Object.keys(JSON.parse(D(await asks(A, "ShopInfo", [5, 1])).playerShop.info)).find((k) => k.startsWith("25_")).split("_")[1])]);
  check(!ERR(r25) && (await attrOf(A, "ninja_point")) === b0 - 1000, "neg: mua ô 25 như cũ, trừ 1000 (" + errText(r25) + ")");
  const r55 = await asks(A, "BuyShopGoods", [155, 5, 75627]);
  check(!ERR(r55), "neg: mua ô 155 như cũ (" + errText(r55) + ")");

  // ---- BẬT
  await setTune("gems.new_enabled", 1);
  const B = await withPoints(await account("b"), pts);
  const order = async (t) => {
    const keys = await infoKeys(B, t);
    return keys;
  };
  const rowsSorted = (t) => PATCH.shop.filter((r) => r.shop_type === t).sort((a, b) => a.sort - b.sort || a.id - b.id).map((r) => r.id);
  const o5 = await order(5), o4 = await order(4), o6 = await order(6);
  check(o5.includes(156) && o4.includes(157) && o6.includes(158), "on: ShopInfo có ô 156/157/158 (" + [o5, o4, o6].map((a) => a.length) + " ô)");
  check(rowsSorted(5).slice(0, 3).join() === "160,155,156" && rowsSorted(4)[0] === 157 && rowsSorted(6)[0] === 158,
    "on: thứ tự ô đầu theo sort — shop5: 160 (Đá Skin) rồi 155,156; shop4: 157 đầu; shop6: 158 đầu (" + rowsSorted(5) + " | " + rowsSorted(4) + " | " + rowsSorted(6) + ")");
  for (const [id, s] of Object.entries(SHOPS)) {
    const before = await attrOf(B, s.cur);
    const r = await asks(B, "BuyShopGoods", [Number(id), s.type, s.drop]);
    check(!ERR(r), "on" + id + " mua ô " + id + ": " + errText(r));
    check((await attrOf(B, s.cur)) === before - s.price, "on" + id + " trừ đúng " + s.price + " " + s.cur + " (" + before + "→" + (await attrOf(B, s.cur)) + ")");
    check((await gemCount(B, s.equip)) === 1, "on" + id + " GetSecrets có đúng 1 viên " + s.equip);
    const r2 = await asks(B, "BuyShopGoods", [Number(id), s.type, s.drop]);
    check(ERR(r2), "on" + id + " mua lần 2 cùng chu kỳ ⇒ " + errText(r2));
    check((await attrOf(B, s.cur)) === before - s.price && (await gemCount(B, s.equip)) === 1, "on" + id + " lần 2 không trừ thêm/không thêm đá");
  }
  await setTune("gems.new_enabled", 0);
}

// ---- C) Tranh Bá, in-process như t_tb2_hard
const setTuneLocal = async (vals) => TUNE.reload({ query: async () => ({ rows: Object.entries(vals).map(([key, value]) => ({ key, value: String(value) })) }) });
async function sectionTB() {
  const S = require(path.join(SERVER, "state"));
  const GH = require(path.join(SERVER, "golden_hour"));
  GH.bonusDrops = () => [[]];
  const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();
  global.__player = S.attr;
  S.attr.team_lv = 60;
  handlers.DailyInfo([]);
  const GEM = 40401, BOX = 990002;
  const open = (d, w) => {
    S.misc.ninja = { difficult: d, cleared: {}, waves: [{ wave: w, is_win: 1, has_pick: 0, npc_info: "" }] };
    const before = S.secretsList().filter((r) => r.equip_id === GEM).length;
    const r = handlers.OpenNinjaFightBox([w]);
    const items = (r && r.items) || [];
    return { items, got: S.secretsList().filter((x) => x.equip_id === GEM).length - before, err: r && r.error };
  };
  const amt = (items) => items.filter((x) => Number(x.type) === 2 && Number(x.item_id) === GEM).reduce((a, x) => a + x.amount, 0);
  const defs = { "gems.tb_d4_drop": 1, "gems.tb_d5_drop": 2 };
  check(TUNE.DEFS["gems.tb_d4_drop"].def === 1 && TUNE.DEFS["gems.tb_d5_drop"].def === 2, "tb0 mặc định tunable d4=1, d5=2");

  await setTuneLocal(Object.assign({ "gems.new_enabled": 1 }, defs));
  let o = open(5, 5);
  check(!o.err && amt(o.items) === 2 && o.got === 2, "tb1 bật d5 đợt 5: rương có 40401 ×2 và kho +2 (rương " + amt(o.items) + ", kho +" + o.got + ")");
  check(o.items.some((x) => Number(x.item_id) === GEM && Number(x.box_id) === BOX), "tb2 món đá có box_id riêng " + BOX);
  o = open(4, 10);
  check(amt(o.items) === 1 && o.got === 1, "tb3 bật d4 đợt 10: ×1, kho +1 (rương " + amt(o.items) + ", kho +" + o.got + ")");
  o = open(5, 3);
  check(amt(o.items) === 0 && o.got === 0, "tb4 d5 đợt 3 (không thuộc đợt Mật Quyển): không có đá");
  o = open(3, 5);
  check(amt(o.items) === 0 && o.got === 0, "tb5 d3 đợt 5: không có đá");
  await setTuneLocal(Object.assign({ "gems.new_enabled": 1 }, defs, { "gems.tb_d5_drop": 3 }));
  o = open(5, 15);
  check(amt(o.items) === 3 && o.got === 3, "tb6 tunable d5=3 ⇒ ×3");
  await setTuneLocal({ "gems.new_enabled": 0 });
  o = open(5, 5);
  check(amt(o.items) === 0 && o.got === 0, "tb7 tắt: d5 đợt 5 không có đá");
  const apple = o.items.some((x) => Number(x.item_id) === 10040);
  check(apple, "tb8 đối chứng: Mật Quyển vẫn có khi tắt đá");
  TUNE.resetCache();
}

(async () => {
  await H.prepare();
  await H.startAdmin();
  await H.startMock();
  await H.loginAdmin();
  await sectionShop();
  await sectionTB();
  TUNE.resetCache();
  await H.finish();
})().catch(async (e) => {
  // Lỗi sớm (chưa chạy được case nào) từng bị H.finish() chấm "0 PASS / 0 FAIL" rồi exit 0 ⇒ regress
  // coi là PASS. Ghi 1 FAIL thật trước khi finish để không bao giờ "xanh giả".
  console.error("FAIL t171 không chạy được: " + (e && e.message || e));
  console.error(e && e.stack || e);
  H.fail += 1; H.failures.push("t171 không chạy được: " + (e && e.message || e));
  try { await H.finish(); } catch (e2) { process.exit(1); }
  process.exit(1);
});
