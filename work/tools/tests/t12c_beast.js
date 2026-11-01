// T12c — VĨ THÚ: MỐC HỒN khi mở khoá (hồn là MỐC, KHÔNG phải giá) + biên dưới của mốc.
//
// Luật (docs/game_spec/beast.md:7,38, viết từ client `PartnerMain.js:72,386` + `TailsUpgrade.js:437`):
// mở con thứ N cần hồn của CHÍNH ninja đó đạt mốc `BEAST_UNLOCK_NEED_SOUL[N-1]` = 20,40,…,180; điều
// kiện là SO SÁNH (`findSoulNum(hero) < unLock_soul[đã mở]`), và **hồn KHÔNG bị trừ** — màn Vĩ thú đọc
// lại CÙNG số hồn rồi so với mốc kế tiếp (ảnh chơi thật: "Hồn 50/20" → mở → "Hồn 50/40").
// Vì vậy "mở 9 con miễn phí" KHÔNG phải bug: mỗi con vẫn đòi mốc cao hơn.
//
// Test này giữ đúng luật đó ở các chỗ dễ sai: mốc đúng theo bậc, biên dưới (39/40 không mở), hồn
// không bị trừ, không push `Beast` khi mở, và con thứ 3 đòi 60. Dựng mock + schema riêng (như
// tests/t11i_beast.js); chỉ seed vật phẩm hồn trên schema của chính nó, không seed tiến độ.
// Chạy: MOCK_PORT=8599 PGDATABASE=ninja_test node work/tools/tests/t12c_beast.js
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const { Client: PgClient } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../server/db/config"));
const PORTS = require(path.join(__dirname, "../ports"));

const SCHEMA = PORTS.schema("t12cbeast", process.env.T12C_BEAST_SCHEMA);
const MOCK_PORT = PORTS.mockPort(30, "T12C_BEAST_MOCK_PORT");
const MOCK = "http://127.0.0.1:" + MOCK_PORT;
const SERVER = path.join(__dirname, "../../server");
const PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Ninja mở Vĩ thú: Tenten 10250? — dùng ninja CHẮC CHẮN có trong bộ khởi đầu/tutorial của tài khoản
// mới: 10070 (Rock Lee) như tests/t11i_beast.js; hồn = hero_id + 10000 (20070).
const HERO = Number(process.env.T12C_BEAST_HERO || 10070);
const SOUL = HERO + 10000;
const NEED = [20, 40, 60, 80, 100, 120, 140, 160, 180]; // BEAST_UNLOCK_NEED_SOUL

let pass = 0, fail = 0;
function check(cond, name, detail) {
  console.log((cond ? "PASS  " : "FAIL  ") + name + (detail ? " — " + detail : ""));
  if (cond) pass += 1; else fail += 1;
  return !!cond;
}

function pg() {
  const cfg = {
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: dbcfg.cfg.PGDATABASE, user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
  };
  cfg.options = PGOPTIONS;
  return new PgClient(cfg);
}
async function sql(text, params) {
  const c = pg();
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}
const env = (extra) => Object.assign({}, process.env, { PGDATABASE: process.env.PGDATABASE || "ninja_test", PGOPTIONS }, extra);

