// T12d — CHAT phải CÒN sau khi restart mock (lưu Postgres bảng `server_state`, name 'chat'):
//   · Kênh THEO SERVER: Thế giới (0), Bang (-1), Riêng (-2) — một dòng server_state cho mỗi server.
//   · Kênh LIÊN SV: chung mọi server — dòng server_id = 0 (chat_store.CROSS_SERVER).
//   · Giữ 50 dòng/kênh, client đọc MỚI NHẤT TRƯỚC (30 dòng đầu).
// Cách kiểm: gửi tin bằng WS thật → /__shutdown (chờ idle() ghi xong) → dựng mock MỚI trên cùng schema →
// Login lại → ChatMessage / LsvChatHistory phải còn đúng tin, đúng thứ tự.
// Cách chạy: MOCK_PORT=89xx PGDATABASE=ninja_test node work/tools/tests/t12d_chat_persist.js
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const PORTS = require(path.join(__dirname, "../ports"));

const SCHEMA = PORTS.schema("t12d_chat_persist", process.env.T12D_SCHEMA);
const MOCK_PORT = PORTS.mockPort(21, "T12D_MOCK_PORT");
const ADMIN_PORT = PORTS.adminPort(21, "T12D_ADMIN_PORT");
const MOCK = "http://127.0.0.1:" + MOCK_PORT;
const SERVER = path.join(__dirname, "../../server");
const ADMIN_DIR = path.join(__dirname, "../../admin");
const PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
// PHẢI đặt trước khi require module nào đọc work/server/db/config (schema riêng của lần chạy) — console
// GM (work/admin/api/adjust.js) dùng chung pool của tiến trình này, như tests/t11d_guild.js:22.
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
function env(extra) {
  return Object.assign({}, process.env, { PGDATABASE: process.env.PGDATABASE || "ninja_test", PGOPTIONS }, extra);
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

// Tài khoản thật + nhân vật thật (CreateRole); trả về hàm login lại được sau khi restart mock.
async function account(sid, name) {
  const user = "t12dp_" + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
  const pass = "pw_t12d_1234";
  const reg = await (await fetch(MOCK + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) })).json();
  if (!Array.isArray(reg)) throw new Error("signup lỗi: " + JSON.stringify(reg));
  const acc = { sid, name, user, pass, accounts: Number(reg[0]), token: reg[1] };
  await login(acc);
  return acc;
}
async function login(acc) {
  // Sau khi restart mock, phiên của lần đăng nhập trước không còn: phải xin phiên mới bằng /auth?api=signin
  // (tài khoản nằm trong Postgres), như tests/t11d_guild.js relogin().
  const re = await (await fetch(MOCK + "/auth?api=signin", { method: "POST", body: JSON.stringify([acc.user, acc.pass]) })).json();
  if (!Array.isArray(re)) throw new Error("signin lỗi: " + JSON.stringify(re));
  acc.accounts = Number(re[0]); acc.token = re[1];
  const ws = await wsConnect(acc.sid);
  ws.send(JSON.stringify({ func_name: "Login", params: [acc.accounts, acc.token, 0] }));
  const reply = await waitFor(ws, (p) => p.func_name === "Login", "reply Login");
  if (reply.error) throw new Error("Login: " + JSON.stringify(reply.error));
  await rpc(ws, "PlayerInfo", []);
  if (acc.name) {
    const cr = await rpc(ws, "CreateRole", [acc.name]);
    const same = cr.error && String(cr.error.msg || "").indexOf(acc.name) >= 0; // lần đăng nhập lại: tên đã là của mình
    if (cr.error && !same) throw new Error("CreateRole: " + JSON.stringify(cr.error));
  }
  acc.ws = ws;
  acc.id = Number(reply.data && reply.data.player_id);
  ws.messages.length = 0;
  return acc;
}
const texts = (rows) => (rows || []).map((c) => c.msg);

