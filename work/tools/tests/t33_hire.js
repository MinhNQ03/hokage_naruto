// T33 (#180) — "ở chỗ thuê lính không thấy ninja CỦA MÌNH đang cho thuê".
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
// Chạy: MOCK_PORT=54900 PGDATABASE=ninja_test node work/tools/tests/t33_hire.js
const path = require("path");
const http = require("http");
const { spawn, execFileSync } = require("child_process");

const PORTS = require(path.join(__dirname, "../ports"));
const WSC = require(path.join(__dirname, "../ws_client"));
const SERVER = path.join(__dirname, "../../server");
const ADMIN_DIR = path.join(__dirname, "../../admin");
const ROOT = path.join(__dirname, "../..");
const REPO = path.join(ROOT, "..");

const PORT = PORTS.mockPort(33, "T33_MOCK_PORT");
if (!/_test$/.test(String(process.env.PGDATABASE || "ninja_test"))) {
  console.log("FAIL  PGDATABASE phải là DB *_test (đặt PGDATABASE=ninja_test)");
  process.exit(1);
}
const SCHEMA = String(process.env.T33_SCHEMA || "j126").toLowerCase();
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
  const user = "t33_" + tag + "_" + stamp;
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
    params: [p.me], body: { level: delta, reason: "T33: dựng cấp đội để mở bang hội" },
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
  console.log("== T33 #180 — mock=" + PORT + " schema=" + SCHEMA + " db=" + process.env.PGDATABASE + " ==");
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await sql("CREATE SCHEMA " + SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 180000, cwd: REPO });
  const adminUser = "t33_owner";
  execFileSync(process.execPath, [path.join(ADMIN_DIR, "create_admin.js"), adminUser, "owner"], {
    env: env({ ADMIN_PASSWORD: "t33-owner-pass" }), encoding: "utf8", timeout: 60000, cwd: REPO,
  });
  adminId = Number((await sql("select id from admin_users where username=$1", [adminUser]))[0].id);
  mock = await startMock();

  try {
    const A = await newPlayer("a");
    const B = await newPlayer("b");
    await gmLevel(A, 29);
    await gmLevel(B, 32);
    for (const box of [1, 2]) { await call(A.c, "BuyBox", [box, 1]); await call(B.c, "BuyBox", [box, 1]); }
    const aHeroes = Object.keys(D(await A.c.ask("GetHeros", [])).heros || {}).map(Number);
    check(aHeroes.length >= 1, "A có " + aHeroes.length + " ninja");

    await call(A.c, "CreateGroup", ["BangT33", 20806]);
    const groupId = Number((D(await A.c.ask("PlayerGroupInfo", [])).playerGroup || {}).group_id);
    await call(B.c, "ApplyGroup", [groupId]);
    await call(A.c, "AduitGroupApplyLog", [B.me, 1]);
    check(groupId > 0, "A+B cùng bang (group_id=" + groupId + ")");

    // Chưa có bang: vẫn phải là mảng RỖNG đúng dạng (new_account_audit.js:185 kỳ vọng
    // `{hires: []}` cho tài khoản mới — đổi GetPlayerHireEx không được làm vỡ dạng này).
    const exNoGuild = (await call(A.c, "GetPlayerHireEx", [])).data.hires;
    check(Array.isArray(exNoGuild) && exNoGuild.length === 0, "A0 chưa có bang: GetPlayerHireEx trả mảng rỗng");

    const X = aHeroes[0];
    const hire = await call(A.c, "SetHire", [X]);
    check(!hire.error, "A1 A \"Phái Lính\" ninja X=" + X + " (" + errText(hire.error) + ")");

    // A2 — tab "Lính" của chính A.
    const rows = await myRows(A);
    let hj = null;
    try { hj = JSON.parse((rows[0] || {}).hero || "null"); } catch (e) { hj = null; }
    check(rows.length === 1 && Number(rows[0].hero_id) === X && Number(rows[0].player_id) === A.me,
      "A2 GetPlayerHires của A có X đúng player_id/hero_id");
    check(!!hj && Number(hj.hero_id) === X && Number(hj.lv) > 0 && Number(hj.quality) > 0
      && Number(hj.hp) > 0 && Number(hj.atk) > 0 && Number(hj.def) > 0,
      "A3 hero là JSON có hero_id/lv/quality/hp/atk/def (MercenaryCampViewItem.js:31-45, UnionAllHiresItem.js:31-40)");
    check(Number(rows[0].max_gold) > 0 && Number(rows[0].cost_gold) > 0
      && Number(rows[0].hire_time) > Date.now() / 1000 - 60,
      "A4 max_gold/cost_gold/hire_time (>0, GIÂY) cho nhãn tiền công + giờ trực");

    // A5/C1 — tab "Tất cả" của chính A: LỖI #180 ở đây.
    const allA = await tabAll(A);
    const mineInAll = allA.merged.filter((r) => Number(r.player_id) === A.me && Number(r.hero_id) === X);
    check(mineInAll.length === 1,
      "C1 tab \"Tất cả\" của A thấy X ĐÚNG MỘT LẦN (group=" + allA.group.length + " ex=" + allA.ex.length + ")");
    check(allA.group.every((r) => Number(r.player_id) !== A.me),
      "C2 GetGroupHires của A KHÔNG chứa lính của chính A (không hiện 2 lần, không tự thuê)");
    const exRow = allA.ex.find((r) => Number(r.hero_id) === X) || {};
    let exHero = null;
    try { exHero = JSON.parse(exRow.hero || "null"); } catch (e) { exHero = null; }
    const nameA = String((D(await A.c.ask("PlayerInfo", [])).player_attr || {}).team_name || "");
    check(!!exHero && Number(exHero.hero_id) === X && Number(exHero.quality) > 0 && Number(exHero.lv) > 0
      && String(exRow.player_name) === nameA && Number(exRow.hero_lv) > 0 && Number(exRow.cost_gold) > 0,
      "C3 dòng GetPlayerHireEx đủ trường client vẽ (hero JSON, hero_lv, player_name, cost_gold — MercenaryCampView.js:41-60)");

    // B — người khác thấy để thuê.
    const allB = await tabAll(B);
    const rowB = allB.merged.find((r) => Number(r.player_id) === A.me && Number(r.hero_id) === X) || null;
    check(!!rowB && Number(rowB.cost_gold) > 0 && typeof rowB.player_name === "string",
      "B1 B thấy X của A trong danh sách thuê, có cost_gold + player_name");

    // B2 — B thuê X đánh thật (BeforeNinjaFight [heroOwn, hire_key], ExpeditionEmbattleView.js:724).
    const key = A.me + "_" + X;
    const bGold0 = await goldOf(B);
    const fight = await call(B.c, "BeforeNinjaFight", [[], key]);
    check(!fight.error, "B2 B thuê X mở trận được, hire_key=" + key + " (" + errText(fight.error) + ")");
    check(bGold0 - (await goldOf(B)) === Number(rowB && rowB.cost_gold),
      "B3 B bị trừ ĐÚNG cost_gold=" + Number(rowB && rowB.cost_gold));
    const afterPay = await myRows(A);
    check(Number((afterPay[0] || {}).hire_gold) === Number(rowB && rowB.cost_gold),
      "B4 A thấy tiền công hire_gold=" + Number((afterPay[0] || {}).hire_gold) + " ở tab \"Lính\"");
    const stX = (D(await A.c.ask("GetAllHeroStatus", [])).heros || []).find((r) => Number(r.hero_id) === X) || {};
    check(Number(stX.status) === 1,
      "B5 ninja X đang cho thuê hiện BẬN (status=1 CAMP_STATUS) trong GetAllHeroStatus (#174)");

    // B6/B7 — Cứ Điểm: thuê lính ở lượt CƯỚP MỎ cũng phải TRẢ tiền công
    // (`BeforePlunderTreasure [player_id, treasure_id, "heroIds", hire_key]` — zz_modes.js:647-658).
    const found = (await call(B.c, "SearchTreasure", [])).data.treasure || {};
    const pl = await call(B.c, "BeforePlunderTreasure", [found.player_id, found.id, "", key]);
    check(!pl.error, "B6 Cứ Điểm: B thuê X mở trận cướp mỏ (payHire ở BeforePlunderTreasure) ["
      + errText(pl.error) + "]");
    const hg2 = Number(((await myRows(A))[0] || {}).hire_gold);
    check(hg2 === 2 * Number(rowB && rowB.cost_gold),
      "B7 tiền công cộng dồn đúng sau 2 lượt thuê: hire_gold=" + hg2);

    // B8/C4 — đăng nhập lại + restart mock vẫn thấy.
    await relogin(A);
    await relogin(B);
    const hRow = (D(await A.c.ask("GetHeros", [])).heros || {})[String(X)] || {};
    check(Number(hRow.status) === 1,
      "C6 sau đăng nhập lại GetHeros trả status=1 (CAMP_STATUS) ⇒ ninja đang cho thuê vẫn bận ở mọi màn chọn ninja (#174)");
    const allA2 = await tabAll(A);
    check(allA2.merged.some((r) => Number(r.player_id) === A.me && Number(r.hero_id) === X),
      "C4 đăng nhập lại A vẫn thấy X trong tab \"Tất cả\"");
    await stopMock(mock);
    mock = await startMock();
    await relogin(A);
    const allA3 = await tabAll(A);
    check(allA3.merged.some((r) => Number(r.player_id) === A.me && Number(r.hero_id) === X)
      && Number((await myRows(A))[0].hire_gold) > 0,
      "C5 restart mock: X + tiền công vẫn còn (state bang nằm trong server_state)");

    // A6 — thu hồi: qua 30 phút thì "Lập tức về đội" trả tiền công và lính biến mất khỏi cả hai danh sách.
    await backdateHires(3600);
    await stopMock(mock);
    mock = await startMock();
    await relogin(A);
    const gold0 = await goldOf(A);
    const rm = await call(A.c, "RemoveHire", [X]);
    check(!rm.error && Number(rm.data.gold) > 0 && (await goldOf(A)) > gold0,
      "A6 thu hồi lính: trả tiền công gold=" + Number(rm.data.gold) + " (" + errText(rm.error) + ")");
    const allA4 = await tabAll(A);
    check(!allA4.merged.some((r) => Number(r.hero_id) === X && Number(r.player_id) === A.me)
      && (await myRows(A)).length === 0,
      "A7 thu hồi xong X biến mất khỏi tab \"Tất cả\" và \"Lính\"");

    // A8 — hết hạn thuê: gọi về ĐÚNG 30 phút thì bị từ chối, không mất lính.
    const hire2 = await call(A.c, "SetHire", [X]);
    const rmEarly = await call(A.c, "RemoveHire", [X]);
    const still = await myRows(A);
    check(!hire2.error && !!rmEarly.error && still.length === 1,
      "A8 chưa đủ 30 phút: RemoveHire bị từ chối (" + errText(rmEarly.error) + "), lính vẫn ở trại");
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
