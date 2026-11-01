// T11g — CHAT theo kênh qua WebSocket, nhiều người thật (A, B cùng S1; C ở S2):
//   Thế giới: A gửi Chat [0,"",0,msg] -> B nhận push Chat ngay, C (server khác) KHÔNG nhận;
//     ChatMessage [0] của B có tin, MỚI NHẤT ĐỨNG ĐẦU; tin thế giới KHÔNG lọt sang LsvChatHistory.
//   Liên SV: A LsvChatSend -> C (S2) thấy trong LsvChatHistory, mới nhất đầu; không vào kênh Thế giới.
//   Nhắn riêng: GetPlayerId(tên B) -> id B; Chat [-2, tênB, idB, msg] -> B nhận push, ChatMessage [-2]
//     của A và B đều có tin, C không; tên lạ -> lỗi.
//   Bang: chưa vào bang -> lỗi rõ. Hô to: SendLatern -> B nhận Lantern type 8 kèm tên A.
// Cách chạy: PGDATABASE=ninja_test node work/tools/tests/t11g_chat.js
const path = require("path");
const { spawn } = require("child_process");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const { Client: PgClient } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../server/db/config"));
const PORTS = require(path.join(__dirname, "../ports"));

// Cổng + schema suy ra từ MOCK_PORT của job (work/tools/ports.js), không hard-code: nhiều job chạy
// song song, mỗi job một cổng/schema.
const SCHEMA = PORTS.schema("t11g", process.env.T11G_SCHEMA);
const MOCK_PORT = PORTS.mockPort(13, "T11G_MOCK_PORT");
const ADMIN_PORT = PORTS.adminPort(13, "T11G_ADMIN_PORT");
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

function wsConnect(sid) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket("ws://127.0.0.1:" + MOCK_PORT + "/rpc" + (sid ? "?sid=" + sid : ""));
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



async function player(sid, name) {
  const u = "t11g_" + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
  const reg = await (await fetch(MOCK + "/auth?api=signup", { method: "POST", body: JSON.stringify([u, "pw_t11g_1234"]) })).json();
  const ws = await wsConnect(sid);
  ws.send(JSON.stringify({ func_name: "Login", params: [Number(reg[0]), reg[1], 0] }));
  const login = await waitFor(ws, (p) => p.func_name === "Login", "reply Login");
  await rpc(ws, "PlayerInfo", []);
  if (name) {
    const cr = await rpc(ws, "CreateRole", [name]);
    if (cr.error) throw new Error("CreateRole " + name + ": " + JSON.stringify(cr.error));
  }
  ws.messages.length = 0;
  return { ws, id: Number(login.data && login.data.player_id), name };
}
const has = (rows, msg) => (rows || []).some((c) => c.msg === msg);
const gotPush = (ws, fn, pred, ms) => waitFor(ws, (p) => p.func_name === fn && !p.error && pred(p), "push " + fn, ms || 3000).then(() => true, () => false);

