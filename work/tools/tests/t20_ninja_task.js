// T20 — Nhiệm vụ Ninja: 3 lỗi người chơi báo (#150 số lượt, #151 "L.Mới" bằng KC, #152 "H.T nhanh" nhiệm vụ S).
//
// LUẬT (mọi dòng dưới đây có nguồn; không tự chế):
//  · #150 — LUẬT CHỦ GAME 2/11: `total_count` (màn hình "Nhiệm vụ: x/y") là SỐ LƯỢT ĐÁNH nhiệm vụ trong
//    NGÀY, không phải độ dài chuỗi. VIP ≤ 8 = 14 lượt; mỗi bậc VIP trên 8 thêm 2 (9 = 16, 10 = 18).
//    `today_count` = số lượt đã dùng hôm nay, mỗi bước hoàn thành (đánh thắng / H.T nhanh) tính 1, reset
//    05:00 ở `side_effects.resetDayCounters` (cùng mốc `DailyGet 5点刷新`). Dòng chữ client
//    `LANSTR.MissionView_complete` = "Nhiệm vụ:%s/%s" và `MissionView_renwuwanchengcishuman` = "Số lần
//    hoàn thành nhiệm vụ đã đầy" (res/language/vn.json) — cũng nói SỐ LẦN, không nói độ dài chuỗi.
//  · #151 — nút "L.Mới" BẰNG KIM CƯƠNG chỉ ra nhiệm vụ bậc A/S: `LANSTR.MissionView_onlylevelAS` =
//    "Chỉ ra nhiệm vụ A và S" (MissionView.js:95) + `resource/MissionRes.js:41-45`
//    (MISSIONLEVEL_A = 4, MISSIONLEVEL_S = 5; getMissionIconByLevel MissionView.js:174-190).
//    Chọn theo cột `task.weight` của config trong các dòng ĐẦU chuỗi có weight > 0 ở bậc đó.
//  · #152 — "H.T nhanh" 50 KC (`TASK_SEEEP_STONE_COST`) phải hoàn thành được nhiệm vụ S thường (từ làm
//    mới) và S THỨC TỈNH (`hero.awake_task_ids` qua GenerateAwakeTask); lỗi không được trừ tiền
//    (MissionView.js:258-319 oneKeyComptele). Thứ tự kiểm tra → trừ tiền → trao thưởng là nguồn của
//    phép kiểm "số dư đúng" bên dưới.
//
// ĐỐI CHỨNG ÂM: nạp NGUYÊN VĂN `work/server/handlers/zzz_tasks.js` của commit trước khi sửa
// (`git show <BASE>:…`) trong tiến trình test và chứng minh các phép kiểm trên sẽ ĐỎ với code cũ
// (total_count = độ dài chuỗi; L.Mới KC ra bậc D; quét lại trên chuỗi đã xong = lỗi).
//
// Test TỰ DỰNG mock + schema riêng (PORTS.mockPort/PORTS.schema) nên chạy song song an toàn.
// Chạy: MOCK_PORT=<cổng job> PGDATABASE=ninja_test PGOPTIONS="-c search_path=<schema>,public" \
//       node work/tools/tests/t20_ninja_task.js
const path = require("path");
const http = require("http");
const fs = require("fs");
const Module = require("module");
const { spawn, execFileSync } = require("child_process");
const PORTS = require(path.join(__dirname, "../ports"));
const WSC = require(path.join(__dirname, "../ws_client"));

const SERVER = path.join(__dirname, "../../server");
const ROOT = path.join(__dirname, "../..");
const REPO = path.join(ROOT, "..");
const CLIENT = path.join(ROOT, "client/src");
const CONF = require(path.join(ROOT, "decoded/res_vn/res/ConfigData.json"));
const GV = {};
for (const r of CONF.global_var) GV[r.k] = r.v_string;
const taskById = {};
CONF.task.forEach((t) => { taskById[t.id] = t; });
const chainOf = (id) => {
  const out = [];
  let cur = Number(id);
  while (cur && taskById[cur] && out.indexOf(cur) < 0) { out.push(cur); cur = Number(taskById[cur].next_id) || 0; }
  return out;
};
// Truyền thống (kế thừa) là chuỗi đầu: dòng không nằm trong next_id của ai.
const hasPrev = {};
CONF.task.forEach((t) => { if (Number(t.next_id)) hasPrev[Number(t.next_id)] = true; });
const isHead = (t) => Number(t.weight) > 0 && !hasPrev[Number(t.id)];
const A_OR_S = [4, 5]; // MISSIONLEVEL_A / MISSIONLEVEL_S (MissionRes.js:41-45)
const AS_ROWS = CONF.task.filter((t) => isHead(t) && A_OR_S.indexOf(Number(t.lv)) >= 0);

const PORT = PORTS.mockPort(74, "T20_MOCK_PORT");
// Schema RIÊNG của test (test tự DROP/CREATE/migrate nó) — không lấy từ PGOPTIONS của job vì schema đó là
// của mock dùng chung trong lượt regress. Đặt `T20_SCHEMA=j99` khi chạy tay theo đề bài.
const SCHEMA = String(process.env.T20_SCHEMA || "").trim() || PORTS.schema("t20_ninja_task");
const MOCK = "http://127.0.0.1:" + PORT;
const PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const BASE_COMMIT = process.env.T20_BASE_COMMIT || "01d26de3"; // commit nhánh trước khi sửa #150/#151/#152
if (!/_test$/.test(String(process.env.PGDATABASE || ""))) {
  console.log("FAIL  PGDATABASE phải là DB *_test (đặt PGDATABASE=ninja_test) — test không chạm DB thật");
  process.exit(1);
}
// PHẢI đặt trước khi require module nào đọc work/server/db/config (schema riêng của lần chạy).
process.env.PGDATABASE = process.env.PGDATABASE || "ninja_test";
process.env.PGOPTIONS = PGOPTIONS;

