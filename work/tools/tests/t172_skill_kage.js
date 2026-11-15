// T172 — (1) UpgradeSkill nhận params[2] = số cấp muốn nâng (thiếu/sai ⇒ 1, kẹp 1..200), lặp từng cấp đủ kiểm
// (cap, điểm kỹ năng, vàng); dừng ở cấp đầu không đủ. (2) Shop Kage (shop_type 7, 13 = Xu Kage) thêm ô 159:
// hồn Hokage II (20460) x4, 400 xu, qua rows_add (box 70077, box_drop 75631), sort 0 ⇒ đứng đầu.
// Phần (a-f) gọi thẳng handler (như t140_skill_cap), phần (g) qua WebSocket.
// Chạy: MOCK_PORT=60400 PGDATABASE=ninja_test node work/tools/tests/t172_skill_kage.js
const fs = require("fs");
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));
const H = new Harness({ schema: PORTS.schema("t172", process.env.T172_SCHEMA), mockPort: PORTS.mockPort(172, "T172_MOCK_PORT") });
PORTS.testDatabase();
const pg = (text, params) => sql(text, params, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SERVER = path.join(__dirname, "../../server");
const PATCH = JSON.parse(fs.readFileSync(path.join(SERVER, "balance_patch.json"), "utf8"));
const asList = (v) => (Array.isArray(v) ? v : (v && typeof v === "object" ? Object.values(v).filter((x) => x && typeof x === "object") : []));
const itemAmount = (bag, id) => bag.filter((x) => Number(x.item_id) === Number(id)).reduce((a, x) => a + (Number(x.amount) || 0), 0);
const infoKeys = (r) => (r && r.data && r.data.playerShop ? Object.keys(JSON.parse(r.data.playerShop.info)) : []);
async function xuOf(ws) {
  const r = await H.rpc("PlayerInfo", [], ws);
  return Number((((r.data || {}).player_attr) || {}).dark_arena_point) || 0;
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
async function setXu(p, points) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await stopWs(p);
    await sleep(600);
    const rows = await pg("SELECT data FROM characters WHERE id=$1", [p.characterId]);
    const d = rows[0].data || {};
    d.attr = d.attr || {};
    d.attr.dark_arena_point = points;
    await pg("UPDATE characters SET data=$1::jsonb WHERE id=$2", [JSON.stringify(d), p.characterId]);
    await relogin(p);
    if ((await xuOf(p.ws)) === points) return;
  }
  throw new Error("nạp điểm Tranh Bá không dính (character " + p.characterId + ")");
}