(async () => {
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await sql("CREATE SCHEMA " + SCHEMA);
  const { execFileSync } = require("child_process");
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 120000 });
  const mock = await startMock();
  const open = [];
  try {
    const tag = Date.now().toString(36).slice(-5);
    const A = await player(1, "ChatA" + tag); open.push(A.ws);
    const B = await player(1, "ChatB" + tag); open.push(B.ws);
    const C = await player(2, "ChatC" + tag); open.push(C.ws);

    // ---- Thế giới ----
    const w1 = "the gioi 1 " + tag, w2 = "the gioi 2 " + tag;
    let r = await rpc(A.ws, "Chat", [0, "", 0, w1, 0]);
    check("A gửi chat thế giới -> reply có dòng của A", !r.error && r.data.chat.msg === w1 && r.data.chat.player_id === A.id && r.data.chat.send_to === 0, JSON.stringify(r.error || r.data.chat).slice(0, 120));
    check("B (cùng server) nhận push Chat ngay", await gotPush(B.ws, "Chat", (p) => p.data.chat.msg === w1));
    check("C (server khác) KHÔNG nhận tin thế giới của S1", !(await gotPush(C.ws, "Chat", (p) => p.data.chat.msg === w1, 800)));
    await rpc(A.ws, "Chat", [0, "", 0, w2, 0]);
    let h = await rpc(B.ws, "ChatMessage", [0]);
    check("ChatMessage [0] của B có cả 2 tin, MỚI NHẤT ĐỨNG ĐẦU", has(h.data.chats, w1) && h.data.chats[0].msg === w2, JSON.stringify((h.data.chats || []).slice(0, 2).map((c) => c.msg)));
    h = await rpc(C.ws, "ChatMessage", [0]);
    check("kênh thế giới S2 không có tin của S1", !has(h.data.chats, w1));
    h = await rpc(A.ws, "LsvChatHistory", []);
    check("tin thế giới KHÔNG lọt sang Liên SV", !has(h.data.chats, w1) && !has(h.data.chats, w2));

    // ---- Liên SV ----
    const l1 = "lien sv 1 " + tag, l2 = "lien sv 2 " + tag;
    r = await rpc(A.ws, "LsvChatSend", [l1, 0]);
    await rpc(A.ws, "LsvChatSend", [l2, 0]);
    h = await rpc(C.ws, "LsvChatHistory", []);
    check("C ở S2 thấy tin Liên SV của A, MỚI NHẤT ĐỨNG ĐẦU", !r.error && has(h.data.chats, l1) && h.data.chats[0].msg === l2, JSON.stringify((h.data.chats || []).slice(0, 2).map((c) => c.msg)));
    check("dòng Liên SV ghi server nguồn", h.data.chats[0].lsv === 1 && h.data.chats[0].source_server === 1);
    h = await rpc(B.ws, "ChatMessage", [0]);
    check("tin Liên SV KHÔNG lọt sang kênh Thế giới", !has(h.data.chats, l1));

    // ---- Nhắn riêng ----
    const id = await rpc(A.ws, "GetPlayerId", [B.name]);
    check("GetPlayerId(tên B) -> đúng id B", !id.error && Number(id.data.playerId) === B.id, JSON.stringify(id.data || id.error));
    const bad = await rpc(A.ws, "GetPlayerId", ["KhongCoAi" + tag]);
    check("GetPlayerId tên lạ -> lỗi rõ", !!bad.error && /không tìm thấy/.test(bad.error.msg), JSON.stringify(bad.error));
    const p1 = "rieng " + tag;
    r = await rpc(A.ws, "Chat", [-2, B.name, B.id, p1, 0]);
    check("A nhắn riêng B -> reply send_to = id B", !r.error && r.data.chat.send_to === B.id, JSON.stringify(r.error || r.data.chat).slice(0, 100));
    check("B nhận push tin riêng", await gotPush(B.ws, "Chat", (p) => p.data.chat.msg === p1 && p.data.chat.send_to === B.id));
    const ha = await rpc(A.ws, "ChatMessage", [-2]);
    const hb = await rpc(B.ws, "ChatMessage", [-2]);
    const hc = await rpc(C.ws, "ChatMessage", [-2]);
    check("ChatMessage [-2] của A và B có tin, C không", has(ha.data.chats, p1) && has(hb.data.chats, p1) && !has(hc.data.chats, p1));
    h = await rpc(B.ws, "ChatMessage", [0]);
    check("tin riêng KHÔNG hiện ở kênh Thế giới", !has(h.data.chats, p1));
    r = await rpc(A.ws, "Chat", [-2, A.name, A.id, "tu nhan", 0]);
    check("nhắn cho chính mình -> lỗi", !!r.error);

    // ---- Bang hội / rỗng / hô to ----
    r = await rpc(A.ws, "Chat", [-1, "", 0, "bang " + tag, 0]);
    check("chat bang khi chưa vào bang -> lỗi rõ", !!r.error && /chưa vào bang/.test(r.error.msg), JSON.stringify(r.error));
    r = await rpc(A.ws, "Chat", [0, "", 0, "   ", 0]);
    check("tin rỗng -> lỗi, không thêm dòng", !!r.error);
    const shout = "ho to " + tag;
    B.ws.messages.length = 0;
    r = await rpc(A.ws, "SendLatern", [shout]);
    check("hô to -> B nhận Lantern type 8 kèm tên A", !r.error && await gotPush(B.ws, "Lantern", (p) => p.data.lantern.type === 8 && p.data.lantern.msg === shout && p.data.lantern.params[0] === A.name));
    h = await rpc(B.ws, "ChatMessage", [0]);
    check("hô to không chen vào lịch sử chat thế giới", !has(h.data.chats, shout));
  } catch (e) {
    check("test chạy hết (không throw)", false, e.message);
  } finally {
    for (const w of open) { try { w.close(); } catch (e) { /* ignore */ } }
    await stopMock(mock);
    await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  }
  console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
  process.exit(fail ? 1 : 0);
})();
