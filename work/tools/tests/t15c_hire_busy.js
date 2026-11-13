// T15c — hai lỗi người chơi báo (#135, #136).
//
// #135 "trong bang không cho thuê lính được": màn Bang Hội → nút "Trại Lính" (UnionView.js:239-264)
//   mở `MercenaryCampView` sau 3 lệnh `GetPlayerHireEx → GetGroupHires → GetPlayerHires`
//   (UnionView.js:415-462). Trước job này: `SetHire`/`RemoveHire` = "chưa hỗ trợ" (zzz_unmodeled.js)
//   nên KHÔNG phái được lính; `GetGroupHires` = `[]` (g2.js) nên thành viên khác không thấy lính của
//   nhau để thuê; `GetPlayerHires` = `[]` nên tab "Lính" luôn 0/limit. Nay lính cho thuê là state CHUNG
//   của server trong bang (server/guild_store.js `g.hires`), và người khác dùng lính đó trong một trận
//   (`BeforeNinjaFight [heroOwn, hire_key]` — tranh_ba.md mục 5) thì TRẢ vàng cho chủ lính.
//
// #136 "ninja đã đặt giữ cứ điểm vẫn chọn được cho việc khác": client chỉ đọc `hero.idle` để vẽ nhãn
//   "Đang bận" và chặn bấm (MineralTeamItem.js:80-105, DispatchHiresView.js:57-62,109-121), với
//   0 = rảnh / 1 = đang phái trại lính / 2 = đang thủ mỏ (Hero.js:1093-1099). Server cũ trả cờ này
//   DUY NHẤT ở GetAllHeroStatus; `GetHeros` (LoginLogic.js:432 gán idle lúc đăng nhập) và `Hero`
//   (Player.js:195) vẫn trả `status` lưu DB = 0 ⇒ sau khi đăng nhập lại (mỏ sống qua đăng xuất, #131)
//   ninja đang thủ mỏ lại "rảnh". Nay cả 3 lệnh đi qua MỘT chỗ (server/hero_busy.js) và DugTreasure /
//   SetHire từ chối ninja đang bận.
//
// Đối chứng âm: nạp NGUYÊN VĂN file của commit trước khi sửa (`git show <BASE>:…`) và chứng minh các
// phép kiểm ở trên ĐỎ với code cũ.
//
// Chạy: MOCK_PORT=38000 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j92,public" \
//       node work/tools/tests/t15c_hire_busy.js
const path = require("path");
const fs = require("fs");
const http = require("http");
const Module = require("module");
const { spawn, execFileSync } = require("child_process");

const PORTS = require(path.join(__dirname, "../ports"));
const WSC = require(path.join(__dirname, "../ws_client")); // client WS dùng chung (khớp reply theo func_name)
const SERVER = path.join(__dirname, "../../server");
const ADMIN_DIR = path.join(__dirname, "../../admin");
const ROOT = path.join(__dirname, "../..");
const REPO = path.join(ROOT, "..");
const CLIENT = path.join(ROOT, "client/src");
// Cổng + schema RIÊNG: test này tự bật/tắt mock và DROP schema của nó, nên không được dùng cổng/schema
// của mảnh regress (trước đây lấy `MOCK_PORT` ⇒ mock tự spawn chết EADDRINUSE, test chạy nhờ mock DÙNG
// CHUNG rồi /__shutdown giết nó ⇒ mọi test sau trong mảnh ECONNREFUSED, DROP SCHEMA xoá dữ liệu mảnh).
const PORT = PORTS.mockPort(32, "T15C_MOCK_PORT");
if (!/_test$/.test(String(process.env.PGDATABASE || "ninja_test"))) {
  console.log("FAIL  PGDATABASE phải là DB *_test (đặt PGDATABASE=ninja_test) — test không chạm DB thật");
  process.exit(1);
}
const SCHEMA = String(process.env.T15C_SCHEMA || PORTS.schema("t15c")).toLowerCase();
process.env.PGDATABASE = PORTS.testDatabase(process.env.PGDATABASE || "ninja_test");
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";

