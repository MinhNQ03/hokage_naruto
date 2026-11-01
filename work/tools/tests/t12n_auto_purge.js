// T12n — TỰ XOÁ VĨNH VIỄN tài khoản đã xoá mềm quá 30 ngày (timer hằng ngày, sau sao lưu).
//
// Kiểm đúng hợp đồng của job:
//   1. ĐỒNG HỒ GIẢ bằng `accounts.deleted_at`: 29 ngày ⇒ CÒN (chưa xoá), 31 ngày ⇒ xoá sạch;
//   2. tài khoản 31 ngày bị xoá vĩnh viễn: 0 dòng ở MỌI bảng tham chiếu (tự quét information_schema),
//      có dòng admin_audit_log actor='system' + lý do "tự xoá sau 30 ngày";
//   3. chạy LẦN HAI không lỗi, không xoá thêm (idempotent);
//   4. --dry-run in danh sách sẽ xoá và KHÔNG xoá gì;
//   5. KHÔI PHỤC trước hạn ⇒ không bao giờ bị xoá;
//   6. (review J38) câu Login của tài khoản đã xoá là CÂU CHUNG, KHÔNG lộ `accounts.delete_reason`;
//   7. trang Tài khoản trả `purge_at` (xoá mềm + 30 ngày) và UI hiện "Sẽ tự xoá vĩnh viễn ngày dd/mm".
//
// Chạy tay (môi trường riêng của job):
//   MOCK_PORT=19701 PGDATABASE=ninja_test T12N_SCHEMA=j91 T12N_MOCK_PORT=19701 T12N_ADMIN_PORT=19790 \
//     node work/tools/tests/t12n_auto_purge.js
const path = require("path");
const fs = require("fs");
const { spawn, execFileSync } = require("child_process");

const PORTS = require(path.join(__dirname, "../ports"));
const SCHEMA = PORTS.schema("t12n", process.env.T12N_SCHEMA);
const MOCK_PORT = PORTS.mockPort(8, "T12N_MOCK_PORT");
const ADMIN_PORT = PORTS.adminPort(8, "T12N_ADMIN_PORT");
// PHẢI đặt trước khi require module nào đọc work/server/db/config (schema riêng của lần chạy).
process.env.PGDATABASE = process.env.PGDATABASE || "ninja_test";
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";

const SERVER = path.join(__dirname, "../../server");
const ADMIN_DIR = path.join(__dirname, "../../admin");
const PURGE = path.join(ADMIN_DIR, "purge.js");
const MOCK = "http://127.0.0.1:" + MOCK_PORT;
const ADMIN = "http://127.0.0.1:" + ADMIN_PORT;
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const { Client: PgClient } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../server/db/config"));
const { hashPassword } = require(path.join(__dirname, "../../server/db/accounts"));

const DAY_MS = 86400000;
const RESTORE_DAYS = 30;
const DELETED_MSG = "Tài khoản đã bị xoá. Liên hệ hỗ trợ nếu cần khôi phục.";
const SYSTEM_REASON = "tự xoá sau 30 ngày";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { fail += 1; console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
  return !!cond;
}

function pgClient(schema) {
  const cfg = {
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
  };
  if (schema) cfg.options = "-c search_path=" + schema + ",public";
  return new PgClient(cfg);
}
async function sql(text, params, schema) {
  const c = pgClient(schema || SCHEMA);
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}
const env = (extra) => Object.assign({}, process.env, { PGDATABASE: process.env.PGDATABASE, PGOPTIONS: process.env.PGOPTIONS }, extra);

