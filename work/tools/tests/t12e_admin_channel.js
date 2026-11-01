// T12e — Loại lỗi "nhiều job/regress chạy SONG SONG trên cùng một DB thì nhận sự kiện admin của nhau".
//
// Kênh NOTIFY của Postgres là theo DATABASE, không theo schema. Trước bản sửa, console admin và game
// cùng dùng tên cố định `ninja_admin`, nên mọi mock đang chạy trên `ninja_test` (mỗi phần regress song
// song một schema j…) đều nhận `account_ban` / `character_delta` của phần khác. Số hiệu tài khoản và
// nhân vật trùng nhau (mỗi schema đều bắt đầu từ 1), nên người chơi CỦA MÌNH bị:
//   · NGẮT SOCKET giữa lượt ⇒ lệnh không có reply — đúng lỗi t12d_chat_channels "không nhận được reply
//     Chat trong 8000ms" (chỉ khi chạy song song, luôn ở một bước ngẫu-nhiên-nhưng-cố-định);
//   · sửa tiền/cấp + MỌC THÊM dòng ledger — đúng lỗi t5b_persist "lệnh trả lỗi không ghi gì vào ledger
//     (13 → 14 dòng)".
// Luật: tên kênh mang SCHEMA đang dùng, đặt ở MỘT chỗ — work/server/admin_channel.js — cho cả console
// (work/admin/lib/audit.js) lẫn game (work/server/admin_notify.js).
// Cách chạy: MOCK_PORT=89xx PGDATABASE=ninja_test node work/tools/tests/t12e_admin_channel.js
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const PORTS = require(path.join(__dirname, "../ports"));

const SCHEMA_A = PORTS.schema("t12e_chan_a", process.env.T12E_SCHEMA_A);
const SCHEMA_B = PORTS.schema("t12e_chan_b", process.env.T12E_SCHEMA_B);
const PORT_A = PORTS.mockPort(30, "T12E_MOCK_PORT_A");
const PORT_B = PORTS.mockPort(31, "T12E_MOCK_PORT_B");
const SERVER = path.join(__dirname, "../../server");
const ADMIN_DIR = path.join(__dirname, "../../admin");
const opts = (schema) => "-c search_path=" + schema + ",public";
// PHẢI đặt trước khi require module nào đọc work/server/db/config (console + migrate dùng chung env).
process.env.PGDATABASE = process.env.PGDATABASE || "ninja_test";
process.env.PGOPTIONS = opts(SCHEMA_A);

const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const { Client: PgClient } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(SERVER, "db/config"));
const AC = require(path.join(SERVER, "admin_channel"));
const AUDIT = require(path.join(ADMIN_DIR, "lib/audit"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) { pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { fail += 1; console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
  return !!cond;
}

function pg(schema) {
  return new PgClient({
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
    options: opts(schema),
  });
}
async function sql(text, params, schema) {
  const c = pg(schema || SCHEMA_A);
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}
function env(schema, extra) {
  return Object.assign({}, process.env, { PGDATABASE: PORTS.testDatabase(), PGOPTIONS: opts(schema) }, extra);
}

async function startMock(port, schema) {
  const logs = [];
  const child = spawn(process.execPath, [path.join(SERVER, "index.js")], {
    env: env(schema, { MOCK_PORT: String(port), MOCK_TEST: "1", MOCK_RESET: "0" }),
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (c) => logs.push(String(c)));
  child.stderr.on("data", (c) => logs.push(String(c)));
  for (let i = 0; i < 150; i += 1) {
    await sleep(100);
    try {
      const r = await fetch("http://127.0.0.1:" + port + "/auth?api=get_server_list", { method: "POST", body: "[]" });
      if (r.ok) { await sleep(300); return { child, logs }; } // chờ LISTEN xong (dòng "đang nghe kênh")
    } catch (e) { /* chưa lên */ }
  }
  throw new Error("mock không lên ở " + port + ":\n" + logs.join("").slice(-800));
}
async function stopMock(mock) {
  if (!mock) return;
  try { mock.child.kill("SIGKILL"); } catch (e) { /* đã chết */ }
  await new Promise((r) => { mock.child.on("exit", r); setTimeout(r, 3000); });
}

function wsConnect(port) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket("ws://127.0.0.1:" + port + "/rpc");
    ws.messages = [];
    ws.on("message", (raw) => { try { ws.messages.push(JSON.parse(raw.toString())); } catch (e) { /* bỏ */ } });
    ws.on("open", () => resolve(ws));
    ws.on("error", reject);
    setTimeout(() => reject(new Error("ws timeout")), 5000);
  });
}
async function waitFor(ws, pred, label, ms) {
  const end = Date.now() + (ms || 6000);
  while (Date.now() < end) {
    const i = ws.messages.findIndex(pred);
    if (i >= 0) return ws.messages.splice(i, 1)[0];
    await sleep(60);
  }
  throw new Error("không nhận được " + label + " trong " + (ms || 6000) + "ms");
}
const rpc = (ws, func_name, params) => {
  ws.send(JSON.stringify({ func_name, params: params || [] }));
  return waitFor(ws, (p) => p.func_name === func_name, "reply " + func_name, 8000);
};

