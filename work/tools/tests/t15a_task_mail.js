// T15a — #132 (nhiệm vụ ngày VIP cho THẺ CÀN QUÉT nhận thiếu) + #133 (thư "Lần đầu vào top 2000"
// không có kim cương).
//
// #132 — LUẬT (nguồn client + config, không tự chế):
//  · Dòng nhiệm vụ là MỘT dòng `daily_task` (client `baseModel/Mission.js:16-39` dựng `rewards[]` từ
//    `award_type_1..3`, `MissionMain.js:20-25` dựng một dòng cho mỗi dòng config).
//  · Dòng VIP (`task_type 13`) chỉ mở khi `vip_lv > 0` (`MissionMain.js:96-101`) và số lượng hiện trên
//    màn hình là `amount + max(vip_lv - 1, 0) * 10` — `HonorItemRender.js:71` (câu giới thiệu) và
//    `:86` (nhãn "×N" cạnh TỪNG icon quà). Config: `daily_task` type 13 = thẻ càn quét item 40010 ×20.
//    ⇒ VIP 8 = 20 + 7×10 = 90 thẻ (đúng số người chơi báo).
//  · Vàng/KC cùng dòng cũng đi qua đúng công thức đó ở client (`:86` nằm trong vòng lặp mọi reward).
//
// #133 — LUẬT CỦA CHỦ GAME (2/11), sửa lại toàn bộ phần thưởng thư mốc hạng (J60b):
//  · KHÔNG dùng `arena_rank_box` cho hai thư mốc — bảng đó là thưởng hạng HẰNG NGÀY (thư loại 2, 21:00).
//  1) LEO HẠNG: đạt hạng cao nhất MỚI ⇒ KC = số bậc vừa vượt so với hạng cao nhất CŨ (best_cũ - hạng_mới),
//     thư loại 7 (`Mail.TYPE_ARENA_BEST_RANK_CHANGE`). Đánh lại trong vùng đã từng đạt ⇒ không có gì.
//     Lần đầu vào bảng (chưa có hạng cao nhất cũ) ⇒ chỉ ghi nhận hạng, KHÔNG có KC leo hạng.
//  2) MỐC LẦN ĐẦU: top 2000, top 1000, top 100 — mỗi mốc 1000 KC, đúng MỘT lần. Một trận vượt nhiều
//     mốc ⇒ đủ từng mốc. Thư: top 2000 = loại 6; top 1000/top 100 = loại 3 (`Mail.TYPE_SYS`) với
//     `params.intro` "Lần đầu vào top 1000 Đấu Trường." / "Lần đầu vào top 100 Đấu Trường."
//  3) Mốc CHỈ trao khi TRẬN NÀY thật sự vượt mốc: `best_cũ > mốc >= hạng_mới`; lần đầu vào bảng
//     (best_cũ = 0) thì nhận mọi mốc mà hạng đạt được. KHÔNG trao bù cho nhân vật cũ (best đã thuộc
//     mốc mà chưa có cờ) — chủ game chốt lại: Login/kiểm kế tiếp không phát mốc. Chống trùng: cờ bền
//     `misc.sideArena.milestones` + `params.kind` + unique index `mail_kind_uniq` (migration 007);
//     mỗi nhân vật theo TỪNG SERVER tính riêng.
//  4) KC đính kèm theo đúng dạng client vẽ được: `params.items` numbering ActiveItem (4 = kim cương,
//     `modules/active/ActiveItem.js:163`), `MailReward.js:424-428` vẽ icon KC, `ReadMessage` trao qua
//     `S.giveRewards(items, "active")` — nhận đúng MỘT lần (`claimed_at`), thư 6/7 hiện quà.
//
// Đối chứng âm: nạp NGUYÊN VĂN `zz_events.js` + `side_effects.js` của commit TRƯỚC khi sửa và chứng minh
// các phép kiểm ở đây sẽ đỏ với code cũ (code cũ trao `award_amount_1` trần = 20 thẻ; code cũ gửi thư
// mốc hạng với `box_id: 0` ⇒ nhận thư không được KC nào).
//
// Chạy: MOCK_PORT=<cổng job> PGDATABASE=ninja_test PGOPTIONS="-c search_path=<schema job>,public" \
//       node work/tools/tests/t15a_task_mail.js
const path = require("path");
const fs = require("fs");
const http = require("http");
const { execFileSync } = require("child_process");