const { Client: Pg } = require(path.join(SERVER, "node_modules/pg"));
const dbcfg = require(path.join(SERVER, "db/config"));
const BASE_COMMIT = process.env.T15C_BASE_COMMIT || "9faae921"; // master trước khi sửa #135/#136
const CONF = require(path.join(ROOT, "decoded/res_vn/res/ConfigData.json"));

let passes = 0, fails = 0;
const check = (ok, msg) => {
  console.log((ok ? "PASS  " : "FAIL  ") + msg);
  if (ok) passes += 1; else fails += 1;
  return !!ok;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const errText = (r) => (errOf(r) ? "error " + errOf(r).code + " " + errOf(r).msg : "ok");

// ---------------------------------------------------------------------------------------------
// Hạ tầng: schema + admin console + mock (giống tests/t11d_guild.js)
// ---------------------------------------------------------------------------------------------
function pgClient(schema) {
  const cfg = {
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
  };
  if (schema) cfg.options = "-c search_path=" + schema + ",public";
  return new Pg(cfg);
}
async function sql(text, params, schema) {
  const c = pgClient(schema);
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
    // Tiến trình của CHÍNH test phải còn sống: nếu cổng đang bị process khác giữ (EADDRINUSE), vòng chờ
    // sẽ "thành công" nhờ mock của người khác — đó đúng là lỗi đã làm chết mock dùng chung của mảnh.
    if (child.exitCode !== null) throw new Error("mock của test thoát sớm (exit " + child.exitCode + "): " + log.slice(-500));
    const ok = await new Promise((res) => {
      const r = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=get_server_list", method: "POST" }, (x) => { x.resume(); res(true); });
      r.on("error", () => res(false));
      r.end("[]");
    });
    if (ok) return child;
  }
  throw new Error("mock không lên: " + log.slice(-500));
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
async function call(c, name, params) {
  const r = await c.ask(name, params || []);
  return { data: D(r), error: errOf(r), raw: r };
}
async function newPlayer(tag) {
  const stamp = Date.now() + "" + Math.floor(Math.random() * 1e5);
  const user = "t15c_" + tag + "_" + stamp;
  const pw = "pw_" + stamp;
  const up = await authApi("signup", [user, pw]);
  if (!Array.isArray(up)) throw new Error("signup lỗi: " + JSON.stringify(up));
  const c = await WSC.connect(PORT, { defaultTimeoutMs: 8000 });
  const login = await call(c, "Login", [up[0], up[1], 1]);
  if (login.error) throw new Error("Login lỗi: " + JSON.stringify(login.error));
  await call(c, "PlayerInfo", []);
  return { c, me: Number(login.data.player_id), user, pass: pw, acc: up[0] };
}
async function relogin(p) {
  const r = await authApi("signin", [p.user, p.pass]);
  if (!Array.isArray(r)) throw new Error("signin lỗi: " + JSON.stringify(r));
  const c = await WSC.connect(PORT, { defaultTimeoutMs: 8000 });
  const login = await call(c, "Login", [r[0], r[1], 1]);
  if (login.error) throw new Error("Login lại lỗi: " + JSON.stringify(login.error));
  await call(c, "PlayerInfo", []);
  p.c = c;
  p.me = Number(login.data.player_id);
  return p;
}
const attrOf = async (p) => D(await p.c.ask("PlayerInfo", [])).player_attr || {};
const heroMap = async (p) => D(await p.c.ask("GetHeros", [])).heros || {};
const statusOfCmd = async (p) => {
  const out = {};
  for (const row of D(await p.c.ask("GetAllHeroStatus", [])).heros || []) out[Number(row.hero_id)] = Number(row.status);
  return out;
};
// GM console "Tiền & Thể lực" (work/admin/api/adjust.js) — đường có sẵn để nâng cấp đội lên ngưỡng 30
// của bang hội; không seed tay vào handler.
let adminId = 0;
async function gmLevel(p, delta) {
  const adjust = require(path.join(ADMIN_DIR, "api/adjust"));
  const out = await adjust.adjust({
    params: [p.me], body: { level: delta, reason: "T15c: dựng cấp đội để kiểm bang hội (Lv30)" },
    admin: { id: adminId }, ip: "127.0.0.1",
  });
  const want = Number((out.character || {}).level);
  for (let i = 0; i < 40; i += 1) {
    if (Number((await attrOf(p)).team_lv) === want) break;
    await sleep(150);
  }
  return { mode: out.mode, level: Number((await attrOf(p)).team_lv), want };
}
// Mỏ "đã đào đủ 4 giờ" (mỏ chín) sau lần đăng nhập lại: lùi create_time/plunder_time một khoảng.
async function ripenMines(accId, backSec) {
  return sql(`update characters set data = jsonb_set(data, '{misc,treasures}', (
      select jsonb_agg(jsonb_set(jsonb_set(t, '{create_time}', to_jsonb((t->>'create_time')::bigint - $2)),
                                         '{plunder_time}', to_jsonb((t->>'plunder_time')::bigint - $2)))
      from jsonb_array_elements(data->'misc'->'treasures') t))
    where account_id=$1`, [accId, Number(backSec) || 0]);
}
async function waitOffline(accId) {
  for (let i = 0; i < 80; i += 1) {
    const rows = await sql("select online_at, data->'misc'->'treasures' as tr from characters where account_id=$1", [accId]);
    if (rows.length && !rows[0].online_at) return rows[0].tr || [];
    await sleep(150);
  }
  return [];
}

// ---------------------------------------------------------------------------------------------
(async () => {
  console.log("== T15c #135/#136 — mock=" + PORT + " schema=" + SCHEMA + " ==");
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE", [], null);
  await sql("CREATE SCHEMA " + SCHEMA, [], null);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 180000, cwd: REPO });
  const adminUser = "t15c_owner";
  execFileSync(process.execPath, [path.join(ADMIN_DIR, "create_admin.js"), adminUser, "owner"], {
    env: env({ ADMIN_PASSWORD: "t15c-owner-pass" }), encoding: "utf8", timeout: 60000, cwd: REPO,
  });
  adminId = Number((await sql("select id from admin_users where username=$1", [adminUser]))[0].id);
  mock = await startMock();

  try {
    // =========================================================================== A. #135 — trại lính
    const A = await newPlayer("a");
    const B = await newPlayer("b");
    await gmLevel(A, 29);
    await gmLevel(B, 32);
    const aLv = Number((await attrOf(A)).team_lv);
    const bLv = Number((await attrOf(B)).team_lv);
    check(aLv === 30 && bLv === 33, "dựng cấp đội qua GM console: A=" + aLv + " B=" + bLv);

    // ninja thật của tài khoản: mở 2 rương hướng dẫn miễn phí (như tests/t14c_mine_tasks.js).
    for (const box of [1, 2]) { await call(A.c, "BuyBox", [box, 1]); await call(B.c, "BuyBox", [box, 1]); }
    const aHeroes = Object.keys(await heroMap(A)).map(Number);
    const bHeroes = Object.keys(await heroMap(B)).map(Number);
    check(aHeroes.length >= 2 && bHeroes.length >= 2, "A có " + aHeroes.length + " ninja, B có " + bHeroes.length + " ninja");

    const A1 = { out: await call(A.c, "SetHire", [aHeroes[0]]) };
    check(!!A1.out.error, "A1 đối chứng: SetHire khi CHƯA vào bang bị từ chối đúng lý do (" + errText(A1.out) + ")");

    const created = await call(A.c, "CreateGroup", ["BangT15c", 20806]);
    const groupId = Number((D(await A.c.ask("PlayerGroupInfo", [])).playerGroup || {}).group_id);
    await call(B.c, "ApplyGroup", [groupId]);
    const approved = await call(A.c, "AduitGroupApplyLog", [B.me, 1]);
    check(!created.error && !approved.error && groupId > 0,
      "tạo bang + duyệt B vào cùng bang (group_id=" + groupId + ")" + (created.error ? " · " + errText(created) : ""));

    const hire = await call(A.c, "SetHire", [aHeroes[0]]);
    const mineA = (await call(A.c, "GetPlayerHires", [])).data.hires || [];
    check(!hire.error && mineA.length === 1 && Number(mineA[0].hero_id) === aHeroes[0],
      "A2 A \"Phái Lính\" được: GetPlayerHires có 1 lính" + (hire.error ? " · " + errText(hire) : ""));
    let hj = null;
    try { hj = JSON.parse(mineA[0].hero); } catch (e) { hj = null; }
    check(!!hj && Number(hj.hero_id) === aHeroes[0] && Number(hj.lv) > 0 && Number(hj.quality) > 0 && Number(hj.hp) > 0
      && Number(hj.atk) > 0 && Number(hj.def) > 0,
      "A3 dòng GetPlayerHires đúng dạng client đọc: hero là JSON có lv/quality/hp/atk/def (MercenaryCampViewItem.js:31-45)");
    check(Number(mineA[0].max_gold) > 0 && Number(mineA[0].cost_gold) > 0 && Number(mineA[0].hire_time) > 0
      && Number(mineA[0].camp_gold) === 0 && Number(mineA[0].hire_gold) === 0,
      "A4 max_gold/cost_gold/hire_time (>0) + công tích luỹ bắt đầu 0 (client hiện (camp+hire)/max)");
    check(Math.abs(Number(mineA[0].hire_time) - Date.now() / 1000) < 15,
      "A5 hire_time là GIÂY theo đồng hồ server (client trừ Cache.getServerTime()/1000)");

    // Cờ BẬN = 1 ở trại lính, thấy được ở CẢ 3 lệnh trả `status`.
    const aStatus = await statusOfCmd(A);
    const aLogin = (await heroMap(A))[String(aHeroes[0])] || {};
    const aOne = D(await A.c.ask("Hero", [aHeroes[0]])).hero || {};
    check(Number(aStatus[aHeroes[0]]) === 1 && Number(aLogin.status) === 1 && Number(aOne.status) === 1,
      "A6 ninja đang phái ở trại lính: status = 1 (Hero.CAMP_STATUS) ở GetAllHeroStatus/GetHeros/Hero"
      + " (" + aStatus[aHeroes[0]] + "/" + aLogin.status + "/" + aOne.status + ")");

    // B thấy lính của A (tab "Tất cả"/"Lính") — dữ liệu đúng dạng WarEmbattleHireItem.
    const groupForB = (await call(B.c, "GetGroupHires", [])).data.hires || [];
    const rowA = groupForB.find((r) => Number(r.player_id) === A.me && Number(r.hero_id) === aHeroes[0]) || null;
    check(!!rowA && Number(rowA.cost_gold) > 0 && String(rowA.player_name).length >= 0 && !!rowA.hero
      && Number(rowA.player_lv) > 0 && Number(rowA.player_icon) >= 0,
      "A7 B (cùng bang) thấy lính của A: player_id/player_name/hero_id/hero/cost_gold (" + JSON.stringify(rowA && { p: rowA.player_id, h: rowA.hero_id, cost: rowA.cost_gold }) + ")");
    const groupForA = (await call(A.c, "GetGroupHires", [])).data.hires || [];
    check(!groupForA.some((r) => Number(r.player_id) === A.me),
      "A8 GetGroupHires KHÔNG chứa lính của chính mình (client nối GetPlayerHireEx vào cùng mảng — không hiện 2 lần)");
    check(rowA && Number(rowA.cost_gold) === Number(mineA[0].cost_gold),
      "A9 giá thuê B thấy = cost_gold của chủ lính (" + (rowA && rowA.cost_gold) + ")");

    // B thuê lính của A cho một lượt Tranh Bá: BeforeNinjaFight [heroOwn, hire_key].
    const bGoldBefore = Number((await attrOf(B)).gold);
    const hireKey = A.me + "_" + aHeroes[0];
    const ninjaFight = await call(B.c, "BeforeNinjaFight", [{}, hireKey]);
    const bGoldAfter = Number((await attrOf(B)).gold);
    check(!ninjaFight.error && !!D(ninjaFight.raw).sign,
      "A10 B thuê lính của A: BeforeNinjaFight trả sign" + (ninjaFight.error ? " · " + errText(ninjaFight) : ""));
    check(bGoldBefore - bGoldAfter === Number(rowA && rowA.cost_gold),
      "A11 B bị trừ ĐÚNG cost_gold khi thuê (" + bGoldBefore + "→" + bGoldAfter + ", giá " + (rowA && rowA.cost_gold) + ")");
    const mineAfterHire = (await call(A.c, "GetPlayerHires", [])).data.hires || [];
    check(Number(mineAfterHire[0] && mineAfterHire[0].hire_gold) === Number(rowA && rowA.cost_gold),
      "A12 A nhận phần thưởng: cột \"Thuê\" (hire_gold) = giá thuê, hiện ở bảng Nhận thù lao (CommissionRewardView.js:33-38)");

    const bogus = await call(B.c, "BeforeNinjaFight", [{}, A.me + "_" + (aHeroes[0] + 99999)]);
    check(!!bogus.error, "A13 đối chứng âm: thuê một lính KHÔNG có trong trại lính → lỗi (" + errText(bogus) + ")");
    const wrongGuild = await call(B.c, "BeforeNinjaFight", [{}, "999999_" + aHeroes[0]]);
    check(!!wrongGuild.error, "A14 đối chứng âm: hire_key của bang khác → lỗi, không trừ vàng (" + errText(wrongGuild) + ")");
    check(Number((await attrOf(B)).gold) === bGoldAfter,
      "A15 hai lần thuê hỏng KHÔNG trừ thêm vàng của B (" + Number((await attrOf(B)).gold) + ")");

    // #143 (T17): KHÔNG còn giãn cách 30 phút giữa hai lần phái — phái liền nhau được tới trần slot.
    const again = await call(A.c, "SetHire", [aHeroes[1]]);
    const hired2 = (await call(A.c, "GetPlayerHires", [])).data.hires || [];
    check(!again.error && hired2.length >= 2,
      "A16 phái lính thứ 2 NGAY LẬP TỨC được — giãn cách 30 phút đã bỏ (#143); trần slot perPlayer giữ "
      + "nguyên (D1 kiểm công thức) (" + errText(again) + ", đang phái " + hired2.length + ")");
    const same = await call(A.c, "SetHire", [aHeroes[0]]);
    check(!!same.error, "A17 phái lại CHÍNH ninja đã phái → lỗi, không nhân đôi dòng (" + errText(same) + ")");
    const early = await call(A.c, "RemoveHire", [aHeroes[0]]);
    check(!!early.error, "A18 \"Lập tức về đội\" trước 30 phút bị từ chối (MercenaryCampViewItem.js:80-86): " + errText(early));

    // =========================================================================== B. #136 — ninja BẬN
    const C = await newPlayer("c");
    for (const box of [1, 2]) await call(C.c, "BuyBox", [box, 1]);
    const cHeroes = Object.keys(await heroMap(C)).map(Number);
    check(cHeroes.length >= 2, "C có " + cHeroes.length + " ninja để kiểm Cứ Điểm");

    const dug = await call(C.c, "DugTreasure", [1, String(cHeroes[0])]);
    const stDug = await statusOfCmd(C);
    const loginDug = (await heroMap(C))[String(cHeroes[0])] || {};
    const oneDug = D(await C.c.ask("Hero", [cHeroes[0]])).hero || {};
    check(!dug.error && Number(stDug[cHeroes[0]]) === 2,
      "B1 C đặt 1 ninja trấn giữ cứ điểm: GetAllHeroStatus status = 2 (Hero.MINING_STATUS)" + (dug.error ? " · " + errText(dug) : ""));
    check(Number(loginDug.status) === 2 && Number(oneDug.status) === 2,
      "B2 CÙNG cờ đó ở GetHeros (status=" + loginDug.status + ") và Hero (status=" + oneDug.status + ") — "
      + "hai lệnh client gán `hero.idle` lúc ĐĂNG NHẬP (LoginLogic.js:432, Player.js:195)");

    const dup = await call(C.c, "DugTreasure", [2, String(cHeroes[0])]);
    check(!!dup.error, "B3 TỪ CHỐI đặt CÙNG một ninja vào mỏ thứ 2: " + errText(dup));
    const notMine = await call(C.c, "DugTreasure", [1, "10050"]);
    check(!!notMine.error, "B4 TỪ CHỐI đặt ninja không có trong tài khoản: " + errText(notMine));
    const notOwned = CONF.hero.map((r) => Number(r.id)).find((id) => aHeroes.indexOf(id) < 0);
    const hireMiner = await call(A.c, "SetHire", [notOwned]);
    check(!!hireMiner.error && /không có trong tài khoản/.test(String(errOf(hireMiner) && errOf(hireMiner).msg)),
      "B5 A không phái được ninja không có trong tài khoản mình (#" + notOwned + "): " + errText(hireMiner));

    // Sau ĐĂNG NHẬP LẠI (mỏ sống qua đăng xuất — #131) cờ bận vẫn còn.
    await C.c.close();
    await waitOffline(C.acc);
    await relogin(C);
    const stRelog = await statusOfCmd(C);
    const loginRelog = (await heroMap(C))[String(cHeroes[0])] || {};
    check(Number(stRelog[cHeroes[0]]) === 2 && Number(loginRelog.status) === 2,
      "B6 sau ĐĂNG NHẬP LẠI ninja vẫn BẬN: GetHeros status = " + loginRelog.status + ", GetAllHeroStatus = " + stRelog[cHeroes[0]]);

    // Ninja đang thủ mỏ không được phái ở trại lính (cùng một luật bận).
    const D2 = await newPlayer("d");
    await gmLevel(D2, 29);
    for (const box of [1, 2]) await call(D2.c, "BuyBox", [box, 1]);
    const dHeroes = Object.keys(await heroMap(D2)).map(Number);
    const created2 = await call(D2.c, "CreateGroup", ["Bang15c2", 20806]);
    const group2 = Number((D(await D2.c.ask("PlayerGroupInfo", [])).playerGroup || {}).group_id);
    const dugD = await call(D2.c, "DugTreasure", [1, String(dHeroes[0])]);
    const hireBusy = created2.error ? null : await call(D2.c, "SetHire", [dHeroes[0]]);
    if (created2.error || !group2) {
      check(false, "B7 dựng bang thứ 2 để kiểm SetHire với ninja đang thủ mỏ (" + errText(created2) + ")");
    } else {
      check(!dugD.error && !!hireBusy.error,
        "B7 ninja đang TRẤN GIỮ CỨ ĐIỂM không phái được ở trại lính: " + errText(hireBusy));
    }

    // Thu hoạch xong (mỏ chín) ⇒ hết bận.
    await C.c.close();
    await waitOffline(C.acc);
    await ripenMines(C.acc, 5 * 3600);
    await relogin(C);
    const st2 = await statusOfCmd(C);
    check(Number(st2[cHeroes[0]]) === 2, "B9 mỏ chín nhưng CHƯA thu hoạch: ninja vẫn bận (status = " + st2[cHeroes[0]] + ")");
    const myMines = (await call(C.c, "PlayerTreasure", [])).data.treasures || [];
    const rev = await call(C.c, "ReviceTreasure", [Number((myMines[0] || {}).id)]);
    const st3 = await statusOfCmd(C);
    check(!rev.error && Number(st3[cHeroes[0]]) === 0,
      "B10 THU HOẠCH xong thì ninja HẾT BẬN (status = " + st3[cHeroes[0]] + ")" + (rev.error ? " · " + errText(rev) : ""));

    // =========================================================================== C. Đối chứng âm (code cũ)
    function loadOld(relPath) {
      const src = execFileSync("git", ["show", BASE_COMMIT + ":" + relPath], { cwd: REPO, encoding: "utf8", maxBuffer: 1 << 26 });
      // File tạm KHÔNG có đuôi .js: `rpc_handlers.loadHandlers` quét handlers/*.js nên một file .js ở
      // đây sẽ bị nạp như handler thật; đuôi .tmp chỉ dùng cho `_compile` và bị xoá ngay sau đó.
      const file = path.join(REPO, relPath.replace(/\.js$/, "_T15C_old.tmp"));
      const m = new Module(file, null);
      m.filename = file;
      m.paths = Module._nodeModulePaths(path.dirname(file));
      m._compile(src, file);
      try { fs.unlinkSync(file); } catch (e) { /* đã xoá */ }
      return m.exports;
    }
    // Dựng state trong CHÍNH tiến trình test (cùng module state/guild_store) để so code cũ ⟷ code mới.
    const ST = require(path.join(SERVER, "state"));
    const OLD_HEROES = loadOld("work/server/handlers/z_seed_heroes.js");
    const OLD_G2 = loadOld("work/server/handlers/g2.js");
    const NEW_HEROES = require(path.join(SERVER, "handlers/z_seed_heroes.js"));
    const GUILD = require(path.join(SERVER, "guild_store"));
    const NEW_HIRES = require(path.join(SERVER, "handlers/zzz_guild_hires.js"));

    const st = ST.makeState();
    ST.setState(st);
    ST.setPlayerId(880001);
    const order = Object.keys(st.heroes).map(Number);
    const hid = order[0];
    const nowSec = Math.floor(Date.now() / 1000);
    st.misc.treasures = [{ id: 1, hero_ids: String(hid), create_time: nowSec, plunder_time: nowSec + 3600 }];
    const oldLogin = Number(OLD_HEROES.GetHeros().heros[hid].status);
    const newLogin = Number(NEW_HEROES.GetHeros().heros[hid].status);
    check(oldLogin === 0 && newLogin === 2,
      "C1 đối chứng âm: code cũ " + BASE_COMMIT + " trả GetHeros status = " + oldLogin + " cho ninja đang thủ mỏ"
      + " ⇒ phép kiểm B2 ĐỎ; code mới trả " + newLogin);
    const oldHeroCmd = Number(OLD_HEROES.Hero([hid]).hero.status);
    const newHeroCmd = Number(NEW_HEROES.Hero([hid]).hero.status);
    check(oldHeroCmd === 0 && newHeroCmd === 2,
      "C2 đối chứng âm: lệnh Hero cũ trả status = " + oldHeroCmd + " (push này xoá cờ bận trên client), code mới = " + newHeroCmd);

    // Hết mỏ (thu hoạch HOẶC mỏ bị dọn) ⇒ hết bận: cùng MỘT tập id, không có cờ lưu riêng.
    const DUG_OK = Number(NEW_HEROES.GetHeros().heros[hid].status) === 2;
    st.misc.treasures = [];
    check(DUG_OK && Number(NEW_HEROES.GetHeros().heros[hid].status) === 0,
      "B8 hết mỏ (danh sách mỏ rỗng) thì ninja HẾT BẬN ngay: status "
      + (DUG_OK ? "2→0" : "?"));

    // Trại lính: cùng một state bang, code cũ GetGroupHires = [] và SetHire = "chưa hỗ trợ".
    st.misc.treasures = [];                       // ninja đã hết bận mỏ để phái được ở trại lính
    GUILD.create("BangT15cOld", 20806);
    // Tài khoản mới chỉ có 1 ninja trong state khởi đầu: thêm ninja thứ 2 như mở rương hướng dẫn.
    const extraHero = CONF.hero.map((r) => Number(r.id)).find((id) => order.indexOf(id) < 0);
    ST.addHero(extraHero);
    const hireHero = extraHero;
    const hireOk = NEW_HIRES.SetHire([hireHero]);
    const mine0 = NEW_HIRES.GetPlayerHires().hires || [];
    check(!(hireOk && hireOk.error) && mine0.length === 1 && Number(mine0[0].hero_id) === hireHero,
      "C3 code mới: SetHire + GetPlayerHires chạy được trong tiến trình (1 lính)" + (hireOk && hireOk.error ? " · " + JSON.stringify(hireOk.error) : ""));
    const OLD_UNMODELED = loadOld("work/server/handlers/zzz_unmodeled.js");
    const oldSet = OLD_UNMODELED.SetHire();
    check(!!(oldSet && oldSet.error), "C4 đối chứng âm: code cũ SetHire trả lỗi \"" + String((oldSet || {}).error && (oldSet.error.msg || "")).slice(0, 60) + "\" ⇒ A2 ĐỎ");
    const oldGroup = OLD_G2.GetGroupHires();
    check(Array.isArray((oldGroup || {}).hires) && oldGroup.hires.length === 0,
      "C5 đối chứng âm: code cũ GetGroupHires luôn [] ⇒ A7 ĐỎ (thành viên bang không bao giờ thấy lính)");

    // =========================================================================== D. Công thức công/thuê (math, không chờ 30 phút)
    const lv = Math.max(1000, Number(GUILD.livePower(st.heroes[hireHero])) || 0);   // T182: công thức nay theo LỰC CHIẾN (tham số tên lv giữ cho gọn)
    check(GUILD.HIRE.incomePerHour(lv) > 0 && GUILD.HIRE.maxGold(lv) >= GUILD.HIRE.incomePerHour(lv) * 2
      && GUILD.HIRE.costGold(lv) > 0 && GUILD.HIRE.perPlayer() === 2 + Math.floor((Number(ST.attr.vip_lv) || 0) / 5),
      "D1 công thức phái/công/thuê đọc được (perPlayer = 2 + floor(vip/5) — MercenaryCampView.js:62-65,"
      + " income/max/cost = số của bản test, ghi ở bang_hoi.md mục 6)");
    // #143: giá trị còn trong global_var (tài liệu bang_hoi.md mục 6) nhưng SetHire KHÔNG dùng để chặn phái.
    check(GUILD.HIRE.cdSec() === 1800,
      "D2 GROUP_HIRE_CD_MINUTE (30) × 60 = " + GUILD.HIRE.cdSec() + " s — chỉ còn là hằng số cấu hình, KHÔNG chặn phái (#143)");
    check(GUILD.HIRE.minCampSec === 1800, "D3 thời gian tối thiểu trước khi gọi về = 30 phút (MercenaryCampViewItem.js:82)");

    console.log("---------------------------------------------");
    console.log("T15c: PASS " + passes + " / FAIL " + fails);
    if (fails) process.exitCode = 1;
  } finally {
    await stopMock(mock);
  }
})().catch(async (e) => {
  console.log("FAIL  test lỗi: " + (e && e.stack || e));
  await stopMock(mock);
  process.exit(1);
});
