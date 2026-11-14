// T182 (#180) — "ở chỗ thuê lính không thấy ninja CỦA MÌNH đang cho thuê".
//
// Màn Trại Lính (Bang Hội → Trại Lính, UnionView.js:415-462) lấy ba danh sách rồi dựng
// MercenaryCampView: tab "Lính" (自己的佣兵) = `GetPlayerHires`; tab "Tất cả" (所有佣兵) =
// `GetGroupHires` NỐI THÊM `GetPlayerHireEx` (MercenaryCampView.js:34-38). Client KHÔNG lọc chủ lính ở
// đâu cả, nên muốn tab "Tất cả" có lính của chính mình thì `GetPlayerHireEx` phải trả dòng của mình —
// và `GetGroupHires` phải trừ mình ra (E.hireOwn từ chối tự thuê, guild_store.js:559), không thì một
// lính hiện hai lần.
//
// Đối chứng âm: `git show <BASE>:work/server/handlers/zzz_guild_hires.js` (BASE = commit trước khi
// sửa) trả `GetPlayerHireEx: () => ({hires: []})` ⇒ phép kiểm C1/C2 ĐỎ.
//
// Chạy: MOCK_PORT=54900 PGDATABASE=ninja_test node work/tools/tests/t182_hire.js
const path = require("path");
const http = require("http");
const { spawn, execFileSync } = require("child_process");

const PORTS = require(path.join(__dirname, "../ports"));
const WSC = require(path.join(__dirname, "../ws_client"));
const SERVER = path.join(__dirname, "../../server");
const ADMIN_DIR = path.join(__dirname, "../../admin");
const ROOT = path.join(__dirname, "../..");
const REPO = path.join(ROOT, "..");

const PORT = PORTS.mockPort(182, "T182_MOCK_PORT");
if (!/_test$/.test(String(process.env.PGDATABASE || "ninja_test"))) {
  console.log("FAIL  PGDATABASE phải là DB *_test (đặt PGDATABASE=ninja_test)");
  process.exit(1);
}
const SCHEMA = String(process.env.T182_SCHEMA || "t182").toLowerCase();
process.env.PGDATABASE = PORTS.testDatabase(process.env.PGDATABASE || "ninja_test");
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";

const { Client: Pg } = require(path.join(SERVER, "node_modules/pg"));
const dbcfg = require(path.join(SERVER, "db/config"));