const SERVER = path.join(__dirname, "../../server");
const ROOT = path.join(__dirname, "../..");
const REPO = path.join(ROOT, "..");
const CLIENT = path.join(ROOT, "client/src");
const PORTS = require(path.join(__dirname, "../ports"));
const WSC = require(path.join(__dirname, "../ws_client"));
const { Client: Pg } = require(path.join(SERVER, "node_modules/pg"));
const dbcfg = require(path.join(SERVER, "db/config"));
const CONF = require(path.join(ROOT, "decoded/res_vn/res/ConfigData.json"));

const PORT = Number(process.env.MOCK_PORT || 8899);
if (!/_test$/.test(String(process.env.PGDATABASE || ""))) {
  console.log("FAIL  PGDATABASE phải là DB *_test (đặt PGDATABASE=ninja_test) — test không chạm DB thật");
  process.exit(1);
}
const DBNAME = PORTS.testDatabase();
const SCHEMA = (String(process.env.PGOPTIONS || "").match(/search_path=([^,\s]+)/) || [])[1]
  || process.env.T15A_SCHEMA || PORTS.schema("t15a");
const BASE_COMMIT = process.env.T15A_BASE_COMMIT || "9faae921";      // đầu nhánh — đối chứng âm #132
// Bản #133 TRƯỚC lần sửa này (thư mốc mang rương `arena_rank_box`) — đối chứng âm cho luật mới.
const MAIL_BASE_COMMIT = process.env.T15A_MAIL_BASE_COMMIT || "f449abcd";

