// T12q — MUA VÀNG BẰNG KIM CƯƠNG KHÔNG BAO GIỜ BẠO KÍCH (bug #124, bugs.md #39 cũ).
//
// LOẠI LỖI (LESSONS "Sửa theo LOẠI lỗi"): "Một luật có YẾU TỐ NGẪU NHIÊN/NHÂN HỆ SỐ (bạo kích, tỉ lệ
// rơi, thưởng ×N) có trong config nhưng server KHÔNG BAO GIỜ áp — con số người chơi nhận luôn là hệ số
// 1, và client không bao giờ thấy gói push của luật đó." Các tầng có thể gây ra:
//   1. server không gieo ngẫu nhiên / luôn trả hệ số 1 (gốc #124: `g3.js:29 Goods2Crit: () => ({crit: 1})`
//      + `zzz_shop.js BuyGoods2` chỉ cộng `row.value`);
//   2. có gieo nhưng KHÔNG cộng phần thưởng thêm vào state (vàng gốc × hệ số) ⇒ chỉ có hiệu ứng;
//   3. có cộng nhưng KHÔNG push gói client nghe (`Goods2Crit`) ⇒ người chơi không thấy bạo kích;
//   4. push SAI THỨ TỰ: client đặt `_isCrit = true` trong listener `Goods2Crit` (ShopGold.js:80-87) rồi
//      listener `BuyGoods2` mới đọc `_isCrit` (ShopGold.js:103) ⇒ push phải tới TRƯỚC reply;
//   5. cộng HAI LẦN cho một lượt (gọi lặp/nhân đôi) ⇒ vàng nhiều hơn luật; hoặc ghi ledger 2 dòng.
//
// Nguồn luật (KHÔNG đoán số nào):
//   - Tỉ lệ: `ConfigData.global_var` `BUY_GOLD_CRIT` = 20, remark "购买金币暴击几率 100以内数值" → 20%.
//   - Hệ số: client `modules/shop/ShopGold.js:162` vẽ đúng chuỗi "x2" cạnh số vàng bạo kích → ×2.
//   - Vàng gốc mỗi bậc: `ConfigData.goods2` id 2001 (`value` = `price × MONEY_2_GOLD`), bậc theo
//     `buy_count` — đúng bậc client hiển thị và server trừ tiền (giữ nguyên, không đổi trong test).
//   - Thứ tự lệnh: client KHÔNG gửi lệnh nào trước khi mua; nó chỉ nghe push (kiểm tĩnh ở mục A).
//
// Kiểm:
//   A. LUẬT Ở CLIENT (kiểm tĩnh): `_isCrit` chỉ được đặt trong listener `Goods2Crit` và chỉ được đọc
//      trong listener `BuyGoods2`; client không gửi `Goods2Crit` (nên mock không cần handler cho nó).
//   B. PHÂN PHỐI in-process, có SEED: N lượt mua ⇒ tỉ lệ bạo kích khớp `BUY_GOLD_CRIT/100` (sai số
//      thống kê hợp lý), hệ số chỉ ∈ {1, 2}, và mỗi lượt vàng nhận = gốc × hệ số.
//   C. ĐẦU-CUỐI qua WS trên mock riêng (MOCK_SEED ghim dãy): đúng push `Goods2Crit` TRƯỚC reply, vàng
//      nhận = gốc × hệ số, `PlayerAttr` đẩy số vàng mới, tiền trừ/lượt mua theo goods2 giữ nguyên.
//   D. LEDGER Postgres: mỗi lượt mua ĐÚNG MỘT dòng 'gold' với delta = gốc × hệ số; tổng ledger = tổng
//      vàng tăng; gọi 2 lượt liên tiếp KHÔNG nhân đôi phần của lượt trước.
//   E. ĐỐI CHỨNG ÂM: nạp NGUYÊN VĂN `zzz_shop.js` của commit gốc (trước khi sửa) ⇒ 300 lượt mua không
//      có lượt bạo kích nào và vàng luôn = gốc ⇒ chính phép kiểm ở mục B phải FAIL trên code cũ.
//
// Cách chạy tay: PGDATABASE=ninja_test node work/tools/tests/t12q_gold_crit.js
// Trong regress: cổng/schema suy ra từ MOCK_PORT qua work/tools/ports.js (schema t<MOCK_PORT>_t12q).
const path = require("path");
const fs = require("fs");
const cp = require("child_process");
const Module = require("module");
const PORTS = require("../ports");
const SCHEMA = process.env.T12Q_SCHEMA || PORTS.schema("t12q");
// Console/migration đọc PGOPTIONS của TIẾN TRÌNH NÀY — đặt TRƯỚC khi require harness.
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");