async function startMock() {
  const logs = [];
  const child = spawn(process.execPath, [path.join(SERVER, "index.js")], {
    env: env({ MOCK_PORT: String(MOCK_PORT), MOCK_TEST: "1", MOCK_RESET: "0" }), stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (c) => logs.push(String(c)));
  child.stderr.on("data", (c) => logs.push(String(c)));
  for (let i = 0; i < 200; i += 1) {
    await sleep(100);
    try { if ((await fetch(MOCK + "/auth?api=get_server_list", { method: "POST", body: "[]" })).ok) return { child, logs }; }
    catch (e) { /* chưa lên */ }
  }
  throw new Error("mock không lên ở " + MOCK_PORT + ":\n" + logs.join("").slice(-800));
}
async function stopMock(mock) {
  if (!mock) return;
  try { await fetch(MOCK + "/__shutdown"); } catch (e) { /* không cần */ }
  await new Promise((r) => {
    const t = setTimeout(() => { mock.child.kill("SIGKILL"); r(); }, 5000);
    mock.child.on("exit", () => { clearTimeout(t); r(); });
  });
}

function wsConnect() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket("ws://127.0.0.1:" + MOCK_PORT + "/rpc");
    ws.messages = [];
    ws.on("message", (raw) => { try { ws.messages.push(JSON.parse(raw.toString())); } catch (e) { /* bỏ */ } });
    ws.on("open", () => resolve(ws));
    ws.on("error", reject);
    setTimeout(() => reject(new Error("ws timeout")), 5000);
  });
}
async function waitFor(ws, pred, label, ms) {
  const end = Date.now() + (ms || 8000);
  while (Date.now() < end) {
    const i = ws.messages.findIndex(pred);
    if (i >= 0) return ws.messages.splice(i, 1)[0];
    await sleep(60);
  }
  throw new Error("không nhận được " + label + " trong " + (ms || 8000) + "ms");
}
function rpc(ws, func_name, params) {
  ws.send(JSON.stringify({ func_name, params: params || [] }));
  return waitFor(ws, (p) => p.func_name === func_name, "reply " + func_name, 8000);
}

