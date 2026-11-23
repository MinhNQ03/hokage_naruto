// T14b — J50/#130: tài khoản cũ lưu tên kèm khoảng trắng/xuống dòng thì KHÔNG đăng nhập được.
//
// Hiện tượng thật: bảng accounts có username = "apk01test\n" (độ dài 10, psql in `apk01test+`), tạo trước
// bước chuẩn hoá tên. Admin đặt lại mật khẩu ĐÚNG, /auth vẫn trả err_code 3 "sai tài khoản/mật khẩu" vì
// `signin` khớp "tên đã cắt khoảng trắng" HOẶC "nguyên văn" — bản ghi dính khoảng trắng chỉ khớp nguyên văn.
// Nay dữ liệu cũ được dọn bằng migration `011_t14b_username_trim.sql`.
//
// Test này kiểm ĐÚNG hợp đồng của job, tự dựng schema + mock + console quản trị (cổng/schema suy ra từ
// MOCK_PORT qua work/tools/ports.js ⇒ chạy song song không giẫm job khác):
//   1. ĐỐI CHỨNG ÂM: bản ghi "apk01test\n" tạo thẳng SQL (như dữ liệu trước bước chuẩn hoá) ⇒ đăng nhập
//      bằng tên SẠCH thất bại err_code 3 (chứng minh lỗi có thật, không phải test tự bịa);
//   2. chạy migration 011 qua ĐÚNG đường thật (`node db/migrate.js`) ⇒ đăng nhập bằng tên sạch ĐƯỢC;
//   3. ĐẶT LẠI MẬT KHẨU qua lõi web quản trị (route `/api/accounts/:id/password`) rồi đăng nhập bằng mật
//      khẩu MỚI được — đúng kịch bản người dùng báo;
//   4. TRÙNG TÊN: "clash01" (sạch) + "clash01\r\n" ⇒ giữ nguyên CẢ HAI, không gộp/không xoá, migration
//      KHÔNG lỗi, NOTICE liệt kê id bị giữ; bản ghi bị giữ vẫn đăng nhập được bằng ĐÚNG tên thô của nó;
//   5. chạy migration LẦN HAI không đổi một dòng nào;
//   6. tập ký tự migration cắt ĐÚNG bằng tập `String.prototype.trim()` của JS (mọi code point JS trim
//      cắt được đều được cắt ở cả hai đầu; tên chỉ gồm khoảng trắng thì giữ nguyên);
//   7. QUÉT THEO LOẠI: mọi file ghi `INSERT INTO accounts`/`UPDATE accounts SET username` đều đi qua
//      `normUsername` (ngoại lệ có lý do); đăng ký + đổi tên qua /auth lưu tên ĐÃ cắt; admin tìm theo tên
//      SẠCH ra đúng bản ghi còn ký tự lạ và giao diện đọc `username_display` (không để hai tên trông y hệt).
//
// Chạy tay (môi trường riêng của job):
//   MOCK_PORT=36701 PGDATABASE=ninja_test T14B_SCHEMA=j81 \
//     node work/tools/tests/t14b_username_trim.js
const fs = require("fs");
const path = require("path");
const { spawn, execFileSync } = require("child_process");

const PORTS = require(path.join(__dirname, "../ports"));
const SCHEMA = PORTS.schema("t14b", process.env.T14B_SCHEMA);
const MOCK_PORT = PORTS.mockPort(11, "T14B_MOCK_PORT");
const ADMIN_PORT = PORTS.adminPort(11, "T14B_ADMIN_PORT");
// PHẢI đặt trước khi require module nào đọc work/server/db/config (schema riêng của lần chạy) và trước
// mọi kết nối DB — test/tool chỉ được dùng DB *_test (ports.testDatabase ném lỗi nếu không).
process.env.PGDATABASE = PORTS.testDatabase();
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
process.env.PGAPPNAME = "t14b_username_trim";

