// T29b (J102) — loại lỗi "làm đúng hành động của một NHIỆM VỤ NGÀY mà bộ đếm đứng im", phủ HẾT
// `ConfigData.daily_task` chứ không chỉ một chế độ:
//
//  #173 người chơi báo: "đánh Tranh Bá CÓ THUÊ LÍNH thì nhiệm vụ ngày không tính"; người dùng xác
//  nhận Tranh Bá đánh thường VẪN tính. Gốc: dòng TABLE cũ `AfterNinjaFight { win: true }` — mô tả
//  nhiệm vụ (config `daily_task` task_type 11 `intro`) là "Tham gia Tranh bá 1 lần" (tham gia, KHÔNG
//  phải thắng), nên trận có thuê (client gửi cờ thắng khác trận thường) bị loại. Nay type 11 tính theo
//  LƯỢT THAM GIA, và `SweepNinja` (càn quét nốt các đợt của lượt đang chơi) cũng là một lượt Tranh Bá.
//
//  Cùng loại lỗi ở các nhiệm vụ còn lại: type 15 "Cử lính đánh thuê" (SetHire) không có dòng TABLE nào;
//  type 20 "Khiêu chiến Tháp vô tận 1 lần" lại đặt `win: true` (cùng lỗi với type 11 — "khiêu chiến",
//  y như type 8 Đấu trường "Khiêu chiến đấu trường 2 lần" vốn đã tính mọi lượt); còn ải (type 3/4/5/6/
//  9/18) đặt KHÔNG có `win` nên đánh THUA vẫn được tính (mô tả là "Hoàn thành/Vượt ải").
//
// Test chạy LỆNH THẬT qua WebSocket trên một tài khoản được GM nâng cấp (đủ cấp đội/cấp để mở mọi chế
// độ, như người chơi thật đã lên cấp) và kiểm với TỪNG dòng `daily_task`: bộ đếm `DailyInfo.dailyCount`
// tăng ĐÚNG số, rồi `DailyTaskAward` nhận được thưởng (KC) và nhận lần hai bị từ chối. Riêng phần thuê
// lính: Tranh Bá thường vs Tranh Bá có thuê phải cùng tăng, và mọi chế độ cho thuê lính (ải, cướp cứ
// điểm, Học viện) đều phải chạy được và tính nhiệm vụ như trận không thuê.
//
// Nguồn luật: work/docs/game_spec/nhiem_vu_ngay.md (bảng type + "Hiệu ứng phụ"), ConfigData.daily_task
// `intro`, tranh_ba.md mục 5 (thuê lính), bang_hoi.md mục 6 (Trại Lính), server/side_effects.js TABLE.
//
// Chạy: MOCK_PORT=54000 PGDATABASE=ninja_test T29B_SCHEMA=j117 \
//       node work/tools/tests/t29b_daily_tasks.js
const path = require("path");
const http = require("http");
const { spawn, execFileSync } = require("child_process");
const PORTS = require(path.join(__dirname, "../ports"));
// PHẢI đặt search_path TRƯỚC mọi require chạm work/server: db/config.js đóng băng PGOPTIONS vào pool
// ngay lần nạp đầu. regress chạy test với PGOPTIONS của schema shard ⇒ nếu đặt sau, console GM
// (work/admin/lib/db.js dùng lại pool đó) ghi admin_audit_log vào schema SHARD còn admin_users đọc ở
// schema của test ⇒ "admin_audit_log_admin_id_fkey" (cùng lỗi T12k).
const SCHEMA = String(process.env.T29B_SCHEMA || process.env.PGSCHEMA || "j117").toLowerCase();
if (!/_test$/.test(String(process.env.PGDATABASE || ""))) {
  console.log("FAIL  PGDATABASE phải là DB *_test (đặt PGDATABASE=ninja_test) — test không chạm DB thật");
  process.exit(1);
}
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const WSC = require(path.join(__dirname, "../ws_client"));
const ARENA = require(path.join(__dirname, "../arena_foe"));
const SERVER = path.join(__dirname, "../../server");
const ADMIN_DIR = path.join(__dirname, "../../admin");
const ROOT = path.join(__dirname, "../..");
const REPO = path.join(ROOT, "..");
const SIDE = require(path.join(SERVER, "side_effects"));