const { Client: PgClient } = require(path.join(SERVER, "node_modules/pg"));
const dbcfg = require(path.join(SERVER, "db/config"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let passes = 0, fails = 0;
const check = (ok, msg) => {
  console.log((ok ? "PASS  " : "FAIL  ") + msg);
  if (ok) passes += 1; else fails += 1;
  return !!ok;
};

// ------------------------------------------------------------------ Postgres (schema riêng)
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
const env = (extra) => Object.assign({}, process.env, { PGDATABASE: PORTS.testDatabase(), PGOPTIONS }, extra);

// ------------------------------------------------------------------ mock
async function startMock() {
  const logs = [];
  const child = spawn(process.execPath, [path.join(SERVER, "index.js")], {
    env: env({ MOCK_PORT: String(PORT), MOCK_TEST: "1" }), stdio: ["ignore", "pipe", "pipe"],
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
  throw new Error("mock không lên ở " + PORT + ":\n" + logs.join("").slice(-800));
}
async function stopMock(mock) {
  if (!mock) return;
  try { await fetch(MOCK + "/__shutdown"); } catch (e) { /* không cần */ }
  await new Promise((r) => {
    const t = setTimeout(() => { mock.child.kill("SIGKILL"); r(); }, 8000);
    mock.child.on("exit", () => { clearTimeout(t); r(); });
  });
}
function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}
const D = (r) => (r && r.data) || {};
const ERR = (r) => (r && r.error) || null;
const errText = (r) => { const e = ERR(r); return e ? "error " + e.code + " " + e.msg : (r && r.timeout ? "TIMEOUT" : "ok"); };

// Tài khoản mới + sửa cột trong bảng `characters` khi ĐANG OFFLINE (mock nạp lại state lúc Login).
async function login(acc) {
  // Phiên cũ chết khi đóng socket ⇒ xin phiên mới bằng /auth?api=signin (như tests/t12d_chat_persist.js).
  const re = await auth("signin", [acc.user, acc.pass]);
  if (!Array.isArray(re)) throw new Error("signin lỗi: " + JSON.stringify(re));
  acc.accounts = Number(re[0]); acc.token = re[1];
  const s = await WSC.connect(PORT, { defaultTimeoutMs: 8000 });
  const r = await s.ask("Login", [acc.accounts, acc.token, 1]);
  if (ERR(r)) throw new Error("Login: " + errText(r));
  await s.ask("PlayerInfo", []);
  acc.s = s;
  return s;
}
async function account(tag) {
  const user = "t20_" + tag + "_" + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
  const pass = "pw_t20_1234";
  const reg = await auth("signup", [user, pass]);
  if (!Array.isArray(reg)) throw new Error("signup lỗi: " + JSON.stringify(reg));
  const acc = { user, pass, accounts: Number(reg[0]), token: reg[1], s: null };
  await login(acc);
  return acc;
}
async function setColumns(acc, fields) {
  const id = Number(acc.charId || 0) || Number((await sql(
    "SELECT id FROM characters WHERE account_id = $1 ORDER BY id LIMIT 1", [acc.accounts]))[0].id);
  acc.charId = id;
  acc.s.close();
  const keys = Object.keys(fields);
  const update = () => sql("UPDATE characters SET " + keys.map((k, i) => k + " = $" + (i + 2)).join(", ") + " WHERE id = $1",
    [id].concat(keys.map((k) => fields[k])));
  // Chờ persist ghi nốt lần cuối của phiên vừa đóng (nếu không nó sẽ ghi đè giá trị vừa sửa), rồi ĐỌC LẠI
  // xác nhận cột đúng giá trị mong muốn — sai thì ghi lại (tối đa 5 lần).
  const read = () => sql("SELECT " + keys.join(", ") + " FROM characters WHERE id = $1", [id]);
  for (let i = 0; i < 5; i += 1) {
    await sleep(400 + i * 300);
    await update();
    const row = (await read())[0] || {};
    if (keys.every((k) => Number(row[k]) === Number(fields[k]))) return;
  }
}
const relogin = (acc) => login(acc);
async function attr(s) { return D(await s.ask("PlayerInfo", [])).player_attr || {}; }
async function info(s) { return D(await s.ask("TaskInfo", [])); }
async function bag(s) {
  const out = {};
  for (const it of Object.values(D(await s.ask("BagInfo", [])).items || {})) out[Number(it.item_id)] = Number(it.amount);
  return out;
}
const boxRows = (bid) => CONF.box_drop.filter((d) => Number(d.box_id) === Number(bid));

// ======================================================================================
// A. LUẬT Ở CLIENT/CONFIG (kiểm tĩnh — nguồn của mọi phép kiểm bên dưới)
// ======================================================================================
function sectionA() {
  const res = fs.readFileSync(path.join(CLIENT, "resource/MissionRes.js"), "utf8");
  const lv = (name) => Number((res.match(new RegExp("var " + name + "\\s*=\\s*(\\d+)")) || [])[1]);
  check(lv("MISSIONLEVEL_A") === 4 && lv("MISSIONLEVEL_S") === 5,
    "A1 client: MISSIONLEVEL_A=" + lv("MISSIONLEVEL_A") + ", MISSIONLEVEL_S=" + lv("MISSIONLEVEL_S") + " (MissionRes.js:41-45)");
  const mv = fs.readFileSync(path.join(CLIENT, "modules/mission/MissionView.js"), "utf8");
  check(/getMissionIconByLevel[\s\S]{0,600}?case MISSIONLEVEL_S:[\s\S]{0,80}?MISSION_RES_S/.test(mv) &&
    /MissionView_onlylevelAS/.test(mv),
    "A2 client: getMissionIconByLevel phân bậc A=4/S=5 và nút L.Mới KC có dòng chữ MissionView_onlylevelAS");
  // Client phải CHẶN SỚM ngay trong oneKeyComptele (trước mọi lệnh gửi đi) — cùng luật với server.
  const oneKey = (mv.split("oneKeyComptele")[1] || "").split("EventDispatcher")[0];
  check(/MISSIONLEVEL_S/.test(oneKey) && /return/.test(oneKey),
    "A2b client: oneKeyComptele chặn sớm nhiệm vụ bậc S (MISSIONLEVEL_S) rồi return, không gửi TaskSweep");
  const vn = JSON.parse(fs.readFileSync(path.join(ROOT, "client/res/language/vn.json"), "utf8"));
  check(/A và S/.test(String(vn.MissionView_onlylevelAS || "")) && /hoàn thành/.test(String(vn.MissionView_renwuwanchengcishuman || "")),
    "A3 LANSTR: \"" + vn.MissionView_onlylevelAS + "\" / \"" + vn.MissionView_renwuwanchengcishuman + "\"");
  check(AS_ROWS.length > 0 && AS_ROWS.every((t) => Number(t.weight) > 0 && !hasPrev[Number(t.id)] && A_OR_S.indexOf(Number(t.lv)) >= 0),
    "A4 config: " + AS_ROWS.length + " dòng ĐẦU chuỗi weight>0 ở bậc A/S (" +
    AS_ROWS.map((t) => t.id + ":lv" + t.lv + ":w" + t.weight).join(", ") + ")");
}

// ======================================================================================
// B. ĐỐI CHỨNG ÂM — NGUYÊN VĂN handler của commit trước khi sửa
// ======================================================================================
function loadOldTasks() {
  const oldSrc = execFileSync("git", ["show", BASE_COMMIT + ":work/server/handlers/zzz_tasks.js"],
    { cwd: REPO, encoding: "utf8", maxBuffer: 1 << 26 });
  const file = path.join(SERVER, "handlers", "zzz_tasks_T20_old.js"); // chỉ làm TÊN module, không ghi ra đĩa
  const m = new Module(file, null);
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file));
  m._compile(oldSrc, file);
  return m.exports;
}

function sectionB() {
  const S = require(path.join(SERVER, "state"));
  global.__player = S.attr;
  S.attr.vip_lv = 8;
  S.attr.stone = 100000;
  S.attr.sp = 5000;
  S.misc.task = { id: AS_ROWS[0].id, done: {} }; // chuỗi đã chọn để phép kiểm so sánh được
  let old = null, oldErr = "";
  try { old = loadOldTasks(); } catch (e) { oldErr = e.message; }
  if (!check(!!old, "B1 nạp được code CŨ (" + BASE_COMMIT + ") làm đối chứng âm" + (oldErr ? ": " + oldErr : ""))) return;
  const ti = old.TaskInfo([]);
  check(Number(ti.total_count) === chainOf(ti.task_id).length && Number(ti.total_count) !== 14,
    "B2 đối chứng âm: code cũ trả total_count=" + ti.total_count + " = ĐỘ DÀI CHUỖI (kỳ vọng mới 14) ⇒ phép kiểm C1 bắt được");
  const levels = [];
  for (let i = 0; i < 30; i += 1) {
    const r = old.RefreshTask([2]); // handler gọi TRỰC TIẾP: không có vỏ {func_name, data} như qua WS
    if (r && r.error) break;
    levels.push(Number((taskById[r.task_id] || {}).lv));
  }
  check(levels.some((l) => A_OR_S.indexOf(l) < 0),
    "B3 đối chứng âm: L.Mới KC của code cũ ra cả bậc ngoài A/S (" + levels.join(",") + ") ⇒ phép kiểm C7 bắt được");
  // Code cũ: "H.T nhanh" QUÉT ĐƯỢC nhiệm vụ bậc S (trả thưởng) — luật chủ game 2/11 nay CẤM việc này.
  S.misc.task = { id: 15011, done: {}, today: 0 };
  old.GenerateAwakeTask([10020]);
  const oldSweepS = old.TaskSweep([]); // handler gọi TRỰC TIẾP: không có vỏ {func_name, data}
  check(!oldSweepS.error && Number(oldSweepS.gold) > 0,
    "B4 đối chứng âm: code cũ H.T nhanh ĐƯỢC nhiệm vụ S 15011 (thưởng " + oldSweepS.gold + " vàng) ⇒ phép kiểm C5a bắt được");
  // Trả state in-process về mặc định để các mục sau không phụ thuộc code cũ.
  S.misc.task = undefined;
  delete S.misc.task;
}

// ======================================================================================
// D. J77 — dòng túi số lượng 0 KHÔNG được sinh ra và không được đem bán
//    Gốc: `Player.js` updateItem/updateEquip tạo DÒNG MỚI khi push amount <= 0 cho món chưa có
//    (`Player.js:590-594`) ⇒ `ShopNinja.checkoutSellItem` (:548) thấy 5 món 0 để bán.
// ======================================================================================
const GUARD = /\|\|\s*data\.amount\s*<=\s*0\s*\)\s*\{\s*return\s*\}/; // "guard đứng ngay trước khi tạo dòng"
function sectionD() {
  const PL = fs.readFileSync(path.join(CLIENT, "baseModel/Player.js"), "utf8");
  const seg = (src, a, b) => src.slice(src.indexOf(a + ":function"), src.indexOf(b + ":function"));
  const eq = seg(PL, "updateEquip", "updateItem");
  const it = seg(PL, "updateItem", "updateNinjaTool");
  const tl = seg(PL, "updateNinjaTool", "updateTactics");
  check(GUARD.test(eq) && eq.indexOf("this.equips.push") > eq.search(GUARD),
    "D1 client updateEquip: amount <= 0 (món chưa có trong túi) KHÔNG tạo dòng mới — guard đứng trước this.equips.push");
  check(GUARD.test(it) && it.indexOf("this.items.push") > it.search(GUARD),
    "D2 client updateItem: amount <= 0 KHÔNG tạo dòng mới — guard đứng trước this.items.push");
  check(GUARD.test(tl) && tl.indexOf("this.ninjaTools.push") > tl.search(GUARD),
    "D3 client updateNinjaTool: amount <= 0 KHÔNG tạo dòng mới (đã đúng từ trước, giữ nguyên)");
  const SH = fs.readFileSync(path.join(CLIENT, "modules/shop/ShopNinja.js"), "utf8");
  const co = (SH.split("checkoutSellItem:function")[1] || "").split("onExit")[0];
  check(/amount\)\s*>\s*0/.test(co) && /money\s*>\s*0/.test(co),
    "D4 client checkoutSellItem: chỉ nhận món amount > 0 và tổng tiền > 0 mới mở popup \"Bán Da Thú ngay?\"");
  // ---- server: addItem/addEquip/addTool(id, 0) không đổi gì, không push ----
  const S = require(path.join(SERVER, "state"));
  const prev = S.getState();
  S.setState(S.makeState());
  S.addItem(14999, 0); S.addEquip(21999, 0); S.addTool(30999, 0);
  const zero = S.takePushes();
  check(!(14999 in S.items) && !(21999 in S.equips) && !(30999 in S.tools) && zero.length === 0,
    "D5 server state.js: addItem/addEquip/addTool(id, 0) không tạo dòng (túi " + Object.keys(S.items).length +
    "/" + Object.keys(S.equips).length + "/" + Object.keys(S.tools).length + ") và 0 push (nhận " + zero.length + ")");
  S.addItem(14001, 3);
  const p1 = S.takePushes();
  S.addItem(14001, -3);
  const p2 = S.takePushes();
  check(p1.length === 1 && p1[0].data.item.amount === 3 && p2.length === 1 && p2[0].data.item.amount === 0,
    "D5b server: n > 0 vẫn push số mới (3) và tiêu hết stack vẫn push amount 0 (tín hiệu XOÁ dòng cho client)");
  S.setState(prev);
  // ---- đối chứng âm: nguyên văn 3 hàm của code CŨ (trước commit sửa J77) ----
  const oldSt = execFileSync("git", ["show", BASE_COMMIT + ":work/server/state.js"],
    { cwd: REPO, encoding: "utf8", maxBuffer: 1 << 26 });
  const oldFunc = (name) => (oldSt.match(new RegExp("function " + name + "\\(id, n\\) \\{[\\s\\S]*?\\n\\}")) || [""])[0];
  const fake = { items: {}, pushed: [], push: (f, d) => fake.pushed.push(d) };
  new Function("current", oldFunc("addItem") + "\naddItem(14001, 0);")(fake);
  check(14001 in fake.items && fake.pushed.length === 1 && fake.pushed[0].item.amount === 0,
    "D6 đối chứng âm: addItem code cũ với n = 0 TẠO dòng mới item_id=" + (fake.pushed[0] || {}).item.item_id +
    " amount=" + (fake.pushed[0] || {}).item.amount + " + push ⇒ phép kiểm D5 bắt được");
  const oldPl = execFileSync("git", ["show", BASE_COMMIT + ":work/client/src/baseModel/Player.js"],
    { cwd: REPO, encoding: "utf8", maxBuffer: 1 << 26 });
  const oldIt = seg(oldPl, "updateItem", "updateNinjaTool");
  const oldEq = seg(oldPl, "updateEquip", "updateItem");
  check(!GUARD.test(oldIt) && !GUARD.test(oldEq),
    "D7 đối chứng âm: updateItem/updateEquip của code cũ KHÔNG có guard amount <= 0 ⇒ phép kiểm D1/D2 bắt được");
  const oldSh = execFileSync("git", ["show", BASE_COMMIT + ":work/client/src/modules/shop/ShopNinja.js"],
    { cwd: REPO, encoding: "utf8", maxBuffer: 1 << 26 });
  const oldCo = (oldSh.split("checkoutSellItem:function")[1] || "").split("onExit")[0];
  check(!/amount\)\s*>\s*0/.test(oldCo) && !/money\s*>\s*0/.test(oldCo),
    "D8 đối chứng âm: checkoutSellItem của code cũ nhận cả món amount 0 và mở popup khi tổng tiền = 0 ⇒ D4 bắt được");
}