const SERVER = path.join(__dirname, "../../server");
const ADMIN_DIR = path.join(__dirname, "../../admin");
const WORK = path.join(__dirname, "../..");
const MIGRATION = path.join(SERVER, "db/migrations/011_t14b_username_trim.sql");
const MOCK = "http://127.0.0.1:" + MOCK_PORT;
const ADMIN = "http://127.0.0.1:" + ADMIN_PORT;
const { Client: PgClient } = require(path.join(SERVER, "node_modules/pg"));
const dbcfg = require(path.join(SERVER, "db/config"));
const { hashPassword, normUsername } = require(path.join(SERVER, "db/accounts"));

const PWD_OLD = "matkhau_cu_1";
const PWD_NEW = "matkhau_moi_2";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { fail += 1; console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
  return !!cond;
}

// ---------------------------------------------------------------- DB
function pgClient(schema) {
  const cfg = {
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
    application_name: "t14b_username_trim",
  };
  if (schema) cfg.options = "-c search_path=" + schema + ",public";
  return new PgClient(cfg);
}
async function sql(text, params) {
  const c = pgClient(SCHEMA);
  await c.connect();
  try { return (await c.query(text, params || [])).rows; } finally { await c.end(); }
}
const env = (extra) => Object.assign({}, process.env,
  { PGDATABASE: process.env.PGDATABASE, PGOPTIONS: process.env.PGOPTIONS }, extra);

// Chạy đúng file migration bằng client riêng để ĐỌC được NOTICE (db/migrate.js chỉ in "applied ...").
async function runMigrationSql() {
  const c = pgClient(SCHEMA);
  await c.connect();
  const notices = [];
  c.on("notice", (m) => notices.push(String(m.message || m)));
  try { await c.query(fs.readFileSync(MIGRATION, "utf8")); } finally { await c.end(); }
  return notices;
}
const snapshot = () => sql("SELECT id, username::text AS u FROM accounts ORDER BY id");
const nameOf = async (id) => (await sql("SELECT username::text AS u FROM accounts WHERE id = $1", [id]))[0];
const insertAccount = async (rawName, password) => {
  const { salt, hash } = hashPassword(password);
  const rows = await sql(
    "INSERT INTO accounts (username, pass_hash) VALUES ($1, $2) RETURNING id", [rawName, salt + ":" + hash]);
  return Number(rows[0].id);
};

async function auth(api, params) {
  const res = await fetch(MOCK + "/auth?api=" + api, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(params || []),
  });
  return await res.json();
}
const signin = (name, password) => auth("signin", [name, password]);