// GM: console "Tiền & Thể lực" (work/admin/api/adjust.js), như tests/t11d_guild.js — dựng cấp đội 30.
let adminId = 0;
async function gmLevel(p, delta) {
  const adjust = require(path.join(ADMIN_DIR, "api/adjust"));
  const out = await adjust.adjust({
    params: [p.id], body: { level: delta, reason: "T12d: dựng cấp đội để kiểm kênh chat Bang (Lv30)" },
    admin: { id: adminId }, ip: "127.0.0.1",
  });
  const want = Number((out.character || {}).level);
  if (out.mode === "queued") {
    try { await waitFor(p.ws, (q) => q.func_name === "PlayerAttr" && Number(q.data && q.data.team_lv) === want, "PlayerAttr cấp " + want, 8000); } catch (e) { /* kiểm bên dưới */ }
  }
  const attr = (await rpc(p.ws, "PlayerInfo", [])).data.player_attr || {};
  return Number(attr.team_lv);
}

const rowOf = (rows, serverId) => (rows || []).find((r) => Number(r.server_id) === serverId);

(async () => {
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await sql("CREATE SCHEMA " + SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 180000 });
  const adminUser = "t12dp_owner";
  execFileSync(process.execPath, [path.join(ADMIN_DIR, "create_admin.js"), adminUser, "owner"], {
    env: env({ ADMIN_PASSWORD: "t12dp-owner-pass" }), encoding: "utf8", timeout: 60000,
  });
  adminId = Number((await sql("SELECT id FROM admin_users WHERE username = $1", [adminUser]))[0].id);

  let mock = await startMock();
  const tag = Date.now().toString(36).slice(-5);
  const open = [];
  try {
    const A = await account(1, "ChatA" + tag); open.push(A.ws);    // S1
    const A2 = await account(1, "ChatB" + tag); open.push(A2.ws);  // S1 — người nhận tin riêng
    const C = await account(2, "ChatC" + tag); open.push(C.ws);    // SERVER KHÁC: kiênh riêng/LSV

    // ---- Bang hội: A tạo bang (Lv30 tốn 1000 KC), A2 vào bang ----
    check("GM dựng cấp đội A = 30, A2 = 30", (await gmLevel(A, 29)) === 30 && (await gmLevel(A2, 29)) === 30);
    const created = await rpc(A.ws, "CreateGroup", ["BC" + tag, 20806]);
    const gInfo = (await rpc(A.ws, "PlayerGroupInfo", [])).data;
    const gid = Number((gInfo.playerGroup || {}).group_id);
    const apply = await rpc(A2.ws, "ApplyGroup", [gid]);
    let joined = false;
    if (!apply.error) {
      // Duyệt đơn: GroupApplyLogList [gid] → logs, rồi AduitGroupApplyLog [player_id, 1].
      const list = await rpc(A.ws, "GroupApplyLogList", [gid]);
      const target = ((list.data && list.data.logs) || [])[0];
      if (target) {
        const acc = await rpc(A.ws, "AduitGroupApplyLog", [Number(target.player_id), 1]);
        joined = !acc.error;
      }
    }
    check("bang của A có 2 thành viên (A2 được nhận vào)", !created.error && gid > 0 && joined,
      "create=" + JSON.stringify(created.error || created.data).slice(0, 100) + " gid=" + gid
      + " apply=" + JSON.stringify(apply.error || {}).slice(0, 80) + " joined=" + joined);

    // ---- Gửi tin ở CẢ 4 kênh ----
    const w1 = "TG-1 " + tag, w2 = "TG-2 " + tag, g1 = "BANG-1 " + tag, p1 = "RIENG-1 " + tag, l1 = "LSV-1 " + tag;
    check("A gửi chat Thế giới", !(await rpc(A.ws, "Chat", [0, "", 0, w1, 0])).error);
    check("A gửi chat Bang", !(await rpc(A.ws, "Chat", [-1, "", 0, g1, 0])).error);
    check("A gửi chat Riêng cho A2", !(await rpc(A.ws, "Chat", [-2, A2.name, A2.id, p1, 0])).error);
    check("A gửi chat Liên SV", !(await rpc(A.ws, "LsvChatSend", [l1, 0])).error);
    check("C (server 2) gửi chat Liên SV", !(await rpc(C.ws, "LsvChatSend", ["LSV-2 " + tag, 0])).error);
    await sleep(400); // chờ hàng đợi ghi (ghi SAU khi trả lời)

    const rows = await sql("SELECT server_id, data FROM server_state WHERE name = 'chat' ORDER BY server_id");
    check("Postgres có dòng server_state (name 'chat') cho server 1 và server 0 (kênh Liên SV)",
      !!rowOf(rows, 1) && !!rowOf(rows, 0), "rows=" + rows.map((r) => r.server_id).join(","));
    const d1 = (rowOf(rows, 1) || {}).data || {};
    const d0 = (rowOf(rows, 0) || {}).data || {};
    check("dòng server 1 chứa tin Thế giới + Bang + Riêng, MỚI NHẤT ĐỨNG ĐẦU",
      texts(d1.world)[0] === w1 && texts((d1.guild || {})[gid])[0] === g1 && texts((d1.private || {})[A2.id])[0] === p1
      && !texts(d1.world).includes(l1), JSON.stringify(texts(d1.world).slice(0, 2)) + " · world∩lsv=" + texts(d1.world).includes(l1));
    check("dòng server 0 (Liên SV) chứa tin của cả 2 server, mới nhất trước",
      texts(d0.world)[0] === "LSV-2 " + tag && texts(d0.world)[1] === l1, JSON.stringify(texts(d0.world).slice(0, 2)));
    check("tin Thế giới KHÔNG nằm trong kho Liên SV", !texts(d0.world).includes(w1));

    // ---- RESTART THẬT ----
    for (const w of open) { try { w.close(); } catch (e) { /* ignore */ } }
    await stopMock(mock);
    mock = await startMock();
    await login(A); await login(A2); await login(C);
    A.ws.messages.length = 0;

    const hw = await rpc(A2.ws, "ChatMessage", [0]);
    const hg = await rpc(A2.ws, "ChatMessage", [-1]);
    const hp = await rpc(A2.ws, "ChatMessage", [-2]);
    const hl = await rpc(C.ws, "LsvChatHistory", []);
    check("sau restart: kênh Thế giới còn tin, đúng thứ tự mới nhất trước", texts(hw.data.chats)[0] === w1, JSON.stringify(texts(hw.data.chats).slice(0, 2)));
    check("sau restart: kênh Bang còn tin (thành viên A2 đọc được)", texts(hg.data.chats)[0] === g1, JSON.stringify(texts(hg.data.chats).slice(0, 2)));
    check("sau restart: kênh Riêng còn tin cho cả người nhận", texts(hp.data.chats)[0] === p1, JSON.stringify(texts(hp.data.chats).slice(0, 2)));
    check("sau restart: Liên SV còn tin của cả 2 server, mới nhất trước",
      texts(hl.data.chats)[0] === "LSV-2 " + tag && texts(hl.data.chats)[1] === l1, JSON.stringify(texts(hl.data.chats).slice(0, 2)));
    check("sau restart: tin thế giới KHÔNG lọt sang Liên SV", !texts(hl.data.chats).includes(w1));

    // ---- 50 dòng/kênh: gửi 55 tin, kho giữ 50, client đọc 30 ----
    for (let i = 0; i < 55; i += 1) await rpc(A.ws, "Chat", [0, "", 0, "SPAM-" + i + " " + tag, 0]);
    await sleep(400);
    const h55 = await rpc(A.ws, "ChatMessage", [0]);
    const d1b = (rowOf(await sql("SELECT server_id, data FROM server_state WHERE name = 'chat' AND server_id = 1", []), 1) || {}).data || {};
    check("kênh Thế giới giữ ĐÚNG 50 dòng trong Postgres (client vẽ 30)", (d1b.world || []).length === 50, "len=" + (d1b.world || []).length);
    check("ChatMessage trả tối đa 30 dòng, tin mới nhất (SPAM-54) đứng đầu",
      (h55.data.chats || []).length === 30 && texts(h55.data.chats)[0] === "SPAM-54 " + tag && texts(h55.data.chats)[29] === "SPAM-25 " + tag,
      "n=" + (h55.data.chats || []).length + " first=" + texts(h55.data.chats)[0]);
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
