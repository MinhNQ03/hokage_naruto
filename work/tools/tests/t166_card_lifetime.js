// J166 — THẺ TRỌN ĐỜI (3102) mua bằng ví: admin bấm "Sửa" gói chỉ để ĐẶT GIÁ, form gom quà bỏ dòng
// {type 14, amount 0} của ConfigData goods_drop 3102 ⇒ goods_override.drops = [] ⇒ người chơi trả $400
// mà KHÔNG có thẻ, KHÔNG có 30.000 KC "Nhận ngay" (first_buy_stone chỉ gắn vào dòng 0), mua lại còn bị
// "Gói này mỗi tháng chỉ mua được 1 lần" (sai với thẻ trọn đời).
//
// Test 5 nhóm:
//   (a) admin LƯU gói thẻ mà drops thiếu dòng thẻ ⇒ 400 "Gói thẻ phải có quà <tên thẻ>".
//   (b) dữ liệu CŨ trên VPS (drops [] chèn thẳng vào bảng) ⇒ mua bằng ví vẫn có thẻ + KC + is_card_forever.
//   (c) đã kích hoạt thẻ trọn đời ⇒ mua lại bị từ chối, KHÔNG trừ ví.
//   (d) cả 5 thẻ: admin lưu form "Sửa" (đúng body UI gửi, có dòng thẻ) ⇒ mua ⇒ đúng loại thẻ + đúng KC.
//   (e) t7b.js giữ dòng quà thẻ khi gom quà (nguồn: ConfigData goods_drop 3102 = {type 14, amount 0}).
// Đối chứng âm: đọc mã ở mốc 5400015a (trước J166) — thiếu từng luật ⇒ (a)(b)(c)(e) đỏ.
//
// Chạy tay: MOCK_PORT=9166 PGDATABASE=ninja_test node work/tools/tests/t166_card_lifetime.js
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const H = new Harness({
  schema: PORTS.schema("t166", process.env.T166_SCHEMA),
  mockPort: PORTS.mockPort(166, "T166_MOCK_PORT"),
  adminPort: PORTS.adminPort(166, "T166_ADMIN_PORT"),
});
PORTS.testDatabase(); // luật cứng: test chỉ chạy trên DB *_test
const pg = (text, params) => sql(text, params, H.schema);
const CONF = require("../../decoded/res_vn/res/ConfigData.json");
const WORK = path.join(__dirname, "../.."); // <repo>/work
const ROOT = path.join(__dirname, "../../.."); // <repo>
const BASE = process.env.T166_BASE || "5400015a"; // mốc mã CŨ (trước J166) cho đối chứng âm
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => Math.floor(Date.now() / 1000);

// Số client hiện: dòng goods_drop của gói (cards.js daysOf/firstBuy đọc CÙNG bảng này).
const rowOf = (id) => (CONF.goods_drop || []).find((r) => Number(r.goods_id) === Number(id)) || {};
const CARD_TYPE = { 3101: 11, 3102: 14, 3103: 12, 3104: 16, 3105: 17 }; // cards.js TYPES:24-30
const CARD_KEY = {
  11: "PLAYER_CARD_EXPIRE_TIME", 12: "PLAYER_GOLD_CARD_EXPIRE_TIME", 14: "MONTH_CARD_FOREVER",
  16: "PLAYER_WEEK_CARD_EXPIRE_TIME", 17: "PLAYER_PLATINUM_WEEK_CARD_EXPIRE_TIME",
};
const LIFETIME = 3102;

