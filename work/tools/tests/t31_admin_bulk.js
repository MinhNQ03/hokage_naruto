// T31 (#176) — buff HÀNG LOẠT + thông số server (tunables) qua console admin.
//
// Kiểm:
//   1. buff 3 nhân vật CÙNG LÚC (1 online qua WS, 2 offline): vàng/KC/thể lực/VIP/điểm kỹ năng + 5 loại
//      vật phẩm ⇒ túi, ledger source='admin', audit từng người + 1 dòng tổng (batch id) đúng từng người;
//      người ONLINE thấy push PlayerAttr + Item, không cần đăng nhập lại;
//   2. chế độ "TẤT CẢ nhân vật của server X": gm bị chặn (403), owner phải gõ lại đúng tên server;
//   3. giới hạn gm tối đa 200 nhân vật/lần (chặn ở 201), owner chạy theo lô 50 có tiến độ;
//   4. tunables: đổi giây hồi thể lực ⇒ MOCK đang chạy (không restart) áp giá trị mới ngay;
//      đặt lại mặc định ⇒ về số cũ; giá trị ngoài min/max bị chặn; audit + lý do bắt buộc.
//
// Cách chạy: PGDATABASE=ninja_test node work/tools/tests/t31_admin_bulk.js
// Cô lập: schema t<MOCK_PORT>_t31, mock = MOCK_PORT+106, console = MOCK_PORT+206 (work/tools/ports.js).
// Script tự DROP schema khi xong.
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const { Client: PgClient, Pool: PgPool } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../server/db/config"));
const PORTS = require(path.join(__dirname, "../ports"));
// T14b: mọi chỗ ghi accounts.username đi qua MỘT hàm chuẩn hoá của game (kể cả fixture của test).
const { normUsername } = require(path.join(__dirname, "../../server/db/accounts"));

const SCHEMA = PORTS.schema("t31", process.env.T31_SCHEMA);
const MOCK_PORT = PORTS.mockPort(6, "T31_MOCK_PORT");
const ADMIN_PORT = PORTS.adminPort(6, "T31_ADMIN_PORT");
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
    database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
  };
  if (schema) cfg.options = "-c search_path=" + schema + ",public";
  return new PgClient(cfg);
}

async function sql(text, params, schema) {
  const c = pg(schema);
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}

function poolFor(schema) {
  return new PgPool({
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
    options: "-c search_path=" + schema + ",public", max: 4,
  });
}

function env(extra) {
  return Object.assign({}, process.env, { PGDATABASE: PORTS.testDatabase(), PGOPTIONS }, extra);
}

async function startMock() {
  const logs = [];
  const child = spawn(process.execPath, [path.join(SERVER, "index.js")], {
    env: env({ MOCK_PORT: String(MOCK_PORT), MOCK_TEST: "1", MOCK_RESET: "0" }), stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (c) => logs.push(String(c)));
  child.stderr.on("data", (c) => logs.push(String(c)));
  for (let i = 0; i < 200; i += 1) {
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
    env: env({ ADMIN_PORT: String(ADMIN_PORT) }), stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (c) => logs.push(String(c)));
  child.stderr.on("data", (c) => logs.push(String(c)));
  for (let i = 0; i < 200; i += 1) {
    await sleep(100);
    try { if ((await fetch(ADMIN + "/api/me")).status === 401) return { child, logs }; } catch (e) { /* chưa lên */ }
  }
  throw new Error("admin console không lên ở " + ADMIN_PORT + ":\n" + logs.join("").slice(-800));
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
    await sleep(80);
  }
  throw new Error("không nhận được " + label + " trong " + (ms || 8000) + "ms");
}

function rpc(ws, func_name, params) {
  ws.send(JSON.stringify({ func_name, params: params || [] }));
  return waitFor(ws, (p) => p.func_name === func_name, "reply " + func_name, 8000);
}

