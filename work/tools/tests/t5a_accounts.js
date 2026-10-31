// T5a — tài khoản thật (Postgres), chọn server, nhân vật theo (account × server).
// Chạy: MOCK_PORT=8898 PGDATABASE=ninja_test node tests/t5a_accounts.js  (mock phải đang chạy).
// Kiểm: signup/signin sai mật khẩu; 2 tài khoản cùng server có nhân vật riêng; 1 tài khoản có 2
// nhân vật ở S1/S2 riêng biệt; đăng nhập lại nạp đúng nhân vật từ DB; status server ánh xạ đúng.
const path = require("path");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const { pool } = require(path.join(__dirname, "../../server/db/config"));

const PORT = process.env.MOCK_PORT || 8899;
const HTTP = `http://127.0.0.1:${PORT}`;
const WSURL = `ws://127.0.0.1:${PORT}/rpc`;

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { fail += 1; console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
}

async function auth(api, params) {
  const res = await fetch(`${HTTP}/auth?api=${api}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(params || []),
  });
  return await res.json();
}

function openWS() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WSURL);
    ws.on("open", () => resolve(ws));
    ws.on("error", reject);
    setTimeout(() => reject(new Error("ws connect timeout")), 5000);
  });
}

function rpc(ws, func_name, params) {
  return new Promise((resolve, reject) => {
    const onMsg = (raw) => {
      const p = JSON.parse(raw.toString());
      if (p.func_name === func_name) { ws.removeListener("message", onMsg); resolve(p); }
    };
    ws.on("message", onMsg);
    ws.send(JSON.stringify({ func_name, params }));
    setTimeout(() => { ws.removeListener("message", onMsg); reject(new Error("timeout " + func_name)); }, 5000);
  });
}

async function loginAndInfo(accountId, sessionKey, serverId) {
  const ws = await openWS();
  const login = await rpc(ws, "Login", [accountId, sessionKey, serverId]);
  if (login.error) throw new Error("Login error: " + JSON.stringify(login.error));
  const info = await rpc(ws, "PlayerInfo", []);
  return {
    ws, login, info,
    player_id: login.data.player_id,
    gold: info.data.player_attr.gold,
    stone: info.data.player_attr.stone,
    name: info.data.player.name,
    team_name: info.data.player_attr.team_name,
  };
}

async function main() {
  const ts = Date.now();
  const A = "alice_" + ts;
  const B = "bob_" + ts;
  const PWD = "secret123";

  // 1. signup 2 accounts
  const upA = await auth("signup", [A, PWD]);
  const upB = await auth("signup", [B, PWD]);
  check("signup A", Array.isArray(upA) && upA.length === 2, JSON.stringify(upA).slice(0, 40));
  check("signup B", Array.isArray(upB) && upB.length === 2, JSON.stringify(upB).slice(0, 40));

  // duplicate username rejected
  const dup = await auth("signup", [A, PWD]);
  check("signup trùng tên bị từ chối", dup && dup.err_code && /đã tồn tại/.test(dup.err_msg), JSON.stringify(dup));

  // 2. wrong password rejected
  const wrong = await auth("signin", [A, "WRONG"]);
  check("sai mật khẩu bị từ chối", wrong && wrong.err_code && /Sai tên đăng nhập hoặc mật khẩu/.test(wrong.err_msg), JSON.stringify(wrong));

  // 3. signin -> session
  const inA = await auth("signin", [A, PWD]);
  const inB = await auth("signin", [B, PWD]);
  check("signin A", Array.isArray(inA) && inA.length === 2, JSON.stringify(inA).slice(0, 40));
  check("signin B", Array.isArray(inB) && inB.length === 2, JSON.stringify(inB).slice(0, 40));

  const idA = inA[0], keyA = inA[1];
  const idB = inB[0], keyB = inB[1];

  // 4. A vào S1, B vào S1, A vào S2
  const a1 = await loginAndInfo(idA, keyA, 1);
  const b1 = await loginAndInfo(idB, keyB, 1);
  const a2 = await loginAndInfo(idA, keyA, 2);

  check("A/S1 có nhân vật", a1.player_id > 0, "id=" + a1.player_id + " gold=" + a1.gold);
  check("B/S1 có nhân vật riêng", b1.player_id > 0 && b1.player_id !== a1.player_id, "A=" + a1.player_id + " B=" + b1.player_id);
  check("A/S2 có nhân vật riêng", a2.player_id > 0 && a2.player_id !== a1.player_id, "S1=" + a1.player_id + " S2=" + a2.player_id);

  // 5. dữ liệu riêng (in-memory): SetLastGuide chỉ đổi guide của đúng kết nối
  await rpc(a1.ws, "SetLastGuide", [5]);
  const gA1 = await rpc(a1.ws, "GetLastGuide", []);
  const gB1 = await rpc(b1.ws, "GetLastGuide", []);
  const gA2 = await rpc(a2.ws, "GetLastGuide", []);
  check("guide A/S1 đổi", gA1.data.lastGuideId === 5, "lastGuideId=" + gA1.data.lastGuideId);
  check("guide B/S1 không bị ảnh hưởng", gB1.data.lastGuideId === 0, "lastGuideId=" + gB1.data.lastGuideId);
  check("guide A/S2 không bị ảnh hưởng", gA2.data.lastGuideId === 0, "lastGuideId=" + gA2.data.lastGuideId);

  // 6. đăng nhập lại A/S1 -> nạp ĐÚNG nhân vật cũ (không tạo mới)
  const a1b = await loginAndInfo(idA, keyA, 1);
  check("đăng nhập lại A/S1 nạp đúng nhân vật", a1b.player_id === a1.player_id, "id=" + a1b.player_id);

  // 7. DB: đúng số dòng characters
  const rows = await pool.query(
    "SELECT account_id, server_id, count(*)::int AS n FROM characters WHERE account_id = ANY($1::bigint[]) GROUP BY account_id, server_id ORDER BY account_id, server_id",
    [[idA, idB]]
  );
  const keyOf = (aid, sid) => (rows.rows.find((r) => Number(r.account_id) === Number(aid) && Number(r.server_id) === Number(sid)) || {}).n;
  check("DB: A có 1 nhân vật S1", keyOf(idA, 1) === 1, "n=" + keyOf(idA, 1));
  check("DB: A có 1 nhân vật S2", keyOf(idA, 2) === 1, "n=" + keyOf(idA, 2));
  check("DB: B có 1 nhân vật S1", keyOf(idB, 1) === 1, "n=" + keyOf(idB, 1));

  // 8. status server -> mã client (5 = đóng, 7 = bảo trì)
  await pool.query("UPDATE servers SET status='maintenance' WHERE id=3");
  let sl = await auth("get_server_list", []);
  check("S3 maintenance -> status 7", sl.servers.find((s) => s.id === 3).status === 7, "status=7");
  await pool.query("UPDATE servers SET status='closed' WHERE id=3");
  sl = await auth("get_server_list", []);
  check("S3 closed -> status 5", sl.servers.find((s) => s.id === 3).status === 5, "status=5");
  await pool.query("UPDATE servers SET status='open' WHERE id=3");
  sl = await auth("get_server_list", []);
  check("get_server_list trả 3 server", sl.servers.length === 3, sl.servers.map((s) => s.id + ":" + s.status).join(","));

  for (const ws of [a1.ws, b1.ws, a2.ws, a1b.ws]) try { ws.close(); } catch (_) {}

  console.log(`\nKẾT QUẢ: ${pass} PASS, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => {
  console.error("TEST ERROR: " + (e && e.stack || e));
  process.exit(1);
});
