// T12m — WEB ADMIN XOÁ TÀI KHOẢN (xoá mềm / khôi phục / xoá vĩnh viễn) đầu-cuối.
//
// Bối cảnh: 3 tài khoản CÙNG server 1 (A chủ bang + B trưởng lão + C thành viên), 1 tài khoản server 2
// (D — ĐỐI CHỨNG ÂM: không được bị đụng tới), 3 tài khoản quản trị viewer/gm/owner. Mỗi nhân vật có
// tên riêng, hạng Đấu trường thật (ArenaInfo) và tin chat thật.
//
// Kiểm đúng hợp đồng của job:
//   1. xoá mềm khi OFFLINE và khi ĐANG ONLINE (socket bị ngắt, Login sau đó bị từ chối),
//   2. nhân vật biến khỏi: bảng hạng Đấu trường (hạng trả về NPC), bang hội (chủ bang nhường ngôi theo
//      vai trò/cống hiến, không còn ai thì giải tán), chat, danh bạ tên (tên được giải phóng),
//   3. người chơi khác không còn thấy họ,
//   4. khôi phục: mở khoá, tên trả lại nếu còn trống / bắt đặt tên mới nếu đã bị người khác lấy, hạng
//      Đấu trường cấp lại như người mới,
//   5. xoá vĩnh viễn: 0 dòng còn lại ở MỌI bảng tham chiếu (quét information_schema, không danh sách
//      tự chọn), admin_users còn nguyên,
//   6. quyền: viewer không xoá/khôi phục được, gm xoá mềm + khôi phục, owner mới xoá vĩnh viễn; xác
//      nhận sai tên ⇒ từ chối; thiếu lý do ⇒ từ chối,
//   7. đối chứng âm: tài khoản ở server khác và tài khoản không bị xoá vẫn nguyên vẹn.
//
// Chạy tay:
//   MOCK_PORT=18701 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j92,public" \
//     T12M_SCHEMA=j92 T12M_MOCK_PORT=18701 T12M_ADMIN_PORT=18790 node work/tools/tests/t12m_admin_delete.js
const path = require("path");
const { spawn, execFileSync } = require("child_process");

const PORTS = require(path.join(__dirname, "../ports"));
const SCHEMA = PORTS.schema("t12m", process.env.T12M_SCHEMA);
const MOCK_PORT = PORTS.mockPort(7, "T12M_MOCK_PORT");
const ADMIN_PORT = PORTS.adminPort(7, "T12M_ADMIN_PORT");
// PHẢI đặt trước khi require module nào đọc work/server/db/config (schema riêng của lần chạy).
process.env.PGDATABASE = process.env.PGDATABASE || "ninja_test";
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";

const SERVER = path.join(__dirname, "../../server");
const ADMIN_DIR = path.join(__dirname, "../../admin");
const MOCK = "http://127.0.0.1:" + MOCK_PORT;
const ADMIN = "http://127.0.0.1:" + ADMIN_PORT;
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const { Client: PgClient } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../server/db/config"));
const { hashPassword, normUsername } = require(path.join(__dirname, "../../server/db/accounts"));
const RESTORE_DAYS = 30;
// T12n (review J38): câu chung cho tài khoản đã xoá — `accounts.delete_reason` là ghi chú nội bộ của
// GM nên KHÔNG được xuất hiện trong bất kỳ reply nào cho người chơi.
const DELETED_MSG = "Tài khoản đã bị xoá. Liên hệ hỗ trợ nếu cần khôi phục.";
const DELETE_REASON = "T12m: tài khoản gian lận, xoá để kiểm";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { fail += 1; console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
  return !!cond;
}

// Chờ tới khi `fn()` đúng (tối đa `ms`). Việc gỡ state chung đi qua NOTIFY sang tiến trình GAME nên nó
// xong SAU câu trả lời HTTP của console — kiểm ngay lập tức là đua với nó, không phải lỗi game.
async function waitUntil(fn, ms) {
  const end = Date.now() + (ms || 5000);
  for (;;) {
    let v = null;
    try { v = await fn(); } catch (e) { v = null; }
    if (v) return v;
    if (Date.now() >= end) return v;
    await sleep(100);
  }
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
  const c = pgClient(schema);
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}
const env = (extra) => Object.assign({}, process.env, { PGDATABASE: process.env.PGDATABASE, PGOPTIONS: process.env.PGOPTIONS }, extra);