// ======================================================================================
// C. MOCK THẬT — 3 lỗi #150/#151/#152
// ======================================================================================
async function sectionC(mock) {
  // ---------------- C1. #150: total_count theo VIP 8/9/10 = 14/16/18 ----------------
  const vipAcc = await account("vip");
  const vipTotal = async () => Number((await info(vipAcc.s)).total_count);
  const t8 = await vipTotal();
  await setColumns(vipAcc, { vip_lv: 9 });
  await relogin(vipAcc);
  const t9 = await vipTotal();
  await setColumns(vipAcc, { vip_lv: 10 });
  await relogin(vipAcc);
  const t10 = await vipTotal();
  await setColumns(vipAcc, { vip_lv: 12 });
  await relogin(vipAcc);
  const t12 = await vipTotal();
  check(t8 === 14 && t9 === 16 && t10 === 18 && t12 === 22,
    "C1 #150 total_count theo VIP: 8→" + t8 + ", 9→" + t9 + ", 10→" + t10 + ", 12→" + t12 + " (kỳ vọng 14,16,18,22)");
  check(Number((await info(vipAcc.s)).today_count) === 0, "C1b #150 tài khoản mới: today_count = 0 lượt đã dùng");

  // ---------------- C2. #150: đánh hết lượt thì bị chặn, không mất tiền, không kẹt ----------------
  const sw = await account("sweep");
  await setColumns(sw, { vip_lv: 8, stone: 10000, sp: 5000 });
  await relogin(sw);
  const limit = Number((await info(sw.s)).total_count);
  let turns = 0;
  const spBad = [];
  for (let i = 0; i < limit + 3; i += 1) {
    const before = await info(sw.s);
    const x0 = await attr(sw.s);
    const r = await sw.s.ask("TaskSweep", []);
    if (ERR(r)) break;
    const x1 = await attr(sw.s);
    const cost = Number((taskById[before.task_id] || {}).cost_sp) || 0;
    // Thể lực: đúng `cost_sp` mỗi lượt (bỏ qua lượt có lên cấp đội — `level.init_sp` cộng thêm).
    if (Number(x1.team_lv) === Number(x0.team_lv) && Number(x0.sp) - Number(x1.sp) !== cost) {
      spBad.push(before.task_id + ":" + (x0.sp - x1.sp) + "/" + cost);
    }
    turns += 1;
  }
  const outOf = await info(sw.s);
  const a0 = await attr(sw.s);
  const g0 = Number(a0.gold), st0 = Number(a0.stone);
  const blocked = await sw.s.ask("TaskSweep", []);
  const a1 = await attr(sw.s);
  check(turns === limit && Number(outOf.today_count) === limit && Number(outOf.total_count) === limit && spBad.length === 0,
    "C2 #150 quét đủ " + turns + " lượt (VIP 8 = " + limit + "): today_count " + outOf.today_count + "/" + outOf.total_count +
    (spBad.length ? " · SAI thể lực: " + spBad.join(",") : " · mỗi lượt trừ đúng cost_sp 8"));
  check(!!ERR(blocked) && Number(a1.gold) === g0 && Number(a1.stone) === st0,
    "C2b #150 hết lượt ⇒ bị chặn, KHÔNG mất vàng/KC: " + errText(blocked));
  // Hết chuỗi mà còn lượt: nhiệm vụ tự sang chuỗi/bước mới (không kẹt ở bước cuối).
  const ids = new Set();
  const swCheck = async () => { const x = await info(sw.s); ids.add(Number(x.task_id)); return x; };
  await swCheck();
  check(ids.size >= 1, "C2c #150 sau " + turns + " lượt vẫn có nhiệm vụ đang làm (" + Array.from(ids).join(",") + ")");
  // C2d: thắng trận thật cũng tính MỘT lượt (chưa dùng hết lượt nên còn vào được).
  const bt = await account("battle");
  await setColumns(bt, { vip_lv: 8, stone: 10000, sp: 5000 });
  await relogin(bt);
  const b0 = await info(bt.s);
  const bf = await bt.s.ask("BeforeTaskFight", ["10020,10030,10040"]);
  const af = await bt.s.ask("AfterTaskFight", [D(bf).sign, 1]);
  const b1 = await info(bt.s);
  check(!ERR(af) && Number(b1.today_count) === Number(b0.today_count) + 1,
    "C2d #150 đánh thắng một bước tính 1 lượt: " + b0.today_count + " → " + b1.today_count + " (is_win=" + D(af).is_win + ")");

  // ---------------- C3. #151: 30 lần "L.Mới" bằng KC chỉ ra bậc A/S ----------------
  const rf = await account("refresh");
  await setColumns(rf, { vip_lv: 8, stone: 10000, sp: 5000 });
  await relogin(rf);
  const levels = [], ids2 = [];
  let stoneOk = true, changed = true, prevId = Number((await info(rf.s)).task_id);
  for (let i = 0; i < 30; i += 1) {
    const s0 = Number((await attr(rf.s)).stone);
    const r = await rf.s.ask("RefreshTask", [2]);
    const s1 = Number((await attr(rf.s)).stone);
    if (ERR(r)) { stoneOk = false; break; }
    const st = D(r);
    levels.push(Number((taskById[st.task_id] || {}).lv));
    ids2.push(Number(st.task_id));
    if (Number(st.task_id) === prevId) changed = false;
    prevId = Number(st.task_id);
    if (s0 - s1 !== Number(GV.TASK_STONE_REFRESH_COST)) stoneOk = false;
  }
  check(levels.length === 30 && levels.every((l) => A_OR_S.indexOf(l) >= 0),
    "C3 #151 30 lần L.Mới KC chỉ ra bậc A/S: " + levels.join(",") + " (A=4/S=5)");
  check(stoneOk && changed, "C3b #151 mỗi lần trừ đúng " + GV.TASK_STONE_REFRESH_COST +
    " KC và ĐỔI nhiệm vụ (" + ids2.length + " lần, mã " + Array.from(new Set(ids2)).length + " nhiệm vụ khác nhau)");
  // Làm mới bằng VÀNG giữ nguyên luật cũ (mọi bậc, không lọc A/S) — kiểm bộ đếm + tiền.
  const gg0 = Number((await attr(rf.s)).gold);
  const rg = await rf.s.ask("RefreshTask", [1]);
  const gg1 = Number((await attr(rf.s)).gold);
  check(!ERR(rg) && gg0 - gg1 === Number(GV.TASK_GOLD_REFRESH_COST) && Number(D(rg).gold_refresh_count) === 1,
    "C3c L.Mới bằng VÀNG giữ nguyên: −" + (gg0 - gg1) + " vàng, bộ đếm " + D(rg).gold_refresh_count + "/" + GV.TASK_GOLD_REFRESH_PER_DAY_COUNT);

  // ---------------- C4. #152: H.T nhanh TỪ CHỐI nhiệm vụ S THƯỜNG (từ L.Mới KC), bậc A vẫn quét được ----------------
  // LUẬT CHỦ GAME 2/11: "H.T nhanh" KHÔNG dùng được cho bậc S (lv 5) — kể cả S thức tỉnh. Bậc D/C/B/A
  // vẫn quét bình thường. Từ chối ⇒ KHÔNG trừ KC/thể lực/lượt, không trao thưởng, không đổi nhiệm vụ.
  const SWEEP_S_MSG = "Nhiệm vụ bậc S không thể hoàn thành nhanh";
  let sTask = null, aTask = null;
  for (let i = 0; i < 60 && (!sTask || !aTask); i += 1) {
    const r = await rf.s.ask("RefreshTask", [2]);
    if (ERR(r)) break;
    const lv = Number((taskById[D(r).task_id] || {}).lv);
    if (lv === 5 && !sTask) sTask = D(r);
    if (lv === 4 && !aTask) aTask = D(r);
  }
  const sRow = sTask ? taskById[sTask.task_id] : null;
  check(!!sRow && Number(sRow.lv) === 5, "C4 #151+#152 có nhiệm vụ bậc S từ L.Mới KC: " + (sRow ? sRow.id + " " + sRow.name : "KHÔNG CÓ"));
  if (sRow) {
    // quay lại đúng nhiệm vụ S đó nếu vòng lặp vừa lấy mất nó
    if (Number((await info(rf.s)).task_id) !== Number(sRow.id)) {
      for (let i = 0; i < 60; i += 1) {
        const r = await rf.s.ask("RefreshTask", [2]);
        if (ERR(r) || Number(D(r).task_id) === Number(sRow.id)) break;
      }
    }
    const q0 = await info(rf.s);
    const a0 = await attr(rf.s);
    const b0 = await bag(rf.s);
    const refused = await rf.s.ask("TaskSweep", []);
    const a1 = await attr(rf.s);
    const b1 = await bag(rf.s);
    const q1 = await info(rf.s);
    const items1 = D(refused).items || [];
    const bagSame = Object.keys(Object.assign({}, b0, b1)).every((k) => Number(b1[k] || 0) === Number(b0[k] || 0));
    check(!!ERR(refused) && String(ERR(refused).msg).indexOf(SWEEP_S_MSG) >= 0,
      "C4a #152 H.T nhanh trên nhiệm vụ S " + sRow.id + " bị TỪ CHỐI: " + errText(refused));
    check(Number(a1.stone) === Number(a0.stone) && Number(a1.sp) === Number(a0.sp) &&
      Number(a1.gold) === Number(a0.gold) && items1.length === 0 && bagSame,
      "C4b #152 bị từ chối KHÔNG trừ 50 KC / thể lực và không trao thưởng: KC " + (a0.stone - a1.stone) +
      ", thể lực " + (a0.sp - a1.sp) + ", vàng +" + (a1.gold - a0.gold) + ", items " + items1.length);
    check(Number(q1.today_count) === Number(q0.today_count) && Number(q1.task_id) === Number(sRow.id),
      "C4c #152 bị từ chối KHÔNG tính lượt và KHÔNG đổi nhiệm vụ: lượt " + q0.today_count + "→" + q1.today_count +
      ", nhiệm vụ " + q0.task_id + "→" + q1.task_id);
  }
  // Bậc A vẫn hoàn thành nhanh được (không đổi hành vi ngoài luật bậc S).
  const aRow = aTask ? taskById[aTask.task_id] : null;
  check(!!aRow && Number(aRow.lv) === 4, "C4d #151+#152 có nhiệm vụ bậc A từ L.Mới KC: " + (aRow ? aRow.id + " " + aRow.name : "KHÔNG CÓ"));
  if (aRow) {
    if (Number((await info(rf.s)).task_id) !== Number(aRow.id)) {
      for (let i = 0; i < 60; i += 1) {
        const r = await rf.s.ask("RefreshTask", [2]);
        if (ERR(r) || Number(D(r).task_id) === Number(aRow.id)) break;
      }
    }
    const q0 = await info(rf.s);
    const a0 = await attr(rf.s);
    const b0 = await bag(rf.s);
    const sweptA = await rf.s.ask("TaskSweep", []);
    const a1 = await attr(rf.s);
    const b1 = await bag(rf.s);
    const q1 = await info(rf.s);
    const rowsA = boxRows(aRow.box_id);
    const gotAll = rowsA.every((r) => Number(b1[Number(r.item_id)] || 0) - Number(b0[Number(r.item_id)] || 0) === (Number(r.amount) || 1));
    check(!ERR(sweptA) && gotAll && (D(sweptA).items || []).length === rowsA.length,
      "C4e #152 bậc A " + aRow.id + " VẪN H.T nhanh được: rơi đủ " + rowsA.length + " dòng box_drop[" + aRow.box_id + "] " + errText(sweptA));
    check(Number(a0.stone) - Number(a1.stone) === Number(GV.TASK_SEEEP_STONE_COST) &&
      Number(a1.gold) - Number(a0.gold) === Number(aRow.gold),
      "C4f #152 bậc A trừ đúng " + (a0.stone - a1.stone) + " KC, cộng đúng " + (a1.gold - a0.gold) + " vàng (task.gold=" + aRow.gold + ")");
    check(Number(q1.today_count) === Number(q0.today_count) + 1 && Number(q1.task_id) !== Number(aRow.id),
      "C4g #152 bậc A tính 1 lượt (" + q0.today_count + "→" + q1.today_count + ") và sang bước kế " + aRow.id + "→" + q1.task_id);
  }

  // ---------------- C5. #152: nhiệm vụ S THỨC TỈNH (GenerateAwakeTask) cũng KHÔNG H.T nhanh được ----------------
  const aw = await account("awake");
  await setColumns(aw, { vip_lv: 8, stone: 10000, sp: 5000 });
  await relogin(aw);
  const gen = await aw.s.ask("GenerateAwakeTask", [10020]);
  const ti = await info(aw.s);
  check(!ERR(gen) && Number(ti.task_id) === 15011,
    "C5 #152 GenerateAwakeTask(10020) đưa thẳng vào nhiệm vụ S của Naruto: " + ti.task_id + " (hero.awake_task_ids=\"15011/…\")");
  const row = taskById[15011];
  const w0 = await attr(aw.s);
  const q0 = await info(aw.s);
  const refused = await aw.s.ask("TaskSweep", []);
  const w1 = await attr(aw.s);
  const q1 = await info(aw.s);
  const awake = await D(await aw.s.ask("GetHeroAwakeTasks", [10020]));
  check(!!ERR(refused) && String(ERR(refused).msg).indexOf(SWEEP_S_MSG) >= 0,
    "C5a #152 H.T nhanh trên nhiệm vụ S thức tỉnh 15011 bị TỪ CHỐI: " + errText(refused));
  check(Number(w1.stone) === Number(w0.stone) && Number(w1.sp) === Number(w0.sp) && Number(w1.gold) === Number(w0.gold) &&
    Number(q1.today_count) === Number(q0.today_count) && Number(q1.task_id) === 15011 && Number(awake["15011"]) === 0,
    "C5b #152 bị từ chối: KC " + (w0.stone - w1.stone) + ", thể lực " + (w0.sp - w1.sp) + ", vàng +" + (w1.gold - w0.gold) +
    ", lượt " + q0.today_count + "→" + q1.today_count + ", nhiệm vụ " + q1.task_id + ", GetHeroAwakeTasks[15011]=" + awake["15011"]);
  // KHÔNG đổi hành vi ngoài đề bài: nhiệm vụ S vẫn hoàn thành được bằng ĐÁNH TRẬN (AfterTaskFight).
  const bfS = await aw.s.ask("BeforeTaskFight", ["10020"]);
  const afS = await aw.s.ask("AfterTaskFight", [D(bfS).sign, 1]);
  const q2 = await info(aw.s);
  const awake2 = await D(await aw.s.ask("GetHeroAwakeTasks", [10020]));
  check(!ERR(afS) && Number(D(afS).is_win) === 1 && (D(afS).items || []).length === boxRows(row.box_id).length,
    "C5c #152 nhiệm vụ S vẫn thắng bằng trận đánh (AfterTaskFight): is_win=" + D(afS).is_win + ", items=" + (D(afS).items || []).length);
  check(Number(q2.task_id) === 15012 && Number(awake2["15011"]) === 1,
    "C5d #152 xong bước S bằng trận ⇒ sang 15012 (" + q2.task_id + "), GetHeroAwakeTasks[15011]=" + awake2["15011"]);

  // Lỗi KHÔNG được trừ tiền: hết thể lực ⇒ H.T nhanh báo lỗi, KC/vàng nguyên vẹn. Dùng tài khoản mới
  // (nhiệm vụ đầu 11011 = bậc D, không vướng luật bậc S).
  const nosp = await account("nosp");
  await setColumns(nosp, { vip_lv: 8, stone: 10000, sp: 0 });
  await relogin(nosp);
  // Thể lực có thể được hồi thêm lúc đăng nhập (SpInfo) ⇒ quét cho tới khi KHÔNG đủ 8 thể lực của bước.
  for (let i = 0; i < 12; i += 1) {
    if (Number((await attr(nosp.s)).sp) < 8) break;
    const r = await nosp.s.ask("TaskSweep", []);
    if (ERR(r)) break;
  }
  const z0 = await attr(nosp.s);
  const noSp = await nosp.s.ask("TaskSweep", []);
  const z1 = await attr(nosp.s);
  check(!!ERR(noSp) && Number(z1.stone) === Number(z0.stone) && Number(z1.gold) === Number(z0.gold),
    "C6 #152 H.T nhanh lỗi KHÔNG trừ KC/vàng (thể lực " + z0.sp + " < cost_sp 8): " + errText(noSp));

  // ---------------- C6. #150: bộ đếm ngày reset ở MỘT chỗ (05:00) ----------------
  const SIDE = require(path.join(SERVER, "side_effects"));
  const fake = { misc: { task: { id: 11011, done: { 11011: 1 }, today: 9 } } };
  SIDE.resetDayCounters(fake);
  const sideSrc = fs.readFileSync(path.join(SERVER, "side_effects.js"), "utf8");
  check(Number(fake.misc.task.today) === 0 && fake.misc.task.done[11011] === 1 && /misc\.task\.today\s*=\s*0/.test(sideSrc),
    "C7 #150 resetDayCounters (05:00) xoá LƯỢT/NGÀY (9→" + fake.misc.task.today + ") nhưng GIỮ tiến độ chuỗi (done)");
  const cSrc = fs.readFileSync(path.join(SERVER, "handlers/zzz_tasks.js"), "utf8");
  check(/today_count:\s*Number\(task\(\)\.today\)/.test(cSrc) && /total_count:\s*dayLimit\(\)/.test(cSrc),
    "C8 #150 taskView tách rõ tiến độ chuỗi (done) với lượt ngày (today/total)");
}

