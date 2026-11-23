// T30 (J105) — Hoạt động/sự kiện: kiểm TOÀN BỘ thay vì một chế độ.
//
// Phạm vi: 54 `kind` của client (`global_var.ACTIVITI_TITLE`, ActiveView.js:49-70) + MỌI sự kiện
// đang mở trong tuần này của `work/server/data/events.json`. Bốn nhóm lỗi người chơi thấy được:
//   (1) kind client có mà `events.json` không có  ⇒ thẻ trống (chỉ THÊM khi có nguồn ConfigData);
//   (2) kind có sự kiện nhưng tiến độ KHÔNG tăng ⇒ thiếu dòng `side_effects.TABLE`/sai types;
//   (3) nhận thưởng lỗi/thiếu đồ ⇒ túi không tăng đúng số đã hứa (promised = received), hoặc nhận
//       được lần hai;
//   (4) thẻ hiện rỗng/undefined ⇒ thiếu title/content/conditions/items, hoặc cửa sổ chu kỳ sai giờ.
//
// Chạy: MOCK_PORT=54300 PGDATABASE=ninja_test T30_SCHEMA=j120 node work/tools/tests/t30_events.js
// (test TỰ dựng schema của nó, như tests/t29b_daily_tasks.js; PGOPTIONS phải đặt TRƯỚC mọi require
// chạm work/server — db/config.js đóng băng search_path vào pool ngay lần nạp đầu.)
const path = require("path");
const http = require("http");
const { spawn, execFileSync } = require("child_process");
const PORTS = require(path.join(__dirname, "../ports"));

const SCHEMA = String(process.env.T30_SCHEMA || process.env.PGSCHEMA || "j120").toLowerCase();
const DB = PORTS.testDatabase(); // ném lỗi nếu không phải DB *_test
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";

const WSC = require(path.join(__dirname, "../ws_client"));
const ARENA = require(path.join(__dirname, "../arena_foe"));
const SERVER = path.join(__dirname, "../../server");
const ADMIN_DIR = path.join(__dirname, "../../admin");
const ROOT = path.join(__dirname, "../..");
const REPO = path.join(ROOT, "..");
const ESCH = require(path.join(SERVER, "events_schema"));
const SIDE = require(path.join(SERVER, "side_effects"));
const CONF = require(path.join(ROOT, "decoded/res_vn/res/ConfigData.json"));
const RAW = require(path.join(SERVER, "data/events.json")).events;
const { Client: Pg } = require(path.join(SERVER, "node_modules/pg"));
const dbcfg = require(path.join(SERVER, "db/config"));

// Cổng RIÊNG của test (PORTS.mockPort = MOCK_PORT+100+k) — không dùng 8899 của người dùng.
const PORT = PORTS.mockPort(5, "T30_MOCK_PORT");

let passes = 0, fails = 0;
const check = (ok, msg) => {
  console.log((ok ? "PASS  " : "FAIL  ") + msg);
  if (ok) passes += 1; else fails += 1;
  return !!ok;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && (r.error || r.err_code)) || null;
const errCode = (r) => (errOf(r) && (errOf(r).code || errOf(r).err_code)) || 0;
const errText = (r) => (errOf(r) ? "code " + errCode(r) + " " + (errOf(r).msg || "") : "ok");
const nowS = () => Math.floor(Date.now() / 1000);