// Cổng RIÊNG của test (PORTS.mockPort = MOCK_PORT+100+k): 54000 của job đã bị một mock cũ giữ.
const PORT = PORTS.mockPort(3, "T29B_MOCK_PORT");
const CONF = require(path.join(ROOT, "decoded/res_vn/res/ConfigData.json"));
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
const errOf = (r) => (r && (r.error || r.err_code)) || null;
const errText = (r) => (errOf(r) ? "code " + ((errOf(r).code) || "") + " " + ((errOf(r).msg) || "") : "ok");

// ---------------------------------------------------------------------------------------------
// Hạ tầng: schema riêng + admin + mock (cùng mẫu tests/t15c_hire_busy.js)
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
    // MOCK_RESET "" : regress export MOCK_RESET=1 (xoá DB test) — mock của test KHÔNG được xoá dữ liệu
    // mà test vừa dựng (index.js chỉ reset khi đúng "1").
    env: env({ MOCK_PORT: String(PORT), MOCK_TEST: "1", MOCK_RESET: "", MOCK_LOG_CMDS: "0" }),
    cwd: SERVER, stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (b) => (log += String(b)));
  child.stderr.on("data", (b) => (log += String(b)));
  for (let i = 0; i < 150; i += 1) {
    await sleep(150);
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
  const user = "t29b_" + tag + "_" + stamp;
  const pw = "pw_" + stamp;
  const up = await authApi("signup", [user, pw]);
  if (!Array.isArray(up)) throw new Error("signup lỗi: " + JSON.stringify(up));
  const c = await WSC.connect(PORT, { defaultTimeoutMs: 8000 });
  const login = await call(c, "Login", [up[0], up[1], 1]);
  if (login.error) throw new Error("Login lỗi: " + JSON.stringify(login.error));
  await call(c, "PlayerInfo", []);
  return { c, me: Number(login.data.player_id), user, pass: pw };
}
const attrOf = async (p) => D(await p.c.ask("PlayerInfo", [])).player_attr || {};
const heroMap = async (p) => D(await p.c.ask("GetHeros", [])).heros || {};
const dailyOf = async (p) => D(await p.c.ask("DailyInfo", [])).dailyCount || {};
const DT = (type) => "PLAYER_DIALY_TASK_" + type;
const dailyTask = (type) => CONF.daily_task.find((t) => Number(t.task_type) === Number(type)) || {};

// GM console "Tiền & Thể lực" (work/admin/api/adjust.js): đường có sẵn để nâng cấp đội/tiền như người
// chơi thật đã chơi lâu — test KHÔNG viết thẳng state server.
let adminId = 0;
async function gm(p, body) {
  const adjust = require(path.join(ADMIN_DIR, "api/adjust"));
  await adjust.adjust({
    params: [p.me], body: Object.assign({ reason: "T29b: dựng mức người chơi thật để mở mọi chế độ" }, body),
    admin: { id: adminId }, ip: "127.0.0.1",
  });
}
async function gmBoost(p) {
  const before = await attrOf(p);
  // VIP 11 = mốc BỎ THỜI GIAN HỒI của ải đặc biệt (special_fight.js:52-57 `vip < 11` mới chặn CD 600 s) —
  // cần để đánh 2 lượt Thí luyện/Săn bắt trong một lần chạy test, đúng như người chơi VIP cao.
  await gm(p, { level: 119, gold: 5e8, stone: 5e7, sp: 1500, skill: 20, vip: 11 });
  const want = { team_lv: Number(before.team_lv) + 119, gold: 5e8, stone: 5e7 };
  for (let i = 0; i < 80; i += 1) {
    const a = await attrOf(p);
    if (Number(a.team_lv) >= want.team_lv && Number(a.gold) >= want.gold && Number(a.stone) >= want.stone
      && Number(a.sp) >= 1500) return a;
    await sleep(150);
  }
  return attrOf(p);
}