let passes = 0, fails = 0;
const check = (ok, msg) => {
  console.log((ok ? "PASS  " : "FAIL  ") + msg);
  if (ok) passes += 1; else fails += 1;
  return !!ok;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const D = (r) => (r && r.data) || {};
const errText = (e) => (e ? "error " + e.code + " " + e.msg : "ok");

function pgClient() {
  const cfg = {
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
    options: "-c search_path=" + SCHEMA + ",public",
  };
  return new Pg(cfg);
}
async function sql(text, params) {
  const c = pgClient();
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}
const env = (extra) => Object.assign({}, process.env, { PGDATABASE: process.env.PGDATABASE, PGOPTIONS: process.env.PGOPTIONS }, extra);

let mock = null;
async function startMock() {
  const child = spawn(process.execPath, [path.join(SERVER, "index.js")], {
    env: env({ MOCK_PORT: String(PORT), MOCK_TEST: "1", MOCK_RESET: "0", MOCK_LOG_CMDS: "0" }),
    cwd: SERVER, stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (b) => (log += String(b)));
  child.stderr.on("data", (b) => (log += String(b)));
  for (let i = 0; i < 120; i += 1) {
    await sleep(150);
    if (child.exitCode !== null) throw new Error("mock thoát sớm: " + log.slice(-400));
    const ok = await new Promise((res) => {
      const r = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=get_server_list", method: "POST" }, (x) => { x.resume(); res(true); });
      r.on("error", () => res(false));
      r.end("[]");
    });
    if (ok) return child;
  }
  throw new Error("mock không lên: " + log.slice(-400));
}
async function stopMock(child) {
  if (!child) return;
  try { await fetch("http://127.0.0.1:" + PORT + "/__shutdown"); } catch (e) { /* đã tắt */ }
  await new Promise((res) => { child.once("exit", res); setTimeout(res, 5000); });
}
async function authApi(api, body) {
  const r = await fetch("http://127.0.0.1:" + PORT + "/auth?api=" + api, { method: "POST", body: JSON.stringify(body) });
  return r.json();
}
const call = async (c, name, params) => {
  const r = await c.ask(name, params || []);
  return { data: D(r), error: (r && r.error) || null };
};
async function newPlayer(tag) {
  const stamp = Date.now() + "" + Math.floor(Math.random() * 1e5);
  const user = "t182_" + tag + "_" + stamp;
  const pass = "pw_" + stamp;
  const up = await authApi("signup", [user, pass]);
  if (!Array.isArray(up)) throw new Error("signup lỗi: " + JSON.stringify(up));
  const c = await WSC.connect(PORT, { defaultTimeoutMs: 8000 });
  const login = await call(c, "Login", [up[0], up[1], 1]);
  if (login.error) throw new Error("Login lỗi: " + JSON.stringify(login.error));
  await call(c, "PlayerInfo", []);
  return { c, me: Number(login.data.player_id), user, pass };
}
async function relogin(p) {
  const r = await authApi("signin", [p.user, p.pass]);
  if (!Array.isArray(r)) throw new Error("signin lỗi: " + JSON.stringify(r));
  p.c = await WSC.connect(PORT, { defaultTimeoutMs: 8000 });
  const login = await call(p.c, "Login", [r[0], r[1], 1]);
  if (login.error) throw new Error("Login lại lỗi: " + JSON.stringify(login.error));
  await call(p.c, "PlayerInfo", []);
  p.me = Number(login.data.player_id);
  return p;
}
let adminId = 0;
async function gmLevel(p, delta) {
  const adjust = require(path.join(ADMIN_DIR, "api/adjust"));
  const out = await adjust.adjust({
    params: [p.me], body: { level: delta, reason: "T182: dựng cấp đội để mở bang hội" },
    admin: { id: adminId }, ip: "127.0.0.1",
  });
  const want = Number((out.character || {}).level);
  for (let i = 0; i < 40; i += 1) {
    const lv = Number((D(await p.c.ask("PlayerInfo", [])).player_attr || {}).team_lv);
    if (lv === want) break;
    await sleep(150);
  }
  return Number((D(await p.c.ask("PlayerInfo", [])).player_attr || {}).team_lv);
}
// Danh sách "Tất cả" ĐÚNG như client dựng: GetGroupHires rồi nối GetPlayerHireEx
// (UnionView.js:415-462 → MercenaryCampView.js:34-38).
async function tabAll(p) {
  const g = (await call(p.c, "GetGroupHires", [])).data.hires || [];
  const ex = (await call(p.c, "GetPlayerHireEx", [])).data.hires || [];
  return { group: g, ex, merged: g.concat(ex) };
}
const myRows = async (p) => (await call(p.c, "GetPlayerHires", [])).data.hires || [];
const goldOf = async (p) => Number((D(await p.c.ask("PlayerInfo", [])).player_attr || {}).gold) || 0;
// Lùi mốc phái của MỌI lính trong bang để qua luật 30 phút (RemoveHire, guild_store.js HIRE.minCampSec).
async function backdateHires(sec) {
  return sql(`update server_state set data = jsonb_set(data, '{guilds}', (
      select jsonb_object_agg(k, jsonb_set(v, '{hires}', (
        select coalesce(jsonb_object_agg(hk, jsonb_set(jsonb_set(hv, '{hire_time}',
                 to_jsonb((hv->>'hire_time')::bigint - $1)), '{last_accrue}',
                 to_jsonb((hv->>'last_accrue')::bigint - $1))), '{}'::jsonb)
        from jsonb_each(v->'hires') t(hk, hv))))
      from jsonb_each(data->'guilds') u(k, v)))
    where name='guild'`, [Number(sec) || 0]);
}


(async () => {
  console.log("== T182 thuê lính theo lực chiến — mock=" + PORT + " schema=" + SCHEMA + " ==");
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await sql("CREATE SCHEMA " + SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 180000, cwd: REPO });
  const adminUser = "t182_owner";
  execFileSync(process.execPath, [path.join(ADMIN_DIR, "create_admin.js"), adminUser, "owner"], {
    env: env({ ADMIN_PASSWORD: "t182-owner-pass" }), encoding: "utf8", timeout: 60000, cwd: REPO,
  });
  adminId = Number((await sql("select id from admin_users where username=$1", [adminUser]))[0].id);
  mock = await startMock();
  const setTune = async (k, v) => {
    await sql("insert into server_tunables (server_id,key,value) values (0,$1,$2) on conflict (server_id,key) do update set value=excluded.value", [k, String(v)]);
    await stopMock(mock); mock = await startMock();
  };
  try {
    const A = await newPlayer("a");
    const B = await newPlayer("b");
    await gmLevel(A, 29);
    await gmLevel(B, 32);
    for (let i = 0; i < 3; i += 1) for (const box of [1, 2]) { await call(A.c, "BuyBox", [box, 1]); await call(B.c, "BuyBox", [box, 1]); }
    await call(A.c, "CreateGroup", ["BangT182", 20806]);
    const groupId = Number((D(await A.c.ask("PlayerGroupInfo", [])).playerGroup || {}).group_id);
    await call(B.c, "ApplyGroup", [groupId]);
    await call(A.c, "AduitGroupApplyLog", [B.me, 1]);
    const heroes = Object.keys(D(await A.c.ask("GetHeros", [])).heros || {}).map(Number);
    check(groupId > 0 && heroes.length >= 3, "A+B cùng bang, A có " + heroes.length + " ninja");

    // T2: ngưỡng = ratio × TB top5; đặt ratio=5 ⇒ không ninja nào đủ ⇒ lỗi rõ "Ninja quá yếu ... (cần ≥ N lực chiến)".
    await setTune("hire.min_power_ratio", 5);
    await relogin(A); await relogin(B);
    const weakTry = await call(A.c, "SetHire", [heroes[0]]);
    check(!!weakTry.error && /quá yếu.*cần ≥ \d+ lực chiến/.test(weakTry.error.msg), "T2 ninja yếu bị chặn: " + (weakTry.error && weakTry.error.msg));
    check((await myRows(A)).length === 0, "T2b ninja bị chặn không vào trại");
    await setTune("hire.min_power_ratio", 0.6);
    await relogin(A); await relogin(B);
    const okTry = await call(A.c, "SetHire", [heroes[0]]);
    const ok = okTry.error ? null : { id: heroes[0] };
    check(!!ok, "T1 ratio 0.6: ninja có lực chiến TB phái được (" + errText(okTry.error) + ")");
    const X = ok.id;
    const rows = await myRows(A);
    const r0 = rows[0];
    const P = Number(r0.power);
    check(P > 0 && Number(r0.max_gold) === Math.floor(P * 10) && Number(r0.cost_gold) === Math.max(1, Math.floor(P * 1)),
      "T3 max_gold=10×P, cost_gold=1×P (P=" + P + ", max=" + r0.max_gold + ", cost=" + r0.cost_gold + ")");
    const hj0 = JSON.parse(r0.hero);
    check(Number(hj0.fight_value) === P && hj0.has_awake !== undefined, "T4 bản chụp có fight_value == power và has_awake");

    // Income theo lực chiến: lùi mốc 2 giờ.
    await backdateHires(7200);
    await stopMock(mock); mock = await startMock(); await relogin(A); await relogin(B);
    const r1 = (await myRows(A))[0];
    const inc = Number(r1.camp_gold);
    const expect = Math.floor(P * 0.04) * 2;
    check(Math.abs(inc - expect) <= Math.ceil(P * 0.04 / 60) + 2, "T5 2 giờ ⇒ camp_gold ~ " + expect + " (có " + inc + ")");

    // B thuê ⇒ A +30 cống hiến; thuê lại cùng ngày ⇒ không cộng.
    const groupRow = ((await call(B.c, "GetGroupHires", [])).data.hires || []).find((r) => Number(r.hero_id) === X);
    check(groupRow && Number(groupRow.power) === P && Number(groupRow.cost_gold) === Number(r0.cost_gold), "T6 dòng người khác thấy power/giá đúng");
    const gpOf = async (p) => Number((D(await p.c.ask("PlayerInfo", [])).player_attr || {}).group_point) || 0;
    const key = A.me + "_" + X;
    const gold0 = await goldOf(B);
    const a0 = await gpOf(A);
    const found = (await call(B.c, "SearchTreasure", [])).data.treasure || {};
    const pl1 = await call(B.c, "BeforePlunderTreasure", [found.player_id, found.id, "", key]);
    const a1 = await gpOf(A);
    check(!pl1.error, "T7 B thuê X (" + errText(pl1.error) + "), B mất " + (gold0 - await goldOf(B)) + " vàng");
    check(a1 - a0 === 30, "T8 A +30 cống hiến (" + a0 + " → " + a1 + ")");
    const pl2 = await call(B.c, "BeforePlunderTreasure", [found.player_id, found.id, "", key]);
    check((await gpOf(A)) === a1, "T9 B thuê lại cùng ngày ⇒ không cộng thêm (" + errText(pl2.error) + ")");
    const r2 = (await myRows(A))[0];
    check(Number(r2.hire_point) === 30, "T10 dòng lính hiện hire_point=30 (" + r2.hire_point + ")");

    // Trần 300/ngày: chỉnh point_per_hire=200 ⇒ lần thuê tiếp của người khác chạm trần.
    // (dùng sổ guild trực tiếp: đã +30, thêm người thuê khác ảo)
    await setTune("hire.point_per_hire", 200);
    await relogin(A); await relogin(B);
    await sql(`update server_state set data = jsonb_set(data, '{guilds}', (select jsonb_object_agg(k, jsonb_set(v,'{hires}',(select jsonb_object_agg(hk, jsonb_set(hv,('{hired_by,'||$1||',pt_day}')::text[],'0'::jsonb)) from jsonb_each(v->'hires') t(hk,hv)))) from jsonb_each(data->'guilds') u(k,v))) where name='guild'`, [String(B.me)]);
    await stopMock(mock); mock = await startMock(); await relogin(A); await relogin(B);
    const b0 = await gpOf(A);
    const f2 = (await call(B.c, "SearchTreasure", [])).data.treasure || {};
    await call(B.c, "BeforePlunderTreasure", [f2.player_id, f2.id, "", key]);
    const b1 = await gpOf(A);
    check(b1 - b0 === 200, "T11 point_per_hire=200 áp ngay (đổi tunable ⇒ số đổi): +" + (b1 - b0));
    // Trần 300/ngày: reset cờ ngày của B rồi thuê tiếp ⇒ chỉ còn 300-30-200 = 70.
    await sql(`update server_state set data = jsonb_set(data, '{guilds}', (select jsonb_object_agg(k, jsonb_set(v,'{hires}',(select jsonb_object_agg(hk, jsonb_set(hv,('{hired_by,'||$1||',pt_day}')::text[],'0'::jsonb)) from jsonb_each(v->'hires') t(hk,hv)))) from jsonb_each(data->'guilds') u(k,v))) where name='guild'`, [String(B.me)]);
    await stopMock(mock); mock = await startMock(); await relogin(A); await relogin(B);
    const c0 = await gpOf(A);
    const f3 = (await call(B.c, "SearchTreasure", [])).data.treasure || {};
    await call(B.c, "BeforePlunderTreasure", [f3.player_id, f3.id, "", key]);
    check((await gpOf(A)) - c0 === 70, "T11b trần 300/ngày: +" + ((await gpOf(A)) - c0) + " (kỳ vọng 70)");
    check((await call(A.c, "GetPlayerHires", [])).data.hires[0].cost_gold === r0.cost_gold, "T12 giá không đổi khi chỉ đổi hệ số điểm");
    await setTune("hire.cost_per_power", 2);
    await relogin(A);
    const r3 = (await myRows(A))[0];
    check(Number(r3.cost_gold) === Math.floor(P * 2), "T13 đổi hire.cost_per_power=2 ⇒ cost_gold=" + r3.cost_gold);

    // Snapshot không đổi khi nâng cấp sau phái.
    const before = r3.hero;
    const h0 = ((await call(A.c, "GetHeros", [])).data.heros || {})[String(X)] || {};
    const adjust = require(path.join(ADMIN_DIR, "api/adjust"));
    await adjust.grantBag({ params: [A.me], body: { items: [{ kind: "item", ref_id: 10030, delta: 60 }], reason: "T182: sách kinh nghiệm" }, admin: { id: adminId }, ip: "127.0.0.1" });
    await sleep(800);
    const up = await call(A.c, "UseItem", [10030, X, 60]);
    const h1 = ((await call(A.c, "GetHeros", [])).data.heros || {})[String(X)] || {};
    const after = (await myRows(A))[0].hero;
    check(!up.error && Number(h1.lv) > Number(h0.lv), "T14a ninja đã lên cấp " + h0.lv + " → " + h1.lv + " (" + errText(up.error) + ")");
    check(before === after, "T14 bản chụp lính KHÔNG đổi sau khi nâng cấp ninja");

    // T15: lính CŨ thiếu rec.power (dữ liệu trước T182). Hàm hirePower phải tính lại từ hero JSON (heroPower export),
    // không được ném TypeError; power/cost/cap theo lực chiến. Bỏ export heroPower ⇒ ca này ĐỎ.
    const before15 = (await myRows(A)).find((r) => Number(r.hero_id) === X) || {};
    const costBefore = Number(before15.cost_gold), capBefore = Number(before15.max_gold), pBefore = Number(before15.power);
    await stopMock(mock); // flush RAM trước, rồi mới ghi DB (mock nạp lại state lúc khởi động)
    await sql(`update server_state set data = jsonb_set(data, '{guilds}', (
        select jsonb_object_agg(k, jsonb_set(v, '{hires}', (
          select coalesce(jsonb_object_agg(hk, hv - 'power'), '{}'::jsonb)
          from jsonb_each(v->'hires') t(hk, hv))))
        from jsonb_each(data->'guilds') u(k, v)))
      where name='guild'`);
    mock = await startMock();
    await relogin(A); await relogin(B);
    const stale = await call(A.c, "GetPlayerHires", []);
    check(!stale.error && (stale.data.hires || []).length >= 1, "T15a GetPlayerHires không lỗi với lính cũ thiếu power (" + errText(stale.error) + ")");
    const sr = (stale.data.hires || []).find((r) => Number(r.hero_id) === X) || {};
    check(Number(sr.power) === pBefore && Number(sr.power) > 0, "T15b power tính lại từ hero JSON = " + sr.power + " (trước " + pBefore + ")");
    check(Number(sr.cost_gold) === costBefore && Number(sr.max_gold) === capBefore,
      "T15c cost/cap theo lực chiến: cost " + sr.cost_gold + "/" + costBefore + ", cap " + sr.max_gold + "/" + capBefore);
    const gStale = await call(B.c, "GetGroupHires", []);
    check(!gStale.error && ((gStale.data.hires || []).find((r) => Number(r.hero_id) === X) || {}).power == pBefore,
      "T15d GetGroupHires (người khác) không lỗi, power đúng (" + errText(gStale.error) + ")");
    const exStale = await call(A.c, "GetPlayerHireEx", []);
    check(!exStale.error && Array.isArray((exStale.data || {}).hires), "T15e GetPlayerHireEx không lỗi (" + errText(exStale.error) + ")");
  } finally {
    await stopMock(mock);
  }
  console.log("== " + passes + " PASS / " + fails + " FAIL ==");
  process.exit(fails ? 1 : 0);
})().catch(async (e) => {
  console.log("FAIL  ngoại lệ: " + (e && e.stack || e));
  await stopMock(mock);
  process.exit(1);
});
