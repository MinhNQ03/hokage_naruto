// Dựng tài khoản cho lần CLICK KIỂM #131 bằng SCRIPT (không click qua hướng dẫn):
// đăng ký → mở 2 rương hướng dẫn (có 2 ninja) → chiếm 2 cứ điểm (nhiệm vụ ngày #16 đạt 2/2) →
// SetLastGuide 99 (bỏ mask hướng dẫn) → GM console nâng cấp đội lên 30 (ngưỡng mở Cứ Điểm,
// MainScene.js:2541-2548) → in ra tài khoản/mật khẩu để Chrome đăng nhập.
// Chạy: MOCK_PORT=37701 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j82,public" \
//       T14C_ACC=t14c_click T14C_PASS=123456 node work/tools/reports/T14c/build_account.js
const path = require("path");
const http = require("http");
const { execFileSync } = require("child_process");
const SERVER = path.join(__dirname, "../../../server");
const ADMIN_DIR = path.join(__dirname, "../../../admin");
const WebSocket = require(path.join(SERVER, "node_modules/ws"));
const { Client: Pg } = require(path.join(SERVER, "node_modules/pg"));
const dbcfg = require(path.join(SERVER, "db/config"));
const PORT = Number(process.env.MOCK_PORT || 37701);
const SCHEMA = (String(process.env.PGOPTIONS || "").match(/search_path=([^,\s]+)/) || [])[1] || "j82";
const SERVER_ID = Number(process.env.T14C_SERVER || 3);   // client nhớ server của lần chơi trước (S3)
const ACC = process.env.T14C_ACC || ("t14c_click_" + Date.now());
const PASS = process.env.T14C_PASS || "123456";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const auth = (api, args) => new Promise((res) => {
  const r = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (x) => {
    let d = ""; x.on("data", (c) => (d += c)); x.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
  }); r.on("error", () => res(null)); r.end(JSON.stringify(args));
});
const PUSH = ["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast"];
function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let pending = null;
  ws.on("message", (m) => { const p = JSON.parse(m.toString()); if (PUSH.indexOf(p.func_name) >= 0) return; if (pending) { const f = pending; pending = null; f(p); } });
  return new Promise((res) => ws.on("open", () => res({
    ask: (fn, params) => new Promise((r2) => { const t = setTimeout(() => { pending = null; r2({ timeout: true }); }, 8000); pending = (p) => { clearTimeout(t); r2(p); }; ws.send(JSON.stringify({ func_name: fn, params })); }),
    close: () => new Promise((r) => { ws.on("close", r); ws.close(); setTimeout(r, 500); }),
  })));
}
const D = (r) => (r && r.data) || {};
async function sql(text, params) {
  const c = new Pg({ host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432, database: dbcfg.cfg.PGDATABASE, user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD, options: "-c search_path=" + SCHEMA + ",public" });
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}
(async () => {
  // Tài khoản đã có (chạy lại) thì đăng nhập, chưa có thì đăng ký — cả hai đều qua /auth.
  let up = await auth("signin", [ACC, PASS]);
  if (!Array.isArray(up)) up = await auth("signup", [ACC, PASS]);
  if (!Array.isArray(up)) { console.log("FAIL signup/signin " + JSON.stringify(up)); process.exit(1); }
  const ws = await connect();
  await ws.ask("Login", [up[0], up[1], SERVER_ID]);
  await ws.ask("PlayerInfo", []);
  await ws.ask("SetLastGuide", [99]);
  await ws.ask("BuyBox", [1, 1]);
  await ws.ask("BuyBox", [2, 1]);
  const heroes = Object.keys(D(await ws.ask("GetHeros", [])).heros || {}).map(Number);
  for (let i = 0; i < 2; i += 1) {
    const r = await ws.ask("DugTreasure", [1, String(heroes[i])]);
    if (r.error) console.log("WARN chiếm mỏ " + (i + 1) + ": " + JSON.stringify(r.error));
  }
  const dc = D(await ws.ask("DailyInfo", [])).dailyCount || {};
  console.log("progress #16 = " + dc.PLAYER_DIALY_TASK_16 + "/2, DUG_COUNT = " + dc.DUG_COUNT + ", heroes = " + heroes.join(","));
  await ws.close();
  // chờ mock nhả nhân vật (online_at NULL) để GM ghi thẳng + Chrome đăng nhập sạch
  for (let i = 0; i < 60; i += 1) {
    const rows = await sql("select online_at from characters where account_id=$1 and server_id=$2", [up[0], SERVER_ID]);
    if (rows.length && !rows[0].online_at) break;
    await sleep(200);
  }
  // GM console "Tiền & Thể lực": cấp đội lên 30 (delta = 30 - hiện tại) — đúng đường GM có sẵn.
  const adminUser = "t14c_owner_" + Date.now();
  execFileSync(process.execPath, [path.join(ADMIN_DIR, "create_admin.js"), adminUser, "owner"], {
    env: Object.assign({}, process.env, { ADMIN_PASSWORD: "t14c-owner-pass" }), encoding: "utf8", timeout: 60000,
  });
  const adminId = Number((await sql("SELECT id FROM admin_users WHERE username = $1", [adminUser]))[0].id);
  const charRow = (await sql("SELECT id, level FROM characters WHERE account_id=$1 and server_id=$2", [up[0], SERVER_ID]))[0];
  const adjust = require(path.join(ADMIN_DIR, "api/adjust"));
  await adjust.adjust({
    params: [charRow.id],
    body: { reason: "T14c #131: nâng cấp đội lên 30 để mở Cứ Điểm cho lần click kiểm", level: 30 - Number(charRow.level) },
    admin: { id: adminId }, ip: "127.0.0.1",
  });
  const after = (await sql("SELECT id, level, gold, stone FROM characters WHERE account_id=$1 and server_id=$2", [up[0], SERVER_ID]))[0];
  console.log("account=" + ACC + " pass=" + PASS + " account_id=" + up[0] + " character=" + after.id + " team_lv=" + after.level + " stone=" + after.stone);
  process.exit(0);
})().catch((e) => { console.log("ERR " + (e && e.stack || e)); process.exit(1); });