const ROOT = path.join(__dirname, "../..");       // work/
const REPO = path.join(ROOT, "..");               // gốc repo (để `git show`)
const CONF = require(path.join(ROOT, "decoded/res_vn/res/ConfigData.json"));
const SHOP_FILE = path.join(ROOT, "client/src/modules/shop/ShopGold.js");
// Commit gốc của nhánh (trước khi sửa #124) — dùng làm đối chứng âm.
const BASE_COMMIT = process.env.T12Q_BASE_COMMIT || "ad526b13";
const GOLD_ID = 2001; // ConfigGoods2.ID_GOLD, type 2 = vàng
const GOLD_ROWS = CONF.goods2.filter((r) => Number(r.id) === GOLD_ID).sort((a, b) => a.buy_count - b.buy_count);
const RATE = Number(CONF.global_var.find((g) => g.k === "BUY_GOLD_CRIT").v_string); // 20 trên 100
const MULT = 2; // ShopGold.js:162 "x2"
const SEED = Number(process.env.T12Q_SEED || 7); // seed 7: hai lượt đầu đều BẠO KÍCH (tính lại ở mục C)

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(52, "T12Q_MOCK_PORT"), adminPort: PORTS.adminPort(52, "T12Q_ADMIN_PORT") });

// Dãy giả ngẫu nhiên của mock (mulberry32 trong server/gold_crit.js) — test tính lại y hệt để biết
// TRƯỚC lượt mua nào bạo kích.
function rolls(seed, n) {
  let s = seed >>> 0;
  const out = [];
  for (let i = 0; i < n; i += 1) {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    out.push((((t ^ (t >>> 14)) >>> 0) / 4294967296) * 100);
  }
  return out;
}

