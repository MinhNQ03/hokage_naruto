// J434 — CHẤM ĐỎ khi có tin Liên SV mới (như Thế giới/Bang/Riêng có push `Chat`):
//   · A (server 1) gửi LsvChatSend ⇒ B (server 1) VÀ C (server 2) nhận push `LsvChatNew` {chat} ngay
//     (client MainScene/ChatView bật chấm đỏ nút chat + tab Liên SV), dòng có lsv=1, player_id = A.
//   · Người gửi KHÔNG nhận push của chính mình (chỉ reply LsvChatSend).
//   · Tin Liên SV KHÔNG đi bằng gói `Chat` (listener `Chat` của tab Thế giới sẽ chèn nhầm vào Thế giới);
//     tin Thế giới vẫn chỉ tới cùng server, không đẻ `LsvChatNew`.
//   · Danh sách đen (#144): C chặn A ⇒ C không nhận push LSV của A; B vẫn nhận. Bỏ chặn ⇒ nhận lại.
//   · Tin rỗng: lỗi, không push.
// Cách chạy: PGDATABASE=ninja_test node work/tools/tests/t434_lsv_red_dot.js
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const PORTS = require(path.join(__dirname, "../ports"));

const SCHEMA = PORTS.schema("t434_lsv_red_dot", process.env.T434_SCHEMA);
const MOCK_PORT = PORTS.mockPort(434, "T434_MOCK_PORT");
const MOCK = "http://127.0.0.1:" + MOCK_PORT;
const SERVER = path.join(__dirname, "../../server");
const PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
// PHẢI đặt trước khi require module nào đọc work/server/db/config (console GM dùng chung pool).
process.env.PGDATABASE = process.env.PGDATABASE || "ninja_test";
process.env.PGOPTIONS = PGOPTIONS;

const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const { Client: PgClient } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../server/db/config"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) { pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { fail += 1; console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
  return !!cond;
}

function pg() {
  const cfg = {
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
  };
  cfg.options = PGOPTIONS;
  return new PgClient(cfg);
}
async function sql(text, params) {
  const c = pg();
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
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
    const t = setTimeout(() => { mock.child.kill("SIGKILL"); r(); }, 8000);
    mock.child.on("exit", () => { clearTimeout(t); r(); });
  });
}

function wsConnect(sid) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket("ws://127.0.0.1:" + MOCK_PORT + "/rpc" + (sid ? "?sid=" + sid : ""));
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
function rpc(ws, func_name, params) {
  ws.send(JSON.stringify({ func_name, params: params || [] }));
  return waitFor(ws, (p) => p.func_name === func_name, "reply " + func_name, 8000);
}
// Push từ người khác: có thì true, không có trong `ms` thì false (không throw).
const gotPush = (ws, fn, pred, ms) => waitFor(ws, (p) => p.func_name === fn && !p.error && pred(p), "push " + fn, ms || 2000).then(() => true, () => false);

let seq = 0; // bộ đếm tên trong một lần chạy
async function newPlayer(tag, serverId) {
  const user = "t434_" + tag + "_" + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
  const pass = "pw_t434_1234";
  const up = await (await fetch(MOCK + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) })).json();
  if (!Array.isArray(up)) throw new Error("signup lỗi: " + JSON.stringify(up));
  const ws = await wsConnect(serverId);
  ws.send(JSON.stringify({ func_name: "Login", params: [Number(up[0]), up[1], 0] }));
  const login = await waitFor(ws, (p) => p.func_name === "Login", "reply Login");
  if (login.error) throw new Error("Login: " + JSON.stringify(login.error));
  await rpc(ws, "PlayerInfo", []);
  // Tên duy nhất trong MỘT lần chạy (đếm tăng dần): 4 tài khoản, tên ngắn ≤ 12 ký tự theo client.
  seq += 1;
  const name = "C" + tag + serverId + seq;
  const cr = await rpc(ws, "CreateRole", [name]);
  if (cr.error) throw new Error("CreateRole: " + JSON.stringify(cr.error));
  const p = { ws, id: Number(login.data.player_id), name, user, pass, serverId };
  ws.messages.length = 0;
  return p;
}
const texts = (rows) => (rows || []).map((c) => c.msg);