function skillPart() {
  const S = require(path.join(SERVER, "state"));
  const hero = require(path.join(SERVER, "handlers/zz_hero"));
  const box = require(path.join(SERVER, "handlers/z_box"));
  const HERO = 10020;
  const errOf = (r) => (r && r.error) || null;
  const price = {};
  for (const r of S.CONFIG.skill_upgrade || S.CONFIG.skill_level || []) price[r.level + ":" + r.quality] = r.gold || r.price;
  function fresh(points, gold) {
    S.setPlayerId(1); S.setState(S.makeState());
    S.attr.team_lv = 1; S.attr.vip_lv = 8; S.attr.stone = 10000; S.attr.gold = 999999999; S.attr.sp = 999;
    global.__player = S.attr;
    box.BuyBox([1, 1]); box.BuyBox([2, 1]);
    const h = S.heroes[HERO]; h.lv = 99; h.skill_1_lv = 10;
    require(path.join(SERVER, "skill_points")).pts().left = points; // đặt đúng số điểm
    S.attr.gold = gold;
    return { h, sid: Number(S.heroCfg[HERO].skill_id_1) };
  }
  const left = () => hero.SkillUpgradeInfo().leftCount;
  const cost = (h, sid, from, n) => { let t = 0; const q = S.CONFIG.skill.find((r) => Number(r.id) === sid).quality; for (let i = 0; i < n; i++) t += Number(price[(from + i) + ":" + q]) || 0; return t; };
  let c = fresh(50, 999999999);
  const sid = c.sid, q0 = left(), g0 = S.attr.gold;
  const costOf = (from, n) => { // đo giá thật bằng cách nâng từng cấp trên bản sao trạng thái
    return null;
  };
  // (a)
  let r = hero.UpgradeSkill([HERO, sid]);
  const pay1 = g0 - S.attr.gold;
  H.check("a1 2 tham số ⇒ +1 cấp (10→11), -1 điểm, có trừ vàng, không có lỗi", !errOf(r) && c.h.skill_1_lv === 11 && left() === q0 - 1 && pay1 > 0, JSON.stringify(r) + " vàng " + pay1);
  // giá cấp 11..15 đo bằng nâng lần lượt (đối chứng cũ)
  let tot = pay1;
  for (let i = 0; i < 4; i++) { const g = S.attr.gold; hero.UpgradeSkill([HERO, sid]); tot += g - S.attr.gold; }
  // (b)
  c = fresh(50, 999999999);
  const gb = S.attr.gold, qb = left();
  r = hero.UpgradeSkill([HERO, sid, 5]);
  H.check("b [hero,skill,5] ⇒ +5 cấp, điểm -5, vàng = tổng giá 5 cấp (đo bằng 5 lần nâng đơn), upgraded 5",
    !errOf(r) && c.h.skill_1_lv === 15 && left() === qb - 5 && (gb - S.attr.gold) === tot && r.upgraded === 5 && r.skillLv === 15 && r.leftCount === qb - 5,
    JSON.stringify(r) + " vàng " + (gb - S.attr.gold) + " vs " + tot);
  // (c)
  c = fresh(3, 999999999);
  r = hero.UpgradeSkill([HERO, sid, 5]);
  H.check("c chỉ 3 điểm ⇒ +3 cấp, upgraded 3, còn 0 điểm", !errOf(r) && c.h.skill_1_lv === 13 && r.upgraded === 3 && left() === 0, JSON.stringify(r));
  // (d) vàng chỉ đủ 2 cấp (giá cấp 10 và 11 đo bằng bản đơn)
  c = fresh(50, 999999999);
  let g = S.attr.gold; hero.UpgradeSkill([HERO, sid]); const p10 = g - S.attr.gold;
  g = S.attr.gold; hero.UpgradeSkill([HERO, sid]); const p11 = g - S.attr.gold;
  c = fresh(50, p10 + p11 + 0);
  const qd = left();
  r = hero.UpgradeSkill([HERO, sid, 5]);
  H.check("d vàng chỉ đủ 2 cấp ⇒ +2, upgraded 2, vàng về 0, điểm -2", !errOf(r) && c.h.skill_1_lv === 12 && r.upgraded === 2 && left() === qd - 2 && S.attr.gold === 0, JSON.stringify(r) + " vàng " + S.attr.gold + " p10/p11 " + p10 + "/" + p11);
  // (e) đã ở cap
  c = fresh(50, 999999999);
  const cap = require(path.join(SERVER, "skill_rules")).cap(c.h, S.CONFIG.skill.find((x) => Number(x.id) === sid));
  c.h.skill_1_lv = cap;
  const ge = S.attr.gold, qe = left();
  const e1 = hero.UpgradeSkill([HERO, sid]), e5 = hero.UpgradeSkill([HERO, sid, 5]);
  H.check("e đã ở cap ⇒ cùng lỗi như bản cũ cho cả 2 và 3 tham số, không trừ gì", !!errOf(e1) && JSON.stringify(e1) === JSON.stringify(e5) && S.attr.gold === ge && left() === qe && c.h.skill_1_lv === cap, JSON.stringify(e5));
  // (f) count xấu
  for (const bad of [0, -1, "abc"]) {
    c = fresh(50, 999999999);
    r = hero.UpgradeSkill([HERO, sid, bad]);
    H.check("f count " + JSON.stringify(bad) + " ⇒ như 1 cấp", !errOf(r) && c.h.skill_1_lv === 11 && r.upgraded === 1, JSON.stringify(r));
  }
}