// Một tài khoản mới = tài khoản id 1 + nhân vật id 1 trong schema của CHÍNH mock đó (đúng tình huống
// trùng số hiệu giữa các phần regress song song).
async function newPlayer(port, tag) {
  const user = "t12ec_" + tag + "_" + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
  const pw = "pw_t12e_1234";
  const up = await (await fetch("http://127.0.0.1:" + port + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pw]) })).json();
  if (!Array.isArray(up)) throw new Error("signup lỗi: " + JSON.stringify(up));
  const ws = await wsConnect(port);
  ws.send(JSON.stringify({ func_name: "Login", params: [Number(up[0]), up[1], 0] }));
  const login = await waitFor(ws, (p) => p.func_name === "Login", "reply Login");
  if (login.error) throw new Error("Login: " + JSON.stringify(login.error));
  await rpc(ws, "PlayerInfo", []);
  const name = "E" + tag + Math.floor(Math.random() * 900 + 100);
  const cr = await rpc(ws, "CreateRole", [name]);
  if (cr.error) throw new Error("CreateRole: " + JSON.stringify(cr.error));
  const attr = (await rpc(ws, "PlayerInfo", [])).data.player_attr || {};
  ws.messages.length = 0;
  return { ws, account: Number(up[0]), id: Number(login.data.player_id), name, gold: Number(attr.gold) || 0 };
}
const goldOf = async (p) => Number(((await rpc(p.ws, "PlayerInfo", [])).data.player_attr || {}).gold) || 0;
// Gửi NOTIFY bằng ĐÚNG hàm console dùng (audit.notify), trên một kết nối có search_path của `schema`.
async function consoleNotify(schema, payload) {
  const c = pg(schema);
  await c.connect();
  try { await AUDIT.notify(c, payload); } finally { await c.end(); }
}
// Gửi NOTIFY vào một TÊN KÊNH cụ thể (đối chứng âm: kênh cố định của code cũ).
async function rawNotify(schema, channel, payload) {
  const c = pg(schema);
  await c.connect();
  try { await c.query("SELECT pg_notify($1, $2)", [channel, JSON.stringify(payload)]); } finally { await c.end(); }
}
// Socket còn sống = gửi được lệnh và nhận reply.
async function alive(p) {
  try { return !!(await rpc(p.ws, "PlayerInfo", [])).data; } catch (e) { return false; }
}