(async () => {
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await sql("CREATE SCHEMA " + SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 180000 });
  const mock = await startMock();
  const tag = Date.now().toString(36).slice(-4);
  const open = [];
  const clear = (...ps) => ps.forEach((p) => { p.ws.messages.length = 0; });
  const isLsv = (msg) => (p) => p.data && p.data.chat && p.data.chat.msg === msg;
  try {
    const A = await newPlayer(tag, 1); open.push(A.ws);   // người gửi, server 1
    const B = await newPlayer(tag, 1); open.push(B.ws);   // cùng server
    const C = await newPlayer(tag, 2); open.push(C.ws);   // server khác

    // ------------------------------------------------ tin Liên SV ⇒ push LsvChatNew tới mọi server
    const m1 = "lsv-moi " + tag;
    clear(A, B, C);
    const s1 = await rpc(A.ws, "LsvChatSend", [m1, 0]);
    check("A gửi Liên SV thành công", !s1.error && s1.data.chat && s1.data.chat.msg === m1, JSON.stringify(s1.error || {}));
    let pB = null, pC = null;
    try { pB = await waitFor(B.ws, (p) => p.func_name === "LsvChatNew" && isLsv(m1)(p), "push B", 2500); } catch (e) { /* kiểm dưới */ }
    try { pC = await waitFor(C.ws, (p) => p.func_name === "LsvChatNew" && isLsv(m1)(p), "push C", 2500); } catch (e) { /* kiểm dưới */ }
    check("B (cùng server) nhận push LsvChatNew", !!pB);
    check("C (SERVER KHÁC) nhận push LsvChatNew", !!pC);
    const ch = pC && pC.data.chat;
    check("dòng push đủ trường client dùng: lsv=1, player_id = A, send_to 0, id = id reply",
      !!ch && Number(ch.lsv) === 1 && Number(ch.player_id) === A.id && Number(ch.send_to) === 0 && Number(ch.id) === Number(s1.data.chat.id),
      JSON.stringify(ch || {}).slice(0, 160));
    check("người gửi A KHÔNG nhận push của chính mình", !(await gotPush(A.ws, "LsvChatNew", isLsv(m1), 600)));
    check("tin Liên SV KHÔNG đi bằng gói `Chat` (tab Thế giới sẽ chèn nhầm)",
      !(await gotPush(B.ws, "Chat", isLsv(m1), 300)) && !(await gotPush(C.ws, "Chat", isLsv(m1), 300)));
    const hC = await rpc(C.ws, "LsvChatHistory", []);
    check("C tải lại LsvChatHistory (tab Liên SV làm khi nhận push) thấy tin", !hC.error && texts(hC.data.chats).includes(m1));

    // ------------------------------------------------ tin Thế giới không đẻ LsvChatNew
    const w1 = "the-gioi " + tag;
    clear(A, B, C);
    const sw = await rpc(A.ws, "Chat", [0, "", 0, w1, 0]);
    check("tin Thế giới: B nhận `Chat` như cũ", !sw.error && (await gotPush(B.ws, "Chat", isLsv(w1), 2000)));
    check("tin Thế giới: KHÔNG có LsvChatNew, C (server khác) không nhận gì",
      !(await gotPush(B.ws, "LsvChatNew", () => true, 400)) && !(await gotPush(C.ws, "Chat", isLsv(w1), 400)) && !(await gotPush(C.ws, "LsvChatNew", () => true, 200)));

    // ------------------------------------------------ danh sách đen
    const add = await rpc(C.ws, "AddBlack", [A.id, 10010, 1, A.name]);
    check("C chặn A", !add.error, JSON.stringify(add.error || {}));
    const m2 = "lsv-bi-chan " + tag;
    clear(A, B, C);
    await rpc(A.ws, "LsvChatSend", [m2, 0]);
    check("C đã chặn A ⇒ KHÔNG nhận push LSV của A (không chấm đỏ oan)", !(await gotPush(C.ws, "LsvChatNew", isLsv(m2), 1200)));
    check("B (không chặn) vẫn nhận", await gotPush(B.ws, "LsvChatNew", isLsv(m2), 2000));
    const m3 = "lsv-tu-C " + tag;
    clear(A, B, C);
    await rpc(C.ws, "LsvChatSend", [m3, 0]);
    check("chiều ngược: A vẫn nhận tin của C (C chặn A, A không chặn C)", await gotPush(A.ws, "LsvChatNew", isLsv(m3), 2000));
    const blist = await rpc(C.ws, "BlackList", []);
    const row = ((blist.data && blist.data.blacks) || []).find((b) => Number(b.target_id) === A.id);
    const del = row ? await rpc(C.ws, "RemoveFromBlack", [Number(row.target_id)]) : { error: "không thấy dòng chặn" };
    if (!del.error) {
      const m4 = "lsv-bo-chan " + tag;
      clear(A, B, C);
      await rpc(A.ws, "LsvChatSend", [m4, 0]);
      check("bỏ chặn ⇒ C nhận lại push", await gotPush(C.ws, "LsvChatNew", isLsv(m4), 2000));
    } else console.log("SKIP  bỏ chặn — " + JSON.stringify(del.error).slice(0, 100));

    // ------------------------------------------------ tin rỗng
    clear(A, B, C);
    const se = await rpc(A.ws, "LsvChatSend", ["   ", 0]);
    check("tin rỗng: lỗi, không push", !!se.error && !(await gotPush(B.ws, "LsvChatNew", () => true, 600)));
  } catch (e) {
    check("test chạy hết (không throw)", false, e.message);
    console.log("---- 1500 ký tự cuối log mock ----\n" + mock.logs.join("").slice(-1500));
  } finally {
    for (const w of open) { try { if (w) w.close(); } catch (e) { /* ignore */ } }
    await stopMock(mock);
    await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  }
  console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
  process.exit(fail ? 1 : 0);
})();