const errMsg = (r) => String((r && r.error && (r.error.msg || r.error.message)) || JSON.stringify((r && r.error) || ""));
const attrOf = async (ws) => ((await H.rpc("PlayerInfo", [], ws)).data || {}).player_attr || {};
const daily = async (ws) => ((await H.rpc("DailyInfo", [], ws)).data || {}).dailyCount || {};
const walletBal = async (ws) => Number(((await H.rpc("WalletInfo", [], ws)).data || {}).balance);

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
  await H.rpc("PlayerInfo", [], ws);
  return ws;
}
// Nạp $ ví = fixture DB (đường "Nạp ảnh" đã có test riêng); đóng socket cũ trước khi ghi `data`
// để state trong bộ nhớ server không đè mất số dư vừa vá.
async function topup(p, usd) {
  for (let attempt = 0; attempt < 3; attempt++) {
    await stopWs(p);
    await sleep(400);
    const rows = await pg("SELECT data FROM characters WHERE id=$1", [p.characterId]);
    const d = rows[0].data || {};
    d.misc = d.misc || {};
    d.misc.wallet = d.misc.wallet || { balance: 0, log: [] };
    d.misc.wallet.balance = usd;
    await pg("UPDATE characters SET data=$1::jsonb WHERE id=$2", [JSON.stringify(d), p.characterId]);
    await relogin(p);
    const bal = await walletBal(p.ws);
    if (Math.abs(bal - usd) < 1e-9) return;
  }
  throw new Error("nạp ví không dính (character " + p.characterId + ")");
}
const savePkg = (body) => H.api.post("/api/recharge/override", body);
const ovRow = async (id) => (await pg("SELECT name, drops, first_buy_stone, price_cents FROM goods_override WHERE goods_id=$1", [id]))[0];
const old = (p) => execFileSync("git", ["show", BASE + ":" + p], { cwd: ROOT, encoding: "utf8" });

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    await H.startAdmin();
    await H.loginAdmin();

    const formBody = (id) => {
      const row = rowOf(id);
      const type = CARD_TYPE[id];
      return {
        goods_id: id, name: "Gói " + id + " (admin sửa)", first_buy_stone: Number(row.first_buy_extra_stone) || 0,
        // ĐÚNG body form "Sửa" gửi sau J166: dòng thẻ trọn đời (14) amount 0 vẫn nằm trong drops.
        drops: [{ type, item_id: 0, amount: Number(row.amount) || 0 }], daily: [],
        price_usd: "1.00", reason: "t166 form Sửa",
      };
    };

    // ================= (a) admin KHÔNG được lưu gói thẻ thiếu dòng thẻ =================
    const badEmpty = await savePkg({ goods_id: LIFETIME, name: "Thẻ trọn đời", first_buy_stone: 30000, drops: [], daily: [], reason: "t166a" });
    H.check("(a) lưu 3102 với drops [] ⇒ 400 (luật: gói thẻ phải có quà thẻ trọn đời)",
      badEmpty.status === 400 && /Gói thẻ phải có quà/.test(JSON.stringify(badEmpty.body)),
      badEmpty.status + " " + JSON.stringify(badEmpty.body).slice(0, 160));
    H.check("(a) 400 nêu ĐÚNG tên thẻ thiếu", /thẻ trọn đời/.test(JSON.stringify(badEmpty.body)),
      JSON.stringify(badEmpty.body).slice(0, 160));
    const badKc = await savePkg({ goods_id: LIFETIME, name: "Thẻ trọn đời", first_buy_stone: 30000, drops: [{ type: 5, item_id: 0, amount: 1000 }], daily: [], reason: "t166a2" });
    H.check("(a) lưu 3102 chỉ có KC (không có dòng thẻ) ⇒ 400 (đúng luật, không chỉ chặn mảng rỗng)",
      badKc.status === 400, badKc.status + " " + JSON.stringify(badKc.body).slice(0, 160));
    H.check("(a) KHÔNG ghi bảng khi bị từ chối", (await ovRow(LIFETIME)) === undefined,
      JSON.stringify(await ovRow(LIFETIME)));

    // ================= (b) dữ liệu CŨ trên VPS: drops [] vẫn phải trao thẻ + KC =================
    await pg("INSERT INTO goods_override (goods_id, name, drops, first_buy_stone, daily) VALUES ($1,$2,$3::jsonb,$4,'[]'::jsonb)"
      + " ON CONFLICT (goods_id) DO UPDATE SET name=EXCLUDED.name, drops=EXCLUDED.drops, first_buy_stone=EXCLUDED.first_buy_stone",
    [LIFETIME, "Thẻ trọn đời", "[]", 30000]);
    const p = await H.playAs(1, "t166b");
    await topup(p, 1000);
    const a0 = await attrOf(p.ws);
    const buy = await H.rpc("CreateOrder", [LIFETIME], p.ws);
    H.check("(b) drops [] (dữ liệu cũ): mua 3102 bằng ví ⇒ paid = 1", Number(buy.data && buy.data.paid) === 1,
      JSON.stringify(buy.data || buy.error).slice(0, 200));
    const a1 = await attrOf(p.ws);
    H.check("(b) CÓ thẻ trọn đời: PlayerAttr is_card_forever = 1", Number(a1.is_card_forever) === 1, String(a1.is_card_forever));
    const d1 = await daily(p.ws);
    H.check("(b) ServerInfo có MONTH_CARD_FOREVER = 1", Number(d1.MONTH_CARD_FOREVER) === 1,
      JSON.stringify(d1).slice(0, 200));
    H.check("(b) KC 'Nhận ngay' +30000 dù drops [] (trước J166: +0)", Number(a1.stone) - Number(a0.stone) === 30000,
      a0.stone + " -> " + a1.stone);
    const warns = (H.mockSvc.logs.join("").match(/\[J166\]/g) || []).length;
    H.check("(b) server CẢNH BÁO thiếu dòng thẻ đúng 1 lần/gói (không spam log)", warns === 1, "warn=" + warns);

    // (b2) priceOnly: chỉ đặt giá thì GIỮ drops cũ (không 400, không ghi lại quà)
    const priceOnly = await savePkg({ goods_id: LIFETIME, price_usd: "5.00", reason: "t166b2 chỉ sửa giá" });
    const rowP = await ovRow(LIFETIME);
    H.check("(b2) CHỈ sửa giá gói thẻ có ghi đè ⇒ 200 và GIỮ NGUYÊN drops cũ",
      priceOnly.status === 200 && Array.isArray(rowP.drops) && rowP.drops.length === 0 && Number(rowP.price_cents) === 500,
      priceOnly.status + " " + JSON.stringify(rowP));

    // (b3) người chơi MỚI mua sau khi admin chỉ đặt giá ⇒ vẫn đủ thẻ + KC (đúng ca sự cố 12/11)
    const p2 = await H.playAs(1, "t166b3");
    await topup(p2, 1000);
    const b3a = await attrOf(p2.ws);
    const b3 = await H.rpc("CreateOrder", [LIFETIME], p2.ws);
    const b3b = await attrOf(p2.ws);
    H.check("(b3) ca sự cố (admin chỉ đặt giá): mua vẫn CÓ thẻ trọn đời + 30000 KC",
      Number(b3.data && b3.data.paid) === 1 && Number(b3b.is_card_forever) === 1
        && Number(b3b.stone) - Number(b3a.stone) === 30000,
      JSON.stringify(b3.data || b3.error).slice(0, 120) + " stone " + b3a.stone + " -> " + b3b.stone);

    // ================= (c) đã kích hoạt ⇒ KHÔNG bán lại, KHÔNG trừ ví =================
    const bal0 = await walletBal(p.ws);
    const again = await H.rpc("CreateOrder", [LIFETIME], p.ws);
    H.check("(c) mua lại thẻ trọn đời ⇒ 'Thẻ trọn đời đã kích hoạt, không cần mua lại'",
      errMsg(again) === "Thẻ trọn đời đã kích hoạt, không cần mua lại", errMsg(again).slice(0, 160));
    const bal1 = await walletBal(p.ws);
    H.check("(c) ví KHÔNG bị trừ khi thẻ đã kích hoạt", bal1 === bal0, bal0 + " -> " + bal1);

    // ================= (d) cả 5 thẻ sau khi admin lưu form "Sửa" =================
    for (const id of [3101, 3102, 3103, 3104, 3105]) {
      const type = CARD_TYPE[id];
      const row = rowOf(id);
      const fb = Number(row.first_buy_extra_stone) || 0;
      const save = await savePkg(formBody(id));
      H.check("(d) admin lưu form gói " + id + " (dòng thẻ " + type + " amount " + (Number(row.amount) || 0) + ") ⇒ 200",
        save.status === 200, save.status + " " + JSON.stringify(save.body).slice(0, 160));
      const acc = await H.playAs(1, "t166d" + id);
      await topup(acc, 1000);
      const c0 = await attrOf(acc.ws);
      const w0 = await walletBal(acc.ws);
      const r = await H.rpc("CreateOrder", [id], acc.ws);
      const c1 = await attrOf(acc.ws);
      const w1 = await walletBal(acc.ws);
      H.check("(d) " + id + ": mua bằng ví ⇒ paid = 1, trừ đúng $1.00 (giá admin đặt)",
        Number(r.data && r.data.paid) === 1 && Math.abs((w0 - w1) - 1) < 1e-6,
        JSON.stringify(r.data || r.error).slice(0, 120) + " " + w0 + " -> " + w1);
      H.check("(d) " + id + ": KC 'Nhận ngay' = " + fb + " (first_buy_stone admin lưu)",
        Number(c1.stone) - Number(c0.stone) === fb, c0.stone + " -> " + c1.stone);
      if (type === 14) {
        H.check("(d) " + id + ": thẻ TRỌN ĐỜI kích hoạt (is_card_forever = 1)", Number(c1.is_card_forever) === 1,
          String(c1.is_card_forever));
      } else {
        const dd = await daily(acc.ws);
        const end = Number(dd[CARD_KEY[type]]);
        const want = now() + (Number(row.amount) || 0) * 86400;
        H.check("(d) " + id + ": thẻ loại " + type + " có hạn = now + " + (Number(row.amount) || 0) + " ngày",
          Math.abs(end - want) <= 180, CARD_KEY[type] + "=" + end + " want≈" + want);
        // J284 (người dùng chốt 17/11): thẻ NGÀY còn hạn > N ngày ⇒ từ chối kèm mốc gia hạn được;
        // mua được khi còn ≤ N ngày — kiểm đầy đủ ở work/tools/tests/t284_shop_timers.js.
        const again2 = await H.rpc("CreateOrder", [id], acc.ws);
        H.check("(d) " + id + ": thẻ NGÀY còn hạn ⇒ 'Thẻ còn X ngày (hết …). Còn ≤ N ngày mới gia hạn được — từ …' (J284)",
          /^Thẻ còn \d+ ngày \(hết \d\d\/\d\d \d\d:\d\d\)\. Còn ≤ \d+ ngày mới gia hạn được — từ \d\d\/\d\d \d\d:\d\d$/.test(errMsg(again2)),
          errMsg(again2).slice(0, 160));
      }
      try { acc.ws.close(); } catch (e) { /* đã đóng */ }
    }

    // ================= (e) t7b giữ dòng quà thẻ (nguồn: ConfigData 3102 = {type 14, amount 0}) =================
    const t7b = fs.readFileSync(path.join(WORK, "admin/public/t7b.js"), "utf8");
    H.check("(e) t7b.js: form 'Sửa' GIỮ dòng quà thẻ kể cả amount 0 (thẻ trọn đời 14)",
      /const card = CARD_DROP_TYPES\.has\(type\) && \(amount > 0 \|\| type === 14\)/.test(t7b)
      && /if \(!amount && !idTxt && !card\) return;/.test(t7b), "len=" + t7b.length);
    H.check("(e) t7b.js: chỉ giữ dòng ĐÚNG loại thẻ (thẻ NGÀY vẫn cần số lượng > 0)",
      /CARD_DROP_TYPES = new Set\(\[11, 12, 14, 16, 17\]\)/.test(t7b), "set 11/12/14/16/17");

    // ================= Đối chứng âm: mã trước J166 thiếu từng luật ⇒ kiểm trên ĐỎ =================
    const oldApi = old("work/admin/api/recharge.js");
    const oldGoods = old("work/server/goods_override.js");
    const oldWallet = old("work/server/wallet.js");
    const oldT7b = old("work/admin/public/t7b.js");
    H.check("đối chứng âm (a): mã cũ KHÔNG chặn gói thẻ thiếu dòng thẻ ⇒ lưu drops [] được",
      !/needCardDrop/.test(oldApi), "base=" + BASE);
    H.check("đối chứng âm (b): mã cũ dropsOf trả [] nguyên xi (không thêm dòng thẻ từ ConfigData)",
      !/warnedCardFallback/.test(oldGoods), "base=" + BASE);
    H.check("đối chứng âm (b): mã cũ tính KC theo dòng drop ⇒ drops [] cho +0",
      !/firstBuyOf/.test(oldWallet), "base=" + BASE);
    H.check("đối chứng âm (c): mã cũ KHÔNG có luật 'thẻ trọn đời đã kích hoạt' (rơi vào 'mỗi tháng 1 lần')",
      oldWallet.indexOf("Thẻ trọn đời đã kích hoạt") < 0, "base=" + BASE);
    H.check("đối chứng âm (e): mã cũ t7b bỏ dòng quà thẻ amount 0 ⇒ drops []",
      !/CARD_DROP_TYPES/.test(oldT7b), "base=" + BASE);

    await H.finish();
  } catch (e) {
    console.log("LỖI TEST: " + (e && e.stack || e));
    try { await H.finish(); } catch (e2) { process.exit(1); }
  }
})();