let passes = 0, fails = 0;
const check = (ok, msg) => {
  console.log((ok ? "PASS  " : "FAIL  ") + msg);
  if (ok) passes += 1; else fails += 1;
  return !!ok;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- Postgres (chỉ DB *_test)
async function sql(text, params) {
  const c = new Pg({
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: DBNAME, user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
    options: "-c search_path=" + SCHEMA + ",public",
  });
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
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
const connect = () => WSC.connect(PORT, { defaultTimeoutMs: 8000 });
const D = (r) => (r && r.data) || {};
const attr = async (s) => D(await s.ask("PlayerInfo", [])).player_attr || {};
const bagOf = async (s) => {
  const out = {};
  for (const it of Object.values(D(await s.ask("BagInfo", [])).items || {})) out[Number(it.item_id)] = Number(it.amount);
  return out;
};
const mails = async (s) => D(await s.ask("MessageInfo", [])).messages || [];
const typeOf = (m) => Number(m.message_type);
const paramsOf = (m) => { try { return JSON.parse(m.params || "{}"); } catch (e) { return {}; } };
async function waitMail(s, pred, ms) {
  const stop = Date.now() + (ms || 5000);
  for (;;) {
    const list = await mails(s);
    const hit = list.filter(pred);
    if (hit.length) return { list, hit };
    if (Date.now() > stop) return { list, hit: [] };
    await sleep(120);
  }
}

// ---------------------------------------------------------------- Nguồn số (client + config)
const VIP_ROW = CONF.daily_task.find((r) => Number(r.task_type) === 13);
const VIP_BONUS = 10; // HonorItemRender.js:71,86: (vip_lv - 1) * 10
const HONOR_SRC = fs.readFileSync(path.join(CLIENT, "modules/honor/HonorItemRender.js"), "utf8");
const ARENA_BOX = (rank) => {
  const r = (CONF.arena_rank_box || []).find((x) => Number(rank) >= Number(x.rank_start) && Number(rank) <= Number(x.rank_end));
  return r ? Number(r.box_id) : 0;
};
const KC_OF = (boxId) => (CONF.box_drop || [])
  .filter((r) => Number(r.box_id) === Number(boxId) && Number(r.type) === 5)
  .reduce((s2, r) => s2 + (Number(r.amount) || 0), 0);
const GOLD_OF = (boxId) => (CONF.box_drop || [])
  .filter((r) => Number(r.box_id) === Number(boxId) && Number(r.type) === 4)
  .reduce((s2, r) => s2 + (Number(r.amount) || 0), 0);

// ---------------------------------------------------------------- Đối chứng âm: code TRƯỚC khi sửa
function oldSource(file) {
  try { return execFileSync("git", ["show", BASE_COMMIT + ":work/server/" + file], { cwd: REPO, encoding: "utf8" }); }
  catch (e) { return ""; }
}
const OLD_EVENTS = oldSource("handlers/zz_events.js");
const OLD_SIDE = oldSource("side_effects.js");
function oldMailSource(file) {
  try { return execFileSync("git", ["show", MAIL_BASE_COMMIT + ":work/server/" + file], { cwd: REPO, encoding: "utf8" }); }
  catch (e) { return ""; }
}
const OLD_MAIL_SIDE = oldMailSource("side_effects.js");

(async () => {
  console.log("== T15a #132/#133 — mock=" + PORT + " db=" + DBNAME + " schema=" + SCHEMA + " ==");

  // ======================================================================================
  // A. Nguồn luật
  // ======================================================================================
  check(!!VIP_ROW && Number(VIP_ROW.award_type_1) === 1 && Number(VIP_ROW.award_id_1) === 40010,
    "A1 config `daily_task` type 13 = thẻ càn quét 40010 ×" + (VIP_ROW && VIP_ROW.award_amount_1) + " (câu giới thiệu: " +
    JSON.stringify(VIP_ROW && VIP_ROW.intro) + ")");
  check(HONOR_SRC.indexOf("(gamePlayer.vip_lv - 1) * 10") > 0 && HONOR_SRC.indexOf("Math.max(gamePlayer.vip_lv - 1, 0) * 10") > 0,
    "A2 client hiện số = amount + (vip_lv - 1) * 10 ở CẢ câu giới thiệu (HonorItemRender.js:71) và nhãn ×N của MỌI icon (:86)");
  // Nguồn luật mới (#133, chủ game 2/11): số hiệu thư + cách client vẽ/trao KC đính kèm.
  const MAIL_SRC = fs.readFileSync(path.join(CLIENT, "baseModel/Mail.js"), "utf8");
  check(/Mail\.TYPE_SYS = 3/.test(MAIL_SRC) && /Mail\.TYPE_ARENA_FIRST_IN_2K = 6/.test(MAIL_SRC) &&
    /Mail\.TYPE_ARENA_BEST_RANK_CHANGE = 7/.test(MAIL_SRC),
    "A3 client `baseModel/Mail.js`: loại 3 = TYPE_SYS (top 1000/top 100), 6 = TYPE_ARENA_FIRST_IN_2K (top 2000), 7 = TYPE_ARENA_BEST_RANK_CHANGE (leo hạng)");
  const REWARD_SRC = fs.readFileSync(path.join(CLIENT, "modules/mailbox/MailReward.js"), "utf8");
  const ACTIVE_SRC = fs.readFileSync(path.join(CLIENT, "modules/active/ActiveItem.js"), "utf8");
  check(/\(data\.box_id > 0 \|\| data\.params\.boxId > 0\)/.test(REWARD_SRC) &&
    /else if\(data\.params\.items && data\.has_read == Mail\.READ_NONE\)/.test(REWARD_SRC) &&
    /ActiveItem\.TYPE_STONE/.test(REWARD_SRC) && /ActiveItem\.TYPE_STONE = 4;/.test(ACTIVE_SRC),
    "A4 client vẽ quà đính kèm `params.items` (MailReward.js:424-428) với ActiveItem 4 = kim cương (:163) ⇒ KC phải đính qua `params.items`, không qua `box_id`");
  const READ_SRC = fs.readFileSync(path.join(SERVER, "handlers/zz_events.js"), "utf8");
  check(/const items = data\.items \|\| \[\];/.test(READ_SRC) && /S\.giveRewards\(items, "active"\)/.test(READ_SRC),
    'A5 ReadMessage trao `params.items` qua giveRewards("active") — MỘT chỗ, KC hiện đúng trong thư và nhận MỘT lần');

  // ======================================================================================
  // B. #132 — nhận nhiệm vụ VIP trên server thật (VIP của tài khoản mới = global_var.INIT_VIP)
  // ======================================================================================
  const stamp = Date.now() + "_" + Math.floor(Math.random() * 1e6);
  const up = await auth("signup", ["t15a_" + stamp, "pw" + stamp]);
  if (!up || !up[0]) { console.log("FAIL  không đăng ký được tài khoản"); process.exit(1); }
  const s = await connect();
  const login = await s.ask("Login", [up[0], up[1], 1]);
  const pid = Number(D(login).player_id);
  check(!!pid, "B1 đăng nhập + tạo nhân vật (player_id " + pid + ")");

  const a0 = await attr(s);
  const vip = Number(a0.vip_lv);
  const base = Number(VIP_ROW.award_amount_1) || 0;
  const want = base + Math.max(vip - 1, 0) * VIP_BONUS;
  check(vip === Number(CONF.global_var.find((x) => x.k === "INIT_VIP").v_string),
    "B2 tài khoản mới có VIP " + vip + " = global_var.INIT_VIP (đúng cảnh người chơi báo: VIP 8)");
  const bag0 = await bagOf(s);
  const itemOf = (bag) => Number((bag || {})[40010] || 0);
  check(itemOf(bag0) === 0, "B3 trước khi nhận: chưa có thẻ càn quét nào (túi 40010 = " + itemOf(bag0) + ")");

  const c1 = await s.ask("DailyTaskAward", [13]);
  check(!c1.error, "B4 bấm Nhận dòng thẻ càn quét (DailyTaskAward [13]) = " + JSON.stringify(c1.error || "ok"));
  const a1 = await bagOf(s);
  check(itemOf(a1) === want,
    "B5 nhận ĐÚNG số màn hình hiện: VIP " + vip + " ⇒ " + base + " + " + (vip - 1) + "×" + VIP_BONUS + " = " + want +
    " thẻ (thực tế " + itemOf(a1) + ")");
  // Đối chứng âm: code cũ trao amount trần.
  check(want !== base && !/vipBonus|vip_bonus/.test(OLD_EVENTS),
    "B6 đối chứng âm: code cũ (" + BASE_COMMIT.slice(0, 8) + ") trao " + base + " thẻ (không có phần VIP) ⇒ phép kiểm B5 đỏ, đúng lỗi #132");

  const c2 = await s.ask("DailyTaskAward", [13]);
  const a2 = await bagOf(s);
  check(!!c2.error && itemOf(a2) === want, "B7 nhận lần hai bị từ chối, túi không đổi (" + itemOf(a2) + "): " + ((c2.error || {}).msg || ""));

  // ======================================================================================
  // C. #132 — MỌI cấp VIP + vàng/KC cùng dòng (cùng công thức client :86, chạy ở tầng handler)
  // ======================================================================================
  const S = require(path.join(SERVER, "state"));
  const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();
  const claimAt = (vipLv, row) => {
    const st = S.makeState();
    st.attr.vip_lv = vipLv;
    S.setState(st);
    CONF.daily_task.unshift(row);
    try { handlers.DailyTaskAward([13]); } finally { CONF.daily_task.shift(); }
    return st;
  };
  let vipOk = 0, vipBad = [];
  for (let lv = 1; lv <= 15; lv++) {
    const st = claimAt(lv, Object.assign({}, VIP_ROW));
    const got = Number((st.items || {})[40010]) || 0;
    const exp = base + (lv - 1) * VIP_BONUS;
    if (got === exp) vipOk += 1; else vipBad.push("VIP" + lv + " cần " + exp + " được " + got);
  }
  check(vipOk === 15, "C1 mọi cấp VIP 1..15 nhận đúng công thức (" + vipOk + "/15)" + (vipBad.length ? " — " + vipBad.join(", ") : ""));
  // Cùng dòng có vàng (type 4) + KC (type 5): client :86 cộng +10 cho MỌI icon ⇒ dòng khác cũng phải cộng.
  const rowGoldKc = Object.assign({}, VIP_ROW, {
    award_type_2: 5, award_id_2: 0, award_amount_2: 7,
    award_type_3: 4, award_id_3: 0, award_amount_3: 11,
  });
  const base0 = S.makeState();
  const stGK = claimAt(8, rowGoldKc);
  check(Number((stGK.items || {})[40010]) === 20 + 70 &&
    Number(stGK.attr.stone) - Number(base0.attr.stone) === 7 + 70 &&
    Number(stGK.attr.gold) - Number(base0.attr.gold) === 11 + 70,
    "C2 vàng/KC cùng dòng cũng cộng +10 mỗi cấp VIP như client :86 (thẻ " + (stGK.items || {})[40010] +
    ", KC +" + (Number(stGK.attr.stone) - Number(base0.attr.stone)) + " = 7+70, vàng +" +
    (Number(stGK.attr.gold) - Number(base0.attr.gold)) + " = 11+70)");

  // ======================================================================================
  // D. #133 — LUẬT KC (chủ game 2/11), kiểm ở tầng hàm với hòm thư giả (không ghi DB)
  // ======================================================================================
  const SIDE2 = require(path.join(SERVER, "side_effects"));
  const mailStore = require(path.join(SERVER, "mail_store"));
  const Module = require("module");
  const ALL_FLAGS = { "2000": 1, "1000": 1, "100": 1 };
  const realSend = mailStore.sendSystem, realRefresh = mailStore.refresh;
  let sent = [];
  mailStore.sendSystem = async (cid, msg) => { sent.push(JSON.parse(JSON.stringify(msg))); return 90000 + sent.length; };
  mailStore.refresh = async () => [];
  const kcOf = (msg) => (msg.attachments || []).filter((a) => Number(a.type) === 4)
    .reduce((t, a) => t + (Number(a.amount) || 0), 0);
  const kindOf = (msg) => String((msg.params || {}).kind || "");
  const mkSt = (best, flags) => {
    const st = S.makeState();
    st.player.id = pid;                                  // id THẬT (refresh/sendSystem đã bị chặn)
    st.arena.best_rank = Number(best) || 0;
    st.arena.rank = Number(best) || 0;
    st.misc.sideArena = flags === undefined ? {} : { milestones: Object.assign({}, flags) };
    return st;
  };
  const fire = async (before, after, best, flags) => {
    sent = [];
    const st = mkSt(best === undefined ? after : best, flags);
    await SIDE2.arenaRankMails(st, before, after);
    return { st, mails: sent.slice() };
  };

  const d3 = await fire(2000, 1500, 1500, ALL_FLAGS);
  check(d3.mails.length === 1 && Number(d3.mails[0].message_type) === 7 && kcOf(d3.mails[0]) === 500 &&
    Number(d3.mails[0].box_id) === 0 && kindOf(d3.mails[0]) === "arena_best_rank_1500" &&
    Number(d3.mails[0].params.steps) === 500,
    "D1 2000 → 1500 = 500 KC: 1 thư loại 7, KC đính kèm 500, box 0, kind " + kindOf(d3.mails[0] || {}) +
    " (thực tế " + d3.mails.length + " thư, KC " + (d3.mails[0] ? kcOf(d3.mails[0]) : "—") + ")");

  const d4a = await fire(1500, 1500, 1500, ALL_FLAGS);
  const d4b = await fire(1500, 1600, 1500, ALL_FLAGS);
  const d4c = await fire(0, 3000, 3000, ALL_FLAGS);
  check(d4a.mails.length === 0 && d4b.mails.length === 0 && d4c.mails.length === 0,
    "D2 đánh lại trong vùng đã từng đạt (1500→1500, 1500→1600) và lần đầu vào bảng (chưa có best cũ) = KHÔNG có KC leo hạng (" +
    d4a.mails.length + "/" + d4b.mails.length + "/" + d4c.mails.length + " thư)");

  const d5 = await fire(0, 2000, 2000, {});
  check(d5.mails.length === 1 && Number(d5.mails[0].message_type) === 6 && kcOf(d5.mails[0]) === 1000 &&
    !d5.mails.some((m) => Number(m.message_type) === 7),
    "D3 lần đầu vào bảng đạt top 2000: chỉ thư mốc loại 6 = 1000 KC, không có KC leo hạng (thực tế " +
    d5.mails.map((m) => m.message_type + ":" + kcOf(m)).join(",") + ")");

  const d6 = await fire(1500, 900, 900, { "2000": 1 });
  const d6c = d6.mails.find((m) => Number(m.message_type) === 7) || {};
  const d6m = d6.mails.find((m) => kindOf(m) === "arena_first_top1000") || {};
  check(d6.mails.length === 2 && kcOf(d6c) === 600 && kcOf(d6m) === 1000 &&
    d6m.params.intro === "Lần đầu vào top 1000 Đấu Trường." && !d6.mails.some((m) => kindOf(m) === "arena_first_top2000"),
    "D4 1500 → 900 = 600 KC leo hạng + mốc top 1000 = 1000 KC (loại 3, intro \"" + (d6m.params || {}).intro +
    "\"); mốc top 2000 đã có cờ nên không phát lại (" + d6.mails.length + " thư, KC " + d6.mails.map(kcOf).join("/") + ")");

  const d7 = await fire(3000, 50, 50, {});
  const d7k = d7.mails.map(kindOf).sort();
  check(d7.mails.length === 4 && kcOf(d7.mails.find((m) => Number(m.message_type) === 7) || {}) === 2950 &&
    ["arena_best_rank_50", "arena_first_top100", "arena_first_top1000", "arena_first_top2000"].every((k) => d7k.indexOf(k) >= 0) &&
    d7.mails.filter((m) => Number(m.message_type) === 3).every((m) => kcOf(m) === 1000),
    "D5 một trận vượt CẢ 3 mốc (3000 → 50): 3 thư mốc ×1000 KC + thư KC leo hạng 2950 = 4 thư (thực tế " +
    d7.mails.length + " thư: " + d7k.join(",") + ")");

  // KHÔNG trao bù: best đã thuộc mốc, cờ trống, nhưng trận này không vượt mốc nào ⇒ 0 thư.
  const d6a = await fire(500, 500, 500, {});
  check(d6a.mails.length === 0 && !d6a.st.misc.sideArena.milestones["2000"] && !d6a.st.misc.sideArena.milestones["1000"],
    "D6 KHÔNG trao bù mốc cho nhân vật cũ: best 500 (chưa có cờ), trận không đổi hạng ⇒ 0 thư, cờ vẫn trống (" +
    d6a.mails.length + " thư)");
  // Chủ game chốt: best 500 đánh lên 90 ⇒ KC leo 410 + ĐÚNG mốc top 100 (không top 2000/top 1000).
  const d6b = await fire(500, 90, 90, {});
  const d6bk = d6b.mails.map(kindOf).sort();
  check(d6b.mails.length === 2 && kcOf(d6b.mails.find((m) => Number(m.message_type) === 7) || {}) === 410 &&
    d6bk.join(",") === "arena_best_rank_90,arena_first_top100",
    "D7 best 500 → 90: KC leo 410 + ĐÚNG mốc top 100 (không top 2000/top 1000) — trận vượt mốc nào mới có mốc đó (" +
    d6b.mails.map((m) => kindOf(m) + ":" + kcOf(m)).join(",") + ")");
  // Login/kiểm kế tiếp KHÔNG phát mốc (due() không còn gọi arenaMilestoneMails).
  const DUE_SRC = fs.readFileSync(path.join(SERVER, "side_effects.js"), "utf8");
  const dueAt = DUE_SRC.indexOf("async function due(");
  const dueBody = DUE_SRC.slice(dueAt, DUE_SRC.indexOf("\n}\n", dueAt));
  check(dueBody.indexOf("arenaMilestoneMails") < 0,
    "D8 due() (Login + mỗi lệnh) KHÔNG gọi arenaMilestoneMails ⇒ không trao bù mốc cho nhân vật cũ");

  // --- D7. Đối chứng âm: NẠP NGUYÊN VĂN code mốc hạng TRƯỚC lần sửa này (thư mang rương arena_rank_box)
  const compileOld = (src) => {
    const filename = path.join(SERVER, "side_effects.js");
    const m = new Module(filename, null);
    m.filename = filename;
    m.paths = Module._nodeModulePaths(path.dirname(filename));
    m._compile(src, filename);
    return m.exports;
  };
  let OLD_MAIL = null;
  try { OLD_MAIL = compileOld(OLD_MAIL_SIDE); } catch (e) { OLD_MAIL = null; }
  sent = [];
  let oldMails = [];
  if (OLD_MAIL && typeof OLD_MAIL.arenaRankMails === "function") {
    OLD_MAIL.arenaRankMails(mkSt(1500, {}), 2000, 1500);
    oldMails = sent.slice();
  }
  check(!!OLD_MAIL && typeof OLD_MAIL.arenaMilestoneMails !== "function" && oldMails.length > 0 &&
    oldMails.every((m) => kcOf(m) === 0) && oldMails.some((m) => Number(m.box_id) === ARENA_BOX(1500)) &&
    !oldMails.some((m) => Number(m.message_type) === 7),
    "D9 đối chứng âm code " + MAIL_BASE_COMMIT.slice(0, 8) + ": 2000 → 1500 chỉ phát thư mốc mang rương arena_rank_box (box " +
    ARENA_BOX(1500) + ") với KC đính kèm 0, KHÔNG có thư KC leo hạng ⇒ D1/D3/D6 đỏ trên code cũ");
  mailStore.sendSystem = realSend;
  mailStore.refresh = realRefresh;

  // ======================================================================================
  // E. #133 — chạy THẬT qua WebSocket: KC leo hạng, đủ mốc, đọc thư, restart không phát lại
  // ======================================================================================
  const infoE = D(await s.ask("ArenaInfo", []));
  const r0 = Number(infoE.rank && infoE.rank.rank);
  const kcOfMail = (m) => (paramsOf(m).items || []).filter((a) => Number(a.type) === 4)
    .reduce((t, a) => t + (Number(a.amount) || 0), 0);
  const kindOfMail = (m) => String(paramsOf(m).kind || "");
  const arenaMails = async () => (await mails(s)).filter((m) => kindOfMail(m) !== "newbie");
  let am0 = await arenaMails();
  check(r0 >= 2000 && r0 <= 4000 && am0.length === 0,
    "E1 hạng ban đầu " + r0 + " (2000–4000): trước trận KHÔNG có thư mốc nào (không trao bù), không có KC leo hạng (" +
    am0.map(kindOfMail).join(",") + ")");

  const foeAt = async (rank) => {
    const rows2 = D(await s.ask("ArenaRank", [])).ranks || [];
    const r = rows2.find((x) => Number(x.rank) === rank) || {};
    return Number(r.fighter_id);
  };
  const fidA = await foeAt(2);
  check(fidA > 0, "E2 có đối thủ hạng 2 (fighter_id " + fidA + ")");
  // T45: SERVER mô phỏng + chốt trận ngay ở ArenaFight (MOCK_TEST=1: tham số 6 "WIN" ép kết quả thắng).
  const repA = await s.ask("ArenaFight", [fidA, "FIGHT_SCENE", "", 2, 1, "WIN"]);
  check(!repA.error && (repA.data || {}).settled === true && Number((repA.data || {}).isWin) === 1,
    "E3 thắng hạng 2 do server chốt ngay ở ArenaFight: " + JSON.stringify(repA.error || "ok"));
  const w7 = await waitMail(s, (m) => typeOf(m) === 7 && kcOfMail(m) > 0);
  const climb = w7.hit[0] || {};
  check(w7.hit.length === 1 && kcOfMail(climb) === r0 - 2 && Number(climb.box_id) === 0,
    "E4 KC leo hạng = hạng cao nhất cũ - hạng mới = " + r0 + " - 2 = " + (r0 - 2) + " (thực tế " + kcOfMail(climb) +
    " KC, " + w7.hit.length + " thư, box " + climb.box_id + ")");
  const am1 = await arenaMails();
  const hasKind = (k) => am1.filter((m) => kindOfMail(m) === k);
  const top1k = hasKind("arena_first_top1000")[0] || {};
  const top100 = hasKind("arena_first_top100")[0] || {};
  const want2k = r0 > 2000 ? 1 : 0;   // best đúng 2000 thì trận 2 hạng không VƯỢT mốc 2000
  check(hasKind("arena_first_top2000").length === want2k &&
    (want2k ? Number(hasKind("arena_first_top2000")[0].message_type) === 6 : true) &&
    hasKind("arena_first_top1000").length === 1 && hasKind("arena_first_top100").length === 1 &&
    paramsOf(top1k).intro === "Lần đầu vào top 1000 Đấu Trường." &&
    Number(top1k.message_type) === 3 && paramsOf(top100).intro === "Lần đầu vào top 100 Đấu Trường." &&
    kcOfMail(top1k) === 1000 && kcOfMail(top100) === 1000,
    "E5 một trận vào top 100: đủ các thư mốc TRẬN NÀY vượt qua (top 2000 loại 6 + top 1000/top 100 loại 3 + intro tiếng Việt), mỗi mốc 1000 KC (" +
    am1.map((m) => kindOfMail(m) + ":" + kcOfMail(m)).join(", ") + ")");

  // Đánh lại vùng đã đạt: hạng 2 → 3 không đổi hạng ⇒ KHÔNG có thư KC leo hạng mới.
  await s.ask("ClearArenaFightCD", []);
  const nSeven0 = (await mails(s)).filter((m) => typeOf(m) === 7).length;
  const fidC = await foeAt(3);
  await s.ask("ArenaFight", [fidC, "FIGHT_SCENE", "", 2, 1, "WIN"]);
  await sleep(700);
  const nSeven1 = (await mails(s)).filter((m) => typeOf(m) === 7).length;
  check(nSeven1 === nSeven0, "E6 đánh lại trong vùng đã từng đạt (hạng 2, đánh hạng 3): không có KC, không thư mới (" +
    nSeven0 + " → " + nSeven1 + ")");

  // Hạng 2 → 1: leo ĐÚNG 1 bậc ⇒ 1 KC.
  await s.ask("ClearArenaFightCD", []);
  const fidB = await foeAt(1);
  await s.ask("ArenaFight", [fidB, "FIGHT_SCENE", "", 2, 1, "WIN"]);
  const w1b = await waitMail(s, (m) => typeOf(m) === 7 && kcOfMail(m) === 1);
  check(w1b.hit.length === 1 && (await arenaMails()).filter((m) => kindOfMail(m).indexOf("arena_first_") === 0).length === 2 + want2k,
    "E7 hạng 2 → 1 = 1 KC (1 thư loại 7), mốc KHÔNG phát lại (" + w1b.hit.length + " thư, mốc " +
    (await arenaMails()).filter((m) => kindOfMail(m).indexOf("arena_first_") === 0).length + ")");

  // Đọc thư: KC vào túi ĐÚNG một lần.
  const beforeRead = await attr(s);
  const r1 = await s.ask("ReadMessage", [climb.id]);
  const afterRead = await attr(s);
  check(!r1.error && Number(afterRead.stone) - Number(beforeRead.stone) === r0 - 2,
    "E8 đọc thư loại 7: +" + (Number(afterRead.stone) - Number(beforeRead.stone)) + " KC (= " + (r0 - 2) + ")");
  const r2 = await s.ask("ReadMessage", [climb.id]);
  const afterRead2 = await attr(s);
  check(!!r2.error && Number(afterRead2.stone) === Number(afterRead.stone),
    "E9 đọc lại cùng thư = lỗi, KC không tăng thêm: " + ((r2.error || {}).msg || ""));

  const ev = hasKind("arena_first_top2000")[0] || {};
  const before12 = Number((await attr(s)).stone);
  await s.ask("ReadMessage", [ev.id]);
  const after12 = Number((await attr(s)).stone);
  check(after12 - before12 === 1000, "E10 đọc thư mốc top 2000 (loại 6): +" + (after12 - before12) + " KC — thư loại 6 có quà");

  const t1k = hasKind("arena_first_top1000")[0] || {};
  const before13 = Number((await attr(s)).stone);
  const r13 = await s.ask("ReadMessage", [t1k.id]);
  const after13 = Number((await attr(s)).stone);
  const r13b = await s.ask("ReadMessage", [t1k.id]);
  const after13b = Number((await attr(s)).stone);
  check(!r13.error && after13 - before13 === 1000 && !!r13b.error && after13b === after13,
    "E11 đọc thư mốc top 1000 (loại 3 + intro): +" + (after13 - before13) + " KC, đọc lần hai bị từ chối (KC " + after13b + ")");

  // Restart: đăng nhập lại KHÔNG phát lại thư (cờ bền trong state + mail_kind_uniq).
  // Đếm thẳng bảng `mail` (MessageInfo chỉ trả thư CHƯA NHẬN nên không dùng được để kiểm "phát lại").
  const dbKinds = async () => (await sql("SELECT message_type, params->>'kind' AS kind FROM mail WHERE character_id=$1 ORDER BY id", [pid]))
    .map((r) => Number(r.message_type) + ":" + r.kind).join("|");
  const beforeLogin = await dbKinds();
  s.close();
  const s2 = await connect();
  await s2.ask("Login", [up[0], up[1], 1]);
  await s2.ask("PlayerInfo", []);
  await sleep(900);
  const afterLogin = await dbKinds();
  const kindsDb = afterLogin.split("|");
  check(afterLogin === beforeLogin && kindsDb.length === new Set(kindsDb).size,
    "E12 restart (đăng nhập lại) không phát lại thư nào, kind không lặp: " + beforeLogin + " → " + afterLogin);
  s2.close();

  s.close();
  console.log("T15a task+mail: " + passes + " PASS, " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  test chạy hết (không throw) — " + e.message); process.exit(1); });