(async () => {
  // ------------------------------------------------ A. luật ở client (kiểm tĩnh)
  const src = fs.readFileSync(SHOP_FILE, "utf8");
  const setCrit = /addListener\(SVRCMD\.Goods2Crit[\s\S]{0,400}?_isCrit\s*=\s*true/.test(src);
  const readCrit = /addListener\(SVRCMD\.BuyGoods2[\s\S]{0,600}?this\._isCrit/.test(src);
  H.check("A1 client đặt _isCrit trong listener Goods2Crit (ShopGold.js:80-87) — push là thứ duy nhất bật bạo kích", setCrit);
  H.check("A2 client đọc _isCrit trong listener BuyGoods2 (ShopGold.js:103) ⇒ push phải tới TRƯỚC reply", readCrit);
  H.check("A3 client không BAO GIỜ gửi Goods2Crit (chỉ nghe) ⇒ mock không cần handler cho lệnh này",
    !/sendPackage\(\s*SVRCMD\.Goods2Crit/.test(src) && !/request\(\s*["']Goods2Crit/.test(src));
  H.check("A4 client vẽ hệ số bạo kích là \"x2\" (hệ số 2 = nguồn của MULT)", /"x2"/.test(src));
  H.check("A5 tỉ lệ đọc từ config: BUY_GOLD_CRIT=" + RATE + "/100", RATE > 0 && RATE <= 100);

  // ------------------------------------------------ B + E. in-process, có seed / đối chứng âm
  const S = require(path.join(SERVER, "state"));
  const CRIT = require(path.join(SERVER, "gold_crit"));
  const SHOP = require(path.join(SERVER, "handlers/zzz_shop.js"));

  // Một "người chơi" sạch trong tiến trình này: đủ kim cương, VIP đủ mở mọi bậc của bảng 2001.
  const freshPlayer = () => {
    S.setState(S.makeState());
    S.attr.stone = 1e9;
    S.attr.vip_lv = 20;
    S.goods2Count[GOLD_ID] = 0;
    return S.getState();
  };

  // Mua `n` lượt, LUÔN ở bậc 1 (đặt lại bộ đếm giữa các lượt) để vàng gốc không đổi giữa các lượt;
  // trả về danh sách vàng nhận được và số push Goods2Crit của từng lượt.
  function bulkBuy(handler, n, seed) {
    freshPlayer();
    CRIT.setSeed(seed);
    const value = Number(GOLD_ROWS[0].value);
    const out = [];
    for (let i = 0; i < n; i += 1) {
      S.goods2Count[GOLD_ID] = 0;
      S.attr.stone = 1e9;
      const g0 = S.attr.gold;
      S.takePushes();
      const reply = handler([GOLD_ID]);
      const pushes = S.takePushes().filter((p) => p.func_name === "Goods2Crit");
      out.push({ got: S.attr.gold - g0, pushes, reply });
    }
    return { value, rows: out };
  }

  const N = 2000;
  const dist = bulkBuy(SHOP.BuyGoods2, N, SEED);
  const crits = dist.rows.filter((r) => r.got === dist.value * MULT).length;
  const others = dist.rows.filter((r) => r.got !== dist.value && r.got !== dist.value * MULT).length;
  const p = crits / N;
  // Sai số thống kê: với N=2000, p=0,2 thì sd(p̂)=0,0089 ⇒ |p̂−p| < 0,03 là ~3,4 sd (rất khó ngẫu nhiên).
  H.check("B1 mọi lượt vàng nhận = gốc × hệ số (không có giá trị lạ)",
    others === 0, "gốc=" + dist.value + " · số giá trị lạ=" + others);
  H.check("B2 tỉ lệ bạo kích khớp config (" + RATE + "%): " + (p * 100).toFixed(1) + "% trên " + N + " lượt",
    Math.abs(p - RATE / 100) < 0.03, "p̂=" + p.toFixed(4) + " kỳ vọng=" + (RATE / 100));
  const pushMatch = dist.rows.every((r) => (r.got === dist.value * MULT) === (r.pushes.length === 1));
  H.check("B3 có push Goods2Crit ⇔ lượt đó bạo kích (đúng 1 push/lượt, không push khi không bạo kích)", pushMatch);
  const critPayloadOk = dist.rows.filter((r) => r.pushes.length).every((r) => Number(r.pushes[0].data.crit) === MULT);
  H.check("B4 push mang hệ số " + MULT + " (client vẽ \"x2\")", critPayloadOk);
  H.check("B5 không lượt nào nhận > " + MULT + "× gốc (không nhân đôi khi xử lý 1 lượt)",
    dist.rows.every((r) => r.got <= dist.value * MULT));
  // Dãy CÓ SEED phải trùng dãy test tính lại: mỗi lượt bạo kích ⇔ roll < RATE% (cùng một nguồn).
  const expectRolls = rolls(SEED, N);
  const seqOk = dist.rows.every((r, i) => (r.got === dist.value * MULT) === (expectRolls[i] < RATE));
  H.check("B6 dãy bạo kích khớp nguồn ngẫu nhiên có seed (kiểm được, không phụ thuộc may mắn)", seqOk);

  // Số lượt mua / giá theo bậc goods2 GIỮ NGUYÊN: mua liên tiếp 3 lượt ở các bậc 1,2,3.
  freshPlayer();
  CRIT.setSeed(SEED);
  const steps = [];
  for (let i = 0; i < 3; i += 1) {
    const row = GOLD_ROWS[i];
    const before = { gold: S.attr.gold, stone: S.attr.stone, count: S.goods2Count[GOLD_ID] || 0 };
    S.takePushes();
    const reply = SHOP.BuyGoods2([GOLD_ID]);
    const got = S.attr.gold - before.gold;
    const mult = got / Number(row.value);
    steps.push({ stone: before.stone - S.attr.stone, price: Number(row.price), value: Number(row.value), mult: mult,
      count: before.count, replyCount: reply && reply.count, countAfter: S.goods2Count[GOLD_ID] });
  }
  H.check("B7 bậc giá/lượt mua theo goods2 giữ nguyên (trừ đúng price, lượt +1 mỗi lần mua)",
    steps.every((s, i) => s.stone === s.price && s.count === i && s.replyCount === i + 1 && s.countAfter === i + 1),
    JSON.stringify(steps.map((s) => ({ price: s.price, stone: s.stone, count: s.count }))));

  // ------------------------------------------------ C + D. đầu-cuối qua WS + ledger Postgres
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await sql("CREATE SCHEMA " + SCHEMA);
  cp.execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: H.env({}), encoding: "utf8", timeout: 180000 });
  // MOCK_SEED: ghim dãy ngẫu nhiên của mock để biết trước lượt nào bạo kích.
  await H.startMock({ MOCK_SEED: String(SEED) });
  const me = await H.playAs(1, "t12q");
  const ws = me.ws;
  const attrNow = async () => ((await H.rpc("PlayerInfo", [], ws)).data || {}).player_attr || {};
  const expected = rolls(SEED, 4).map((r) => (r < RATE ? MULT : 1));

  const buy = async () => {
    const before = await attrNow();
    ws.messages.length = 0;
    ws.send(JSON.stringify({ func_name: "BuyGoods2", params: [GOLD_ID] }));
    // chờ cả hai gói rồi so THỨ TỰ trong hộp thư (client cần push trước reply).
    for (let i = 0; i < 120 && !(ws.messages.some((p) => p.func_name === "BuyGoods2")); i += 1) await H.sleep(50);
    await H.sleep(200);
    const msgs = ws.messages.slice();
    const iPush = msgs.findIndex((p) => p.func_name === "Goods2Crit");
    const iReply = msgs.findIndex((p) => p.func_name === "BuyGoods2");
    const iAttr = msgs.findIndex((p) => p.func_name === "PlayerAttr");
    const after = await attrNow();
    ws.messages.length = 0;
    return { before, after, msgs, iPush, iReply, iAttr, reply: msgs[iReply] };
  };

  const b1 = await buy();
  const v1 = Number(GOLD_ROWS[0].value), p1 = Number(GOLD_ROWS[0].price);
  H.check("C1 lượt 1 (seed " + SEED + "): bạo kích theo dãy đã ghim ⇒ push Goods2Crit TRƯỚC reply BuyGoods2",
    expected[0] === MULT && b1.iPush >= 0 && b1.iPush < b1.iReply,
    "thứ tự: " + b1.msgs.map((p) => p.func_name).join(" → "));
  H.check("C2 lượt 1: vàng nhận = gốc × " + expected[0] + " (" + v1 + " → " + (v1 * expected[0]) + ")",
    Number(b1.after.gold) - Number(b1.before.gold) === v1 * expected[0],
    "vàng " + b1.before.gold + " → " + b1.after.gold);
  H.check("C3 lượt 1: trừ đúng giá bậc 1 (" + p1 + " kim cương)", Number(b1.before.stone) - Number(b1.after.stone) === p1);
  H.check("C4 PlayerAttr đẩy số vàng mới SAU reply (HUD đổi)", b1.iAttr > b1.iReply && Number(b1.msgs[b1.iAttr].data.gold) === Number(b1.after.gold),
    "gold trong PlayerAttr=" + (b1.msgs[b1.iAttr] && b1.msgs[b1.iAttr].data && b1.msgs[b1.iAttr].data.gold));

  const b2 = await buy();
  const v2 = Number(GOLD_ROWS[1].value), p2 = Number(GOLD_ROWS[1].price);
  H.check("C5 lượt 2 dùng bậc kế tiếp của goods2 (giá " + p2 + ", gốc " + v2 + "), hệ số theo dãy = " + expected[1],
    Number(b2.before.stone) - Number(b2.after.stone) === p2 && Number(b2.after.gold) - Number(b2.before.gold) === v2 * expected[1],
    "vàng " + b2.before.gold + " → " + b2.after.gold + ", kim cương −" + (Number(b2.before.stone) - Number(b2.after.stone)));

  const dg = (await H.rpc("DailyGet", ["PLAYER_GOODS2_COUNT_ID_2001"], ws)).data || {};
  H.check("C6 bộ đếm lượt mua/ngày +1 mỗi lượt, không đổi luật (DailyGet = 2)", Number(dg.value) === 2, "value=" + JSON.stringify(dg.value));

  // Ledger: persist ghi SAU khi trả lời ⇒ chờ tới khi đủ dòng.
  let ledger = [];
  for (let i = 0; i < 60; i += 1) {
    ledger = await sql("SELECT cmd, kind, delta, before, after FROM ledger WHERE character_id=$1 AND kind='gold' ORDER BY id", [me.characterId], SCHEMA);
    if (ledger.length >= 2) break;
    await H.sleep(100);
  }
  H.check("D1 ledger có ĐÚNG MỘT dòng 'gold' cho mỗi lượt mua (không ghi đôi)", ledger.length === 2,
    "dòng: " + ledger.map((r) => r.delta).join(","));
  const want1 = v1 * expected[0], want2 = v2 * expected[1];
  H.check("D2 ledger khớp vàng nhận từng lượt (" + want1 + ", " + want2 + ")",
    ledger.length === 2 && Number(ledger[0].delta) === want1 && Number(ledger[1].delta) === want2,
    "cmd=" + ledger.map((r) => r.cmd).join(",") + " delta=" + ledger.map((r) => r.delta).join(","));
  const totalGold = Number(b2.after.gold) - Number(b1.before.gold);
  H.check("D3 tổng ledger = tổng vàng tăng của 2 lượt (không nhân đôi lượt trước)",
    ledger.reduce((s, r) => s + Number(r.delta), 0) === totalGold, "ledger=" + ledger.reduce((s, r) => s + Number(r.delta), 0) + " vàng tăng=" + totalGold);

  // ------------------------------------------------ E. đối chứng âm: NGUYÊN VĂN code cũ
  let oldShop = null, oldErr = "";
  try {
    const oldSrc = cp.execFileSync("git", ["show", BASE_COMMIT + ":work/server/handlers/zzz_shop.js"], { cwd: REPO, encoding: "utf8", maxBuffer: 1 << 26 });
    const file = path.join(SERVER, "handlers", "zzz_shop_T12Q_old.js"); // CHỈ dùng làm tên module, không ghi ra đĩa
    const m = new Module(file, null);
    m.filename = file;
    m.paths = Module._nodeModulePaths(path.dirname(file));
    m._compile(oldSrc, file);
    oldShop = m.exports;
  } catch (e) {
    oldErr = (e && e.message) || String(e);
  }
  if (!oldShop) {
    H.check("E1 đối chứng âm: nạp được code cũ " + BASE_COMMIT, false, oldErr.slice(0, 200));
  } else {
    const old = bulkBuy(oldShop.BuyGoods2, 300, SEED);
    const oldCrits = old.rows.filter((r) => r.got === old.value * MULT).length;
    const oldPushes = old.rows.filter((r) => r.pushes.length).length;
    // ĐÂY là "code cũ FAIL": phép kiểm B1/B2/B3 ở trên sẽ đỏ với những con số này.
    H.check("E1 đối chứng âm: code cũ (" + BASE_COMMIT + ") KHÔNG có lượt bạo kích nào trong 300 lượt",
      oldCrits === 0 && oldPushes === 0, "crits=" + oldCrits + " push=" + oldPushes);
    H.check("E2 đối chứng âm: code cũ luôn cộng đúng gốc × 1 (bỏ mất hệ số " + MULT + ")",
      old.rows.every((r) => r.got === old.value), "vàng/lượt=" + old.rows.map((r) => r.got).slice(0, 3).join(","));
    H.check("E3 đối chứng âm: tỉ lệ bạo kích của code cũ (0 %) LỆCH config " + RATE + "% ⇒ phép kiểm B2 bắt được",
      Math.abs(oldCrits / 300 - RATE / 100) >= 0.03);
  }

  await H.finish();
})().catch(async (e) => {
  // Test KHÔNG chạy được (DB hết chỗ, mock không lên...) phải là FAIL, không được im lặng "0 FAIL":
  // một bài kiểm bỏ dở mà báo xanh còn tệ hơn không có bài kiểm.
  console.log("LỖI TEST: " + (e && e.stack || e));
  try { H.check("test chạy hết (mọi bước) — " + ((e && e.message) || e), false); } catch (e2) { /* bỏ */ }
  try { await H.finish(); } catch (e2) { process.exit(1); }
});