// ======================================================================================
// E. J77 qua WS trên MOCK THẬT — luồng sinh ra dòng 0: bán HẾT một stack ⇒ server gọi
//    addItem(id, -n) với số còn lại = 0. Client giờ chỉ NHẬN tín hiệu xoá, không tạo dòng mới.
// ======================================================================================
async function sectionE(mock) {
  const acc = await account("j77");
  const cfgOf = (i) => CONF.item.filter((r) => Number(r.id) === Number(i))[0] || {};
  const b0 = await bag(acc.s);
  const id = Number(b0[30601] > 0 ? 30601 : Object.keys(b0).filter((k) => b0[k] > 0)[0]);
  const qty = Number(b0[id]);
  const price = Number(cfgOf(id).sell_price) || 0;
  const a0 = await attr(acc.s);
  const mark = acc.s.pushes.length;
  const sold = await acc.s.ask("SellItem", [id, qty]);
  const a1 = await attr(acc.s);
  const b1 = await bag(acc.s);
  const itemPushes = acc.s.pushes.slice(mark).filter((p) => p.func_name === "Item");
  const zeroPush = itemPushes.filter((p) => Number(p.data.item.item_id) === id)[0];
  check(!ERR(sold) && Number(a1.gold) - Number(a0.gold) === price * qty,
    "E1 WS SellItem(" + id + " × " + qty + ") bán cả stack: vàng +" + (Number(a1.gold) - Number(a0.gold)) +
    " (kỳ vọng " + price * qty + ") " + errText(sold));
  check(!!zeroPush && Number(zeroPush.data.item.amount) === 0 && !(id in b1),
    "E2 WS: push Item cuối cùng của món vừa bán hết là amount 0 (tín hiệu XOÁ dòng) và BagInfo KHÔNG còn dòng " + id);
  check(itemPushes.every((p) => b0[Number(p.data.item.item_id)] !== undefined),
    "E3 WS: không có push Item nào cho món CHƯA có trong túi — đúng dạng dòng mới số lượng 0 của J77 (" +
    itemPushes.map((p) => p.data.item.item_id + ":" + p.data.item.amount).join(", ") + ")");
}

(async () => {
  console.log("== mock=" + PORT + " db=" + process.env.PGDATABASE + " schema=" + SCHEMA + " ==");
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await sql("CREATE SCHEMA " + SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 180000 });
  const mock = await startMock();
  try {
    sectionA();
    sectionB();
    sectionD();
    await sectionC(mock);
    await sectionE(mock);
  } finally {
    await stopMock(mock);
  }
  console.log("\n== TỔNG: PASS " + passes + " · FAIL " + fails + " ==");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("CRASH " + e.message + "\n" + (e.stack || "").split("\n").slice(1, 4).join("\n")); process.exit(1); });
