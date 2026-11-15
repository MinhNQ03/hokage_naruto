// T236 — hai lỗi, test LỆNH THẬT qua WebSocket (mẫu: t_scroll_secret.js):
//  (1) WearNinjaTool / UnWearNinjaTool đẩy gói "NinjaTool" TRƯỚC gói "Hero" ⇒ client dựng hiệu ứng cuộn
//      từ ninja tool CŨ (Player.js updatePlayerHeroTactics). Kỳ vọng: "Hero" (ô đã đổi) đứng trước "NinjaTool".
//  (2) BuyBox quay 10 chỉ cộng nhiệm vụ ngày type 2 (+1). Kỳ vọng: BuyBox [t,10] ⇒ +10, BuyBox [t,1] ⇒ +1.
//
// Chạy: MOCK_PORT=... PGDATABASE=ninja_test node work/tools/tests/t236_tool_order_box_daily.js > /tmp/... (ghi file, tail -2)
// Tự dựng schema riêng (PORTS.schema) + migrate, tự DROP khi xong; mock do harness dựng/tắt.
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const WSC = require(path.join(__dirname, "../ws_client"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const TOOL1 = Number(CONF.ninja_tool[0].id), TOOL2 = Number(CONF.ninja_tool[1].id);
const DAILY2 = "PLAYER_DIALY_TASK_2";
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const H = new Harness({
  schema: PORTS.schema("t236", process.env.T236_SCHEMA),
  mockPort: PORTS.mockPort(36, "T236_MOCK_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
const username = "t236_" + Date.now(), password = "pw_t236";
let acct = null, conn = null, cid = 0, heroId = 0;

// Login (mở kết nối mới) — trả player_id.
const open = async () => {
  conn = await WSC.connect(H.mockPort);
  const r = await conn.ask("Login", [acct.accountId, acct.sessionKey, 1], 15000);
  if (!r.data || !r.data.player_id) throw new Error("Login lỗi: " + JSON.stringify(r.error || r));
  return Number(r.data.player_id);
};
// Đóng kết nối, chờ server chốt phiên + ghi DB (như t_scroll_secret.js).
const close = async () => {
  if (conn) { try { conn.close(); } catch (e) { /* đã đóng */ } conn = null; }
  await sleep(1500);
};
const ok = (r) => !r.error && !r.timeout;
// Gói đẩy liên quan theo thứ tự nhận (packets = mọi gói client nhận, đúng thứ tự server gửi).
const orderFrom = (from) => conn.packets.slice(from).filter((p) => p.func_name === "Hero" || p.func_name === "NinjaTool");
const heroPkgFrom = (from) => conn.packets.slice(from).find((p) => p.func_name === "Hero");
const heroFirst = (seq) => seq.indexOf("Hero") >= 0 && seq.indexOf("NinjaTool") >= 0 && seq.indexOf("Hero") < seq.indexOf("NinjaTool");
const dailyNow = async () => {
  const r = await conn.ask("DailyInfo", [], 8000);
  return Number(((r.data || {}).dailyCount || {})[DAILY2]) || 0;
};

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    const r1 = await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([username, password]) })).json();
    if (!Array.isArray(r1) || !r1[0]) throw new Error("đăng ký thất bại: " + JSON.stringify(r1));
    acct = { accountId: Number(r1[0]), sessionKey: r1[1] };

    // Lấy id nhân vật + một ninja (hero đầu tiên của tài khoản mới).
    cid = await open();
    const heros = (await conn.ask("GetHeros", [], 8000)).data || {};
    heroId = Number(Object.keys(heros.heros || {})[0]);
    if (!heroId) throw new Error("tài khoản mới không có ninja nào");
    await close();

    // Nạp túi (2 ninja tool khác nhau, vàng/kim cương đủ cho quay 10), ô 1 của ninja trống.
    await pg("UPDATE characters SET gold=$2, stone=$3 WHERE id=$1", [cid, 99999999, 99999999]);
    await pg("UPDATE characters SET data = jsonb_set(COALESCE(data,'{}'::jsonb), '{tools}', $2::jsonb) WHERE id=$1",
      [cid, JSON.stringify({ [TOOL1]: 1, [TOOL2]: 1 })]);
    await pg("UPDATE character_heroes SET data = jsonb_set(data, '{ninja_tool_1}', '0'::jsonb) WHERE character_id=$1 AND hero_id=$2", [cid, heroId]);
    await open();

    // (1) thứ tự gói: Hero trước NinjaTool khi mặc / đổi / tháo.
    let from = conn.packets.length;
    let r = await conn.ask("WearNinjaTool", [heroId, 1, TOOL1], 8000);
    await sleep(400);
    let seq = orderFrom(from).map((p) => p.func_name), hp = heroPkgFrom(from);
    check(ok(r) && heroFirst(seq) && hp && Number(hp.data.hero.ninja_tool_1) === TOOL1,
      "(1a) mặc tool 1 vào ô 1: gói Hero (ô=" + (hp && hp.data.hero.ninja_tool_1) + ") trước NinjaTool; thứ tự " + seq.join(">"));

    from = conn.packets.length;
    r = await conn.ask("WearNinjaTool", [heroId, 1, TOOL2], 8000);
    await sleep(400);
    seq = orderFrom(from).map((p) => p.func_name); hp = heroPkgFrom(from);
    check(ok(r) && heroFirst(seq) && hp && Number(hp.data.hero.ninja_tool_1) === TOOL2,
      "(1b) đổi sang tool 2 cùng ô: gói Hero (ô=" + (hp && hp.data.hero.ninja_tool_1) + ") trước NinjaTool; thứ tự " + seq.join(">"));

    from = conn.packets.length;
    r = await conn.ask("UnWearNinjaTool", [heroId, 1], 8000);
    await sleep(400);
    seq = orderFrom(from).map((p) => p.func_name); hp = heroPkgFrom(from);
    check(ok(r) && heroFirst(seq) && hp && Number(hp.data.hero.ninja_tool_1) === 0,
      "(1c) tháo ô 1: gói Hero (ô=" + (hp && hp.data.hero.ninja_tool_1) + ") trước NinjaTool; thứ tự " + seq.join(">"));

    // (2) quay 10 / quay 1 cộng nhiệm vụ ngày type 2.
    const d0 = await dailyNow();
    r = await conn.ask("BuyBox", [1, 10], 15000);
    const d1 = await dailyNow();
    check(ok(r) && d1 - d0 === 10, "(2a) BuyBox [1,10] (Thiên Đường ×10): nhiệm vụ type 2 " + d0 + " → " + d1 + " (kỳ vọng +10)");

    r = await conn.ask("BuyBox", [1, 1], 15000);
    const d2 = await dailyNow();
    check(ok(r) && d2 - d1 === 1, "(2b) BuyBox [1,1]: " + d1 + " → " + d2 + " (kỳ vọng +1)");

    r = await conn.ask("BuyBox", [2, 10], 15000);
    const d3 = await dailyNow();
    check(ok(r) && d3 - d2 === 10, "(2c) BuyBox [2,10] (Động Lực ×10): " + d2 + " → " + d3 + " (kỳ vọng +10)");
  } catch (e) {
    console.log("FAIL  ngoại lệ: " + (e && e.stack || e));
    fails += 1;
  } finally {
    try {
      if (conn) { try { conn.close(); } catch (e) { /* đã đóng */ } }
      await H.stopMock();
      await H.stopAdmin();
      await sql("DROP SCHEMA IF EXISTS " + H.schema + " CASCADE");
    } catch (e) { console.log("dọn dẹp lỗi: " + e.message); }
  }
  console.log((fails ? "FAIL" : "OK") + " t236_tool_order_box_daily: " + fails + " phép kiểm đỏ");
  process.exit(fails ? 1 : 0);
})();