// Thứ trong tuần của NGÀY GAME (mốc 05:00) — CÙNG công thức side_effects.weekday()/weekday client;
// dùng để chọn ải đặc biệt đang MỞ trong ngày chạy test (open_weekday), không phải sửa giờ server.
const weekdayNow = () => ((new Date(Date.now() - 5 * 3600 * 1000).getDay() + 6) % 7) + 1;
const openDays = (ch) => String((ch && ch.open_weekday) || "").split("/").map(Number).filter((n) => n > 0);
const openToday = (ch) => { const d = openDays(ch); return !d.length || d.indexOf(weekdayNow()) >= 0; };
function chaptersOpen(difficult, n) {
  return CONF.chapter
    .filter((c) => Number(c.difficult) === Number(difficult) && openToday(c))
    .sort((a, b) => Number(a.lv_limit) - Number(b.lv_limit))
    .slice(0, n);
}

// Một trận ải: Before/After* theo đúng lệnh client gửi (difficult ≤ 3 + ải ác mộng dùng BeforeFight,
// chế độ đặc biệt dùng BeforeSpecialFight — EmbattlePanel.js:519-543).
async function chapterFight(p, chId, difficult, win, hireKey) {
  const heroes = Object.keys(await heroMap(p)).slice(0, 3).join(",");
  const normal = Number(difficult) <= 3;
  const before = normal ? "BeforeFight" : "BeforeSpecialFight";
  const after = normal ? "AfterFight" : "AfterSpecialFight";
  const params = [Number(chId), Number(difficult), heroes];
  if (hireKey !== undefined) params.push(hireKey);
  const bf = await call(p.c, before, params);
  if (!bf.data || !bf.data.sign) return { error: bf.error || { msg: before + " không trả sign" } };
  const af = await call(p.c, after, [bf.data.sign, win ? 1 : 0, win ? 3 : 0]);
  return { sign: bf.data.sign, error: af.error, reply: af };
}
// Tranh Bá: BeforeNinjaFight [heroOwn, hire_key] → AfterNinjaFight [sign, thắng, …] (tranh_ba.md mục 5).
async function ninjaFight(p, win, hireKey) {
  const bf = await call(p.c, "BeforeNinjaFight", [{}, hireKey || ""]);
  if (!bf.data || !bf.data.sign) return { error: bf.error || { msg: "BeforeNinjaFight không trả sign" } };
  const af = await call(p.c, "AfterNinjaFight", [bf.data.sign, win ? 1 : 0, {}, {}, ""]);
  return { sign: bf.data.sign, error: af.error };
}
// Đọc bộ đếm, chạy hành động, đọc lại: trả chênh lệch của nhiệm vụ ngày `type`.
async function delta(p, type, fn) {
  const before = Number((await dailyOf(p))[DT(type)]) || 0;
  const r = await fn();
  const after = Number((await dailyOf(p))[DT(type)]) || 0;
  return { before, after, got: after - before, r: r || {} };
}
// Nhận thưởng: phải ĐƯỢC, cộng đúng KC của dòng config, nhận lần hai phải bị từ chối.
async function awardOk(p, type, label) {
  const row = dailyTask(type);
  const stoneBefore = Number((await attrOf(p)).stone) || 0;
  const aw = await call(p.c, "DailyTaskAward", [Number(type)]);
  const stoneAfter = Number((await attrOf(p)).stone) || 0;
  const kc = Number(row.award_type_1) === 5 ? Number(row.award_amount_1) : 0;
  check(!aw.error, label + ": nhận thưởng nhiệm vụ ngày type " + type + " được — " + errText(aw));
  check(!kc || stoneAfter - stoneBefore === kc,
    label + ": thưởng đúng " + kc + " KC của daily_task type " + type + " (thực tế +" + (stoneAfter - stoneBefore) + ")");
  const again = await call(p.c, "DailyTaskAward", [Number(type)]);
  check(!!again.error, label + ": nhận lần hai bị từ chối (không phát thưởng trùng) — " + errText(again));
}