// ---------------------------------------------------------------- mock
const mockLogs = [];
async function startMock() {
  const child = spawn(process.execPath, [path.join(SERVER, "index.js")], {
    // MOCK_RESET=0: KHÔNG xoá dữ liệu của chính test (regress đặt MOCK_RESET=1 cho mock của nó).
    env: env({ MOCK_PORT: String(MOCK_PORT), MOCK_TEST: "1", MOCK_RESET: "0", MOCK_LOG_CMDS: "0" }),
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (c) => mockLogs.push(String(c)));
  child.stderr.on("data", (c) => mockLogs.push(String(c)));
  for (let i = 0; i < 300; i += 1) {
    await sleep(100);
    try {
      const r = await fetch(MOCK + "/auth?api=get_server_list", { method: "POST", body: "[]" });
      if (r.ok) return child;
    } catch (e) { /* chưa lên */ }
  }
  child.kill("SIGKILL");
  throw new Error("mock không lên ở " + MOCK_PORT + ":\n" + mockLogs.join("").slice(-1500));
}
async function stopMock(child) {
  if (!child) return;
  try { await fetch(MOCK + "/__shutdown"); } catch (e) { /* không cần */ }
  await new Promise((r) => {
    const t = setTimeout(() => { child.kill("SIGKILL"); r(); }, 8000);
    child.on("exit", () => { clearTimeout(t); r(); });
  });
}

// ---------------------------------------------------------------- web quản trị
class AdminClient {
  constructor() { this.cookie = ""; }
  async login(username, password) {
    const res = await fetch(ADMIN + "/api/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    for (const c of (res.headers.getSetCookie ? res.headers.getSetCookie() : [])) {
      const first = String(c).split(";")[0];
      if (first.startsWith("ninja_admin_session=")) this.cookie = first;
    }
    return { status: res.status, body: await res.json().catch(() => null) };
  }
  async call(method, p, body) {
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (this.cookie) headers.Cookie = this.cookie;
    const res = await fetch(ADMIN + p, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual",
    });
    let json = null;
    try { json = await res.json(); } catch (e) { json = null; }
    return { status: res.status, body: json };
  }
  get(p) { return this.call("GET", p); }
  post(p, body) { return this.call("POST", p, body || {}); }
}
const adminLogs = [];
async function startAdmin() {
  const child = spawn(process.execPath, [path.join(ADMIN_DIR, "server.js")], {
    env: env({ ADMIN_PORT: String(ADMIN_PORT), ADMIN_HOST: "127.0.0.1" }),
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (c) => adminLogs.push(String(c)));
  child.stderr.on("data", (c) => adminLogs.push(String(c)));
  for (let i = 0; i < 200; i += 1) {
    await sleep(100);
    try {
      const r = await fetch(ADMIN + "/api/me");
      if (r.status === 401) return child;
    } catch (e) { /* chưa lên */ }
  }
  child.kill("SIGKILL");
  throw new Error("console quản trị không lên ở " + ADMIN_PORT + ":\n" + adminLogs.join("").slice(-1200));
}
async function stopAdmin(child) {
  if (!child) return;
  child.kill("SIGTERM");
  await new Promise((r) => {
    const t = setTimeout(() => { child.kill("SIGKILL"); r(); }, 4000);
    child.on("exit", () => { clearTimeout(t); r(); });
  });
}
// Tài khoản quản trị tạo thẳng trong DB — cùng hàm băm với create_admin.js (không cần prompt TTY).
async function makeAdminUser(username, role) {
  const password = "apw_" + Math.random().toString(36).slice(2, 10);
  const { salt, hash } = hashPassword(password);
  await sql("INSERT INTO admin_users (username, pass_hash, role) VALUES ($1, $2, $3)",
    [normUsername(username), salt + ":" + hash, role]);
  const c = new AdminClient();
  const r = await c.login(username, password);
  if (r.status !== 200) throw new Error("đăng nhập quản trị lỗi: " + JSON.stringify(r));
  return { username, password, role, client: c };
}

// ---------------------------------------------------------------- quét theo LOẠI (tĩnh)
// Mọi file ghi vào accounts.username phải đi qua `normUsername` (một hàm chuẩn hoá duy nhất của game).
// Ngoại lệ phải có lý do viết ngay đây — thêm đường tạo tài khoản mới mà quên là test đỏ.
const NAME_WRITE_OK = [
  { file: "work/tools/tests/t14b_username_trim.js", why: "chính test này: cố tình ghi tên THÔ để dựng dữ liệu cũ" },
  { file: "tools/tests/t366_race_payout_db.js", why: "J366 fixture DB: tên ASCII t366p<i>_<pid> không khoảng trắng/hoa, normUsername không đổi gì" },
];
function scanNameWrites() {
  const writeRe = /INSERT\s+INTO\s+accounts\s*\(\s*username|UPDATE\s+accounts\s+SET\s+username/i;
  const skip = /(^|\/)(node_modules|\.git|ipa|decoded|client|venv|dist|reports)(\/|$)/;
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      const rel = path.relative(WORK, p).split(path.sep).join("/");
      if (skip.test("/" + rel)) continue;
      if (e.isDirectory()) { walk(p); continue; }
      if (!e.name.endsWith(".js")) continue;
      const text = fs.readFileSync(p, "utf8");
      if (writeRe.test(text)) out.push({ rel: rel, norm: /normUsername/.test(text) });
    }
  };
  walk(WORK);
  return out;
}