// ---------------------------------------------------------------------------------------------
// Hạ tầng: schema riêng + admin + mock (cùng mẫu tests/t29b_daily_tasks.js)
// ---------------------------------------------------------------------------------------------
function pgClient(schema) {
  const cfg = {
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: process.env.PGDATABASE, user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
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
    env: env({ MOCK_PORT: String(PORT), MOCK_TEST: "1", MOCK_RESET: "", MOCK_LOG_CMDS: "0" }),
    cwd: SERVER, stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (b) => (log += String(b)));
  child.stderr.on("data", (b) => (log += String(b)));
  for (let i = 0; i < 150; i += 1) {
    await sleep(150);
    if (child.exitCode !== null) throw new Error("mock của test thoát sớm (exit " + child.exitCode + "): " + log.slice(-500));
    const up = await new Promise((res) => {
      const r = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=get_server_list", method: "POST" }, (x) => { x.resume(); res(true); });
      r.on("error", () => res(false));
      r.end("[]");
    });
    if (up) return child;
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
async function call(c, name, params) { const r = await c.ask(name, params || []); return { data: D(r), error: errOf(r), raw: r }; }
async function login(p) {
  p.c = await WSC.connect(PORT, { defaultTimeoutMs: 8000 });
  const r = await call(p.c, "Login", [p.uid, p.sess, 1]);
  if (r.error) throw new Error("Login lỗi: " + JSON.stringify(r.error));
  await call(p.c, "PlayerInfo", []);
  p.me = Number(r.data.player_id);
  return p;
}
async function newPlayer(tag) {
  const stamp = Date.now() + "" + Math.floor(Math.random() * 1e5);
  const user = "t30_" + tag + "_" + stamp;
  const pw = "pw_" + stamp;
  const up = await authApi("signup", [user, pw]);
  if (!Array.isArray(up)) throw new Error("signup lỗi: " + JSON.stringify(up));
  const p = { uid: up[0], sess: up[1], user, pass: pw };
  await login(p);
  return p;
}
const attrOf = async (p) => D(await p.c.ask("PlayerInfo", [])).player_attr || {};
async function bagOf(p) {
  // BagInfo trả `items` là OBJECT (asList đánh khoá 0,1,2…), không phải mảng.
  const rows = Object.values(D(await p.c.ask("BagInfo", [])).items || {});
  const m = {};
  for (const r of rows) m[Number(r.item_id)] = Number(r.amount) || 0;
  return m;
}

// GM console (work/admin/api/adjust.js) — đường có sẵn để dựng mức người chơi thật (tiền, cấp, VIP).
let adminId = 0;
const adjust = require(path.join(ADMIN_DIR, "api/adjust"));
const gmAdjust = (p, body) => adjust.adjust({
  params: [p.me], body: Object.assign({ reason: "T30: dựng mức người chơi thật để kiểm Hoạt động" }, body),
  admin: { id: adminId }, ip: "127.0.0.1",
});
// Đồ trong túi: API cũ (MỘT mục) xếp hàng `admin_pending_changes`, áp LÚC LOGIN ⇒ login lại sau khi gọi.
async function gmItems(p, list) {
  for (const it of list) {
    await adjust.grantBag({
      params: [p.me], body: { reason: "T30: vật liệu để kiểm đổi thưởng Hoạt động", kind: "item", ref_id: it.id, delta: it.amount },
      admin: { id: adminId }, ip: "127.0.0.1",
    });
  }
  p.c.close();
  await login(p);
}
async function gmBoost(p) {
  await gmAdjust(p, { level: 119, gold: 2e8, stone: 4e8, sp: 2000, skill: 20, vip: 11 });
  for (let i = 0; i < 60; i += 1) {
    const a = await attrOf(p);
    if (Number(a.team_lv) >= 119 && Number(a.vip_lv) >= 11) return a;
    await sleep(150);
  }
  return attrOf(p);
}

// ---------------------------------------------------------------------------------------------
// Dữ liệu server trả (client đọc đúng hai lệnh này: ActiveView.js GetAllEvents/GetAllEventsProcess)
// ---------------------------------------------------------------------------------------------
const eventsOf = async (p) => Object.values(D(await p.c.ask("GetAllEvents", [])).events || {}).flat()
  .map((e) => Object.assign({}, e, { id: Number(e.id), types: Number(e.types), kind: Number(e.kind) }));
async function procMap(p) {
  const m = {};
  for (const r of D(await p.c.ask("GetAllEventsProcess", [])).process_list || []) m[Number(r.event_id)] = r;
  return m;
}
const progOf = (m, id) => Number((m[id] || {}).process) || 0;
const targetOf = (e) => Number(String(e.conditions || "").split(",")[0]) || 0;
const vipNeedOf = (e) => Number(String(e.conditions || "").split(",")[1]) || 0;
const award = (p, id) => call(p.c, "ReceivedEventAward", [0, id]);

// "Quà hứa" = CHUỖI `items` server gửi client vẽ quà (`Activity.js:92-106` tách "type,item,amount" ngăn
// "-", cùng bảng số hiệu ActiveItem mà `state.giveRewards(items,"active")` trao) → kỳ vọng túi/ví tăng
// đúng từng món. KHÔNG đọc `rewards` (server không gửi trường đó; đọc nó ra rỗng = phép kiểm rỗng).
const REWARD_FIELD = { 3: "gold", 4: "stone", 5: "sp", 6: "arena_point" };
function promisedOf(ev) {
  const p = { gold: 0, stone: 0, sp: 0, arena_point: 0, items: {} };
  for (const s of String(ev.items || "").split("-").filter(Boolean)) {
    const [t0, itemId, n0] = s.split(",").map(Number);
    const t = Number(t0), n = Number(n0) || 0;
    if (t === 1) p.items[Number(itemId)] = (p.items[Number(itemId)] || 0) + n;
    else if (REWARD_FIELD[t]) p[REWARD_FIELD[t]] += n;
  }
  return p;
}
async function wallet(p) {
  const a = await attrOf(p);
  return { gold: Number(a.gold) || 0, stone: Number(a.stone) || 0, sp: Number(a.sp) || 0, arena_point: Number(a.arena_point) || 0, items: await bagOf(p) };
}
// So ĐÚNG từng món ĐÃ HỨA (bỏ món khác: đổi thưởng còn TRỪ vật liệu, cướp mỏ còn trả phí tìm).
function diffPromised(before, after, want) {
  const bad = [];
  for (const k of ["gold", "stone", "sp", "arena_point"]) if (want[k] && after[k] - before[k] !== want[k]) bad.push(k + " " + (after[k] - before[k]) + "/" + want[k]);
  for (const id of Object.keys(want.items)) {
    const got = (after.items[id] || 0) - (before.items[id] || 0);
    if (got !== want.items[id]) bad.push("item " + id + " " + got + "/" + want.items[id]);
  }
  return bad;
}

// ---------------------------------------------------------------------------------------------
(async () => {
  console.log("== T30 (J105) — Hoạt động: mọi kind client + mọi sự kiện đang mở; mock=" + PORT + " schema=" + SCHEMA + " ==");
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE", [], null);
  await sql("CREATE SCHEMA " + SCHEMA, [], null);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 180000, cwd: REPO });
  const adminUser = "t30_owner";
  execFileSync(process.execPath, [path.join(ADMIN_DIR, "create_admin.js"), adminUser, "owner"], {
    env: env({ ADMIN_PASSWORD: "t30-owner-pass" }), encoding: "utf8", timeout: 60000, cwd: REPO,
  });
  adminId = Number((await sql("select id from " + SCHEMA + ".admin_users where username=$1", [adminUser], SCHEMA))[0].id);
  if (!adminId) throw new Error("không tạo được admin riêng của test trong schema " + SCHEMA);
  mock = await startMock();
  try {
    const p = await newPlayer("ev");
    await gmBoost(p);
    const evs = await eventsOf(p);
    const byId = {};
    for (const e of evs) byId[e.id] = e;
    const now = nowS();
    const idsOfType = (t) => evs.filter((e) => e.types === t).map((e) => e.id).sort((a, b) => a - b);

    // ===========================================================================================
    // A. DỮ LIỆU: 4 thẻ có sự kiện? · mọi kind client có sự kiện? · sự kiện đủ trường client vẽ?
    // ===========================================================================================
    const titleKinds = ESCH.GROUPS.flat();
    const kindsInData = new Set(RAW.map((r) => Number(r.kind)));
    const missing = titleKinds.filter((k) => !kindsInData.has(k)).sort((a, b) => a - b);
    // 27 kind client CHƯA có sự kiện. Nguồn dữ liệu sự kiện thật (`server_activity`) chỉ có MỘT dòng
    // (activity_id 1001) ⇒ không có tên/quà/mốc để dựng, KHÔNG bịa (hoat_dong.md mục "Dữ liệu").
    const MISSING_EXPECT = [110, 2020, 2030, 2040, 2050].concat(Array.from({ length: 22 }, (_, i) => 3035 + i));
    check(JSON.stringify(missing) === JSON.stringify(MISSING_EXPECT),
      "kind client CHƯA có sự kiện = đúng " + MISSING_EXPECT.length + " kind đã ghi nhận (thiếu dữ liệu, cần chủ game cấu hình qua admin Chu kỳ) — đang thiếu: " + missing.join(","));
    check(CONF.server_activity.length === 1,
      "nguồn dữ liệu sự kiện = ConfigData.server_activity " + CONF.server_activity.length + " dòng (chỉ 1001 \"Nạp Lần Đầu\") ⇒ " + missing.length + " kind trên KHÔNG có nguồn, không bịa");
    const strayKind = [...new Set(RAW.filter((r) => !titleKinds.includes(Number(r.kind))).map((r) => Number(r.kind)))].sort((a, b) => a - b);
    check(JSON.stringify(strayKind) === JSON.stringify([4001, 4002, 4003, 4004, 4005]),
      "kind ngoài ACTIVITI_TITLE chỉ có 4001-4005 (client dồn thẻ 99 \"Sự Kiện Khác\", ActiveView.js:93)");
    const openCards = new Set(evs.map((e) => ESCH.cardOf(e.kind)));
    check([1, 2, 3, 4].every((c) => openCards.has(c)),
      "4 thẻ chính đều có sự kiện đang mở (thẻ đang có: " + [1, 2, 3, 4, 99].filter((c) => openCards.has(c)).join(",") + ")");

    // Cửa sổ chu kỳ: server trả from_time/to_time = cửa sổ ĐANG CHẠY, phải chứa bây giờ (tuần 05:00).
    const badWin = evs.filter((e) => !(e.from_time <= now && now <= e.to_time) || e.to_time <= e.from_time);
    check(!badWin.length, "mọi sự kiện đang mở có cửa sổ chứa bây giờ (" + evs.length + " sự kiện)" + (badWin.length ? " — sai: " + badWin.slice(0, 3).map((e) => e.id).join(",") : ""));
    // J164 (12/11): sự kiện lặp có độ dài chu kỳ = độ dài khung from→to (events_schema.periodOf), nhãn day/week
    // chỉ để đọc — "Nạp 3 ngày" (kind 1820) lặp mỗi 3 ngày, "Nạp tuần" 7 ngày. Luật đúng: chu kỳ là SỐ NGUYÊN ngày
    // (giữ giờ bắt đầu, không trôi), tuần thì đúng 7 ngày.
    const SCHEMA_ = require(path.join(SERVER, "events_schema"));
    const badLen = RAW.filter((r) => {
      if (!r.cycle || r.cycle === "forever") return false;
      const len = SCHEMA_.periodOf(r);
      if (r.cycle === "week") return Math.abs(len - 7 * 86400) > 600;
      return !len || Math.abs(len / 86400 - Math.round(len / 86400)) > 600 / 86400;
    });
    check(!badLen.length, "sự kiện lặp có chu kỳ số nguyên ngày (tuần = 7 ngày) — không trôi giờ bắt đầu" + (badLen.length ? " — sai: " + badLen.slice(0, 3).map((r) => r.id).join(",") : ""));

    // Đủ trường client vẽ: `title` ngăn ";" (ActivityItemRender.js:88 đọc title.split(";")), `content`
    // ngăn "<>" (dòng mô tả), conditions/items để vẽ thanh tiến độ + danh sách quà.
    const badField = [];
    for (const e of evs) {
      const noReward = e.types === 100 || e.types === 101; // "Đang cập nhật"/vòng quay: client không vẽ quà
      if (!String(e.title || "").includes(";")) badField.push(e.id + " title");
      if (!String(e.content || "").includes("<>")) badField.push(e.id + " content");
      if (!String(e.conditions || "").trim()) badField.push(e.id + " conditions");
      if (!noReward && !String(e.items || "").trim()) badField.push(e.id + " items");
    }
    check(!badField.length, "mọi sự kiện đang mở đủ trường để client vẽ thẻ (title/content/conditions/items)" + (badField.length ? " — thiếu: " + badField.slice(0, 6).join(", ") : ""));

    // ===========================================================================================
    // B. TIẾN ĐỘ: mỗi types đang mở, làm việc THẬT qua WS ⇒ mọi sự kiện cùng types tăng đúng
    // ===========================================================================================
    const heroes = D(await p.c.ask("GetHeros", [])).heros || {};
    const heroId = Number(Object.keys(heroes)[0]);
    const askFn = (cmd, params) => p.c.ask(cmd, params);
    // Hành động THẬT của người chơi cho từng types (mỗi types một dòng `side_effects.TABLE`).
    async function act(type) {
      const a0 = await attrOf(p);
      let r;
      if (type === 5 || type === 17) r = await call(p.c, "BuyGoods2", [2001]);
      else if (type === 16) r = await call(p.c, "BuyGoods2", [1001]);
      else if (type === 6) {
        // Lượt mở ĐẦU TIÊN của rương vàng là MIỄN PHÍ (open_price 0, z_box.js draws===0), nên phải mở
        // lượt thứ hai mới thật sự tiêu vàng như người chơi.
        await call(p.c, "BuyBox", [1, 1]);
        r = await call(p.c, "BuyBox", [1, 1]);
      }
      else if (type === 8) r = await call(p.c, "BuyBox", [2, 10]);
      else if (type === 10) r = await call(p.c, "UseItem", [10020, heroId, 10]);
      else if (type === 12) {
        await call(p.c, "ClearArenaFightCD", []);
        const foe = await ARENA.foeId(askFn);
        r = await call(p.c, "ArenaFight", [foe, 1, "", "", 1]);
      } else if (type === 19) r = await call(p.c, "Lucky", [Number(require(path.join(SERVER, "activity_store")).LOTTERY_IDS[0]) || 1, 1, 5]);   // 23/11: id vòng THẬT (events.json types 101), id 1 không được tính types 19
      else if (type === 20) {
        const found = await call(p.c, "SearchTreasure", []);
        const t = (found.data || {}).treasure || {};
        const bf = await call(p.c, "BeforePlunderTreasure", [t.player_id, t.id, [heroId].join(",")]);
        r = await call(p.c, "AfterPlunderTreasure", [(bf.data || {}).sign, 1]);
      } else if (type === 21) {
        // Khoá Học viện ô 1 là khoá CƠ BẢN `quick_complete_stone = 0` ⇒ KHÔNG có "hoàn thành nhanh"
        // (TrainItemRender.js:109-115 ẩn nút khi giá 0). Đường người chơi: bấm vào khoá → đánh
        // (BeforeSchoolFight → AfterSchoolFight thắng ⇒ completeSchool).
        const bs = await call(p.c, "BeforeSchoolFight", [1, [heroId].join(","), ""]);
        r = await call(p.c, "AfterSchoolFight", [(bs.data || {}).sign, 1]);
      }
      const a1 = await attrOf(p);
      r.goldSpent = Math.max(0, (Number(a0.gold) || 0) - (Number(a1.gold) || 0));
      r.stoneSpent = Math.max(0, (Number(a0.stone) || 0) - (Number(a1.stone) || 0));
      return r;
    }
    // Sách exp (10020) để làm "Dùng 10 vật phẩm" (types 10, mốc 10) — người chơi thật có sẵn trong túi.
    await gmItems(p, [{ id: 10020, amount: 20 }]);

    for (const type of [5, 6, 8, 10, 12, 16, 17, 19, 20, 21]) {
      const ids = idsOfType(type);
      if (!ids.length) continue;
      const before = await procMap(p);
      const r = await act(type);
      const after = await procMap(p);
      const expect = type === 5 ? r.stoneSpent : type === 6 ? r.goldSpent : type === 19 ? 5 : type === 10 ? 10 : 1;
      const d0 = progOf(after, ids[0]) - progOf(before, ids[0]);
      const same = ids.every((id) => progOf(after, id) - progOf(before, id) === d0);
      check(!r.error && expect > 0 && d0 === expect && same,
        "types " + type + " (" + ESCH.TYPES[type].label + "): " + ids.length + " sự kiện cùng +" + d0 + " (kỳ vọng " + expect + ", đều nhau=" + same + ") · " + errText(r));
    }
    // types 7 (đăng nhập tích luỹ): tài khoản mới đăng nhập 1 ngày ⇒ mọi dòng 7D Login = 1; đăng nhập
    // LẠI trong cùng ngày KHÔNG cộng thêm (activity_store.noteLoginDay).
    {
      const ids = idsOfType(7);
      const m1 = await procMap(p);
      const p2 = { uid: p.uid, sess: p.sess, me: p.me };
      await login(p2);
      const m2 = await procMap(p2);
      p2.c.close();
      check(ids.every((id) => progOf(m1, id) === 1 && progOf(m2, id) === 1),
        "types 7 (" + ESCH.TYPES[7].label + "): " + ids.length + " dòng 7D Login = 1 sau khi đăng nhập, đăng nhập lại cùng ngày KHÔNG cộng thêm");
    }
    // types 13 (mốc VIP): tiến độ = cấp VIP hiện tại (không lưu bộ đếm).
    {
      const ids = idsOfType(13);
      const a = await attrOf(p);
      const m = await procMap(p);
      check(ids.every((id) => progOf(m, id) === Number(a.vip_lv)),
        "types 13 (" + ESCH.TYPES[13].label + "): " + ids.length + " mốc VIP có tiến độ = cấp VIP (" + a.vip_lv + ")");
    }

    // Làm tiếp cho tới MỐC LỚN NHẤT của từng types để phần nhận thưởng kiểm được cả đường "đủ mốc"
    // (mốc người chơi thật phải chạm được; types 7 cần 7 NGÀY nên không tính).
    const noTop = { 7: "7 ngày đăng nhập: không thể đủ trong một lần chạy" };
    for (const type of [5, 6, 8, 10, 12, 16, 17, 19, 20, 21]) {
      const ids = idsOfType(type);
      if (!ids.length) continue;
      const maxT = Math.max.apply(null, ids.map((id) => targetOf(byId[id])));
      let cur = progOf(await procMap(p), ids[0]);
      for (let i = 0; i < 30 && cur < maxT; i += 1) {
        await act(type);
        const nx = progOf(await procMap(p), ids[0]);
        if (nx <= cur) break;
        cur = nx;
      }
      check(cur >= maxT, "types " + type + ": chạm được mốc lớn nhất " + cur + "/" + maxT + " (mốc cao nhất của types này)");
    }

    // ===========================================================================================
    // C. NHẬN THƯỞNG: promised = received, nhận lần 2 bị từ chối
    // ===========================================================================================
    let claimedOk = 0, notMetOk = 0, noVipOk = 0;
    for (const e of evs) {
      if (e.types === 15 || e.types === 100 || e.types === 101) continue; // 15 → mục D; 100/101 → mục E
      const target = targetOf(e);
      if (e.types === 13) { // mốc VIP: cổng thật là conditions[1] (ActivityItemRender.js:97-106 tô xám nút)
        const need = vipNeedOf(e), vip = Number((await attrOf(p)).vip_lv) || 0;
        const r = await award(p, e.id);
        if (vip >= need) {
          const twice = await award(p, e.id);
          check(!r.error && !!twice.error, "sự kiện " + e.id + " (types 13, VIP " + need + " ≤ " + vip + "): nhận được lần 1, lần 2 bị từ chối — " + errText(r) + " / " + errText(twice));
        } else {
          noVipOk += 1;
          check(!!r.error, "sự kiện " + e.id + " (types 13, cần VIP " + need + " > " + vip + "): nhận bị từ chối — " + errText(r));
        }
        continue;
      }
      const prog = progOf(await procMap(p), e.id);
      if (prog < target) {
        notMetOk += 1;
        const r = await award(p, e.id);
        check(!!r.error && errCode(r) !== 0, "sự kiện " + e.id + " (types " + e.types + "): tiến độ " + prog + "/" + target + " < mốc ⇒ nhận bị TỪ CHỐI — " + errText(r));
        continue;
      }
      const before = await wallet(p);
      const r = await award(p, e.id);
      const after = await wallet(p);
      const want = promisedOf(e);
      const bad = diffPromised(before, after, want);
      check(!r.error && !bad.length,
        "sự kiện " + e.id + " (types " + e.types + "): nhận OK, túi/ví tăng ĐÚNG " + JSON.stringify(want) + (bad.length ? " — lệch: " + bad.join("; ") : "") + " · " + errText(r));
      const twice = await award(p, e.id);
      check(!!twice.error, "sự kiện " + e.id + ": nhận lần 2 bị từ chối — " + errText(twice));
      if (!r.error && !bad.length) claimedOk += 1;
    }
    console.log("# nhận thưởng: " + claimedOk + " sự kiện nhận được (túi khớp), " + notMetOk + " chưa đủ mốc, " + noVipOk + " chưa đủ VIP (đều bị từ chối đúng)");

    // ===========================================================================================
    // D. types 15 (Đổi Thưởng): đổi nhiều lượt, mỗi lượt trừ vật liệu + trao đúng quà đã hứa
    // ===========================================================================================
    {
      const ids = idsOfType(15);
      const need = {};
      for (const id of ids) {
        for (const x of String(String(byId[id].conditions).split(";")[2] || "").split("-").filter(Boolean)) {
          const [t, itemId, am] = x.split(",").map(Number);
          need[t + "/" + itemId] = (need[t + "/" + itemId] || 0) + am;
        }
      }
      const items = Object.keys(need).filter((k) => k.split("/")[0] === "1")
        .map((k) => ({ id: Number(k.split("/")[1]), amount: need[k] * 2 + 10 }));
      await gmAdjust(p, { stone: (need["4/0"] || 0) * 2 + 100000 });
      await gmItems(p, items);
      const bad15 = [];
      const limited = {};
      for (const id of ids) {
        const e = byId[id];
        const limit = Number(String(e.conditions).split(";")[0]) || 0;
        const m0 = await procMap(p);
        const before = await wallet(p);
        const r = await award(p, id);
        const after = await wallet(p);
        const bad = diffPromised(before, after, promisedOf(e));
        const dProg = progOf(await procMap(p), id) - progOf(m0, id);
        if (r.error || bad.length || dProg !== 1) bad15.push(id + "(" + errText(r) + (bad.length ? " lệch " + bad.join(";") : "") + " lượt+" + dProg + "/1)");
        else if (limit > 1) {
          // còn lượt ⇒ đổi tiếp được, KHÔNG bị chặn oan (client vẽ "đã đổi x/lượt")
          const r2 = await award(p, id);
          if (r2.error) bad15.push(id + " (lượt 2 " + errText(r2) + ")");
        } else limited[id] = limit;
      }
      check(!bad15.length, "types 15 (Đổi Thưởng): " + ids.length + " mục đổi được, mỗi lượt trừ vật liệu + trao ĐÚNG quà đã hứa + lượt +1" + (bad15.length ? " — lỗi: " + bad15.slice(0, 4).join(" · ") : ""));
      check(!Object.keys(limited).length, "mọi mục Đổi Thưởng còn lượt (mốc conditions[0] > 1)" + (Object.keys(limited).length ? " — hết lượt: " + Object.keys(limited).join(",") : ""));
    }

    // ===========================================================================================
    // E. types 100 (chỉ hiển thị) / 101 (vòng quay) / 1 (nạp tiền — tiến độ thật từ sổ nạp)
    // ===========================================================================================
    {
      const ids100 = idsOfType(100);
      let ok100 = 0;
      for (const id of ids100) {
        const m = await procMap(p);
        const r = await award(p, id);
        const after = await procMap(p);
        if (r.error && progOf(after, id) === progOf(m, id)) ok100 += 1;
      }
      check(ok100 === ids100.length, "types 100 (chỉ hiển thị): " + ids100.length + " sự kiện KHÔNG nhận được + KHÔNG có tiến độ (client ẩn mọi nút, ActivityItemRender.js:63-70)");
      const ids101 = idsOfType(101);
      check(ids101.length > 0 && ids101.every((id) => !String(byId[id].conditions).match(/^[1-9]/) && !(byId[id].rewards || []).length),
        "types 101 (vòng quay): " + ids101.length + " sự kiện chỉ mở màn quay, không có thanh tiến độ/quà để nhận (ActivityItemRender.js:71-73)");
      // T82: types 1 "Tổng nạp đạt mốc" giờ lấy tiến độ THẬT = tổng $ nạp trong [from,to] của sự kiện
      // (activity_store.processOf → recharge_gifts.rechargeUsdOf). Tài khoản mới CHƯA nạp ⇒ 0, nên
      // mốc >= $1 vẫn bị từ chối, KHÔNG còn là "đứng 0 vĩnh viễn" — t82_recharge_total kiểm cấp gói $.
      const ids1 = idsOfType(1);
      let rej1 = 0, zero1 = 0;
      for (const id of ids1) {
        const m = await procMap(p);
        const r = await award(p, id);
        if (Number(progOf(m, id)) === 0) zero1 += 1;
        if (r.error && progOf(await procMap(p), id) === 0) rej1 += 1;
      }
      check(rej1 === ids1.length && zero1 === ids1.length, "types 1 (Tổng nạp): " + ids1.length +
        " sự kiện tiến độ = tổng $ đã nạp trong khung (chưa nạp ⇒ 0) và nhận bị từ chối — nguồn: misc.recharge.log (recharge_gifts.rechargeUsdOf)");
    }

    // ===========================================================================================
    // F. Canh loại lỗi "types đang mở mà KHÔNG lệnh nào tăng": đọc chính bảng TABLE của server.
    // ===========================================================================================
    {
      const covered = new Set([1, 5, 6]); // 5/6: chênh lệch attr; 1: tổng $ nạp trong khung (activity_store.processOf)
      for (const r of SIDE.TABLE) for (const t of Object.keys(r.activity || {})) covered.add(Number(t));
      const EXEMPT = {
        13: "mốc VIP: tiến độ = cấp VIP hiện tại, chỉ nhận (activity_store.processOf)",
        15: "đổi thưởng: tiến độ = số lượt đã đổi, do chính ReceivedEventAward cộng",
        100: "chỉ hiển thị: client ẩn mọi nút (ActiveView.TYPE_ONLY_SHOW)",
        101: "vòng quay: client mở màn Lucky (TYPE_ZUAN_PAN), không có thanh tiến độ",
      };
      const openTypes = [...new Set(evs.map((e) => e.types))].sort((a, b) => a - b);
      const uncovered = openTypes.filter((t) => !covered.has(t) && !EXEMPT[t]);
      check(!uncovered.length, "mọi types đang mở đều có lệnh tăng (bảng TABLE) hoặc lý do miễn — thiếu: " +
        (uncovered.length ? uncovered.map((t) => t + " " + ((ESCH.TYPES[t] || {}).label || "")).join(", ") : "không"));
      const staleExempt = Object.keys(EXEMPT).filter((t) => openTypes.indexOf(Number(t)) < 0);
      check(!staleExempt.length, "danh sách miễn không có dòng thừa (mọi types miễn đều đang mở): " + (staleExempt.join(",") || "không"));
    }

    p.c.close();
  } finally {
    await stopMock(mock);
  }
  console.log("\nTỔNG: " + passes + " PASS / " + fails + " FAIL");
  console.log(fails ? "KẾT QUẢ: FAIL" : "KẾT QUẢ: PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => {
  console.log("FAIL  test chạy hết (không throw) — " + e.message);
  console.log(e.stack);
  process.exit(1);
});