// Push từ server (không phải reply lệnh): PlayerAttr / Item.
function waitPush(ws, func_name, ms) {
  return waitFor(ws, (p) => p.func_name === func_name, "push " + func_name, ms || 8000);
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

const ITEMS = [
  { kind: "item", ref_id: 10020, delta: 50 },
  { kind: "item", ref_id: 10030, delta: 50 },
  { kind: "item", ref_id: 10210, delta: 100 },
  { kind: "item", ref_id: 40010, delta: 50 },
  { kind: "item", ref_id: 60010, delta: 100 },
];
const FIELDS = { gold: 5000, stone: 100, sp: 50, vip: 1, skill: 20 };

(async () => {
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await sql("CREATE SCHEMA " + SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 120000 });

  const ownerUser = "t31_owner";
  const ownerPass = "t31-owner-1234";
  const gmUser = "t31_gm";
  const gmPass = "t31-gm-1234";
  execFileSync(process.execPath, [path.join(ADMIN_DIR, "create_admin.js"), ownerUser, "owner"], {
    env: env({ ADMIN_PASSWORD: ownerPass }), encoding: "utf8", timeout: 60000,
  });
  execFileSync(process.execPath, [path.join(ADMIN_DIR, "create_admin.js"), gmUser, "gm"], {
    env: env({ ADMIN_PASSWORD: gmPass }), encoding: "utf8", timeout: 60000,
  });

  let mock = await startMock();
  const adminSvc = await startAdmin();
  const sockets = [];
  const TUNE = require(path.join(SERVER, "tunables"));
  let tunePool = null;
  try {
    const owner = new Api();
    const gm = new Api();
    const lo = await owner.post("/api/login", { username: ownerUser, password: ownerPass });
    const lg = await gm.post("/api/login", { username: gmUser, password: gmPass });
    check("đăng nhập console owner + gm", lo.status === 200 && lg.status === 200, "owner=" + lo.status + " gm=" + lg.status);

    // ---------- 0. 3 nhân vật, 1 online ----------
    const creds = [];
    for (let i = 0; i < 3; i += 1) {
      const username = "t31_u" + i + "_" + Date.now();
      const password = "pw_t31_" + i;
      const reg = await fetch(MOCK + "/auth?api=signup", { method: "POST", body: JSON.stringify([username, password]) });
      const rb = await reg.json();
      creds.push({ accountId: Number(rb[0]), token: rb[1] });
    }
    const ids = [];
    for (const c of creds) {
      const ws = await wsConnect();
      ws.send(JSON.stringify({ func_name: "Login", params: [c.accountId, c.token, 1] }));
      const login = await waitFor(ws, (p) => p.func_name === "Login", "reply Login");
      await rpc(ws, "PlayerInfo", []);
      ids.push(Number(login.data && login.data.player_id));
      sockets.push(ws);
    }
    check("dựng 3 nhân vật qua WS", ids.length === 3 && ids.every((n) => n > 0), "ids=" + ids.join(","));
    // Chỉ giữ socket của nhân vật đầu; đóng 2 socket còn lại cho thành OFFLINE.
    for (let i = 1; i < sockets.length; i += 1) { sockets[i].close(); }
    sockets.length = 1;
    const live = ids[0];
    const offline = [ids[1], ids[2]];
    for (let i = 0; i < 40; i += 1) {
      const off = await sql("SELECT count(*)::int AS n FROM characters WHERE id = ANY($1::int[]) AND online_at IS NULL", [offline], SCHEMA);
      if (off[0].n === 2) break;
      await sleep(100);
    }
    const flags = await sql("SELECT id, online_at FROM characters WHERE id = ANY($1::int[])", [ids], SCHEMA);
    check("1 nhân vật online, 2 offline", flags.filter((r) => r.online_at).length === 1,
      flags.map((r) => r.id + (r.online_at ? ":on" : ":off")).join(" "));

    const before = await sql("SELECT id, gold, stone, sp, vip_lv FROM characters WHERE id = ANY($1::int[]) ORDER BY id", [ids], SCHEMA);
    const beforeById = new Map(before.map((r) => [Number(r.id), r]));
    const bagBefore = await sql("SELECT character_id, item_id, amount FROM character_items WHERE character_id = ANY($1::int[])", [ids], SCHEMA);
    const bagBeforeOf = new Map();
    for (const r of bagBefore) bagBeforeOf.set(Number(r.character_id) + ":" + Number(r.item_id), Number(r.amount));

    // ---------- 1. buff 3 nhân vật cùng lúc ----------
    const run = await owner.post("/api/bulk/run", {
      reason: "T31 test buff hàng loạt", mode: "ids", character_ids: ids,
      fields: FIELDS, items: ITEMS,
    });
    check("buff hàng loạt trả 200", run.status === 200, "status=" + run.status + " " + JSON.stringify(run.body && run.body.error));
    const results = (run.body && run.body.results) || [];
    check("kết quả đúng 3 nhân vật, tất cả ok", results.length === 3 && results.every((r) => r.ok),
      results.map((r) => r.character_id + ":" + (r.ok ? r.mode : r.error)).join(" | "));
    const liveResult = results.find((r) => r.character_id === live);
    check("người online đi đường xếp hàng (không ghi thẳng)", !!liveResult && liveResult.mode === "queued",
      "mode=" + (liveResult && liveResult.mode));
    check("batch id + dòng audit tổng có batch id",
      !!run.body.batch_id && !!run.body.summary && run.body.summary.batch_id === run.body.batch_id,
      "batch=" + (run.body && run.body.batch_id));

    // Push cho người chơi đang online: PlayerAttr (vàng) + Item (5 món).
    let attr = null;
    try { attr = await waitPush(sockets[0], "PlayerAttr", 6000); } catch (e) { attr = null; }
    check("người online nhận push PlayerAttr (không cần đăng nhập lại)", !!attr, JSON.stringify(attr && attr.data).slice(0, 80));
    let itPush = 0;
    for (let i = 0; i < 6; i += 1) {
      try { await waitPush(sockets[0], "Item", 1500); itPush += 1; } catch (e) { break; }
    }
    check("người online nhận push Item cho các món vừa cấp", itPush >= 1, "item pushes=" + itPush);

    // Người offline nhận thay đổi khi ĐĂNG NHẬP (hàng đợi admin_pending_changes): đăng nhập lại rồi mới đọc DB.
    for (const oid of offline) {
      const c = creds[ids.indexOf(oid)];
      const wsO = await wsConnect();
      wsO.send(JSON.stringify({ func_name: "Login", params: [c.accountId, c.token, 1] }));
      await waitFor(wsO, (p) => p.func_name === "Login", "reply Login");
      await rpc(wsO, "PlayerInfo", []);
      wsO.close();
    }
    await sleep(500);

    // DB: cả 3 nhân vật đều +vàng/KC/thể lực/VIP; điểm kỹ năng trong characters.data.misc.skillPts.
    const after = await sql("SELECT id, gold, stone, sp, vip_lv, data FROM characters WHERE id = ANY($1::int[]) ORDER BY id", [ids], SCHEMA);
    for (const row of after) {
      const b = beforeById.get(Number(row.id));
      const skill = Number(row.data && row.data.misc && row.data.misc.skillPts && row.data.misc.skillPts.left);
      check("nhân vật #" + row.id + " đủ vàng/KC/thể lực/VIP/điểm kỹ năng",
        Number(row.gold) === Number(b.gold) + FIELDS.gold &&
        Number(row.stone) === Number(b.stone) + FIELDS.stone &&
        Number(row.sp) === Number(b.sp) + FIELDS.sp &&
        Number(row.vip_lv) === Number(b.vip_lv) + FIELDS.vip &&
        skill >= FIELDS.skill,
        "gold " + b.gold + "→" + row.gold + " · kc " + b.stone + "→" + row.stone + " · sp " + b.sp + "→" + row.sp + " · skill=" + skill);
    }

    // Túi: 5 món đúng số lượng từng nhân vật.
    for (const row of after) {
      const bag = await sql("SELECT item_id, amount FROM character_items WHERE character_id = $1", [row.id], SCHEMA);
      const got = new Map(bag.map((r) => [Number(r.item_id), Number(r.amount)]));
      const okAll = ITEMS.every((it) => (got.get(it.ref_id) || 0) === (bagBeforeOf.get(row.id + ":" + it.ref_id) || 0) + it.delta);
      check("túi nhân vật #" + row.id + " có đủ 5 loại vật phẩm đúng số lượng", okAll,
        ITEMS.map((it) => it.ref_id + "=" + (got.get(it.ref_id) || 0) + "(trước " + (bagBeforeOf.get(row.id + ":" + it.ref_id) || 0) + ")").join(" "));
    }

    // Ledger + audit từng người + audit tổng.
    for (const row of after) {
      const led = await sql(
        "SELECT cmd, count(*)::int AS n FROM ledger WHERE character_id = $1 AND source = 'admin' GROUP BY cmd ORDER BY cmd",
        [row.id], SCHEMA);
      const byCmd = new Map(led.map((r) => [r.cmd, r.n]));
      // Offline: console ghi thẳng 5 dòng admin_adjust + 5 dòng admin_bag. Online: console chỉ xếp hàng,
      // game áp rồi tự ghi ledger (cmd của game) — đếm chung, và kiểm hàng đợi đã applied.
      const rowsTotal = led.reduce((n, r) => n + Number(r.n), 0);
      // Offline: hàng đợi áp lúc Login ghi ledger theo lệnh của game (cmd có thể gộp), nên chỉ đếm TỔNG = 10 (không áp đôi).
      const offlineOk = rowsTotal === 10;
      check("ledger nhân vật #" + row.id + " source='admin' đủ 10 thay đổi" + (Number(row.id) === live ? "" : " (áp đúng 1 lần lúc Login)"),
        (Number(row.id) === live ? rowsTotal >= 10 : rowsTotal === 10) && (Number(row.id) === live || offlineOk),
        led.map((r) => r.cmd + "=" + r.n).join(" "));
      if (Number(row.id) === live) {
        const pend = await sql(
          "SELECT status, count(*)::int AS n FROM admin_pending_changes WHERE character_id = $1 GROUP BY status", [row.id], SCHEMA);
        const applied = (pend.find((r) => r.status === "applied") || {}).n || 0;
        check("hàng đợi của người online đã được GAME áp (applied, không còn pending)", applied >= 10,
          JSON.stringify(pend));
      }
      const aud = await sql(
        "SELECT count(*)::int AS n FROM admin_audit_log WHERE action = 'character_bulk' AND target_id = $1 AND after->>'batch_id' = $2",
        [row.id, run.body.batch_id], SCHEMA);
      check("audit 1 dòng/nhân vật cho #" + row.id, aud[0].n === 1, "rows=" + aud[0].n);
    }
    const total = await sql(
      "SELECT after->>'batch_id' AS b, after->>'characters' AS n FROM admin_audit_log WHERE action = 'character_bulk_batch'", null, SCHEMA);
    check("audit 1 dòng TỔNG cho cả lần buff", total.length === 1 && Number(total[0].n) >= 3,
      JSON.stringify(total));

    // ---------- 2. chế độ TẤT CẢ nhân vật của server X ----------
    const servers = await sql("SELECT id, name FROM servers ORDER BY id", null, SCHEMA);
    const srv = servers[0];
    const badConfirm = await owner.post("/api/bulk/run", {
      reason: "T31 test xác nhận server", mode: "server", server_id: Number(srv.id), confirm_name: "sai tên",
      fields: { gold: 1 }, items: [],
    });
    check("owner phải gõ lại ĐÚNG tên server", badConfirm.status === 400,
      "status=" + badConfirm.status + " " + (badConfirm.body && badConfirm.body.error));
    const gmServer = await gm.post("/api/bulk/run", {
      reason: "T31 test gm all server", mode: "server", server_id: Number(srv.id), confirm_name: srv.name,
      fields: { gold: 1 }, items: [],
    });
    check("gm KHÔNG được buff tất cả nhân vật của server", gmServer.status === 403,
      "status=" + gmServer.status + " " + (gmServer.body && gmServer.body.error));
    const okServer = await owner.post("/api/bulk/run", {
      reason: "T31 test owner all server", mode: "server", server_id: Number(srv.id), confirm_name: srv.name,
      fields: { gold: 1 }, items: [],
    });
    check("owner buff tất cả nhân vật của server (đúng tên xác nhận)", okServer.status === 200 && (okServer.body.results || []).length >= 3,
      "status=" + okServer.status + " n=" + ((okServer.body && okServer.body.results) || []).length);

    // ---------- 3. giới hạn gm 200 / owner theo lô 50 ----------
    // UNIQUE(account_id, server_id) ⇒ 201 nhân vật phải thuộc 201 tài khoản khác nhau.
    // (không dùng LIKE: username/name là citext với collation không tất định ⇒ Postgres từ chối LIKE)
    const stamp = Date.now();
    const bulkNames = Array.from({ length: 201 }, (_, i) => normUsername("t31_bulk_acc_" + (i + 1) + "_" + stamp));
    await sql(
      `INSERT INTO accounts (username, pass_hash)
       SELECT n, 'x:t31bulk' FROM unnest($1::text[]) AS n`, [bulkNames], SCHEMA);
    const accs = await sql("SELECT id FROM accounts WHERE pass_hash = 'x:t31bulk' ORDER BY id", null, SCHEMA);
    const bulkServer = Number(servers[1] ? servers[1].id : srv.id);
    await sql(
      `INSERT INTO characters (account_id, server_id, name, level, gold, stone, sp)
       SELECT a, $1, 'T31_bulk_' || row_number() OVER (ORDER BY a), 1, 0, 0, 0
         FROM unnest($2::bigint[]) AS a`,
      [bulkServer, accs.map((r) => Number(r.id))], SCHEMA);
    const many = await sql("SELECT id FROM characters WHERE account_id = ANY($1::bigint[]) ORDER BY id",
      [accs.map((r) => Number(r.id))], SCHEMA);
    const manyIds = many.map((r) => Number(r.id));
    check("dựng 201 nhân vật để thử giới hạn", manyIds.length === 201, "n=" + manyIds.length);
    const over = await gm.post("/api/bulk/run", {
      reason: "T31 test giới hạn gm", mode: "ids", character_ids: manyIds, fields: { gold: 1 }, items: [],
    });
    check("gm chọn 201 nhân vật bị chặn", over.status === 400, "status=" + over.status + " " + (over.body && over.body.error));
    const chunk1 = await owner.post("/api/bulk/run", {
      reason: "T31 test lô 50", mode: "ids", character_ids: manyIds, fields: { gold: 1 }, items: [],
    });
    check("owner chạy theo lô 50 (đợt 1 chưa xong, có tiến độ)",
      chunk1.status === 200 && chunk1.body.done === false && chunk1.body.processed === 50 &&
      chunk1.body.total === 201 && chunk1.body.cursor > 0,
      "processed=" + (chunk1.body && chunk1.body.processed) + " total=" + (chunk1.body && chunk1.body.total) + " done=" + (chunk1.body && chunk1.body.done));
    let cursor = chunk1.body.cursor;
    const batchId = chunk1.body.batch_id;
    let calls = 1;
    let processed = 50;
    let last = null;
    while (calls < 10) {
      last = await owner.post("/api/bulk/run", {
        reason: "T31 test lô 50", mode: "ids", character_ids: manyIds, fields: { gold: 1 }, items: [],
        cursor, batch_id: batchId,
      });
      calls += 1;
      processed += last.body.processed;
      if (last.body.done) break;
      cursor = last.body.cursor;
    }
    check("owner chạy hết theo lô 50, lô cuối báo xong + tổng kết",
      !!last.body.done && !!last.body.summary && processed === 201 && calls === 5,
      "calls=" + calls + " processed=" + processed + " done=" + last.body.done + " summary=" + JSON.stringify(last.body.summary));

    // ---------- 4. tunables ----------
    tunePool = poolFor(SCHEMA);
    await TUNE.init(tunePool);
    const listed = await owner.get("/api/tunables");
    check("trang Thông số server trả đủ khoá + mặc định",
      listed.status === 200 && (listed.body.rows || []).length >= 18 &&
      listed.body.rows.every((r) => Number.isFinite(r.def) && Number.isFinite(r.min) && Number.isFinite(r.max)),
      "rows=" + ((listed.body && listed.body.rows) || []).length);
    const staminaRow = (listed.body.rows || []).find((r) => r.key === "stamina.regen_seconds");
    check("khoá hồi thể lực có mặc định = 20 s (global_var INTERVAL_SP)", !!staminaRow && staminaRow.def === 20 && staminaRow.value === 20,
      JSON.stringify(staminaRow && { def: staminaRow.def, value: staminaRow.value }));

    const noReason = await owner.post("/api/tunables", { key: "stamina.regen_seconds", value: 5 });
    check("đổi tunable bắt buộc lý do", noReason.status === 400, "status=" + noReason.status);
    const low = await owner.post("/api/tunables", { key: "stamina.regen_seconds", value: 0, reason: "T31 test min" });
    check("giá trị dưới min bị chặn", low.status === 400, "status=" + low.status + " " + (low.body && low.body.error));
    const high = await owner.post("/api/tunables", { key: "stamina.regen_seconds", value: 999999, reason: "T31 test max" });
    check("giá trị trên max bị chặn", high.status === 400, "status=" + high.status + " " + (high.body && high.body.error));

    const set = await owner.post("/api/tunables", { key: "stamina.regen_seconds", value: 1, reason: "T31 test hồi thể lực 1 s" });
    check("đặt giây hồi thể lực = 1", set.status === 200 && set.body.value === 1, "status=" + set.status);
    let applied = 0;
    for (let i = 0; i < 40; i += 1) {
      await sleep(100);
      if (TUNE.get("stamina.regen_seconds") === 1) { applied = i + 1; break; }
    }
    check("mock nạp lại qua NOTIFY, KHÔNG restart", applied > 0, "sau " + (applied * 100) + "ms");
    let stillAlive = false;
    try { process.kill(mock.child.pid, 0); stillAlive = true; } catch (e) { stillAlive = false; }
    check("tiến trình mock vẫn chạy (không restart)", stillAlive,
      "pid=" + (mock && mock.child.pid) + " exitCode=" + (mock && mock.child.exitCode));

    // Hành vi thật: giảm thể lực rồi SpInfo — với 1 s/điểm thể lực phải tăng trong ~1,5 s.
    const spLow = await owner.post("/api/characters/" + live + "/adjust", { reason: "T31 test đo hồi thể lực", sp: -100 });
    check("giảm thể lực nhân vật online để đo hồi", spLow.status === 200, "status=" + spLow.status);
    const spOf = (r) => Number(r.data && (r.data.sp !== undefined ? r.data.sp : r.data[0]));
    let v1 = 60;
    for (let i = 0; i < 40; i += 1) {         // chờ game áp hàng đợi (sp phải xuống dưới trần 60)
      await sleep(100);
      v1 = spOf(await rpc(sockets[0], "SpInfo", []));
      if (v1 < 55) break;
    }
    check("game đã áp delta thể lực (còn dưới trần nên mới hồi được)", v1 < 55, "sp=" + v1);
    await sleep(1600);
    const v2 = spOf(await rpc(sockets[0], "SpInfo", []));
    check("mock áp 1 s/điểm thể lực không cần restart (SpInfo tăng trong ~2 s)", v2 > v1, "sp " + v1 + "→" + v2);

    const reset = await owner.post("/api/tunables/reset", { key: "stamina.regen_seconds", reason: "T31 test trả mặc định" });
    check("đặt lại mặc định trả 200 + về 20", reset.status === 200 && reset.body.value === 20, "status=" + reset.status);
    let back = 0;
    for (let i = 0; i < 40; i += 1) {
      await sleep(100);
      if (TUNE.get("stamina.regen_seconds") === 20) { back = i + 1; break; }
    }
    check("mock nhận lại mặc định 20 qua NOTIFY", back > 0, "sau " + (back * 100) + "ms");
    const auditTune = await sql(
      "SELECT action, count(*)::int AS n FROM admin_audit_log WHERE action IN ('tunable_set','tunable_reset') GROUP BY action", null, SCHEMA);
    check("đổi/đặt lại tunable đều có audit", auditTune.length >= 2, JSON.stringify(auditTune));

    // ---------- 5. trang web có ô tick + form buff + trang thông số ----------
    const js = await (await fetch(ADMIN + "/t31.js")).text();
    check("console phục vụ t31.js (checkbox + form buff + trang thông số)",
      js.indexOf("accPickAll") > 0 && js.indexOf("Buff hàng loạt") > 0 && js.indexOf("pageTunables") > 0,
      "len=" + js.length);
  } finally {
    for (const ws of sockets) { try { ws.close(); } catch (e) { /* bỏ */ } }
    TUNE.close();
    if (tunePool) { try { await tunePool.end(); } catch (e) { /* bỏ */ } }
    await stopMock(mock);
    try { adminSvc.child.kill("SIGTERM"); } catch (e) { /* bỏ */ }
    await sleep(300);
    try { await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE"); } catch (e) { /* bỏ */ }
  }
  console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error("LỖI TEST: " + (e && e.stack ? e.stack : e));
  process.exit(2);
});