(async () => {
  console.log("== t12c_beast: mock=" + MOCK_PORT + " schema=" + SCHEMA + " ninja=" + HERO + " ==");
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE").catch(() => {});
  await sql("CREATE SCHEMA " + SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 180000 });

  const mock = await startMock();
  let ws = null;
  try {
    const u = "t12c_b_" + Date.now().toString(36);
    const reg = await (await fetch(MOCK + "/auth?api=signup", { method: "POST", body: JSON.stringify([u, "pw_t12c_1234"]) })).json();
    let sid = null;
    const doLogin = async () => {
      const sign = await (await fetch(MOCK + "/auth?api=signin", { method: "POST", body: JSON.stringify([u, "pw_t12c_1234"]) })).json();
      const sock = await wsConnect();
      sock.send(JSON.stringify({ func_name: "Login", params: [Number(sign[0]), sign[1], 1] }));
      const lg = await waitFor(sock, (p) => p.func_name === "Login", "Login");
      await rpc(sock, "PlayerInfo", []);
      sid = Number(lg.data && lg.data.player_id) || sid;
      return sock;
    };
    ws = await doLogin();
    const me = sid;
    check(me > 0, "tài khoản mới vào game (id " + me + ")");

    // ĐỌC số hồn phải XOÁ buffer trước: lúc Login server đẩy `Item` cho MỌI món trong túi
    // (sendFullState), nếu không xoá thì `rpc` bắt được frame push cũ của món khác ⇒ đọc sai số.
    const soulNow = async () => {
      ws.messages.length = 0;
      const r = await rpc(ws, "Item", [SOUL]);
      return Number((((r.data || {}).item) || {}).amount) || 0;
    };
    const setSoul = (n) => sql(`INSERT INTO character_items (character_id, item_id, amount) VALUES ($1,$2,$3)
      ON CONFLICT (character_id, item_id) DO UPDATE SET amount = EXCLUDED.amount`, [me, SOUL, n]);
    // Nhân vật ĐANG ONLINE thì state nằm trong RAM — ghi DB không có tác dụng (T5b: game server là chủ
    // state). Nên đổi số hồn phải làm lúc nhân vật OFFLINE rồi đăng nhập lại: đây cũng là cách người
    // chơi thật nhận thêm hồn (thư/quà trao lúc offline).
    const reloginWithSoul = async (n) => {
      try { ws.close(); } catch (e) { /* bỏ */ }
      for (let i = 0; i < 60; i += 1) {
        const r = await sql("SELECT online_at FROM characters WHERE id = $1", [me]);
        if (r[0] && !r[0].online_at) break;
        await sleep(100);
      }
      await setSoul(n);
      ws = await doLogin();
    };
    const beastsOf = async () => (((await rpc(ws, "BeastInfo", [])).data || {}).Beasts || {})[HERO] || [];
    const itemPushes = () => { const out = ws.messages.filter((p) => p.func_name === "Item"); return out; };

    // ---- 1. đúng mốc 20 hồn: mở được con 1, và hồn GIỮ NGUYÊN (mốc chứ không phải giá) ----
    await reloginWithSoul(NEED[0]);
    const before1 = await soulNow();
    check(before1 === NEED[0], "server thấy đúng " + NEED[0] + " hồn trước khi mở (have=" + before1 + ")");
    ws.messages.length = 0;
    const r1 = await rpc(ws, "UnlockBreast", [HERO]);
    const list1 = ((r1.data || {}).Beasts || {})[HERO] || [];
    check(!r1.error && list1.length === 1 && list1[0].lv === 1,
      "mở được Vĩ thú 1 (reply Beasts có 1 con lv1)", JSON.stringify(r1.error || list1));
    // Đọc push NGAY sau reply trước khi soulNow() xoá buffer.
    const pushes1 = itemPushes();
    check(!pushes1.some((p) => Number(p.data.item.item_id) === SOUL && Number(p.data.item.amount) !== NEED[0]),
      "KHÔNG trừ hồn: mọi push `Item` cho hồn vẫn là " + NEED[0] +
      " (màn Vĩ thú hiện 'Hồn 20/40' cho con kế tiếp — đúng docs/game_spec/beast.md:38)");
    const after1 = await soulNow();
    check(after1 === NEED[0], "hồn sau khi mở = " + after1 + " (mốc, không phải giá)");
    check(!pushes1.some((p) => p.func_name === "Beast"),
      "UnlockBreast không push `Beast` (client đọc push đó như MỘT bản ghi; reply `Beasts` đủ dựng lại)");

    // ---- 2. mốc kế tiếp là 40: 20 hồn thì con 2 KHÔNG mở được, lỗi nêu đúng số 40 ----
    const r2 = await rpc(ws, "UnlockBreast", [HERO]);
    check(!!r2.error && /40/.test(String((r2.error || {}).msg)),
      "20/40 hồn → lỗi nêu ĐÚNG mốc 40 (mã " + ((r2.error || {}).code) + "): " + ((r2.error || {}).msg || ""));
    check((await beastsOf()).length === 1 && (await soulNow()) === NEED[0],
      "bị từ chối thì không mở thêm và hồn giữ nguyên");

    // ---- 3. thiếu 1 hồn (39/40) cũng không mở — biên dưới của mốc ----
    await reloginWithSoul(NEED[1] - 1);
    const r3 = await rpc(ws, "UnlockBreast", [HERO]);
    check(!!r3.error && (await beastsOf()).length === 1 && (await soulNow()) === NEED[1] - 1,
      String(NEED[1] - 1) + "/" + NEED[1] + " hồn → vẫn không mở (biên dưới đúng), hồn giữ nguyên " + (NEED[1] - 1));

    // ---- 4. đạt mốc 40: mở được con 2, hồn vẫn 40 ----
    await reloginWithSoul(NEED[1]);
    const r4 = await rpc(ws, "UnlockBreast", [HERO]);
    const list4 = ((r4.data || {}).Beasts || {})[HERO] || [];
    check(!r4.error && list4.length === 2, "40 hồn → mở được Vĩ thú 2 (" + list4.length + " con)");
    const after4 = await soulNow();
    check(after4 === NEED[1], "hồn sau lần 2 = " + after4 + " (vẫn là mốc, không trừ)");

    // ---- 5. con thứ 3 đòi mốc 60 (đọc từ lỗi server, không viết cứng) ----
    const r5 = await rpc(ws, "UnlockBreast", [HERO]);
    check(!!r5.error && /60/.test(String((r5.error || {}).msg)),
      "con thứ 3 đòi đúng mốc 60 theo BEAST_UNLOCK_NEED_SOUL: " + ((r5.error || {}).msg || ""));

    console.log("\n== t12c_beast: " + pass + " PASS, " + fail + " FAIL ==");
  } finally {
    try { if (ws) ws.close(); } catch (e) { /* bỏ */ }
    await stopMock(mock);
  }
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("t12c_beast lỗi: " + (e && e.stack || e)); process.exit(1); });