// ---------------------------------------------------------------- main
(async () => {
  // 0. schema riêng + migration đầy đủ (như regress/sản phẩm)
  const boot = pgClient(null);
  await boot.connect();
  try {
    await boot.query("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
    await boot.query("CREATE SCHEMA " + SCHEMA);
  } finally { await boot.end(); }
  const mig0 = execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")],
    { env: env({}), encoding: "utf8", timeout: 180000 });
  check("dựng schema " + SCHEMA + " + " + mig0.trim().split("\n").pop(), true);

  let mock = null;
  let adminSvc = null;
  try {
    mock = await startMock();
    adminSvc = await startAdmin();
  } catch (e) {
    check("dựng mock + console quản trị", false, e.message);
    if (mock) mock.kill("SIGKILL");
    if (adminSvc) adminSvc.kill("SIGKILL");
    console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
    process.exit(1);
  }

  try {
    // ------------------------------------------------------------ 1. dữ liệu CŨ (ghi thẳng SQL)
    const DIRTY = "apk01test\n";
    const dirtyId = await insertAccount(DIRTY, PWD_OLD);
    const CLASH_CLEAN = "clash01";
    const CLASH_DIRTY = "clash01\r\n";
    const clashCleanId = await insertAccount(CLASH_CLEAN, PWD_OLD);
    const clashDirtyId = await insertAccount(CLASH_DIRTY, PWD_OLD);
    const blankId = await insertAccount(" \t\n", PWD_OLD);

    // Mọi code point mà `String.prototype.trim()` cắt được (đúng tập migration phải dùng).
    const trimCps = [];
    for (let cp = 0; cp <= 0x10ffff; cp += 1) {
      if (cp >= 0xd800 && cp <= 0xdfff) continue;
      if (String.fromCodePoint(cp).trim() === "") trimCps.push(cp);
    }
    const trimRows = [];
    for (const cp of trimCps) {
      const ch = String.fromCodePoint(cp);
      const clean = "trim_" + cp.toString(16).padStart(4, "0");
      trimRows.push({ cp, id: await insertAccount(ch + clean + ch, PWD_OLD), clean });
    }
    check("dữ liệu cũ dựng được: tên dài " + DIRTY.length + " ký tự (đúng ca thật), " + trimCps.length +
      " code point JS trim, 1 tên chỉ gồm khoảng trắng, cặp trùng tên clash01",
      (await nameOf(dirtyId)).u.length === 10 && trimRows.length >= 20);

    // ------------------------------------------------------------ 2. ĐỐI CHỨNG ÂM: trước migration
    const before = await signin("apk01test", PWD_OLD);
    check("TRƯỚC migration: đăng nhập bằng tên sạch THẤT BẠI err_code 3 (tái hiện lỗi người dùng báo)",
      before && before.err_code === 3, JSON.stringify(before));
    const beforeRaw = await signin(DIRTY, PWD_OLD);
    check("TRƯỚC migration: chỉ tên THÔ kèm \\n mới đăng nhập được (bản ghi chưa được chuẩn hoá)",
      Array.isArray(beforeRaw) && beforeRaw.length === 2, JSON.stringify(beforeRaw).slice(0, 40));
    const clashBefore = await signin(CLASH_CLEAN, PWD_OLD);
    check("TRƯỚC migration: tên sạch clash01 rơi vào tài khoản TÊN SẠCH (bản ghi \\r\\n không tới được)",
      Array.isArray(clashBefore) && Number(clashBefore[0]) === clashCleanId, "id=" + (clashBefore || [])[0]);

    // ------------------------------------------------------------ 3. chạy migration 011 trên dữ liệu cũ
    await sql("DELETE FROM schema_migrations WHERE version LIKE '011%'");
    let runOut = "";
    let runOk = true;
    try {
      runOut = execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")],
        { env: env({}), encoding: "utf8", timeout: 180000 });
    } catch (e) {
      runOk = false;
      runOut = String(e.message || e);
    }
    check("migration 011 chạy được trên DB ĐÃ CÓ DỮ LIỆU (không lỗi), có ca trùng tên + tên rỗng",
      runOk, runOk ? runOut.trim().split("\n").filter((l) => /011/.test(l)).join(" | ") : runOut.slice(-300));

    const after = await signin("apk01test", PWD_OLD);
    check("SAU migration: đăng nhập bằng tên sạch ĐƯỢC", Array.isArray(after) && Number(after[0]) === dirtyId,
      "id=" + (after || [])[0]);
    check("SAU migration: tên trong DB đã sạch (không còn \\n)",
      (await nameOf(dirtyId)).u === "apk01test", JSON.stringify((await nameOf(dirtyId)).u));

    // ------------------------------------------------------------ 4. trùng tên: giữ nguyên CẢ HAI
    check("trùng tên: bản ghi tên sạch GIỮ NGUYÊN", (await nameOf(clashCleanId)).u === CLASH_CLEAN);
    check("trùng tên: bản ghi \\r\\n KHÔNG bị đổi, KHÔNG bị gộp, KHÔNG bị xoá",
      (await nameOf(clashDirtyId)).u === CLASH_DIRTY, JSON.stringify((await nameOf(clashDirtyId)).u));
    const clashRows = await sql(
      "SELECT id, username::text AS u FROM accounts WHERE id = ANY($1::bigint[]) ORDER BY id",
      [[clashCleanId, clashDirtyId]]);
    check("trùng tên: vẫn ĐÚNG 2 tài khoản, id không đổi",
      clashRows.length === 2 && Number(clashRows[0].id) !== Number(clashRows[1].id) &&
      clashRows.map((r) => Number(r.id)).sort().join(",") === [clashCleanId, clashDirtyId].sort().join(","),
      JSON.stringify(clashRows));
    const clashDirtyLogin = await signin(CLASH_DIRTY, PWD_OLD);
    const clashCleanLogin = await signin(CLASH_CLEAN, PWD_OLD);
    // `signin` ưu tiên tên ĐÃ CẮT ($1) nên gõ tên sạch (hoặc tên thô của bản ghi bị giữ) luôn vào tài
    // khoản TÊN SẠCH — bản ghi bị giữ không cướp tên của người khác; nó nằm lại trong DB cho quản trị
    // viên xử lý tay (tìm/đổi tên/đặt lại mật khẩu theo ID), đúng luật "không gộp, không xoá".
    check("trùng tên: gõ tên sạch LUÔN vào tài khoản TÊN SẠCH (bản ghi bị giữ không cướp tên người khác)",
      Array.isArray(clashCleanLogin) && Number(clashCleanLogin[0]) === clashCleanId,
      "id=" + (clashCleanLogin || [])[0]);
    check("trùng tên: gõ đúng tên thô của bản ghi bị giữ cũng vào tài khoản tên sạch (thứ tự ưu tiên tên đã cắt)",
      Array.isArray(clashDirtyLogin) && Number(clashDirtyLogin[0]) === clashCleanId,
      "id=" + (clashDirtyLogin || [])[0]);

    // ------------------------------------------------------------ 5. tập ký tự + tên rỗng + idempotent
    const badTrim = [];
    for (const r of trimRows) {
      const name = (await nameOf(r.id)).u;
      if (name !== r.clean) badTrim.push({ cp: r.cp.toString(16), got: name });
    }
    check("migration cắt ĐÚNG tập ký tự `String.prototype.trim()` của JS ở cả hai đầu (" +
      trimCps.length + " code point: \\t \\n \\r \\v \\f space NBSP U+1680 U+2000-200A LS PS U+202F U+205F U+3000 BOM)",
      badTrim.length === 0, badTrim.length ? JSON.stringify(badTrim.slice(0, 5)) : "0 lệch");
    check("tên chỉ gồm khoảng trắng ⇒ giữ nguyên (không thành tên rỗng, migration không lỗi)",
      (await nameOf(blankId)).u === " \t\n", JSON.stringify((await nameOf(blankId)).u));

    const snap1 = await snapshot();
    const notices1 = await runMigrationSql();
    const snap2 = await snapshot();
    const notices2 = await runMigrationSql();
    const snap3 = await snapshot();
    check("chạy lại migration LẦN HAI (và lần ba) KHÔNG đổi một dòng nào",
      JSON.stringify(snap1) === JSON.stringify(snap2) && JSON.stringify(snap2) === JSON.stringify(snap3),
      snap1.length + " tài khoản");
    check("NOTICE liệt kê id bị giữ vì trùng tên (và tên rỗng), không làm migration lỗi",
      notices1.some((n) => new RegExp("accounts#" + clashDirtyId + "\\b").test(n)) &&
      notices1.some((n) => new RegExp("accounts#" + blankId + "\\b").test(n)) &&
      notices1.some((n) => /giữ nguyên:/.test(n) || /id giữ nguyên/.test(n)),
      notices1.filter((n) => /giữ nguyên/.test(n)).join(" | ").slice(0, 240));
    check("migration lần nữa cũng chỉ RAISE NOTICE cho các bản ghi bị giữ (không đổi dữ liệu)",
      notices2.length > 0 && JSON.stringify(snap2) === JSON.stringify(snap3));

    // ------------------------------------------------------------ 5b. cột citext THẬT như DB sản phẩm
    // Schema test dựng `citext` bằng DOMAIN trên collation ICU (db/migrate.js), còn DB thật/VPS dùng
    // EXTENSION `citext` ở schema public. Chạy đúng file migration trên một schema dùng loại THẬT để
    // chứng minh câu SQL (COLLATE "default", so `::citext`) đúng ở cả hai nơi.
    const realSchema = SCHEMA + "_ext";
    const rc = pgClient(null);
    await rc.connect();
    let realOut = null;
    try {
      await rc.query("DROP SCHEMA IF EXISTS " + realSchema + " CASCADE");
      await rc.query("CREATE SCHEMA " + realSchema);
      await rc.query("SET search_path TO " + realSchema + ", public");
      await rc.query("CREATE TABLE accounts (id bigserial PRIMARY KEY, username citext NOT NULL UNIQUE, pass_hash text)");
      const kind = await rc.query("select n.nspname from pg_type t join pg_namespace n on n.oid = t.typnamespace where t.typname = 'citext'");
      await rc.query("INSERT INTO accounts (username, pass_hash) VALUES (E'ext_dirty\\n', 'x:y'), ('ExtCase', 'x:y'), (E'extcase\\r\\n', 'x:y')");
      const notices = [];
      rc.on("notice", (m) => notices.push(String(m.message || m)));
      await rc.query(fs.readFileSync(MIGRATION, "utf8"));
      const rows = (await rc.query("SELECT username::text COLLATE \"default\" AS u FROM accounts ORDER BY id")).rows.map((r) => r.u);
      // `citext` phải là EXTENSION (public) chứ không phải shim DOMAIN của schema này.
      const local = kind.rows.filter((r) => r.nspname === realSchema).length;
      realOut = {
        type: local === 0 ? "extension public.citext" : "local",
        rows,
        kept: notices.filter((n) => /accounts#\d+ .*giữ nguyên/.test(n)).length,
      };
    } finally {
      try { await rc.query("DROP SCHEMA IF EXISTS " + realSchema + " CASCADE"); } catch (e) { /* schema tạm */ }
      await rc.end();
    }
    check("migration chạy đúng trên cột citext THẬT (extension) như DB sản phẩm: cắt tên, giữ ca trùng khác hoa/thường",
      !!realOut && /extension/.test(realOut.type) && realOut.rows[0] === "ext_dirty" &&
      realOut.rows[1] === "ExtCase" && realOut.rows[2] === "extcase\r\n" && realOut.kept === 1,
      JSON.stringify(realOut));

    // ------------------------------------------------------------ 6. web quản trị: tìm + hiển thị
    const gm = await makeAdminUser("t14b_gm", "gm");
    const foundClean = await gm.client.get("/api/accounts?q=apk01test&limit=50");
    const hit = ((foundClean.body || {}).accounts || []).find((a) => Number(a.id) === dirtyId);
    check("admin tìm theo tên SẠCH ra đúng bản ghi (trước khi sửa tên có \\n vẫn tìm thấy)",
      foundClean.status === 200 && !!hit && !hit.username_odd && hit.username_display === "apk01test",
      JSON.stringify(hit && { id: hit.id, display: hit.username_display, odd: hit.username_odd }));

    const foundClash = await gm.client.get("/api/accounts?q=clash01&limit=50");
    const clashList = ((foundClash.body || {}).accounts || []).filter((a) => [clashCleanId, clashDirtyId].includes(Number(a.id)));
    const odd = clashList.find((a) => Number(a.id) === clashDirtyId) || {};
    const plain = clashList.find((a) => Number(a.id) === clashCleanId) || {};
    check("admin tìm theo tên ra CẢ HAI tài khoản trùng tên", clashList.length === 2, "n=" + clashList.length);
    check("admin hiển thị được tên còn ký tự lạ: username_display đọc được + cờ username_odd " +
      "(hai tên không còn trông y hệt nhau)",
      odd.username_display === "clash01\\r\\n" && odd.username_odd === true &&
      plain.username_display === "clash01" && plain.username_odd === false,
      JSON.stringify({ odd: odd.username_display, oddFlag: odd.username_odd, plain: plain.username_display, plainFlag: plain.username_odd }));
    const detailOdd = await gm.client.get("/api/accounts/" + clashDirtyId);
    check("admin chi tiết cũng trả tên đọc được cho bản ghi còn ký tự lạ",
      detailOdd.status === 200 && ((detailOdd.body || {}).account || {}).username_display === "clash01\\r\\n");
    // Danh sách KHÁC của console (Tiền & Thể lực / Hộp thư / Nạp / Giftcode / Lịch sử) cũng phải trả tên
    // đọc được — cùng một hàm display ở server, không để hai tên trông y hệt nhau ở bất kỳ danh sách nào.
    const dirtyCharId = Number((await sql(
      "INSERT INTO characters (account_id, server_id, name) VALUES ($1, 1, $2) RETURNING id",
      [clashDirtyId, "T14b Nhẫn Giả"]))[0].id);
    const chars = await gm.client.get("/api/characters?q=clash01&limit=20");
    const hitChar = (((chars.body || {}).characters) || []).find((c) => Number(c.id) === dirtyCharId);
    check("danh sách nhân vật (trang Tiền & Thể lực) cũng trả tên đọc được username_display",
      chars.status === 200 && !!hitChar && hitChar.username_display === "clash01\\r\\n",
      JSON.stringify(hitChar && { id: hitChar.id, display: hitChar.username_display }));

    // ------------------------------------------------------------ 7. đặt lại mật khẩu qua lõi admin
    const reset = await gm.client.post("/api/accounts/" + dirtyId + "/password",
      { password: PWD_NEW, reason: "T14b: người chơi quên mật khẩu, đã xác minh" });
    check("admin đặt lại mật khẩu cho tài khoản đã được migration dọn tên (200)", reset.status === 200,
      JSON.stringify(reset.body && (reset.body.account || reset.body.error)));
    const afterReset = await signin("apk01test", PWD_NEW);
    check("đăng nhập bằng tên sạch + MẬT KHẨU MỚI sau khi admin đặt lại ĐƯỢC (đúng kịch bản báo lỗi #130)",
      Array.isArray(afterReset) && Number(afterReset[0]) === dirtyId, JSON.stringify(afterReset).slice(0, 40));
    const oldPwd = await signin("apk01test", PWD_OLD);
    check("mật khẩu CŨ sau khi đặt lại bị từ chối (luật mật khẩu không đổi)", oldPwd && oldPwd.err_code === 3);

    const resetClash = await gm.client.post("/api/accounts/" + clashDirtyId + "/password",
      { password: PWD_NEW, reason: "T14b: đặt lại cho bản ghi trùng tên còn \\r\\n" });
    const clashCleanOld = await signin(CLASH_CLEAN, PWD_OLD);
    const clashCleanNew = await signin(CLASH_CLEAN, PWD_NEW);
    check("đặt lại mật khẩu theo ID chỉ đổi đúng bản ghi trùng tên (tài khoản tên sạch không bị đổi, không gộp)",
      resetClash.status === 200 && Array.isArray(clashCleanOld) && Number(clashCleanOld[0]) === clashCleanId &&
      clashCleanNew && clashCleanNew.err_code === 3,
      JSON.stringify({ reset: resetClash.status, other: clashCleanNew }));

    // ------------------------------------------------------------ 8. mọi đường TẠO/ĐỔI tên (auth + script)
    check("normUsername một nguồn: cắt khoảng trắng hai đầu, giữ phần giữa",
      normUsername("  abc_1 \n") === "abc_1" && normUsername(undefined) === "" && normUsername("a b") === "a b");
    const upName = "tao_moi_14b\n";
    const up = await auth("signup", [upName, PWD_OLD]);
    const upRows = await sql("SELECT username::text AS u FROM accounts WHERE id = $1", [Number((up || [])[0]) || 0]);
    check("đăng ký qua /auth với tên dính \\n ⇒ lưu tên ĐÃ cắt (một hàm chuẩn hoá duy nhất)",
      Array.isArray(up) && upRows.length === 1 && upRows[0].u === "tao_moi_14b",
      JSON.stringify({ signup: up && up.length, stored: (upRows[0] || {}).u }));
    const upLogin = await signin("tao_moi_14b", PWD_OLD);
    check("tài khoản vừa đăng ký đăng nhập được bằng tên sạch", Array.isArray(upLogin));

    const rename = await auth("change_username", ["tao_moi_14b", PWD_OLD, "doi_ten_14b\r\n"]);
    const renamed = await sql("SELECT username::text AS u FROM accounts WHERE id = $1", [Number((up || [])[0]) || 0]);
    check("đổi tên qua /auth với tên mới dính \\r\\n trả thành công", Array.isArray(rename) && rename[0] === 1, JSON.stringify(rename));
    check("tên mới sau khi đổi là tên sạch", (renamed[0] || {}).u === "doi_ten_14b", JSON.stringify((renamed[0] || {}).u));

    const writes = scanNameWrites();
    const offenders = writes.filter((w) => !w.norm && !NAME_WRITE_OK.some((o) => o.file === w.rel));
    check("QUÉT THEO LOẠI: " + writes.length + " file ghi accounts.username (auth đăng ký, đổi tên, script/fixture)",
      writes.length >= 3, writes.map((w) => w.rel + (w.norm ? "" : " [ngoại lệ]")).join(", "));
    check("mọi file ghi accounts.username đều đi qua normUsername (hoặc có lý do trong NAME_WRITE_OK)",
      offenders.length === 0, offenders.map((o) => o.rel).join(", "));

    const appJs = fs.readFileSync(path.join(ADMIN_DIR, "public/app.js"), "utf8");
    check("giao diện admin đọc username_display/username_odd (không in tên thô rồi để HTML gộp khoảng trắng)",
      /username_display/.test(appJs) && /username_odd/.test(appJs) && /accName\(/.test(appJs));
  } finally {
    await stopMock(mock);
    await stopAdmin(adminSvc);
  }

  console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
  console.log("SCHEMA=" + SCHEMA + " MOCK_PORT=" + MOCK_PORT + " ADMIN_PORT=" + ADMIN_PORT + " DB=" + process.env.PGDATABASE);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error("LỖI TEST: " + (e && e.stack ? e.stack : e));
  console.log("\nTỔNG: " + pass + " PASS / " + (fail + 1) + " FAIL");
  process.exit(1);
});