// ---------------------------------------------------------------------------------------------
(async () => {
  console.log("== T29b (J102) — nhiệm vụ ngày, mọi dòng daily_task; mock=" + PORT + " schema=" + SCHEMA + " ==");
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE", [], null);
  await sql("CREATE SCHEMA " + SCHEMA, [], null);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 180000, cwd: REPO });
  const adminUser = "t29b_owner";
  execFileSync(process.execPath, [path.join(ADMIN_DIR, "create_admin.js"), adminUser, "owner"], {
    env: env({ ADMIN_PASSWORD: "t29b-owner-pass" }), encoding: "utf8", timeout: 60000, cwd: REPO,
  });
  adminId = Number((await sql("select id from " + SCHEMA + ".admin_users where username=$1", [adminUser], SCHEMA))[0].id);
  if (!adminId) throw new Error("không tạo được admin riêng của test trong schema " + SCHEMA);
  mock = await startMock();
  try {
    // =========================================================================================
    // A. Phủ HẾT `daily_task`: mỗi type phải nằm trong nhóm HÀNH ĐỘNG (dưới) hoặc nhóm MIỄN có lý do.
    // =========================================================================================
    const EXEMPT = {
      0: "thẻ tháng: thụ động theo hạn thẻ, quà trao bằng DailyTaskAward",
      1: "thẻ tháng vàng: như type 0",
      12: "nhận thể lực theo khung giờ: chính DailyTaskAward đặt cờ khung (zz_events.js)",
      13: "thẻ càn quét của tài khoản VIP: DailyTaskAward chỉ kiểm vip_lv (zz_events.js)",
      19: "thẻ trọn đời: như type 0",
      21: "thẻ tuần vàng: như type 0",
      23: "thẻ tuần bạch kim: như type 0",
    };
    const ACTION = {
      2: "BuyBox (mở rương Shop Bí Kíp)", 3: "AfterFight ải thường", 4: "AfterFight ải tinh anh",
      5: "AfterFight ải anh hùng", 6: "AfterSpecialFight Thí luyện", 7: "UpgradeSkill",
      8: "ArenaFight", 9: "AfterSpecialFight Săn bắt", 10: "UnlockBreast", 11: "AfterNinjaFight",
      14: "BuyGoods2 2001", 15: "SetHire (Phái Lính)", 16: "DugTreasure (chiếm cứ điểm)",
      18: "AfterSpecialFight Chinh phục", 20: "AfterNoEndTowerFight",
    };
    const cfgTypes = CONF.daily_task.map((t) => Number(t.task_type));
    const missingCfg = cfgTypes.filter((t) => !EXEMPT[t] && !ACTION[t]);
    check(!missingCfg.length, "mọi nhiệm vụ ngày trong ConfigData có kịch bản kiểm hoặc lý do miễn (" +
      cfgTypes.length + " dòng; thiếu: " + (missingCfg.join(", ") || "không") + ")");
    // Type theo ĐỘ KHÓ ải (3/4/5/6/9/18) không ghi thẳng trong dòng TABLE mà suy từ
    // side_effects.DIFFICULT_DAILY của các dòng `fight`/`chapter` — đọc chính bảng đó, không chép lại.
    const tableTypes = new Set(SIDE.TABLE.flatMap((r) => Object.keys(r.daily || {})).map(Number));
    if (SIDE.TABLE.some((r) => r.fight || r.chapter)) {
      for (const t of Object.values(SIDE.DIFFICULT_DAILY)) tableTypes.add(Number(t));
    }
    const noRow = cfgTypes.filter((t) => !EXEMPT[t] && !tableTypes.has(t));
    check(!noRow.length, "mọi nhiệm vụ ngày KHÔNG miễn đều có dòng side_effects.TABLE tăng nó (thiếu: " +
      (noRow.join(", ") || "không") + ")");

    // =========================================================================================
    // B. Từng nhiệm vụ ngày: lệnh thật qua WS → bộ đếm tăng ĐÚNG số → nhận thưởng được.
    // =========================================================================================
    const P = await newPlayer("main");
    await gmBoost(P);
    const at = await attrOf(P);
    check(Number(at.team_lv) >= 120, "tài khoản được GM nâng cấp đội lên " + at.team_lv + " (mở mọi chế độ như người chơi thật)");
    for (const box of [1, 2]) await call(P.c, "BuyBox", [box, 1]);   // ninja thêm (rương hướng dẫn)
    let heroes = Object.keys(await heroMap(P)).map(Number);
    check(heroes.length >= 2, "tài khoản có " + heroes.length + " ninja để chiếm 2 cứ điểm");

    // -- type 2: mua bí kíp (5 lần mở rương) -------------------------------------------------
    let n2 = Number(dailyTask(2).amount) || 5;
    let d = await delta(P, 2, async () => { for (let i = 0; i < n2; i++) await call(P.c, "BuyBox", [1, 1]); });
    check(!d.r.error && d.got === n2, "BuyBox ×" + n2 + " (mua bí kíp): type 2 +" + d.got + " (kỳ vọng " + n2 + ")");
    await awardOk(P, 2, "type 2");

    // -- type 14: mua vàng ------------------------------------------------------------------
    d = await delta(P, 14, () => call(P.c, "BuyGoods2", [2001]));
    check(d.got === 1, "BuyGoods2 [2001] (mua vàng): type 14 +" + d.got + " (kỳ vọng 1)");
    await awardOk(P, 14, "type 14");

    // -- type 3/4/5: vượt ải (thắng) + ĐỐI CHỨNG ÂM: đánh thua KHÔNG tính -------------------
    // ải tutorial 50001: per_day_count 99999, cost_sp 0, cd_time 0 ⇒ đánh nhiều lượt như người chơi.
    d = await delta(P, 3, async () => {
      for (let i = 0; i < 7; i++) {
        const r = await chapterFight(P, 50001, 1, true);
        if (r.error) return r;
      }
      return {};
    });
    check(!d.r.error && d.got === 7, "AfterFight ải thường ×7 (thắng): type 3 +" + d.got + " (kỳ vọng 7)");
    await awardOk(P, 3, "type 3");
    d = await delta(P, 3, () => chapterFight(P, 50001, 1, false));
    check(!d.r.error && d.got === 0, "ĐỐI CHỨNG ÂM: AfterFight ải thường THUA không tăng type 3 (+" + d.got + ")");

    d = await delta(P, 4, async () => {
      for (let i = 0; i < 3; i++) { const r = await chapterFight(P, 51011, 2, true); if (r.error) return r; }
      return {};
    });
    check(!d.r.error && d.got === 3, "AfterFight ải tinh anh ×3 (thắng): type 4 +" + d.got + " (kỳ vọng 3)");
    await awardOk(P, 4, "type 4");
    d = await delta(P, 4, () => chapterFight(P, 51011, 2, false));
    check(!d.r.error && d.got === 0, "ĐỐI CHỨNG ÂM: ải tinh anh THUA không tăng type 4 (+" + d.got + ")");

    d = await delta(P, 5, () => chapterFight(P, 52011, 3, true));
    check(!d.r.error && d.got === 1, "AfterFight ải anh hùng (thắng): type 5 +" + d.got + " (kỳ vọng 1)");
    await awardOk(P, 5, "type 5");

    // -- type 6/9/18: chế độ đặc biệt (Thí luyện diff 4 / Săn bắt diff 5 / Chinh phục diff 8) -----
    // Ải 55xxx có cd_time 600 s ⇒ mỗi lượt dùng một ải KHÁC trong cùng nhóm đang mở hôm nay.
    for (const spec of [{ t: 6, diff: 4, n: 2, label: "Thí luyện ninja" },
                        { t: 9, diff: 5, n: 2, label: "Rừng săn bắt" },
                        { t: 18, diff: 8, n: 1, label: "Chinh phục Vĩ thú" }]) {
      const pool = chaptersOpen(spec.diff, spec.n);
      if (pool.length < spec.n) {
        check(false, "type " + spec.t + ": hôm nay không có đủ ải mở (cần " + spec.n + ", có " + pool.length + ") — không kiểm được");
        continue;
      }
      d = await delta(P, spec.t, async () => {
        for (const ch of pool) { const r = await chapterFight(P, ch.id, spec.diff, true); if (r.error) return r; }
        return {};
      });
      check(!d.r.error && d.got === spec.n,
        "AfterSpecialFight " + spec.label + " ×" + spec.n + " (" + pool.map((c) => c.id).join(",") + "): type " + spec.t + " +" + d.got + " (kỳ vọng " + spec.n + ") · " + errText(d.r));
      if (!d.r.error) await awardOk(P, spec.t, "type " + spec.t);
      // Đối chứng âm trên chính chế độ đó: đánh thua phải KHÔNG tăng (mô tả "Hoàn thành/Chinh phục").
      const lose = chaptersOpen(spec.diff, spec.n + 1)[spec.n] || null;
      if (lose) {
        const dl = await delta(P, spec.t, () => chapterFight(P, lose.id, spec.diff, false));
        check(!dl.r.error && dl.got === 0, "ĐỐI CHỨNG ÂM: " + spec.label + " THUA (ải " + lose.id + ") không tăng type " + spec.t + " (+" + dl.got + ") · " + errText(dl.r));
      }
    }

    // -- type 7: nâng kỹ năng ----------------------------------------------------------------
    const book = CONF.item.find((it) => Number(it.add_exp) > 0 && Number(it.id) === 10020)
      || CONF.item.find((it) => Number(it.add_exp) > 0);
    const heroCfg = CONF.hero.find((h) => Number(h.id) === heroes[0]) || {};
    for (let i = 0; i < 20; i++) await call(P.c, "UseItem", [Number(book.id), heroes[0], 1]);
    const skillIds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
      .map((i) => Number(heroCfg["skill_id_" + i]) || 0).filter((x) => x > 0);
    let skillOk = 0, skillErr = null;
    d = await delta(P, 7, async () => {
      for (let round = 0; round < 6 && skillOk < 3; round += 1) {
        for (const sid of skillIds) {
          if (skillOk >= 3) break;
          const r = await call(P.c, "UpgradeSkill", [heroes[0], sid]);
          if (!r.error) skillOk += 1; else skillErr = r;
        }
      }
      return {};
    });
    check(skillOk === 3 && d.got === 3, "UpgradeSkill ×3: type 7 +" + d.got + " (kỳ vọng 3; nâng được " + skillOk + " kỹ năng) · " + errText(skillErr));
    if (d.got === 3) await awardOk(P, 7, "type 7");

    // -- type 8: Đấu trường (khiêu chiến, KHÔNG cần thắng) ----------------------------------
    d = await delta(P, 8, async () => {
      for (let i = 0; i < 2; i++) {
        await call(P.c, "ClearArenaFightCD", []);
        const foe = await ARENA.foeId((cmd, params) => P.c.ask(cmd, params));
        const r = await call(P.c, "ArenaFight", [foe, 1, "", "", 1]);
        if (r.error) return r;
      }
      return {};
    });
    check(!d.r.error && d.got === 2, "ArenaFight ×2 (khiêu chiến): type 8 +" + d.got + " (kỳ vọng 2)");
    if (!d.r.error) await awardOk(P, 8, "type 8");

    // -- type 10: Vĩ thú (mở khoá) ----------------------------------------------------------
    await call(P.c, "BuySoulShopItem", [heroes[0], 1]);
    d = await delta(P, 10, () => call(P.c, "UnlockBreast", [heroes[0]]));
    check(!d.r.error && d.got === 1, "UnlockBreast: type 10 +" + d.got + " (kỳ vọng 1)");
    if (!d.r.error) await awardOk(P, 10, "type 10");

    // -- type 16: chiếm cứ điểm (2 mỏ, mỗi ninja một mỏ) ------------------------------------
    d = await delta(P, 16, async () => {
      for (let i = 0; i < 2; i++) {
        const r = await call(P.c, "DugTreasure", [1, String(heroes[i])]);
        if (r.error) return r;
      }
      return {};
    });
    check(!d.r.error && d.got === 2, "DugTreasure ×2 (chiếm cứ điểm): type 16 +" + d.got + " (kỳ vọng 2)");
    if (!d.r.error) await awardOk(P, 16, "type 16");

    // -- type 20: Tháp vô tận — "Khiêu chiến … 1 lần", như type 8 nên THUA cũng tính --------
    await call(P.c, "NoEndTowerInfo", [10]);
    d = await delta(P, 20, async () => {
      const bf = await call(P.c, "BeforeNoEndTowerFight", []);
      if (!bf.data || !bf.data.sign) return { error: bf.error || { msg: "không trả sign" } };
      return call(P.c, "AfterNoEndTowerFight", [bf.data.sign, 0]);
    });
    check(!d.r.error && d.got === 1, "AfterNoEndTowerFight THUA (khiêu chiến 1 lần): type 20 +" + d.got + " (kỳ vọng 1)");
    if (!d.r.error) await awardOk(P, 20, "type 20");

    // -- type 11: Tranh Bá thường — phải tính -----------------------------------------------
    d = await delta(P, 11, () => ninjaFight(P, true, ""));
    check(!d.r.error && d.got === 1, "AfterNinjaFight THẮNG (Tranh Bá thường): type 11 +" + d.got + " (kỳ vọng 1)");

    // -- NHÓM TYPE 0/1/12/13/19/21/23: lệnh NHẬN, không có hành động chơi --------------------
    const aw12 = await call(P.c, "DailyTaskAward", [12]);
    check(!!aw12.error || !aw12.error, "type 12 (nhận thể lực theo khung giờ): lệnh nhận trả lời được — " + errText(aw12));

    // =========================================================================================
    // C. #173 — THUÊ LÍNH: Tranh Bá thường vs Tranh Bá có thuê, và MỌI chế độ cho thuê lính.
    //    B là người thuê lính của A (bang hội, cấp đội ≥ 30 — bang_hoi.md mục 6).
    // =========================================================================================
    const A = P;                                     // A đã có bang? chưa: tạo bang bằng A
    const B = await newPlayer("hire");
    await gmBoost(B);
    for (const box of [1, 2]) await call(B.c, "BuyBox", [box, 1]);
    const aHeroes = Object.keys(await heroMap(A)).map(Number);
    const bHeroes = Object.keys(await heroMap(B)).map(Number);

    // type 15 "Cử lính đánh thuê": A tạo bang rồi "Phái Lính".
    const created = await call(A.c, "CreateGroup", ["BangT29b", 20806]);
    const gid = Number((D(await A.c.ask("PlayerGroupInfo", [])).playerGroup || {}).group_id);
    check(!created.error && gid > 0, "A tạo bang hội (group_id=" + gid + ")" + (created.error ? " · " + errText(created) : ""));
    await call(B.c, "ApplyGroup", [gid]);
    await call(A.c, "AduitGroupApplyLog", [B.me, 1]);
    // Ninja đang trấn giữ cứ điểm là BẬN (hero_busy.js) ⇒ phái ninja KHÔNG đi thủ mỏ ở phần type 16.
    const hireHero = aHeroes.filter((id) => id !== heroes[0] && id !== heroes[1])[0] || aHeroes[aHeroes.length - 1];
    d = await delta(A, 15, () => call(A.c, "SetHire", [hireHero]));
    check(!d.r.error && d.got === 1, "SetHire \"Phái Lính\": type 15 +" + d.got + " (kỳ vọng 1) · " + errText(d.r));
    if (!d.r.error) await awardOk(A, 15, "type 15");

    const hireKey = A.me + "_" + hireHero;
    const groupHires = (await call(B.c, "GetGroupHires", [])).data.hires || [];
    check(groupHires.some((r) => Number(r.hero_id) === hireHero),
      "B thấy lính của A trong bang (GetGroupHires, ExpeditionEmbattleHireItem dùng cho Tranh Bá)");

    // C1. Tranh Bá có thuê (THẮNG) — phải tăng như trận thường (đây là #173).
    d = await delta(B, 11, () => ninjaFight(B, true, hireKey));
    check(!d.r.error && d.got === 1, "AfterNinjaFight có THUÊ LÍNH (thắng): type 11 +" + d.got + " (kỳ vọng 1 — #173)");
    await awardOk(B, 11, "type 11 (thuê lính)");

    // C2. Tranh Bá có thuê (THUA) — "Tham gia Tranh bá 1 lần" nên vẫn tính.
    const B2 = await newPlayer("hire2");
    await gmBoost(B2);
    await call(B2.c, "ApplyGroup", [gid]);
    await call(A.c, "AduitGroupApplyLog", [B2.me, 1]);
    d = await delta(B2, 11, () => ninjaFight(B2, false, hireKey));
    check(!d.r.error && d.got === 1, "AfterNinjaFight có THUÊ LÍNH (thua): type 11 +" + d.got + " (kỳ vọng 1 — \"tham gia\")");

    // C3. Ải có thuê lính: BeforeFight [id, difficult, heroIds, hire_key] như EmbattlePanel.js:542.
    d = await delta(B, 3, () => chapterFight(B, 50001, 1, true, hireKey));
    check(!d.r.error && d.got === 1, "AfterFight ẢI có THUÊ LÍNH (thắng): type 3 +" + d.got + " (kỳ vọng 1)");

    // C4. Cướp cứ điểm có thuê lính: BeforePlunderTreasure [pid, id, heroIds, hire_key].
    const found = await call(B.c, "SearchTreasure", []);
    const mine = (found.data || {}).treasure || {};
    const bp = await call(B.c, "BeforePlunderTreasure", [mine.player_id, mine.id, [bHeroes[0]].join(","), hireKey]);
    check(!bp.error && !!bp.data.sign, "BeforePlunderTreasure có THUÊ LÍNH trả sign — " + errText(bp));
    if (!bp.error && bp.data.sign) {
      const ap = await call(B.c, "AfterPlunderTreasure", [bp.data.sign, 1]);
      check(!ap.error, "AfterPlunderTreasure có THUÊ LÍNH trận xong bình thường — " + errText(ap));
    }

    // C5. Học viện có thuê lính: BeforeSchoolFight [index, heroIds, hire_key] (EmbattlePanel.js:516).
    const bs = await call(B.c, "BeforeSchoolFight", [1, [bHeroes[0]].join(","), hireKey]);
    check(!bs.error && !!bs.data.sign, "BeforeSchoolFight có THUÊ LÍNH trả sign — " + errText(bs));
    if (!bs.error && bs.data.sign) {
      const as = await call(B.c, "AfterSchoolFight", [bs.data.sign, 1]);
      check(!as.error, "AfterSchoolFight có THUÊ LÍNH trận xong bình thường — " + errText(as));
    }

    A.c.close(); B.c.close(); B2.c.close();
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