(async () => {
  let mockA = null, mockB = null;
  try {
    for (const s of [SCHEMA_A, SCHEMA_B]) {
      await sql("DROP SCHEMA IF EXISTS " + s + " CASCADE", [], s);
      await sql("CREATE SCHEMA " + s, [], s);
      execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env(s, {}), encoding: "utf8", timeout: 180000 });
    }
    mockA = await startMock(PORT_A, SCHEMA_A);
    mockB = await startMock(PORT_B, SCHEMA_B);

    // ---- 1. Tên kênh theo schema (một chỗ đặt tên: server/admin_channel.js) ----
    check("admin_channel: schema test có kênh riêng, chạy thật (public) vẫn là " + AC.BASE,
      AC.nameFor("public") === AC.BASE && AC.nameFor("") === AC.BASE && AC.nameFor(SCHEMA_A) === AC.BASE + "@" + SCHEMA_A,
      JSON.stringify({ public: AC.nameFor("public"), a: AC.nameFor(SCHEMA_A) }));
    const logA = () => mockA.logs.join("");
    check("mock A nghe ĐÚNG kênh của schema mình (" + AC.nameFor(SCHEMA_A) + ")", logA().indexOf("đang nghe kênh " + AC.nameFor(SCHEMA_A)) >= 0,
      (logA().match(/đang nghe kênh [^\s]+/g) || []).join(" | "));

    const A = await newPlayer(PORT_A, "a");
    const B = await newPlayer(PORT_B, "b");
    check("hai mock khác schema có TRÙNG số hiệu tài khoản/nhân vật (đúng tình huống regress song song)",
      A.account === B.account && A.id === B.id, JSON.stringify({ a: [A.account, A.id], b: [B.account, B.id] }));

    // ---- 2. ĐỐI CHỨNG ÂM: NOTIFY vào kênh CỐ ĐỊNH `ninja_admin` (hành vi code cũ) không được tới mock nào ----
    await rawNotify(SCHEMA_A, AC.BASE, { type: "character_delta", character_id: A.id, changes: [{ kind: "gold", delta: 5000 }], mode: "queued" });
    await rawNotify(SCHEMA_A, AC.BASE, { type: "account_ban", account: A.account });
    await sleep(900);
    const goldAfterPlain = await goldOf(A);
    check("kênh cố định (code cũ) KHÔNG sửa được tiền của người chơi đang online", goldAfterPlain === A.gold,
      "gold " + A.gold + " -> " + goldAfterPlain);
    check("kênh cố định (code cũ) KHÔNG ngắt được socket (ban của job khác không giết người chơi của mình)",
      await alive(A) && await alive(B));

    // ---- 3. Delta của console trên schema A: chỉ nhân vật CỦA A đổi, B (schema khác) không đổi ----
    const goldA0 = await goldOf(A), goldB0 = await goldOf(B);
    await consoleNotify(SCHEMA_A, {
      type: "character_delta", character_id: A.id, changes: [{ kind: "gold", delta: 777 }], mode: "queued",
      reason: "T12e: delta của console (schema A)",
    });
    await sleep(900);
    const goldA1 = await goldOf(A), goldB1 = await goldOf(B);
    check("delta của console TỚI ĐÚNG nhân vật ở schema A", goldA1 === goldA0 + 777, "A " + goldA0 + " -> " + goldA1);
    check("nhân vật id " + B.id + " ở schema KHÁC không bị cộng tiền của job khác", goldB1 === goldB0, "B " + goldB0 + " -> " + goldB1);

    // ---- 4. Ban của console trên schema A: ngắt socket A, KHÔNG đụng B ----
    await consoleNotify(SCHEMA_A, { type: "account_ban", account: A.account, days: 1, reason: "T12e: khoá tài khoản (schema A)" });
    let kicked = true;
    try { await waitFor(A.ws, (p) => p.func_name === "Login" && p.error, "Login lỗi khoá", 4000); } catch (e) { kicked = false; }
    check("ban của console (schema A) ngắt đúng socket ở schema A", kicked, kicked ? "nhận Login lỗi ở socket A" : "không nhận được");
    check("ban ở schema A KHÔNG ngắt người chơi cùng số hiệu ở schema B", await alive(B));
  } catch (e) {
    check("test chạy hết (không throw)", false, (e && e.message) || String(e));
    if (mockA) console.log("\n--- log mock A (cuối) ---\n" + mockA.logs.join("").slice(-1500));
    if (mockB) console.log("\n--- log mock B (cuối) ---\n" + mockB.logs.join("").slice(-1500));
  } finally {
    for (const m of [mockA, mockB]) {
      if (!m) continue;
      try { m.child.kill("SIGKILL"); } catch (e) { /* đã chết */ }
    }
    await sleep(300);
    for (const s of [SCHEMA_A, SCHEMA_B]) {
      try { await sql("DROP SCHEMA IF EXISTS " + s + " CASCADE", [], s); } catch (e) { /* DB bận */ }
    }
  }
  console.log("\n== t12e_admin_channel: " + pass + " PASS, " + fail + " FAIL ==");
  process.exit(fail ? 1 : 0);
})();
