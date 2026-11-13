// 13/11 (người dùng chốt): ô "Cuộn" vòng quay = Bí Kíp Ninja 30105 (không phải Quyển Trục 10130);
// Quyển Trục đã có ⇒ Login đổi hết 10130 → equip 30105 (server/state.js convertScrollToSecret).
// Nguồn: work/server/data/lucky_wheels.json (_doc 13/11). Mẫu khung: t99_offline_bank.js.
//
// Chạy: MOCK_PORT=54100 PGDATABASE=ninja_test node work/tools/tests/t_scroll_secret.js
// Tự dựng schema riêng (PORTS.schema) + migrate, tự DROP khi xong; mock do harness dựng/tắt.
const path = require("path");
const fs = require("fs");
const PORTS = require(path.join(__dirname, "../ports"));
const WSC = require(path.join(__dirname, "../ws_client"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const SCROLL = 10130, SECRET = 30105;
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// (a) cấu hình vòng quay — không cần mock.
{
  const wheels = JSON.parse(fs.readFileSync(path.join(__dirname, "../../server/data/lucky_wheels.json"), "utf8"));
  const cells = [];
  for (const ring of wheels.rings) for (const c of ring.cells || ring.items || []) cells.push(c);
  const secret = cells.filter((c) => Number(c.item_id) === SECRET);
  const scroll = cells.filter((c) => Number(c.item_id) === SCROLL);
  check(scroll.length === 0, "(a) lucky_wheels.json không còn item_id 10130 (còn " + scroll.length + " ô)");
  const amounts = secret.map((c) => Number(c.amount)).join(",");
  check(secret.length === 4 && amounts === "2,5,2,5" && secret.every((c) => c.item_type === 2 && c.name === "Bí Kíp Ninja"),
    "(a) có đúng 4 ô Bí Kíp Ninja item_type 2 id 30105, amount 2,5,2,5 theo thứ tự ô (thực tế " + secret.length + " ô: " + amounts + ")");
}

const H = new Harness({
  schema: PORTS.schema("tscroll", process.env.TSCROLL_SCHEMA),
  mockPort: PORTS.mockPort(2, "TSCROLL_MOCK_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
let acct = null, acct2 = null, conn = null, cid = 0, cid2 = 0;
const username = "tscroll_" + Date.now(), username2 = username + "_b", password = "pw_tscroll";

const doAuth = async (u) => {
  const r = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([u, password]) })).json();
  if (!Array.isArray(r) || !r[0]) throw new Error("signin lỗi: " + JSON.stringify(r));
  return { accountId: Number(r[0]), sessionKey: r[1] };
};
const doLogin = async (a) => {
  conn = await WSC.connect(H.mockPort);
  const r = await conn.ask("Login", [a.accountId, a.sessionKey, 1], 15000);
  if (!r.data || !r.data.player_id) throw new Error("Login lỗi: " + JSON.stringify(r.error || r));
  return Number(r.data.player_id);
};
const drop = async () => {
  if (conn) { try { conn.close(); } catch (e) { /* đã đóng */ } conn = null; }
  await sleep(1500); // chờ server chốt phiên + ghi DB
};
// Số lượng: Quyển Trục (character_items) và Bí Kíp Ninja = số bản ghi bí kíp (misc.secrets, addSecret).
const bagOnce = async (id) => {
  const s = Number((await pg("SELECT COALESCE(SUM(amount),0)::int AS n FROM character_items WHERE character_id=$1 AND item_id=$2", [id, SCROLL]))[0].n);
  const e = Number((await pg("SELECT COUNT(*)::int AS n FROM characters c, jsonb_array_elements(COALESCE(c.data->'misc'->'secrets', '[]'::jsonb)) x " +
    "WHERE c.id=$1 AND (x->>'equip_id')::int = $2", [id, SECRET]))[0].n);
  return { scroll: s, secret: e };
};
// Sau Login server ghi DB bất đồng bộ: đọc lại mỗi 200 ms tới khi 2 lần đọc liên tiếp giống nhau (ổn định), tối đa 6000 ms.
const bag = async (id, timeoutMs = 6000, stepMs = 200) => {
  const t0 = Date.now();
  let prev = await bagOnce(id);
  while (Date.now() - t0 < timeoutMs) {
    await sleep(stepMs);
    const cur = await bagOnce(id);
    if (cur.scroll === prev.scroll && cur.secret === prev.secret) return cur;
    prev = cur;
  }
  return prev;
};
// Cấp Quyển Trục như cấp đồ khi OFFLINE (bảng túi là nguồn Login đọc lại) — 37 để khớp kỳ vọng.
const grantScroll = async (id, n) => {
  await pg("DELETE FROM character_items WHERE character_id=$1 AND item_id=$2", [id, SCROLL]);
  await pg("INSERT INTO character_items (character_id, item_id, amount) VALUES ($1, $2, $3)", [id, SCROLL, n]);
};

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    const reg = async (u) => (await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([u, password]) })).json());
    const r1 = await reg(username);
    if (!r1 || !r1[0]) throw new Error("đăng ký thất bại: " + JSON.stringify(r1));
    acct = { accountId: Number(r1[0]), sessionKey: r1[1] };
    const r2 = await reg(username2);
    if (!r2 || !r2[0]) throw new Error("đăng ký 2 thất bại: " + JSON.stringify(r2));
    acct2 = { accountId: Number(r2[0]), sessionKey: r2[1] };

    // (d) đối chứng âm trước: tài khoản KHÔNG có Quyển Trục ⇒ Login không đổi gì.
    cid2 = await doLogin(acct2);
    const d0 = await bag(cid2);
    await drop();
    cid2 = await doLogin(acct2);
    const d1 = await bag(cid2);
    check(d0.scroll === 0 && d1.scroll === 0 && d1.secret === d0.secret,
      "(d) không có Quyển Trục: Login không đổi gì (Quyển Trục " + d1.scroll + ", Bí Kíp " + d0.secret + " → " + d1.secret + ")");
    await drop();

    // (b) có 37 Quyển Trục ⇒ đăng nhập lại: Quyển Trục = 0, Bí Kíp tăng đúng 37.
    cid = await doLogin(acct);
    await drop();
    await grantScroll(cid, 37);
    const before = await bag(cid);
    cid = await doLogin(acct);
    const b1 = await bag(cid);
    check(before.scroll === 37 && b1.scroll === 0 && b1.secret === before.secret + 37,
      "(b) 37 Quyển Trục → đăng nhập: Quyển Trục " + before.scroll + " → " + b1.scroll + ", Bí Kíp " + before.secret + " → " + b1.secret + " (kỳ vọng +37)");

    // (c) đăng nhập lần nữa ⇒ không đổi thêm.
    await drop();
    cid = await doLogin(acct);
    const c1 = await bag(cid);
    check(c1.scroll === 0 && c1.secret === b1.secret,
      "(c) đăng nhập lại: không đổi thêm (Quyển Trục " + c1.scroll + ", Bí Kíp " + c1.secret + ")");
    await drop();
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
  console.log((fails ? "FAIL" : "OK") + " t_scroll_secret: " + fails + " phép kiểm đỏ");
  process.exit(fails ? 1 : 0);
})();