// ---------------------------------------------------------------- mock + console
const mockLogs = [];
async function startMock() {
  const child = spawn(process.execPath, [path.join(SERVER, "index.js")], {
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

class AdminClient {
  constructor() { this.cookie = ""; }
  async login(username, password) {
    const res = await fetch(ADMIN + "/api/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const list = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const c of list) {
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

async function makeAdminUser(username, role) {
  const password = "apw_" + Math.random().toString(36).slice(2, 10);
  const { salt, hash } = hashPassword(password);
  await sql("INSERT INTO admin_users (username, pass_hash, role) VALUES ($1, $2, $3)",
    [username, salt + ":" + hash, role], SCHEMA);
  const c = new AdminClient();
  const r = await c.login(username, password);
  if (r.status !== 200) throw new Error("đăng nhập quản trị " + username + " lỗi: " + JSON.stringify(r));
  return { username, password, role, client: c };
}

// ---------------------------------------------------------------- WS client
function wsConnect() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket("ws://127.0.0.1:" + MOCK_PORT + "/rpc");
    ws.messages = [];
    ws.closed = false;
    ws.on("message", (raw) => { try { ws.messages.push(JSON.parse(raw.toString())); } catch (e) { /* bỏ */ } });
    ws.on("close", () => { ws.closed = true; });
    ws.on("open", () => resolve(ws));
    ws.on("error", reject);
    setTimeout(() => reject(new Error("ws timeout")), 8000);
  });
}
async function waitFor(ws, pred, label, ms) {
  const end = Date.now() + (ms || 8000);
  while (Date.now() < end) {
    const i = ws.messages.findIndex(pred);
    if (i >= 0) return ws.messages.splice(i, 1)[0];
    await sleep(60);
  }
  throw new Error("không nhận được " + label);
}
async function call(ws, name, params) {
  ws.send(JSON.stringify({ func_name: name, params: params || [] }));
  const r = await waitFor(ws, (p) => p.func_name === name, "reply " + name);
  return { data: r.data || {}, error: r.error || null, raw: r };
}

async function authApi(api, body) {
  const r = await fetch(MOCK + "/auth?api=" + api, { method: "POST", body: JSON.stringify(body) });
  return r.json();
}

let stampBase = Date.now();
function uniq(tag) { return "t12n_" + tag + "_" + stampBase + "_" + Math.floor(Math.random() * 1000); }

async function newPlayer(tag, serverId) {
  const user = uniq(tag);
  const pw = "pw_" + Math.random().toString(36).slice(2, 10);
  const up = await authApi("signup", [user, pw]);
  if (!Array.isArray(up)) throw new Error("signup lỗi: " + JSON.stringify(up));
  const ws = await wsConnect();
  const login = await call(ws, "Login", [up[0], up[1], serverId || 1]);
  if (login.error) throw new Error("Login lỗi: " + JSON.stringify(login.error));
  const me = Number(login.data.player_id);
  await call(ws, "PlayerInfo", []);
  const name = ("T" + tag + String(stampBase % 100000) + String(Math.floor(Math.random() * 100))).slice(0, 15);
  const cr = await call(ws, "CreateRole", [name]);
  if (cr.error) throw new Error("CreateRole lỗi: " + JSON.stringify(cr.error));
  return { ws, me, user, pass: pw, account: Number(up[0]), session: up[1], name };
}

async function authDeniedOf(p) {
  const r = await authApi("signin", [p.user, p.pass]);
  return r;
}

async function softDelete(admin, p, reason) {
  return admin.client.post("/api/accounts/" + p.account + "/delete", { reason, confirm: p.user });
}

// ĐỒNG HỒ GIẢ: đẩy `deleted_at` về `days` ngày trước. Tài khoản đã bị ngắt socket + persist đã chặn ghi
// dòng characters của tài khoản xoá (T12m) nên sửa thẳng DB là an toàn.
async function setDeletedDaysAgo(accountId, days) {
  await sql("UPDATE accounts SET deleted_at = now() - ($2::text || ' days')::interval WHERE id = $1", [accountId, String(days)]);
}

// Chạy tiến trình purge thật (đúng file systemd gọi). Trả { code, json, stdout, stderr }.
function runPurge(args) {
  try {
    const stdout = execFileSync(process.execPath, [PURGE].concat(args || []), {
      env: env({}), encoding: "utf8", timeout: 120000,
    });
    return { code: 0, stdout, json: parseJson(stdout) };
  } catch (e) {
    const stdout = String(e.stdout || "");
    return { code: e.status === undefined ? 1 : e.status, stdout, stderr: String(e.stderr || ""), json: parseJson(stdout) };
  }
}
function parseJson(s) {
  const t = String(s || "").trim();
  if (!t) return null;
  try { return JSON.parse(t); } catch (e) { return null; }
}

// Quét MỌI bảng tham chiếu tới nhân vật/tài khoản (tự liệt kê bằng information_schema — không danh sách
// tự chọn) và trả các dòng còn lại. Giống phép kiểm của T12m nhưng chạy từ test, không tin lõi xoá.
async function refRows(characterIds, accountId) {
  const cols = await sql(
    `SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = $1 AND (column_name = 'character_id' OR column_name = 'account_id')
      ORDER BY 1, 2`, [SCHEMA], SCHEMA);
  const out = [];
  for (const c of cols) {
    const ids = c.column_name === "account_id" ? [accountId] : characterIds;
    if (!ids.length) continue;
    const r = await sql(`SELECT count(*)::int AS c FROM "${c.table_name}" WHERE "${c.column_name}" = ANY($1::bigint[])`, [ids], SCHEMA);
    if (Number(r[0].c) > 0) out.push({ table: c.table_name, column: c.column_name, rows: Number(r[0].c) });
  }
  return out;
}
const rowsOf = async (accountId) => sql(
  "SELECT id, username, deleted_at FROM accounts WHERE id = $1", [accountId], SCHEMA);

(async () => {
  // ---------------------------------------------------------------- 0. schema + tiến trình + quản trị
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE", [], null);
  await sql("CREATE SCHEMA " + SCHEMA, [], null);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 180000 });

  let mock = null;
  let adminSvc = null;
  try {
    mock = await startMock();
    adminSvc = await startAdmin();
  } catch (e) {
    check("dựng mock + console", false, e.message);
    console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
    process.exit(1);
  }

  try {
    const owner = await makeAdminUser(uniq("owner"), "owner");
    check("môi trường: schema " + SCHEMA + " + mock " + MOCK_PORT + " + console " + ADMIN_PORT +
      " + tài khoản owner đăng nhập được", !!owner.client.cookie, owner.username);

    // 6 người chơi: A/D quá hạn, B gần hạn, C khôi phục trước hạn, E để kiểm câu Login + UI, F đối chứng.
    const A = await newPlayer("a", 1);
    const B = await newPlayer("b", 1);
    const C = await newPlayer("c", 1);
    const D = await newPlayer("d", 1);
    const E = await newPlayer("e", 1);
    const F = await newPlayer("f", 1);
    check("6 tài khoản + nhân vật + tên riêng (CreateRole thật)",
      [A, B, C, D, E, F].every((p) => p.me > 0 && p.name), [A.name, B.name, C.name, D.name, E.name, F.name].join(", "));

    const charA = (await sql("SELECT id FROM characters WHERE account_id = $1", [A.account], SCHEMA))[0];
    const charD = (await sql("SELECT id FROM characters WHERE account_id = $1", [D.account], SCHEMA))[0];
    const refA0 = await refRows([Number(charA.id)], A.account);
    check("trước khi xoá: A có dòng ở nhiều bảng tham chiếu (characters + túi/ledger theo FK CASCADE)",
      refA0.length >= 2, JSON.stringify(refA0));

    // Xoá mềm đủ 5 tài khoản (A/B/C/D/E), F không xoá.
    const delA = await softDelete(owner, A, "T12n: quá hạn 31 ngày — phải tự xoá");
    const delB = await softDelete(owner, B, "T12n: mới 29 ngày — phải còn");
    const delC = await softDelete(owner, C, "T12n: khôi phục trước hạn");
    const delD = await softDelete(owner, D, "T12n: quá hạn 31 ngày — dry-run rồi xoá");
    const E_REASON = "T12n: lý do nội bộ của GM KHÔNG được lộ cho người chơi";
    const delE = await softDelete(owner, E, E_REASON);
    check("xoá mềm 5 tài khoản qua console (owner) ⇒ 200",
      [delA, delB, delC, delD, delE].every((r) => r.status === 200),
      [delA, delB, delC, delD, delE].map((r) => r.status).join(","));

    // ĐỒNG HỒ GIẢ: 31 ngày (quá hạn) / 29 ngày (còn hạn).
    await setDeletedDaysAgo(A.account, 31);
    await setDeletedDaysAgo(B.account, 29);
    await setDeletedDaysAgo(C.account, 29);
    await setDeletedDaysAgo(D.account, 31);

    // C khôi phục TRƯỚC hạn ⇒ deleted_at = NULL, không được xoá vĩnh viễn dù sau đó có chạy purge.
    const restoreC = await owner.client.post("/api/accounts/" + C.account + "/restore", { reason: "T12n: khôi phục trước hạn" });
    check("khôi phục C trước hạn ⇒ 200", restoreC.status === 200, JSON.stringify(restoreC.body && restoreC.body.account));
    const cRow = (await rowsOf(C.account))[0];
    check("C khôi phục xong: deleted_at = NULL (không còn là tài khoản chờ xoá)", !!cRow && cRow.deleted_at === null,
      JSON.stringify(cRow || null));

    // ---------------------------------------------------------------- 1. DRY-RUN: in danh sách, KHÔNG xoá
    const dry = runPurge(["--dry-run", "--json"]);
    const dryIds = dry.json && Array.isArray(dry.json.will_delete) ? dry.json.will_delete.map((r) => Number(r.id)).sort((a, b) => a - b) : [];
    const wantIds = [A.account, D.account].sort((a, b) => a - b);
    check("dry-run: exit 0 + đúng danh sách A,D sẽ xoá (31 ngày) — không gồm B/C/E/F",
      dry.code === 0 && JSON.stringify(dryIds) === JSON.stringify(wantIds),
      "will_delete=" + JSON.stringify(dryIds) + " mong đợi=" + JSON.stringify(wantIds));
    check("dry-run: 29 ngày (B), đã khôi phục (C), chưa quá hạn (E), chưa xoá (F) KHÔNG có trong danh sách",
      dry.json && dry.json.total === 2, JSON.stringify(dry.json && dry.json.total));
    const stillA = await rowsOf(A.account);
    const stillD = await rowsOf(D.account);
    const auditsAfterDry = await sql("SELECT count(*)::int AS n FROM admin_audit_log WHERE action = 'account_hard_delete'", [], SCHEMA);
    check("dry-run KHÔNG xoá gì: A/D còn nguyên, 0 dòng audit account_hard_delete",
      stillA.length === 1 && stillD.length === 1 && Number(auditsAfterDry[0].n) === 0,
      "audit=" + auditsAfterDry[0].n);

    // ---------------------------------------------------------------- 2. CHẠY THẬT: xoá vĩnh viễn A,D
    const run1 = runPurge(["--json"]);
    const run1Ids = run1.json && Array.isArray(run1.json.deleted) ? run1.json.deleted.map((r) => Number(r.id)).sort((a, b) => a - b) : [];
    check("chạy thật: exit 0, xoá đúng A,D (31 ngày), không xoá tài khoản khác",
      run1.code === 0 && JSON.stringify(run1Ids) === JSON.stringify(wantIds) &&
      run1.json.failed.length === 0,
      "deleted=" + JSON.stringify(run1Ids) + " failed=" + JSON.stringify(run1.json && run1.json.failed));

    const goneA = await rowsOf(A.account);
    const goneD = await rowsOf(D.account);
    check("sau purge: tài khoản A,D KHÔNG còn trong accounts", goneA.length === 0 && goneD.length === 0,
      "A=" + goneA.length + " D=" + goneD.length);
    const refA1 = await refRows([Number(charA.id)], A.account);
    const refD1 = await refRows([Number(charD.id)], D.account);
    check("sau purge: 0 dòng còn lại ở MỌI bảng tham chiếu của A và D (quét information_schema)",
      refA1.length === 0 && refD1.length === 0, JSON.stringify(refA1.concat(refD1)));

    // Audit: actor='system', lý do đúng, admin_id NULL (systemd không có admin_users).
    const audits = await sql(
      `SELECT admin_id, actor, action, target_id, reason, before, after
         FROM admin_audit_log WHERE action = 'account_hard_delete' AND target_id = ANY($1::bigint[])
        ORDER BY target_id`, [[A.account, D.account]], SCHEMA);
    const auditOk = audits.length === 2 && audits.every((r) =>
      r.actor === "system" && r.admin_id === null && String(r.reason) === SYSTEM_REASON &&
      r.after && r.after.automatic === true && r.after.deleted === true);
    check("admin_audit_log: 2 dòng account_hard_delete, actor='system', admin_id NULL, lý do \"" +
      SYSTEM_REASON + "\", after.automatic=true", auditOk, JSON.stringify(audits.map((r) => ({
        target_id: Number(r.target_id), actor: r.actor, admin_id: r.admin_id, reason: r.reason, automatic: r.after && r.after.automatic,
      }))));
    const admins = await sql("SELECT count(*)::int AS n FROM admin_users WHERE username = 'system'", [], SCHEMA);
    check("KHÔNG tạo tài khoản quản trị giả tên 'system' (actor là cột, không phải admin_users)",
      Number(admins[0].n) === 0, "admin_users system=" + admins[0].n);

    // ---------------------------------------------------------------- 3. IDEMPOTENT: chạy lần hai
    const run2 = runPurge(["--json"]);
    check("chạy LẦN HAI: exit 0, planned = 0, deleted = 0 (không lỗi, không xoá thêm)",
      run2.code === 0 && run2.json && run2.json.planned === 0 && run2.json.deleted.length === 0 &&
      run2.json.failed.length === 0,
      JSON.stringify({ planned: run2.json && run2.json.planned, deleted: run2.json && run2.json.deleted.length }));
    const audits2 = await sql("SELECT count(*)::int AS n FROM admin_audit_log WHERE action = 'account_hard_delete'", [], SCHEMA);
    check("chạy lần hai KHÔNG sinh thêm dòng audit (vẫn 2)", Number(audits2[0].n) === 2, "audit=" + audits2[0].n);

    // ---------------------------------------------------------------- 4. KHÔI PHỤC TRƯỚC HẠN ⇒ không bị xoá
    const bRow = (await rowsOf(B.account))[0];
    check("29 ngày: B vẫn còn (chưa tới hạn tự xoá)", !!bRow && !!bRow.deleted_at, JSON.stringify(bRow || null));
    const cAfter = (await rowsOf(C.account))[0];
    check("khôi phục trước hạn: C vẫn còn và deleted_at = NULL sau khi purge chạy",
      !!cAfter && cAfter.deleted_at === null, JSON.stringify(cAfter || null));
    const signinC = await authApi("signin", [C.user, C.pass]);
    check("C sau khôi phục ĐĂNG NHẬP LẠI được (không bị purge xoá nhầm)",
      Array.isArray(signinC), JSON.stringify(signinC));
    const fRow = (await rowsOf(F.account))[0];
    check("đối chứng âm: F (không hề xoá) còn nguyên + đăng nhập được",
      !!fRow && fRow.deleted_at === null && Array.isArray(await authApi("signin", [F.user, F.pass])),
      JSON.stringify(fRow || null));

    // ---------------------------------------------------------------- 5. REVIEW J38: không lộ delete_reason
    const eRow = (await sql("SELECT delete_reason FROM accounts WHERE id = $1", [E.account], SCHEMA))[0];
    check("E có lý do GM ghi trong DB (điều kiện để kiểm lộ dữ liệu)", !!eRow && String(eRow.delete_reason) === E_REASON,
      String(eRow && eRow.delete_reason));
    const denied = await authDeniedOf(E);
    check("Login /auth của tài khoản đã xoá: mã 4 + ĐÚNG câu chung, KHÔNG chứa lý do GM",
      denied && Number(denied.err_code) === 4 && String(denied.err_msg) === DELETED_MSG &&
      JSON.stringify(denied).indexOf("lý do nội bộ") < 0,
      JSON.stringify(denied));
    // Phiên cũ (từ trước khi xoá) vẫn phải bị chặn ở WS Login bằng đúng câu chung.
    const wsOld = await wsConnect();
    wsOld.send(JSON.stringify({ func_name: "Login", params: [E.account, E.session, 1] }));
    let oldLogin = null;
    try { oldLogin = await waitFor(wsOld, (p) => p.func_name === "Login", "Login phiên cũ", 6000); } catch (e) { oldLogin = null; }
    check("WS Login bằng PHIÊN CŨ của tài khoản đã xoá: mã 4 + ĐÚNG câu chung (không lộ lý do)",
      !!oldLogin && !!oldLogin.error && Number(oldLogin.error.code) === 4 &&
      String(oldLogin.error.msg) === DELETED_MSG && JSON.stringify(oldLogin).indexOf("lý do nội bộ") < 0,
      oldLogin ? JSON.stringify(oldLogin.error) : "không nhận được");
    try { wsOld.close(); } catch (e) { /* đã đóng */ }

    // ---------------------------------------------------------------- 6. Trang admin: purge_at + chữ hiện trên UI
    const searchE = await owner.client.get("/api/accounts?q=" + encodeURIComponent(E.user) + "&limit=10");
    const rowE = searchE.body && (searchE.body.accounts || []).find((a) => a.id === E.account);
    const purgeAtOk = !!rowE && !!rowE.purge_at &&
      Math.abs(new Date(rowE.purge_at) - new Date(rowE.deleted_at) - RESTORE_DAYS * DAY_MS) < 60000;
    check("API trang Tài khoản: tài khoản đã xoá mềm có purge_at = deleted_at + 30 ngày",
      searchE.status === 200 && purgeAtOk, JSON.stringify(rowE && { deleted: rowE.deleted, purge_at: rowE.purge_at }));
    const detailE = await owner.client.get("/api/accounts/" + E.account);
    check("API chi tiết cũng trả purge_at (trang chi tiết hiện ngày tự xoá)",
      detailE.status === 200 && !!detailE.body.account.purge_at &&
      Math.abs(new Date(detailE.body.account.purge_at) - new Date(detailE.body.account.deleted_at) - RESTORE_DAYS * DAY_MS) < 60000,
      JSON.stringify(detailE.body && detailE.body.account && detailE.body.account.purge_at));
    const uiSrc = fs.readFileSync(path.join(ADMIN_DIR, "public/t12m.js"), "utf8");
    check("UI t12m.js hiện đúng câu \"Sẽ tự xoá vĩnh viễn ngày\" + dùng purge_at (ngày dd/mm)",
      uiSrc.indexOf("Sẽ tự xoá vĩnh viễn ngày") >= 0 && uiSrc.indexOf("acc.purge_at") >= 0 &&
      /t12mDate\(acc\.purge_at/.test(uiSrc), "public/t12m.js");

    // ---------------------------------------------------------------- 7. Chạy tay wrapper purge.sh (--dry-run)
    // Chỉ kiểm ĐƯỜNG ĐI của systemd: script bash đọc env/DB rồi gọi đúng work/admin/purge.js.
    const shDry = execFileSync("/bin/bash", [path.join(__dirname, "../../deploy/purge.sh"), "--dry-run", "--ignore-backup-check"], {
      env: env({ NINJA_DB_ENV: dbcfg.envPath }), encoding: "utf8", timeout: 120000,
    });
    check("work/deploy/purge.sh --dry-run chạy được (đúng đường systemd gọi) và KHÔNG xoá gì",
      /TỔNG: 0 tài khoản SẼ bị xoá vĩnh viễn/.test(shDry) && (await rowsOf(E.account)).length === 1,
      shDry.split("\n").filter(Boolean).slice(-1)[0]);
  } catch (e) {
    check("test chạy hết (không throw)", false, e.stack || e.message);
  } finally {
    await stopMock(mock);
    await stopAdmin(adminSvc);
  }

  console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
  process.exit(fail ? 1 : 0);
})();