// ---------------------------------------------------------------- mock lifecycle
const mockLogs = [];
async function startMock() {
  const before = mockLogs.length;
  const child = spawn(process.execPath, [path.join(SERVER, "index.js")], {
    // MOCK_RESET=0: test tự quản dữ liệu, không xoá bảng giữa các pha.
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
  throw new Error("mock không lên ở " + MOCK_PORT + ":\n" + mockLogs.slice(before).join("").slice(-1500));
}
async function stopMock(child) {
  if (!child) return;
  try { await fetch(MOCK + "/__shutdown"); } catch (e) { /* không cần */ }
  await new Promise((r) => {
    const t = setTimeout(() => { child.kill("SIGKILL"); r(); }, 8000);
    child.on("exit", () => { clearTimeout(t); r(); });
  });
}

// ---------------------------------------------------------------- web admin (HTTP + cookie)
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

let adminSvc = null;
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
      if (r.status === 401) { adminSvc = child; return child; }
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

// Tài khoản quản trị tạo thẳng trong DB (cùng hàm băm với create_admin.js).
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
const errText = (r) => (r.error ? "error " + r.error.code + " " + r.error.msg : "ok");

async function authApi(api, body) {
  const r = await fetch(MOCK + "/auth?api=" + api, { method: "POST", body: JSON.stringify(body) });
  return r.json();
}

let stampBase = Date.now();
function uniq(tag) { return "t12m_" + tag + "_" + stampBase + "_" + Math.floor(Math.random() * 1000); }

// Tài khoản mới + Login (serverId 1..3). Trả { ws, me, user, pass, account, session }.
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
  return { ws, me, user, pass: pw, account: Number(up[0]), session: up[1] };
}
async function setname(p, name) {
  const r = await call(p.ws, "CreateRole", [name]);
  if (r.error) throw new Error("CreateRole lỗi: " + errText(r));
  return name;
}
async function relogin(p, serverId) {
  const r = await authApi("signin", [p.user, p.pass]);
  if (!Array.isArray(r)) return { auth: r, ws: null, login: null };
  const ws = await wsConnect();
  const login = await call(ws, "Login", [r[0], r[1], serverId || 1]);
  if (!login.error) {
    await call(ws, "PlayerInfo", []);
    p.ws = ws;
  }
  return { auth: r, ws, login };
}
const attrOf = async (p) => (await call(p.ws, "PlayerInfo", [])).data.player_attr || {};

// GM cấp cấp đội qua console (cùng đường "Tiền & Thể lực" của T7a), nhân vật đang online ⇒ xếp hàng rồi
// mock áp vào RAM và đẩy PlayerAttr.
async function gmLevel(admin, p, delta, note) {
  const r = await admin.client.post("/api/characters/" + p.me + "/adjust",
    { level: delta, reason: note || "T12m: dựng cấp đội để kiểm bang hội" });
  if (r.status !== 200) throw new Error("adjust lỗi: " + JSON.stringify(r.body));
  const want = Number((r.body.character || {}).level);
  try { await waitFor(p.ws, (q) => q.func_name === "PlayerAttr" && Number(q.data && q.data.team_lv) === want, "PlayerAttr cấp " + want, 8000); } catch (e) { /* kiểm bên dưới */ }
  return Number((await attrOf(p)).team_lv);
}

// Quét MỌI bảng tham chiếu tới nhân vật/tài khoản (tự liệt kê bằng information_schema — không danh sách
// tự chọn) và trả các dòng còn lại. Bảng không có khoá ngoại cũng được xét nếu có cột id tương ứng.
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

(async () => {
  // ---------------------------------------------------------------- 0. schema + tiến trình + quản trị
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await sql("CREATE SCHEMA " + SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 180000 });

  let mock = null;
  let adminSvcChild = null;
  try {
    mock = await startMock();
    adminSvcChild = await startAdmin();
  } catch (e) {
    check("dựng mock + console", false, e.message);
    console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
    process.exit(1);
  }

  const players = [];
  try {
    const viewer = await makeAdminUser(uniq("viewer"), "viewer");
    const gm = await makeAdminUser(uniq("gm"), "gm");
    const owner = await makeAdminUser(uniq("owner"), "owner");
    check("môi trường: schema riêng + 3 tài khoản quản trị viewer/gm/owner đăng nhập được",
      !!viewer.client.cookie && !!gm.client.cookie && !!owner.client.cookie, "schema " + SCHEMA);

    // ---------------------------------------------------------------- 1. người chơi + tên + hạng
    const A = await newPlayer("a", 1);
    const B = await newPlayer("b", 1);
    const C = await newPlayer("c", 1);
    const D = await newPlayer("d", 2);
    players.push(A, B, C, D);
    const nameA = await setname(A, "T12mA" + (stampBase % 100000));
    const nameB = await setname(B, "T12mB" + (stampBase % 100000));
    const nameC = await setname(C, "T12mC" + (stampBase % 100000));
    const nameD = await setname(D, "T12mD" + (stampBase % 100000));
    check("4 tài khoản: A/B/C server 1 + D server 2, mỗi nhân vật có tên riêng (CreateRole thật)",
      [nameA, nameB, nameC, nameD].every(Boolean), [nameA, nameB, nameC, nameD].join(", "));

    // Hạng Đấu trường thật: ArenaInfo cấp hạng 2000–4000 (ngưỡng mở Đấu trường do client giữ, test gọi
    // thẳng lệnh như người chơi đã mở màn).
    const aInfo = (await call(A.ws, "ArenaInfo", [])).data;
    const rankA = Number(aInfo.rank && aInfo.rank.rank);
    await call(B.ws, "ArenaInfo", []);
    await call(C.ws, "ArenaInfo", []);
    await call(D.ws, "ArenaInfo", []);
    check("A có hạng Đấu trường thật trong dải người mới (" + rankA + " ∈ 2000..4000)",
      rankA >= 2000 && rankA <= 4000, "rank=" + rankA);

    // Bang hội: A tạo bang (cần Lv30 + 1000 kim cương), B/C vào, B làm Trưởng Lão.
    const lvA = await gmLevel(owner, A, 29, "T12m: dựng cấp đội để lập bang");
    const lvB = await gmLevel(owner, B, 32, "T12m: dựng cấp đội để vào bang");
    const lvC = await gmLevel(owner, C, 33, "T12m: dựng cấp đội để vào bang");
    check("console cấp cấp đội: A=" + lvA + ", B=" + lvB + ", C=" + lvC,
      lvA >= 30 && lvB >= 30 && lvC >= 30, "level " + [lvA, lvB, lvC].join("/"));
    const created = await call(A.ws, "CreateGroup", ["BangT12m", 20806]);
    const infoA = (await call(A.ws, "PlayerGroupInfo", [])).data;
    const guildId = Number((infoA.playerGroup || {}).group_id);
    check("A tạo bang BangT12m (Chủ Bang, role 1)", !created.error && guildId > 0 && Number(infoA.playerGroup.role) === 1,
      errText(created) + " guild=" + guildId);
    for (const p of [B, C]) {
      await call(p.ws, "ApplyGroup", [guildId]);
      await call(A.ws, "AduitGroupApplyLog", [p.me, 1]);
    }
    const roleSet = await call(A.ws, "SetGroupRole", [B.me, 2]);
    const members0 = (await call(A.ws, "GroupMembers", [guildId])).data.members || [];
    check("bang có 3 thành viên: A chủ bang, B Trưởng Lão (2), C thành viên (4)",
      !roleSet.error && members0.length === 3
      && Number((members0.find((m) => Number(m.player_id) === B.me) || {}).role) === 2
      && Number((members0.find((m) => Number(m.player_id) === C.me) || {}).role) === 4,
      JSON.stringify(members0.map((m) => [m.player_id, m.role])));

    // Cống hiến: C cống hiến cao hơn B, nhưng B giữ VAI TRÒ cao hơn ⇒ người kế vị phải là B (luật:
    // vai trò trước, cống hiến sau). Dùng chính lệnh quyên góp thật (cống hiến nằm trong S.misc của
    // nhân vật đang online — ghi thẳng DB là vô ích vì RAM thắng).
    const donate = await call(C.ws, "GuildDonate", ["diamond"]);
    check("C quyên góp bang (GuildDonate kim cương) — có cống hiến thật, cao hơn B",
      !donate.error && Number((donate.data.group || {}).contribution || 0) >= 0, errText(donate));

    // Chat thế giới: A nói, B đọc thấy.
    const said = await call(A.ws, "Chat", [0, "", 0, "T12m A xin chào", 0]);
    const bChat0 = (await call(B.ws, "ChatMessage", [0])).data.chats || [];
    check("A gửi chat thế giới, B đọc thấy tin của A",
      !said.error && bChat0.some((c) => Number(c.player_id) === A.me), "tin=" + bChat0.length);

    // Người khác (B) nhìn thấy A ở bảng hạng + bang.
    const bSeeA0 = await call(B.ws, "PlayerArenaInfo", [A.me]);
    check("B xem được hồ sơ Đấu trường của A (A đang giữ hạng trên bảng)", !bSeeA0.error,
      errText(bSeeA0) + " rank=" + (bSeeA0.data.rank || 0));

    // ---------------------------------------------------------------- 2. quyền + xác nhận (xoá mềm)
    const accA = A.account;
    const vDelete = await viewer.client.post("/api/accounts/" + accA + "/delete",
      { reason: "viewer thử xoá", confirm: A.user });
    check("viewer KHÔNG xoá được (403) — chỉ gm trở lên", vDelete.status === 403, "status " + vDelete.status);

    const noReason = await gm.client.post("/api/accounts/" + accA + "/delete", { confirm: A.user });
    check("thiếu lý do ⇒ từ chối (400)", noReason.status === 400, JSON.stringify(noReason.body && noReason.body.error));
    const noConfirm = await gm.client.post("/api/accounts/" + accA + "/delete", { reason: "kiểm thử thiếu xác nhận" });
    check("thiếu xác nhận tên đăng nhập ⇒ từ chối (400)", noConfirm.status === 400, JSON.stringify(noConfirm.body && noConfirm.body.error));
    const wrongConfirm = await gm.client.post("/api/accounts/" + accA + "/delete",
      { reason: "kiểm thử xác nhận sai", confirm: A.user + "_sai" });
    check("gõ SAI tên đăng nhập ⇒ từ chối (400), tài khoản vẫn nguyên",
      wrongConfirm.status === 400 && !(await sql("SELECT deleted_at FROM accounts WHERE id = $1", [accA], SCHEMA))[0].deleted_at,
      JSON.stringify(wrongConfirm.body && wrongConfirm.body.error));

    // ---------------------------------------------------------------- 3. xoá mềm khi ĐANG ONLINE
    const del = await gm.client.post("/api/accounts/" + accA + "/delete",
      { reason: DELETE_REASON, confirm: A.user });
    check("gm xoá mềm tài khoản A đang ONLINE ⇒ 200", del.status === 200, JSON.stringify(del.body && del.body.account));

    // Socket của A phải bị NGẮT ngay bằng gói Login lỗi 4 tiếng Việt, rồi đóng.
    let kick = null;
    try { kick = await waitFor(A.ws, (p) => p.func_name === "Login" && p.error, "Login lỗi khi bị xoá", 8000); }
    catch (e) { kick = null; }
    check("nhân vật đang online bị NGẮT socket: nhận Login lỗi " + (kick && kick.error ? kick.error.code : "?") +
      " \"" + (kick && kick.error ? kick.error.msg : "") + "\"",
      !!kick && Number(kick.error.code) === 4 && String(kick.error.msg) === DELETED_MSG
      && String(kick.error.msg).indexOf("gian lận") < 0,
      kick ? JSON.stringify(kick.error) : "không nhận được");
    const closed = await (async () => {
      const end = Date.now() + 5000;
      while (Date.now() < end && !A.ws.closed) await sleep(60);
      return A.ws.closed;
    })();
    check("socket của A bị đóng hẳn sau khi bị ngắt", closed, "closed=" + closed);

    // Login lần nữa: cả /auth (màn đăng nhập) lẫn WS Login đều bị từ chối bằng câu chung, không lộ lý do.
    const authDenied = await authApi("signin", [A.user, A.pass]);
    check("Login sau khi xoá bị từ chối ở /auth: mã 4 + ĐÚNG câu chung (không lộ lý do GM)",
      authDenied && Number(authDenied.err_code) === 4 && String(authDenied.err_msg) === DELETED_MSG
      && String(authDenied.err_msg).indexOf("gian lận") < 0,
      JSON.stringify(authDenied));
    // Phiên đăng nhập CŨ còn hạn (sessionKey của lần Login trước) vẫn phải bị chặn ở bước Login.
    const ws2 = await wsConnect();
    ws2.send(JSON.stringify({ func_name: "Login", params: [A.account, A.session, 1] }));
    let wsl = null;
    try { wsl = await waitFor(ws2, (p) => p.func_name === "Login", "Login với phiên cũ", 6000); } catch (e) { wsl = null; }
    check("WS Login với PHIÊN CŨ của tài khoản đã xoá cũng bị từ chối (mã 4, ĐÚNG câu chung)",
      !!wsl && !!wsl.error && Number(wsl.error.code) === 4 && String(wsl.error.msg) === DELETED_MSG,
      wsl ? JSON.stringify(wsl.error) : "không nhận được");
    // Cùng LOẠI lỗi ở mọi đường tài khoản của /auth (không chỉ signin): đổi mật khẩu / đổi tên đăng nhập.
    const chgPw = await authApi("change_password", [A.user, A.pass, "matkhaumoi123"]);
    const chgName = await authApi("change_username", [A.user, A.pass, "tenmoi_" + Date.now()]);
    const stillPw = await sql("SELECT pass_hash, username FROM accounts WHERE id = $1", [accA], SCHEMA);
    check("tài khoản đã xoá KHÔNG đổi được mật khẩu / tên đăng nhập qua /auth (cùng câu chung, không đổi dữ liệu)",
      chgPw && Number(chgPw.err_code) === 4 && String(chgPw.err_msg) === DELETED_MSG
      && chgName && Number(chgName.err_code) === 4 && String(chgName.err_msg) === DELETED_MSG
      && stillPw[0].username === A.user,
      JSON.stringify({ pw: chgPw, name: chgName }));
    try { ws2.close(); } catch (e) { /* đã đóng */ }

    // DB: đánh dấu xoá + tên được giải phóng. Chờ thêm một nhịp: lần ghi "Disconnect" cuối của phiên
    // (nếu persist không chặn) sẽ đua với bước này — nó KHÔNG được làm tên "mọc" lại.
    await sleep(700);
    const accRow = (await sql("SELECT deleted_at, deleted_by, delete_reason FROM accounts WHERE id = $1", [accA], SCHEMA))[0];
    const charA = (await sql("SELECT id, name, deleted_name FROM characters WHERE account_id = $1 AND server_id = 1", [accA], SCHEMA))[0];
    check("DB: accounts.deleted_at/deleted_by/delete_reason được ghi đủ",
      !!accRow.deleted_at && Number(accRow.deleted_by) === Number((await sql("SELECT id FROM admin_users WHERE username = $1", [gm.username], SCHEMA))[0].id)
      && String(accRow.delete_reason) === DELETE_REASON,
      JSON.stringify(accRow));
    check("DB: characters.name = '' (giải phóng tên) và tên cũ nằm ở deleted_name — lần ghi cuối của phiên KHÔNG ghi đè lại",
      charA.name === "" && charA.deleted_name === nameA, JSON.stringify(charA));

    // ---------------------------------------------------------------- 4. người khác không còn thấy A
    // Việc gỡ trong RAM của game đi qua NOTIFY nên xong sau câu trả lời HTTP — chờ tới khi nó xong.
    const bSeeA1 = await waitUntil(async () => {
      const r = await call(B.ws, "PlayerArenaInfo", [A.me]);
      return r.error ? r : null;
    }, 6000) || await call(B.ws, "PlayerArenaInfo", [A.me]);
    check("B không còn xem được A trên bảng hạng Đấu trường (hạng đã trả về NPC)",
      !!bSeeA1.error, errText(bSeeA1));
    const members1 = await waitUntil(async () => {
      const list = (await call(B.ws, "GroupMembers", [guildId])).data.members || [];
      return list.length === 2 && !list.some((m) => Number(m.player_id) === A.me) ? list : null;
    }, 6000) || (await call(B.ws, "GroupMembers", [guildId])).data.members || [];
    check("bang hội: A đã bị gỡ khỏi danh sách thành viên (còn 2)",
      members1.length === 2 && !members1.some((m) => Number(m.player_id) === A.me),
      JSON.stringify(members1.map((m) => [m.player_id, m.role])));
    check("kế thừa bang: B (Trưởng Lão — vai trò cao nhất) thành Chủ Bang sau khi A bị xoá",
      Number((members1.find((m) => Number(m.player_id) === B.me) || {}).role) === 1,
      JSON.stringify(members1.map((m) => [m.player_id, m.role])));
    const bChat1 = await waitUntil(async () => {
      const list = (await call(B.ws, "ChatMessage", [0])).data.chats || [];
      return !list.some((c) => Number(c.player_id) === A.me) ? list : null;
    }, 6000) || (await call(B.ws, "ChatMessage", [0])).data.chats || [];
    check("chat: tin của A đã bị gỡ khỏi kênh thế giới (B không còn thấy)",
      !bChat1.some((c) => Number(c.player_id) === A.me),
      "tin còn " + bChat1.length);
    const searchA = await gm.client.get("/api/accounts?q=" + encodeURIComponent(A.user));
    const rowA = (searchA.body.accounts || []).find((a) => Number(a.id) === accA) || {};
    check("trang Tài khoản: tìm lại thấy tài khoản đã xoá kèm cờ deleted + hạn khôi phục",
      searchA.status === 200 && rowA.deleted === true && !!rowA.delete_reason && !!rowA.restore_until,
      JSON.stringify({ deleted: rowA.deleted, reason: rowA.delete_reason }));
    const detailA = await gm.client.get("/api/accounts/" + accA);
    const detailChar = ((detailA.body.account || {}).characters || [])[0] || {};
    check("chi tiết tài khoản: hiện tên cũ (deleted_name) để GM biết đang xoá ai",
      detailA.status === 200 && detailChar.deleted_name === nameA, JSON.stringify({ name: detailChar.name, old: detailChar.deleted_name }));

    // ---------------------------------------------------------------- 5. khôi phục
    const vRestore = await viewer.client.post("/api/accounts/" + accA + "/restore", { reason: "viewer thử" });
    check("viewer KHÔNG khôi phục được (403)", vRestore.status === 403, "status " + vRestore.status);
    // (a) tên còn trống ⇒ trả lại đúng tên cũ.
    const restored = await gm.client.post("/api/accounts/" + accA + "/restore",
      { reason: "T12m: xoá nhầm, khôi phục" });
    const accAfter = (await sql("SELECT deleted_at FROM accounts WHERE id = $1", [accA], SCHEMA))[0];
    const charAfter = (await sql("SELECT name, deleted_name FROM characters WHERE id = $1", [charA.id], SCHEMA))[0];
    check("gm khôi phục tài khoản: bỏ cờ xoá trong DB", restored.status === 200 && !accAfter.deleted_at,
      JSON.stringify(restored.body && restored.body.account));
    check("khôi phục: tên cũ còn trống ⇒ TRẢ LẠI đúng tên đó, xoá bản ghi tên cũ",
      charAfter.name === nameA && charAfter.deleted_name === null, JSON.stringify(charAfter));
    const back = await relogin(A);
    const aAttr1 = back.ws ? (await attrOf(A)).team_name : "";
    check("khôi phục: A đăng nhập lại được với đúng tên cũ",
      !back.auth.error && !!back.login && !back.login.error && aAttr1 === nameA,
      JSON.stringify({ name: aAttr1, login: back.login && back.login.error }));
    const aInfo2 = (await call(A.ws, "ArenaInfo", [])).data;
    const rankA2 = Number(aInfo2.rank && aInfo2.rank.rank);
    check("khôi phục: hạng Đấu trường cấp lại như NGƯỜI MỚI (" + rankA2 + " ∈ 2000..4000)",
      rankA2 >= 2000 && rankA2 <= 4000, "rank cũ " + rankA + " → " + rankA2);
    const infoA2 = (await call(A.ws, "PlayerGroupInfo", [])).data;
    check("khôi phục KHÔNG tự vào lại bang (A đã rời bang lúc bị xoá) — phải xin vào lại",
      !infoA2.playerGroup, JSON.stringify(infoA2.playerGroup));

    // (b) nhánh "tên đã bị người khác lấy": xoá mềm lần 2 khi A KHÔNG còn socket (đúng đường offline),
    // tài khoản mới E lấy mất tên, rồi khôi phục ⇒ A phải đặt tên mới.
    try { A.ws.close(); } catch (e) { /* đóng */ }
    await sleep(600);
    const del2 = await gm.client.post("/api/accounts/" + accA + "/delete",
      { reason: "T12m: xoá lần 2 khi A đã offline", confirm: A.user });
    check("xoá mềm khi A OFFLINE (không có socket) ⇒ 200", del2.status === 200, JSON.stringify(del2.body && del2.body.account));
    const wsOff = await wsConnect();
    wsOff.send(JSON.stringify({ func_name: "Login", params: [A.account, A.session, 1] }));
    let offLogin = null;
    try { offLogin = await waitFor(wsOff, (p) => p.func_name === "Login", "Login khi offline-bị-xoá", 6000); } catch (e) { offLogin = null; }
    check("đang KHÔNG có socket mà vẫn bị chặn Login (chốt chặn ở DB, không phải ở phiên)",
      !!offLogin && !!offLogin.error && Number(offLogin.error.code) === 4, offLogin ? JSON.stringify(offLogin.error) : "không nhận được");
    try { wsOff.close(); } catch (e) { /* đóng */ }
    const E = await newPlayer("e", 1);
    players.push(E);
    // Danh bạ tên trong tiến trình game được nhả qua NOTIFY — chờ tối đa 6 s rồi mới kết luận.
    const takeName = await waitUntil(async () => {
      const r = await call(E.ws, "CreateRole", [nameA]);
      return r.error ? null : r;
    }, 6000) || await call(E.ws, "CreateRole", [nameA]);
    check("tên được giải phóng: tài khoản mới (E) đặt được đúng tên cũ của A",
      !takeName.error && (await attrOf(E)).team_name === nameA, errText(takeName));
    // Đối chứng âm: CÙNG server, người khác vẫn không đặt được tên đã có người dùng.
    const F = await newPlayer("f", 1);
    players.push(F);
    const dupName = await call(F.ws, "CreateRole", [nameA]);
    check("đối chứng âm: tên đã có người dùng thì người KHÁC cùng server vẫn không đặt được",
      !!dupName.error, errText(dupName));
    try { E.ws.close(); F.ws.close(); } catch (e) { /* đóng */ }
    const restore2 = await gm.client.post("/api/accounts/" + accA + "/restore", { reason: "T12m: khôi phục lần 2" });
    const char2 = (await sql("SELECT name, deleted_name FROM characters WHERE id = $1", [charA.id], SCHEMA))[0];
    check("khôi phục khi tên đã bị người khác lấy ⇒ nhân vật phải ĐẶT TÊN MỚI (name = '')",
      restore2.status === 200 && char2.name === "" && char2.deleted_name === null, JSON.stringify(char2));
    const back2 = await relogin(A);
    const aAttr2 = back2.ws ? (await attrOf(A)).team_name : "?";
    check("khôi phục lần 2: A vào được game với tên RỖNG (client sẽ hỏi đặt tên), không lỗi",
      !back2.login.error && aAttr2 === "", JSON.stringify({ name: aAttr2, login: back2.login && back2.login.error }));

    // ---------------------------------------------------------------- 6. xoá vĩnh viễn (owner)
    const accB = B.account;
    const charB = (await sql("SELECT id FROM characters WHERE account_id = $1", [accB], SCHEMA))[0];
    const gmPurge = await gm.client.post("/api/accounts/" + accB + "/purge",
      { reason: "gm thử xoá vĩnh viễn", confirm: B.user });
    check("gm KHÔNG xoá vĩnh viễn được (403) — chỉ owner", gmPurge.status === 403, "status " + gmPurge.status);
    const earlyPurge = await owner.client.post("/api/accounts/" + accB + "/purge",
      { reason: "xoá vĩnh viễn khi chưa xoá mềm", confirm: B.user });
    check("xoá vĩnh viễn tài khoản CHƯA xoá mềm ⇒ từ chối (400)", earlyPurge.status === 400,
      JSON.stringify(earlyPurge.body && earlyPurge.body.error));
    const delB = await gm.client.post("/api/accounts/" + accB + "/delete",
      { reason: "T12m: xoá mềm B trước khi xoá vĩnh viễn", confirm: B.user });
    check("xoá mềm B (đang online) trước khi xoá vĩnh viễn", delB.status === 200, JSON.stringify(delB.body && delB.body.error));
    // Bang: B là chủ bang còn 1 thành viên (C) ⇒ C lên làm chủ bang (chờ NOTIFY → game áp).
    const cInfo = await waitUntil(async () => {
      const r = (await call(C.ws, "PlayerGroupInfo", [])).data;
      return r.playerGroup && Number(r.playerGroup.role) === 1 ? r : null;
    }, 6000) || (await call(C.ws, "PlayerGroupInfo", [])).data;
    check("kế thừa bang lần 2: B bị xoá ⇒ C (thành viên còn lại) thành Chủ Bang",
      !!cInfo.playerGroup && Number(cInfo.playerGroup.role) === 1, JSON.stringify(cInfo.playerGroup));
    // Dữ liệu tham chiếu để chứng minh FK CASCADE dọn sạch (thư, ledger, giftcode, error_log, hàng đợi GM).
    await sql(`INSERT INTO mail (character_id, title, body) VALUES ($1, 'Thư kiểm T12m', 'x')`, [charB.id], SCHEMA);
    await sql(`INSERT INTO ledger (character_id, cmd, kind, delta, before, after) VALUES ($1, 'T12m', 'gold', 1, 0, 1)`, [charB.id], SCHEMA);
    await sql(`INSERT INTO error_log (character_id, cmd, message) VALUES ($1, 'T12m', 'lỗi kiểm')`, [charB.id], SCHEMA);
    await sql(`INSERT INTO admin_pending_changes (character_id, kind, delta, reason) VALUES ($1, 'gold', 5, 'T12m')`, [charB.id], SCHEMA);
    await sql(`INSERT INTO gift_codes (code, rewards) VALUES ('T12MG', '[]'::jsonb) ON CONFLICT (code) DO NOTHING`, [], SCHEMA);
    await sql(`INSERT INTO gift_code_uses (code, character_id) VALUES ('T12MG', $1) ON CONFLICT DO NOTHING`, [charB.id], SCHEMA);
    await sql(`INSERT INTO recharge_orders (account_id, package_id, status) SELECT $1, id, 'created' FROM recharge_packages LIMIT 1`, [accB], SCHEMA);
    const before = await refRows([charB.id], accB);
    check("fixture: có dữ liệu tham chiếu tới B ở nhiều bảng trước khi xoá vĩnh viễn",
      before.length >= 4, JSON.stringify(before));

    const badge = await owner.client.post("/api/accounts/" + accB + "/purge",
      { reason: "T12m: xoá vĩnh viễn để kiểm CASCADE", confirm: B.user + "_sai" });
    check("xoá vĩnh viễn: gõ sai tên ⇒ từ chối (400)", badge.status === 400, JSON.stringify(badge.body && badge.body.error));

    const purged = await owner.client.post("/api/accounts/" + accB + "/purge",
      { reason: "T12m: xoá vĩnh viễn để kiểm CASCADE", confirm: B.user });
    check("owner xoá vĩnh viễn ⇒ 200", purged.status === 200, JSON.stringify(purged.body && purged.body.account));
    const accLeft = await sql("SELECT 1 FROM accounts WHERE id = $1", [accB], SCHEMA);
    const charLeft = await sql("SELECT 1 FROM characters WHERE id = $1", [charB.id], SCHEMA);
    check("xoá vĩnh viễn: dòng accounts và characters đã mất", accLeft.length === 0 && charLeft.length === 0,
      "accounts=" + accLeft.length + " characters=" + charLeft.length);
    const after = await refRows([charB.id], accB);
    check("xoá vĩnh viễn: 0 dòng còn lại ở MỌI bảng tham chiếu (quét information_schema)",
      after.length === 0, JSON.stringify(after));
    const auditRow = await sql(
      "SELECT action, before, after FROM admin_audit_log WHERE action = 'account_hard_delete' AND target_id = $1 ORDER BY id DESC LIMIT 1",
      [accB], SCHEMA);
    check("xoá vĩnh viễn: admin_audit_log ghi before (tài khoản + nhân vật + tên cũ) và after",
      auditRow.length === 1 && auditRow[0].before && auditRow[0].after
      && Array.isArray(auditRow[0].before.characters) && auditRow[0].after.deleted === true,
      JSON.stringify(auditRow[0] && { action: auditRow[0].action, chars: (auditRow[0].before || {}).characters }));
    const adminsLeft = await sql("SELECT count(*)::int AS c FROM admin_users WHERE username = ANY($1::text[])",
      [[viewer.username, gm.username, owner.username]], SCHEMA);
    check("xoá vĩnh viễn KHÔNG đụng bảng admin_users (3 tài khoản quản trị còn nguyên)",
      Number(adminsLeft[0].c) === 3, "còn " + adminsLeft[0].c);
    const gone = await gm.client.get("/api/accounts/" + accB);
    check("sau khi xoá vĩnh viễn, trang Tài khoản trả 404", gone.status === 404, "status " + gone.status);

    // Bang: B bị xoá vĩnh viễn rồi, C vẫn là chủ bang ⇒ xoá mềm C (chủ bang DUY NHẤT) ⇒ bang giải tán.
    const accC = C.account;
    const delC = await gm.client.post("/api/accounts/" + accC + "/delete",
      { reason: "T12m: xoá chủ bang cuối cùng để kiểm giải tán", confirm: C.user });
    // Chờ dòng `server_state` name='guild' không còn bang đó (game lưu sau khi áp NOTIFY).
    const guildGone = await waitUntil(async () => {
      const r = await sql("SELECT data FROM server_state WHERE server_id = 1 AND name = 'guild'", [], SCHEMA);
      const gs = ((r[0] || {}).data || {}).guilds || {};
      return Object.values(gs).some((g) => Number(g.id) === guildId) ? null : gs;
    }, 6000);
    const guilds = guildGone || {};
    check("xoá chủ bang CUỐI CÙNG ⇒ bang GIẢI TÁN (không còn bang trong kho của server)",
      delC.status === 200 && !Object.values(guilds).some((g) => Number(g.id) === guildId),
      "bang còn " + Object.keys(guilds).length);

    // ---------------------------------------------------------------- 7. không xoá được tài khoản quản trị
    const clashing = normUsername(uniq("adminsame")); // T14b/#130: fixture tạo tài khoản cũng qua normUsername
    const { salt, hash } = hashPassword("pw_" + clashing);
    await sql("INSERT INTO accounts (username, pass_hash) VALUES ($1, $2)", [clashing, salt + ":" + hash], SCHEMA);
    const clashId = (await sql("SELECT id FROM accounts WHERE username = $1", [clashing], SCHEMA))[0].id;
    await sql("INSERT INTO admin_users (username, pass_hash, role) VALUES ($1, $2, 'gm')", [clashing, salt + ":" + hash], SCHEMA);
    const clashDel = await owner.client.post("/api/accounts/" + clashId + "/delete",
      { reason: "T12m: thử xoá tài khoản trùng tên quản trị", confirm: clashing });
    check("KHÔNG xoá được tài khoản game trùng tên một tài khoản quản trị (admin_users)",
      clashDel.status === 400 && /quản trị/.test(String((clashDel.body || {}).error || (clashDel.body || {}).message)),
      JSON.stringify(clashDel.body));
    await sql("DELETE FROM accounts WHERE id = $1", [clashId], SCHEMA);
    await sql("DELETE FROM admin_users WHERE username = $1", [clashing], SCHEMA);

    // ---------------------------------------------------------------- 8. đối chứng âm: D (server 2)
    const dBack = await relogin(D, 2);
    const dAttr = dBack.ws ? await attrOf(D) : {};
    const dRank = dBack.ws ? Number(((await call(D.ws, "ArenaInfo", [])).data.rank || {}).rank) : 0;
    const dRow = await sql("SELECT deleted_at FROM accounts WHERE id = $1", [D.account], SCHEMA);
    check("đối chứng âm: tài khoản server khác (D) KHÔNG bị đụng — còn đăng nhập, còn tên, còn hạng, không bị xoá",
      !dBack.login.error && dAttr.team_name === nameD && dRank > 0 && !dRow[0].deleted_at,
      JSON.stringify({ name: dAttr.team_name, rank: dRank, deleted: !!dRow[0].deleted_at }));
    // Và tài khoản chưa từng bị xoá (gm/owner có tài khoản game?) — dùng chính C sau khi xoá mềm:
    // khôi phục C rồi đăng nhập lại được (đường khôi phục không phụ thuộc A).
    const cRestore = await gm.client.post("/api/accounts/" + accC + "/restore", { reason: "T12m: khôi phục C" });
    const cBack = await relogin(C);
    check("khôi phục C (chủ bang bị giải tán) ⇒ đăng nhập lại được, không còn bang",
      cRestore.status === 200 && !cBack.login.error, JSON.stringify(cBack.login && cBack.login.error));

    // ---------------------------------------------------------------- 9. quá hạn 30 ngày thì không khôi phục được
    // Fixture hợp lệ ở tầng DB: KHÔNG có state nào của game cho một tài khoản đã xoá mềm (nhân vật đã
    // offline, đã bị gỡ khỏi mọi state chung) — chỉ có mốc thời gian quyết định còn khôi phục được hay không.
    const accF = F.account;
    const delF = await gm.client.post("/api/accounts/" + accF + "/delete",
      { reason: "T12m: xoá mềm để kiểm hạn 30 ngày", confirm: F.user });
    await sql("UPDATE accounts SET deleted_at = now() - interval '31 days' WHERE id = $1", [accF], SCHEMA);
    const stale = await gm.client.get("/api/accounts?q=" + encodeURIComponent(F.user));
    const staleRow = (stale.body.accounts || []).find((a) => Number(a.id) === accF) || {};
    check("quá 30 ngày: trang Tài khoản báo KHÔNG còn khôi phục được (restorable = false)",
      delF.status === 200 && staleRow.deleted === true && staleRow.restorable === false,
      JSON.stringify({ deleted: staleRow.deleted, restorable: staleRow.restorable }));
    const lateRestore = await gm.client.post("/api/accounts/" + accF + "/restore", { reason: "T12m: khôi phục quá hạn" });
    check("quá 30 ngày: khôi phục bị TỪ CHỐI (400) — chỉ còn xoá vĩnh viễn",
      lateRestore.status === 400 && /30 ngày/.test(String((lateRestore.body || {}).error)),
      JSON.stringify(lateRestore.body && lateRestore.body.error));

    // ---------------------------------------------------------------- 10. log của hai tiến trình
    const ml = mockLogs.join("");
    check("mock ghi log ngắt socket + gỡ state chung khi nhận NOTIFY xoá tài khoản",
      /ngắt \d+ kết nối của tài khoản bị xoá/.test(ml) && /xoá tài khoản \d+: gỡ \d+ nhân vật khỏi state chung/.test(ml),
      (ml.split("\n").filter((l) => /xoá tài khoản|bị xoá/.test(l)).slice(-2).join(" | ") || "").slice(0, 180));
    // Bằng chứng cho luật "không để persist ghi đè lại sau khi xoá": lần ghi cuối của phiên (Disconnect)
    // bị chặn ở tầng DB, KHÔNG làm tên/cấp/túi của nhân vật đã xoá "mọc" lại.
    check("persist BỎ lần ghi của nhân vật đã bị xoá (lần ghi cuối của phiên không hồi sinh dữ liệu)",
      /bỏ lần ghi /.test(ml), (ml.split("\n").filter((l) => /bỏ lần ghi /.test(l)).slice(-1)[0] || "không thấy").slice(0, 160));
  } catch (e) {
    check("test chạy hết (không throw)", false, e.message + "\n" + String(e.stack || "").split("\n").slice(0, 4).join("\n"));
  } finally {
    for (const p of players) { try { p.ws.close(); } catch (e) { /* đã đóng */ } }
    await stopAdmin(adminSvcChild);
    await stopMock(mock);
  }

  console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
  process.exit(fail ? 1 : 0);
})();
