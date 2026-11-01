// T7c — GM sửa nhân vật NGAY TRÊN trang Tài khoản: thêm/bớt vật phẩm, thuật, trang bị, thêm ninja.
//   online : POST /api/characters/:id/bag -> game áp bằng hàm của nó -> client nhận push Item/Equip/Hero,
//            DB + ledger đổi, hàng đợi = applied; trừ quá số đang có -> rejected (có lý do), túi không đổi;
//   offline: thay đổi nằm "Chờ áp" ở thẻ nhân vật -> đăng nhập lại thì nhận (push NinjaTool, data.tools);
//   API tự kiểm: id không có trong config, ninja delta ≠ 1, thiếu lý do -> 400; chi tiết tài khoản hiện
//   thuật có tên + cờ online + danh sách chờ.
// Cách chạy: PGDATABASE=ninja_test node work/tools/tests/t7c_bag.js (cổng/schema theo work/tools/ports.js)
const path = require("path");
const { spawn } = require("child_process");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const { Client: PgClient } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../server/db/config"));
const PORTS = require(path.join(__dirname, "../ports"));

// Cổng + schema suy ra từ MOCK_PORT của job (work/tools/ports.js), không hard-code: nhiều job chạy
// song song, mỗi job một cổng/schema.
const SCHEMA = PORTS.schema("t7c", process.env.T7C_SCHEMA);
const MOCK_PORT = PORTS.mockPort(11, "T7C_MOCK_PORT");
const ADMIN_PORT = PORTS.adminPort(11, "T7C_ADMIN_PORT");
const MOCK = "http://127.0.0.1:" + MOCK_PORT;
const ADMIN = "http://127.0.0.1:" + ADMIN_PORT;
const SERVER = path.join(__dirname, "../../server");
const ADMIN_DIR = path.join(__dirname, "../../admin");
const PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) { pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { fail += 1; console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
  return !!cond;
}

function pg(schema) {
  const cfg = {
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: dbcfg.cfg.PGDATABASE, user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
  };
  if (schema) cfg.options = "-c search_path=" + schema + ",public";
  return new PgClient(cfg);
}

async function sql(text, params, schema) {
  const c = pg(schema);
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}

function env(extra) {
  return Object.assign({}, process.env, { PGDATABASE: process.env.PGDATABASE || "ninja_test", PGOPTIONS }, extra);
}

async function startMock() {
  const logs = [];
  const child = spawn(process.execPath, [path.join(SERVER, "index.js")], {
    // MOCK_RESET=0: test tự quản dữ liệu của mình (reset.sh của regress sẽ xoá sạch schema khi restart).
    env: env({ MOCK_PORT: String(MOCK_PORT), MOCK_TEST: "1", MOCK_RESET: "0" }), stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (c) => logs.push(String(c)));
  child.stderr.on("data", (c) => logs.push(String(c)));
  for (let i = 0; i < 150; i += 1) {
    await sleep(100);
    try {
      const r = await fetch(MOCK + "/auth?api=get_server_list", { method: "POST", body: "[]" });
      if (r.ok) return { child, logs };
    } catch (e) { /* chưa lên */ }
  }
  throw new Error("mock không lên ở " + MOCK_PORT + ":\n" + logs.join("").slice(-800));
}

async function stopMock(mock) {
  if (!mock) return;
  try { await fetch(MOCK + "/__shutdown"); } catch (e) { /* không cần */ }
  await new Promise((r) => {
    const t = setTimeout(() => { mock.child.kill("SIGKILL"); r(); }, 4000);
    mock.child.on("exit", () => { clearTimeout(t); r(); });
  });
}

async function startAdmin() {
  const logs = [];
  const child = spawn(process.execPath, [path.join(ADMIN_DIR, "server.js")], {
    // Cửa sổ "vừa Login" của lib/online.js mặc định 60 s: rút còn 1 s để test đi đúng nhánh offline.
    env: env({ ADMIN_PORT: String(ADMIN_PORT), ADMIN_LOGIN_RACE_SEC: "1" }), stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (c) => logs.push(String(c)));
  child.stderr.on("data", (c) => logs.push(String(c)));
  for (let i = 0; i < 150; i += 1) {
    await sleep(100);
    try { if ((await fetch(ADMIN + "/api/me")).status === 401) return { child, logs }; } catch (e) { /* chưa lên */ }
  }
  throw new Error("admin console không lên ở " + ADMIN_PORT + ":\n" + logs.join("").slice(-800));
}

function wsConnect() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket("ws://127.0.0.1:" + MOCK_PORT + "/rpc");
    ws.messages = [];
    ws.closed = false;
    ws.on("message", (raw) => { try { ws.messages.push(JSON.parse(raw.toString())); } catch (e) { /* bỏ */ } });
    ws.on("close", () => { ws.closed = true; });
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
    await sleep(80);
  }
  throw new Error("không nhận được " + label + " trong " + (ms || 6000) + "ms");
}

function rpc(ws, func_name, params) {
  ws.send(JSON.stringify({ func_name, params: params || [] }));
  return waitFor(ws, (p) => p.func_name === func_name, "reply " + func_name, 8000);
}

class Api {
  constructor() { this.cookie = ""; }
  async call(method, p, body) {
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (this.cookie) headers.Cookie = this.cookie;
    const res = await fetch(ADMIN + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const c of sc) { const first = String(c).split(";")[0]; if (first.startsWith("ninja_admin_session=")) this.cookie = first; }
    let json = null;
    try { json = await res.json(); } catch (e) { json = null; }
    return { status: res.status, body: json };
  }
  get(p) { return this.call("GET", p); }
  post(p, b) { return this.call("POST", p, b || {}); }
}


async function waitSql(text, params, pred, ms) {
  const end = Date.now() + (ms || 6000);
  let rows = [];
  while (Date.now() < end) {
    rows = await sql(text, params, SCHEMA);
    if (pred(rows)) return rows;
    await sleep(100);
  }
  return rows;
}

(async () => {
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await sql("CREATE SCHEMA " + SCHEMA);
  const { execFileSync } = require("child_process");
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 120000 });
  const adminUser = "t7c_bag_owner";
  const adminPass = "bag-test-1234";
  execFileSync(process.execPath, [path.join(ADMIN_DIR, "create_admin.js"), adminUser, "owner"], {
    env: env({ ADMIN_PASSWORD: adminPass }), encoding: "utf8", timeout: 60000,
  });
  const mock = await startMock();
  const adminSvc = await startAdmin();
  let ws = null;
  try {
    const api = new Api();
    check("đăng nhập console", (await api.post("/api/login", { username: adminUser, password: adminPass })).status === 200);

    const username = "t7c_bag_" + Date.now();
    const password = "pw_bag_1234";
    const reg = await (await fetch(MOCK + "/auth?api=signup", { method: "POST", body: JSON.stringify([username, password]) })).json();
    const accountId = Number(reg[0]);
    ws = await wsConnect();
    ws.send(JSON.stringify({ func_name: "Login", params: [accountId, reg[1], 1] }));
    const login = await waitFor(ws, (p) => p.func_name === "Login", "reply Login");
    const charId = Number(login.data && login.data.player_id);
    check("người chơi vào game", charId > 0, "player_id=" + charId);
    await rpc(ws, "PlayerInfo", []);

    // ---- tên đăng nhập: cắt khoảng trắng 2 đầu, cấm khoảng trắng giữa (Enter trên điện thoại từng lưu "abc\n") ----
    const tu = "t7c_trim_" + Date.now().toString(36);
    const regT = await (await fetch(MOCK + "/auth?api=signup", { method: "POST", body: JSON.stringify(["  " + tu + "\n", "pw_trim_1234"]) })).json();
    const rowT = await sql("SELECT username FROM accounts WHERE id = $1", [Number(regT[0])], SCHEMA);
    check("đăng ký với khoảng trắng/xuống dòng 2 đầu -> lưu tên đã cắt", rowT[0] && rowT[0].username === tu, JSON.stringify(rowT[0]));
    const inT = await (await fetch(MOCK + "/auth?api=signin", { method: "POST", body: JSON.stringify([tu, "pw_trim_1234"]) })).json();
    check("đăng nhập bằng tên đã cắt được", Array.isArray(inT) && Number(inT[0]) === Number(regT[0]), JSON.stringify(inT).slice(0, 80));
    const regS = await (await fetch(MOCK + "/auth?api=signup", { method: "POST", body: JSON.stringify(["ab cd" + Date.now(), "pw_trim_1234"]) })).json();
    check("tên có khoảng trắng ở giữa bị từ chối", regS && regS.err_code === 1 && /khoảng trắng/.test(regS.err_msg || ""), JSON.stringify(regS));

    // ---- danh mục ----
    const cat = await api.get("/api/catalog?kind=hero&q=lee");
    check("danh mục ninja tìm được Rock Lee", cat.status === 200 && cat.body.rows.some((r) => r.id === 10070), JSON.stringify(cat.body).slice(0, 120));
    const catEq = await api.get("/api/catalog?kind=equip&q=20001");
    check("danh mục thuật tìm theo id (20001 Biến Thân)", catEq.status === 200 && catEq.body.rows.some((r) => r.id === 20001));

    // ---- chi tiết tài khoản: thuật có tên, cờ online ----
    let det = await api.get("/api/accounts/" + accountId);
    let c0 = det.body.account.characters[0];
    check("chi tiết tài khoản: nhân vật đang online", c0.online === true);
    check("chi tiết tài khoản: thuật có tên (không chỉ id)", (c0.equips || []).length > 0 && c0.equips.every((e) => e.name && !/^Trang bị #/.test(e.name)),
      JSON.stringify((c0.equips || []).slice(0, 2)));

    // ---- online: thêm vật phẩm ----
    const itemId = 10010;
    const itemBefore = Number(((await sql("SELECT amount FROM character_items WHERE character_id=$1 AND item_id=$2", [charId, itemId], SCHEMA))[0] || {}).amount || 0);
    ws.messages.length = 0;
    const add = await api.post("/api/characters/" + charId + "/bag", { kind: "item", ref_id: itemId, delta: 5, reason: "Quà sự kiện thử" });
    check("thêm 5 vật phẩm cho người online -> 200, mode=queued", add.status === 200 && add.body.mode === "queued", JSON.stringify(add.body).slice(0, 160));
    const pItem = await waitFor(ws, (p) => p.func_name === "Item" && p.data && p.data.item && p.data.item.item_id === itemId, "push Item");
    check("client nhận push Item với số mới", pItem.data.item.amount === itemBefore + 5, itemBefore + " -> " + pItem.data.item.amount);
    let rows = await waitSql("SELECT amount FROM character_items WHERE character_id=$1 AND item_id=$2", [charId, itemId], (r) => r[0] && Number(r[0].amount) === itemBefore + 5);
    check("DB character_items = cũ + 5", rows[0] && Number(rows[0].amount) === itemBefore + 5, JSON.stringify(rows[0]));
    rows = await waitSql("SELECT status FROM admin_pending_changes WHERE id=$1", [add.body.change.pending_id], (r) => r[0] && r[0].status === "applied");
    check("hàng đợi = applied", rows[0] && rows[0].status === "applied");
    rows = await waitSql("SELECT source, admin_id FROM ledger WHERE character_id=$1 AND cmd='admin_adjust' AND kind='item' ORDER BY id DESC LIMIT 1", [charId], (r) => r.length > 0);
    check("ledger có dòng item source='admin' + admin_id", rows[0] && rows[0].source === "admin" && Number(rows[0].admin_id) > 0, JSON.stringify(rows[0]));

    // ---- online: bớt thuật ----
    const eqBefore = Number(((await sql("SELECT amount FROM character_equips WHERE character_id=$1 AND equip_id=20001", [charId], SCHEMA))[0] || {}).amount || 0);
    ws.messages.length = 0;
    const sub = await api.post("/api/characters/" + charId + "/bag", { kind: "equip", ref_id: 20001, delta: -3, reason: "Thu hồi đồ lỗi" });
    check("bớt 3 thuật Biến Thân -> 200", sub.status === 200, JSON.stringify(sub.body).slice(0, 120));
    const pEq = await waitFor(ws, (p) => p.func_name === "Equip" && p.data && p.data.equip && p.data.equip.equip_id === 20001, "push Equip");
    check("client nhận push Equip = cũ − 3", pEq.data.equip.amount === eqBefore - 3, eqBefore + " -> " + pEq.data.equip.amount);

    // ---- online: trừ quá số đang có -> rejected, túi không đổi ----
    const over = await api.post("/api/characters/" + charId + "/bag", { kind: "item", ref_id: itemId, delta: -999999, reason: "Thử trừ quá" });
    rows = await waitSql("SELECT status, error FROM admin_pending_changes WHERE id=$1", [over.body.change.pending_id], (r) => r[0] && r[0].status !== "pending");
    check("trừ quá số đang có -> hàng đợi rejected kèm lý do", rows[0] && rows[0].status === "rejected" && /chỉ còn/.test(rows[0].error || ""), JSON.stringify(rows[0]));
    rows = await sql("SELECT amount FROM character_items WHERE character_id=$1 AND item_id=$2", [charId, itemId], SCHEMA);
    check("túi không đổi sau lệnh bị từ chối", Number(rows[0].amount) === itemBefore + 5);

    // ---- online: thêm ninja ----
    ws.messages.length = 0;
    const hero = await api.post("/api/characters/" + charId + "/bag", { kind: "hero", ref_id: 10020, delta: 1, reason: "Tặng Naruto" });
    check("thêm ninja Naruto -> 200", hero.status === 200, JSON.stringify(hero.body).slice(0, 120));
    const pHero = await waitFor(ws, (p) => (p.func_name === "Hero" && p.data && p.data.hero && Number(p.data.hero.hero_id || p.data.hero.id) === 10020) || p.func_name === "Hero2Soul", "push Hero");
    check("client nhận push Hero (hoặc đổi hồn nếu đã có)", !!pHero, pHero.func_name);
    rows = await waitSql("SELECT 1 FROM character_heroes WHERE character_id=$1 AND hero_id=10020", [charId], (r) => r.length > 0);
    check("DB character_heroes có Naruto", rows.length === 1);

    // ---- API tự kiểm ----
    const bad1 = await api.post("/api/characters/" + charId + "/bag", { kind: "item", ref_id: 987654321, delta: 1, reason: "id lạ" });
    check("id không có trong config -> 400", bad1.status === 400, JSON.stringify(bad1.body));
    const bad2 = await api.post("/api/characters/" + charId + "/bag", { kind: "hero", ref_id: 10020, delta: 2, reason: "hai con" });
    check("ninja delta 2 -> 400", bad2.status === 400);
    const bad3 = await api.post("/api/characters/" + charId + "/bag", { kind: "item", ref_id: itemId, delta: 1, reason: "" });
    check("thiếu lý do -> 400", bad3.status === 400);

    // ---- offline: chờ áp, đăng nhập lại thì nhận ----
    try { ws.close(); } catch (e) { /* đã đóng */ }
    ws = null;
    await waitSql("SELECT online_at FROM characters WHERE id=$1", [charId], (r) => r[0] && !r[0].online_at, 6000);
    await sleep(1500);   // qua cửa sổ "vừa Login" (ADMIN_LOGIN_RACE_SEC=1)
    const off = await api.post("/api/characters/" + charId + "/bag", { kind: "tool", ref_id: 100001, delta: 2, reason: "Quà offline" });
    check("thêm trang bị cho người offline -> mode=on-login", off.status === 200 && off.body.mode === "on-login", JSON.stringify(off.body).slice(0, 140));
    det = await api.get("/api/accounts/" + accountId);
    c0 = det.body.account.characters[0];
    check("thẻ nhân vật hiện thay đổi 'Chờ áp'", (c0.pending || []).some((p) => p.id === off.body.change.pending_id && p.status === "pending"), JSON.stringify(c0.pending));
    ws = await wsConnect();
    const signin = await (await fetch(MOCK + "/auth?api=signin", { method: "POST", body: JSON.stringify([username, password]) })).json();
    ws.send(JSON.stringify({ func_name: "Login", params: [Number(signin[0]), signin[1], 1] }));
    await waitFor(ws, (p) => p.func_name === "Login", "reply Login lần 2");
    rows = await waitSql("SELECT status FROM admin_pending_changes WHERE id=$1", [off.body.change.pending_id], (r) => r[0] && r[0].status === "applied", 8000);
    check("đăng nhập lại -> thay đổi chờ được áp", rows[0] && rows[0].status === "applied", JSON.stringify(rows[0]));
    rows = await waitSql("SELECT data->'tools'->>'100001' AS n FROM characters WHERE id=$1", [charId], (r) => r[0] && Number(r[0].n) === 2, 8000);
    check("DB data.tools có trang bị 100001 ×2", rows[0] && Number(rows[0].n) === 2, JSON.stringify(rows[0]));
  } catch (e) {
    check("test chạy hết (không throw)", false, e.message);
  } finally {
    if (ws) { try { ws.close(); } catch (e) { /* ignore */ } }
    await stopMock(mock);
    adminSvc.child.kill("SIGTERM");
    await new Promise((r) => { const t = setTimeout(() => { adminSvc.child.kill("SIGKILL"); r(); }, 3000); adminSvc.child.on("exit", () => { clearTimeout(t); r(); }); });
    await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  }
  console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
  process.exit(fail ? 1 : 0);
})();