(async () => {
  try {
    skillPart();
    await H.prepare();
    await H.startMock();
    const SHOP_ID = 159, BOX_ID = 70077, DROP_ID = 75631, ITEM = 20460;
    const shopRow = PATCH.rows_add.shop.find((r) => r.id === SHOP_ID), dropRow = PATCH.rows_add.box_drop.find((r) => r.id === DROP_ID);
    H.check("g0 bản vá có shop 159 (type 7, 13, 400, sort 0) + box_drop 75631 (20460 x4, type 6)", !!shopRow && !!dropRow && shopRow.shop_type === 7 && shopRow.price_type === 13 && shopRow.price === 400 && shopRow.sort === 0 && dropRow.item_id === ITEM && dropRow.amount === 4 && dropRow.type === 6);
    const A = await H.playAs(1, "t172a");
    await setXu(A, 500);
    const keys = infoKeys(await H.rpc("ShopInfo", [7, 1], A.ws));
    const sortOf = (k) => { const id = Number(k.split("_")[0]); const row = id === SHOP_ID ? shopRow : { sort: undefined }; return row.sort !== undefined ? row.sort : id; };
    const first = keys.slice().sort((a, b) => sortOf(a) - sortOf(b))[0];
    H.check("g1 ShopInfo [7,1] có ô 159 và theo khoá sort của client (ShopNinja:98) nó đứng ĐẦU", keys.indexOf(SHOP_ID + "_" + DROP_ID) >= 0 && first === SHOP_ID + "_" + DROP_ID, keys.join(","));
    const old = infoKeys(await H.rpc("ShopInfo", [7], A.ws));
    H.check("g2 ShopInfo [7] (client cũ) KHÔNG có ô 159, vẫn 6 ô cũ", old.length === 6 && old.indexOf(SHOP_ID + "_" + DROP_ID) < 0, old.join(","));
    const b0 = itemAmount(await bagOf(A.ws), ITEM);
    const buy = await H.rpc("BuyShopGoods", [SHOP_ID, 7, DROP_ID], A.ws);
    const xu = await xuOf(A.ws), b1 = itemAmount(await bagOf(A.ws), ITEM);
    H.check("g3 mua với 500 xu ⇒ còn 100, túi 20460 +4", !buy.error && xu === 100 && b1 === b0 + 4, "xu " + xu + " túi " + b0 + "→" + b1 + JSON.stringify(buy.error || ""));
    const buy2 = await H.rpc("BuyShopGoods", [SHOP_ID, 7, DROP_ID], A.ws);
    H.check("g4 mua lần 2 cùng chu kỳ ⇒ lỗi đã mua, xu giữ 100, túi giữ", !!buy2.error && (await xuOf(A.ws)) === 100 && itemAmount(await bagOf(A.ws), ITEM) === b1, JSON.stringify(buy2.error));
    const B = await H.playAs(1, "t172b");
    await setXu(B, 300);
    const bb0 = itemAmount(await bagOf(B.ws), ITEM);
    const buy3 = await H.rpc("BuyShopGoods", [SHOP_ID, 7, DROP_ID], B.ws);
    H.check("g5 300 xu ⇒ lỗi thiếu xu, vẫn 300, túi không đổi", !!buy3.error && (await xuOf(B.ws)) === 300 && itemAmount(await bagOf(B.ws), ITEM) === bb0, JSON.stringify(buy3.error));
    H.finish();
  } catch (e) {
    console.log("EXCEPTION: " + (e && e.stack || e));
    try { H.finish(); } catch (e2) { process.exit(1); }
  }
})();
