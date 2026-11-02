// T14c — bug #131 "đạt yêu cầu Cứ Điểm rồi mà không nhận được phần thưởng nhiệm vụ" ("đạt cứ điểm
// xong rồi không nhận được nhiệm vụ cứ điểm").
//
// Người chơi thấy: chiếm cứ điểm (màn Cứ Điểm) xong, màn nhiệm vụ vẫn 0/mục tiêu nên nút "Nhận" báo
// "Nhiệm vụ này chưa hoàn thành"; cướp cứ điểm THUA cũng không được tính cho hoạt động "Cướp mỏ 1 lần";
// và mỏ đang khai thác BIẾN MẤT sau khi thoát game nên không bao giờ thu hoạch được khi quay lại.
//
// LUẬT (mọi dòng dưới đây có nguồn, không tự chế):
//  · Nhiệm vụ ngày `daily_task` type 16 = "Chiếm cứ điểm" (18 dòng config, amount 2) — client
//    `baseModel/Mission.js:113` ghi "16: 占领据点", nút "Đi tới" mở Cứ Điểm (`HonorItemRender.js:305-312`),
//    hành động chiếm mỏ là nút "占领" → `DugTreasure` (`MineralTeamSet.js:618`, kho_bau.md "Lệnh client gửi").
//    Tiến độ client đọc: `dailyCount["PLAYER_DIALY_TASK_16"]`, đạt khi `amount >= config.amount`
//    (`MissionMain.js:109-114`).
//  · Hoạt động types 20 = "掠夺次数" = SỐ LẦN CƯỚP (`ActiveView.js:1266`), đếm MỌI lượt vì lượt cướp mất
//    cả khi thua (`LANSTR.MineralExplain_4`; kho_bau.md mục 4). Hành động = `AfterPlunderTreasure`
//    (`FightScene.js:1072`). Tiến độ client đọc `data.process` (`ActiveProcess.js:115-121`).
//  · Mỏ khai thác 4 giờ (`TREASURE_FULL_HORE`, kho_bau.md mục 3); người chơi thường ĐÓNG GAME chờ rồi
//    mới thu hoạch ⇒ mỏ phải sống qua lần đăng nhập lại, chỉ mất khi thu hoạch hoặc quá TTL.MINE.
//  · Bộ đếm ngày (nhiệm vụ ngày + DUG_COUNT/PLUNDER_COUNT) đổi mốc 05:00 (`DailyGet 5点刷新`,
//    side_effects.js RESET_HOUR).
//
// Test TỰ LIỆT KÊ dòng config: không viết cứng danh sách. Loại (type) thuộc Cứ Điểm được đọc từ CHÍNH
// client (chú thích 占领据点 của Mission.js, hằng TYPE_PLUNDER_COUNT của ActiveView.js) rồi mới tra
// ConfigData/events.json. Thành tựu + battle pass cũng quét theo cùng bộ từ khoá (config bản này KHÔNG có
// dòng nào ⇒ ghi rõ 0 dòng, không bỏ qua im lặng).
//
// Đối chứng âm: nạp NGUYÊN VĂN `server/side_effects.js` + `server/live_state.js` của commit trước khi sửa
// (`git show <BASE>:…`) và chứng minh các phép kiểm ở trên sẽ đỏ với code cũ.
//
// Chạy: MOCK_PORT=<cổng job> PGDATABASE=ninja_test PGOPTIONS="-c search_path=<schema job>,public" \
//       node work/tools/tests/t14c_mine_tasks.js
const path = require("path");
const fs = require("fs");
const http = require("http");
const Module = require("module");
const { execFileSync } = require("child_process");

const SERVER = path.join(__dirname, "../../server");
const ROOT = path.join(__dirname, "../..");
const REPO = path.join(ROOT, "..");
const CLIENT = path.join(ROOT, "client/src");
const PORTS = require(path.join(__dirname, "../ports"));
const WebSocket = require(path.join(SERVER, "node_modules/ws"));
const { Client: Pg } = require(path.join(SERVER, "node_modules/pg"));
const dbcfg = require(path.join(SERVER, "db/config"));
const MINERAL = require(path.join(SERVER, "mineral_state")); // yieldOf: CÙNG công thức client (kho_bau.md mục 3)
const CONF = require(path.join(ROOT, "decoded/res_vn/res/ConfigData.json"));
const EVENTS = JSON.parse(fs.readFileSync(path.join(SERVER, "data/events.json"), "utf8"));

const PORT = Number(process.env.MOCK_PORT || 8899);
if (!/_test$/.test(String(process.env.PGDATABASE || ""))) {
  console.log("FAIL  PGDATABASE phải là DB *_test (đặt PGDATABASE=ninja_test) — test không chạm DB thật");
  process.exit(1);
}
const SCHEMA = (String(process.env.PGOPTIONS || "").match(/search_path=([^,\s]+)/) || [])[1]
  || process.env.T14C_SCHEMA || PORTS.schema("t14c");
const BASE_COMMIT = process.env.T14C_BASE_COMMIT || "3e471d23"; // commit nhánh trước khi sửa #131

let passes = 0, fails = 0;
const check = (ok, msg) => {
  console.log((ok ? "PASS  " : "FAIL  ") + msg);
  if (ok) passes += 1; else fails += 1;
  return !!ok;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ======================================================================================
// A. TỰ LIỆT KÊ: loại Cứ Điểm đọc từ CLIENT, rồi tra config
// ======================================================================================
const A = { dailyTypes: [], actTypes: [], daily: [], activity: [], achievement: [], bp: 0 };

// A1. Nhiệm vụ ngày — chú thích bảng loại của client (Mission.js:113):
//     "// 0:月卡 1:黄金月卡 … 16:占领据点 17:白金月卡"
const missionSrc = fs.readFileSync(path.join(CLIENT, "baseModel/Mission.js"), "utf8");
const typeLine = missionSrc.split("\n").find((l) => /^\s*\/\/.*\d+:/.test(l) && /据点/.test(l)) || "";
for (const m of typeLine.matchAll(/(\d+):([^\s\d][^\s]*)/g)) {
  if (/据点|掠夺|宝藏/.test(m[2])) A.dailyTypes.push({ type: Number(m[1]), name: m[2] });
}
// A2. Hoạt động — hằng số + chú thích của client (ActiveView.js:1247-1271): "TYPE_PLUNDER_COUNT = 20; // 掠夺次数"
const actSrc = fs.readFileSync(path.join(CLIENT, "modules/active/ActiveView.js"), "utf8");
for (const m of actSrc.matchAll(/ActiveView\.(TYPE_\w+)\s*=\s*(\d+);\s*\/\/\s*(.*)/g)) {
  if (/据点|掠夺/.test(m[3]) || /PLUNDER/.test(m[1])) A.actTypes.push({ const: m[1], type: Number(m[2]), name: m[3].trim() });
}
// A3. Dòng config tương ứng (config là nguồn số hiệu mục tiêu/quà).
const dailyTypes = A.dailyTypes.map((t) => t.type);
const actTypes = A.actTypes.map((t) => t.type);
A.daily = CONF.daily_task.filter((r) => dailyTypes.indexOf(Number(r.task_type)) >= 0);
A.activity = EVENTS.events.filter((e) => actTypes.indexOf(Number(e.types)) >= 0);
A.achievement = CONF.achievement.filter((r) => /cứ điểm|cướp|mỏ|kho báu|据点|掠夺/i.test(String(r.name) + " " + String(r.desc)));
const hasBpTable = Object.keys(CONF).some((k) => /battle_?pass/i.test(k));

console.log("== T14c #131 — mock=" + PORT + " schema=" + SCHEMA + " ==");
console.log("-- Loại Cứ Điểm đọc từ client: nhiệm vụ ngày " +
  A.dailyTypes.map((t) => t.type + " (" + t.name + ")").join(", ") + "; hoạt động " +
  A.actTypes.map((t) => t.const + "=" + t.type + " (" + t.name + ")").join(", "));
console.log("-- Dòng config: " + A.daily.length + " nhiệm vụ ngày, " + A.activity.length + " hoạt động, " +
  A.achievement.length + " thành tựu, " + (hasBpTable ? "CÓ bảng battle pass" : "không có bảng battle pass") + " (battle_pass.md)");

check(dailyTypes.length > 0 && A.actTypes.length > 0, "A1 liệt kê được loại Cứ Điểm từ client (" + dailyTypes.length + " loại nhiệm vụ ngày, " + actTypes.length + " loại hoạt động)");
check(A.daily.length === dailyTypes.length && A.daily.length > 0,
  "A2 mỗi loại nhiệm vụ ngày của client có dòng config: " + A.daily.map((r) => "#" + r.task_type + " \"" + r.name + "\" mục tiêu " + r.amount).join(", "));
check(A.activity.length > 0,
  "A3 có dòng Hoạt động Cứ Điểm: " + A.activity.map((e) => "#" + e.id + " \"" + e.title + "\" mục tiêu " + String(e.conditions).split(",")[0]).join(", "));
check(A.achievement.length === 0,
  "A4 thành tựu: 0 dòng mục tiêu Cứ Điểm (achievement.target_type chỉ có ải/cấp đội/số ninja/ninja/bậc/cấp VIP/hạng PK/sao chương — server/achievement_rules.js)");
check(!hasBpTable, "A5 battle pass: config KHÔNG có bảng nhiệm vụ (battle_pass.md: tính năng dev-only, XP chỉ tăng bằng BattlePassRedeem)");

// Hành động cho từng dòng: chọn theo NGHĨA của tên dòng (cùng nguồn client/config ở đầu file). Dòng mới
// không khớp hành động nào ⇒ FAIL, để không ai thêm dòng Cứ Điểm mà bỏ quên phép kiểm.
const ACTIONS = [
  { re: /chiếm cứ điểm|占领据点/i, cmd: "DugTreasure", why: "nút \"占领\" → MineralTeamSet.js:618 gửi DugTreasure" },
  { re: /cướp mỏ|掠夺|cướp/i, cmd: "AfterPlunderTreasure", why: "AfterPlunderTreasure (FightScene.js:1072)" },
];
const actionOf = (row) => ACTIONS.find((a) => a.re.test(String(row.name || row.title || ""))) || null;
for (const r of A.daily) check(!!actionOf(r), "A6 dòng nhiệm vụ ngày #" + r.task_type + " \"" + r.name + "\" có hành động kiểm: " + (actionOf(r) ? actionOf(r).cmd : "CHƯA CÓ"));
for (const e of A.activity) check(!!actionOf(e), "A7 dòng Hoạt động #" + e.id + " \"" + e.title + "\" có hành động kiểm: " + (actionOf(e) ? actionOf(e).cmd : "CHƯA CÓ"));

// ======================================================================================
// B. Hạ tầng: WS + Postgres (chỉ DB *_test, schema của job)
// ======================================================================================
const PUSH = ["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast"];
function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}
function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let pending = null;
  ws.on("message", (m) => {
    const p = JSON.parse(m.toString());
    if (PUSH.indexOf(p.func_name) >= 0) return;
    if (pending) { const f = pending; pending = null; f(p); }
  });
  const api = {
    ws,
    ask: (fn, params) => new Promise((res) => {
      const t = setTimeout(() => { pending = null; res({ timeout: true }); }, 8000);
      pending = (p) => { clearTimeout(t); res(p); };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
    close: () => new Promise((res) => { ws.on("close", res); ws.close(); setTimeout(res, 500); }),
  };
  return new Promise((res) => ws.on("open", () => res(api)));
}
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const attr = async (c) => D(await c.ask("PlayerInfo", [])).player_attr || {};
const dailyCount = async (c) => D(await c.ask("DailyInfo", [])).dailyCount || {};
const progressOf = (dc, type) => Number(dc["PLAYER_DIALY_TASK_" + type]) || 0;
const eventsProc = async (c) => D(await c.ask("GetAllEventsProcess", [])).process_list || [];
const procOf = async (c, id) => Number((((await eventsProc(c)).find((p) => Number(p.event_id) === Number(id))) || {}).process) || 0;
const bagItems = async (c) => {
  const out = {};
  for (const it of Object.values(D(await c.ask("BagInfo", [])).items || {})) out[Number(it.item_id)] = Number(it.amount);
  return out;
};
const heroIds = async (c) => Object.keys(D(await c.ask("GetHeros", [])).heros || {}).map(Number);

// Nhân vật mới giống người chơi thật: mở 2 rương hướng dẫn MIỄN PHÍ để có ≥ 2 ninja (mỗi mỏ cần 1 ninja
// trấn giữ — GetAllHeroStatus/MineralTeamItem.js:82-105).
async function freshAccount(tag) {
  const stamp = Date.now() + "_" + Math.floor(Math.random() * 1e5);
  const user = "t14c_" + tag + "_" + stamp;
  const up = await auth("signup", [user, "pw" + stamp]);
  if (!Array.isArray(up)) throw new Error("signup lỗi: " + JSON.stringify(up));
  const c = await connect();
  const lg = await c.ask("Login", [up[0], up[1], 1]);
  if (errOf(lg)) throw new Error("Login lỗi: " + JSON.stringify(errOf(lg)));
  await c.ask("PlayerInfo", []);
  return { c, accId: Number(up[0]), user, pw: "pw" + stamp };
}
async function ensureTwoHeroes(c) {
  const h0 = await heroIds(c);
  if (h0.length >= 2) return h0;
  await c.ask("BuyBox", [1, 1]);
  await c.ask("BuyBox", [2, 1]);
  return heroIds(c);
}
// Exp đội nhận được = Σ level[lv].upg_exp của các cấp đã lên + chênh lệch exp còn lại (state.addTeamExp).
function teamExpGained(before, after) {
  let gained = Number(after.team_exp) - Number(before.team_exp);
  for (let lv = Number(before.team_lv); lv < Number(after.team_lv); lv += 1) {
    const row = CONF.level.find((r) => Number(r.level) === lv);
    gained += Number(row && row.upg_exp) || 0;
  }
  return gained;
}
function vipExpGained(before, after) {
  let gained = Number(after.vip_exp) - Number(before.vip_exp);
  for (let lv = Number(before.vip_lv); lv < Number(after.vip_lv); lv += 1) {
    const row = (CONF.vip_level || []).find((r) => Number(r.vip) === lv);
    gained += Number(row && row.upg_vip_exp) || 0;
  }
  return gained;
}

function pgClient() {
  return new Pg({
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
    options: "-c search_path=" + SCHEMA + ",public",
  });
}
async function sql(text, params) {
  const c = pgClient();
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}
// Chờ persist ghi xong (online_at NULL = socket đã đóng) và trả mỏ đang có trong DB.
async function dbMines(accId) {
  let rows = [];
  for (let i = 0; i < 80; i += 1) {
    rows = await sql("select id, online_at, data->'misc'->'treasures' as tr from characters where account_id=$1", [accId]);
    if (rows.length && !rows[0].online_at) return rows[0].tr || [];
    await sleep(150);
  }
  return (rows[0] && rows[0].tr) || [];
}
// Tua đồng hồ của mỏ ĐANG OFFLINE: lùi cả create_time và plunder_time để "đã đào đủ 4 giờ" (mỏ chín)
// nhưng thời lượng khai thác vẫn đúng 4 giờ nên sản lượng không đổi.
async function ripenMines(accId, backSec) {
  const sec = Number(backSec) || 0;
  return sql(`update characters set data = jsonb_set(data, '{misc,treasures}', (
      select jsonb_agg(jsonb_set(jsonb_set(t, '{create_time}', to_jsonb((t->>'create_time')::bigint - $2)),
                                         '{plunder_time}', to_jsonb((t->>'plunder_time')::bigint - $2)))
      from jsonb_array_elements(data->'misc'->'treasures') t))
    where account_id=$1 returning id`, [accId, sec]);
}
const heroIdParam = (ids) => String(ids[0]);

(async () => {
  // ====================================================================================
  // C. NHIỆM VỤ NGÀY #16 "Chiếm cứ điểm" — chiếm 2 cứ điểm thật rồi nhận thưởng
  // ====================================================================================
  const dailyRow = A.daily.find((r) => /chiếm cứ điểm/i.test(String(r.name)));
  if (!dailyRow) {
    check(false, "C không có dòng nhiệm vụ ngày \"Chiếm cứ điểm\" để kiểm");
  } else {
    const type = Number(dailyRow.task_type);
    const target = Number(dailyRow.amount);
    const p = await freshAccount("daily");
    const c = p.c;
    const heroes = await ensureTwoHeroes(c);
    check(heroes.length >= 2, "C1 tài khoản mới mở 2 rương hướng dẫn → " + heroes.length + " ninja (" + heroes.join(",") + ")");
    const dc0 = await dailyCount(c);
    check(progressOf(dc0, type) === 0 && Number(dc0.DUG_COUNT) === 0,
      "C2 tài khoản mới: nhiệm vụ #" + type + " 0/" + target + ", DUG_COUNT 0");

    // Chưa đủ mục tiêu thì KHÔNG được nhận (server phải tự kiểm, không tin client).
    const early = await c.ask("DailyTaskAward", [type]);
    check(!!errOf(early) && Number(errOf(early).code) === 23001,
      "C3 chưa đủ mục tiêu 0/" + target + " ⇒ từ chối nhận (mã " + (errOf(early) && errOf(early).code) + ")");

    let dug = 0;
    for (let i = 0; i < target; i += 1) {
      const before = progressOf(await dailyCount(c), type);
      const r = await c.ask("DugTreasure", [1, String(heroes[i])]);
      const after = progressOf(await dailyCount(c), type);
      const dugCount = Number((await dailyCount(c)).DUG_COUNT) || 0;
      if (errOf(r)) { check(false, "C4 chiếm cứ điểm #" + (i + 1) + " lỗi: " + JSON.stringify(errOf(r))); break; }
      dug += 1;
      check(after === before + 1 && dugCount === i + 1,
        "C4 chiếm cứ điểm #" + (i + 1) + " → tiến độ nhiệm vụ #" + type + " " + before + "→" + after + ", DUG_COUNT " + dugCount);
    }
    const dcMet = await dailyCount(c);
    const shown = progressOf(dcMet, type);
    // Màn nhiệm vụ: Honor.REACH khi amount >= config.amount (MissionMain.js:109-114).
    check(shown >= target && !dcMet["PLAYER_COMPLETE_DAILT_TASK_" + type],
      "C5 màn nhiệm vụ đọc thấy ĐẠT: PLAYER_DIALY_TASK_" + type + "=" + shown + " >= " + target + " ⇒ nút \"Nhận\"");
    if (dug < target) {
      check(false, "C6 không chiếm đủ " + target + " cứ điểm nên bỏ phần nhận thưởng");
    } else {
      const a0 = await attr(c);
      const bag0 = await bagItems(c);
      const claim = await c.ask("DailyTaskAward", [type]);
      const a1 = await attr(c);
      const bag1 = await bagItems(c);
      check(!errOf(claim), "C6 nhận thưởng nhiệm vụ #" + type + " thành công");
      // Quà đọc từ CHÍNH dòng config (award_type_1..3 theo bảng TaskReward). 5 = KC, 3 = exp đội, 10 = exp VIP.
      const wantStone = ["1", "2", "3"].reduce((s, i) => s + (Number(dailyRow["award_type_" + i]) === 5 ? Number(dailyRow["award_amount_" + i]) || 0 : 0), 0);
      const wantTeam = ["1", "2", "3"].reduce((s, i) => s + (Number(dailyRow["award_type_" + i]) === 3 ? Number(dailyRow["award_amount_" + i]) || 0 : 0), 0);
      const wantVip = ["1", "2", "3"].reduce((s, i) => s + (Number(dailyRow["award_type_" + i]) === 10 ? Number(dailyRow["award_amount_" + i]) || 0 : 0), 0);
      const gotStone = Number(a1.stone) - Number(a0.stone);
      const gotTeam = teamExpGained(a0, a1);
      const gotVip = vipExpGained(a0, a1);
      check(gotStone === wantStone, "C7 quà về túi: kim cương +" + gotStone + " = config " + wantStone);
      check(gotTeam === wantTeam, "C8 quà về túi: exp đội +" + gotTeam + " = config " + wantTeam + " (cấp " + a0.team_lv + "→" + a1.team_lv + ")");
      check(gotVip === wantVip, "C9 quà về túi: exp VIP +" + gotVip + " = config " + wantVip);
      // Dòng thưởng nào là vật phẩm thì phải vào túi (không bịa: chỉ kiểm khi config khai báo).
      let itemOk = true;
      for (const i of ["1", "2", "3"]) {
        if (Number(dailyRow["award_type_" + i]) !== 1) continue;
        const id = Number(dailyRow["award_id_" + i]);
        const want = Number(dailyRow["award_amount_" + i]) || 1;
        if ((Number(bag1[id]) || 0) - (Number(bag0[id]) || 0) !== want) itemOk = false;
      }
      check(itemOk, "C10 vật phẩm trong dòng thưởng (nếu có) cũng vào túi đúng số");
      const dcDone = await dailyCount(c);
      check(Number(dcDone["PLAYER_COMPLETE_DAILT_TASK_" + type]) === 1,
        "C11 DailyInfo báo đã nhận (PLAYER_COMPLETE_DAILT_TASK_" + type + "=1) ⇒ màn ẩn nhiệm vụ");
      const again = await c.ask("DailyTaskAward", [type]);
      const a2 = await attr(c);
      check(!!errOf(again) && Number(errOf(again).code) === 23002 && Number(a2.stone) === Number(a1.stone),
        "C12 nhận lần 2 bị từ chối (mã " + (errOf(again) && errOf(again).code) + "), không cộng thêm quà");
    }
    // Hành động KHÁC không được cộng nhầm nhiệm vụ "chiếm cứ điểm": cướp mỏ (thua) là hành động của
    // dòng Hoạt động, không phải 占领据点 (Mission.js:113). Kiểm trên tài khoản mới để không nhiễu.
    const p2 = await freshAccount("cross");
    const found = D(await p2.c.ask("SearchTreasure", [])).treasure || {};
    const bf = await p2.c.ask("BeforePlunderTreasure", [found.player_id, found.id, heroIdParam(await heroIds(p2.c))]);
    await p2.c.ask("AfterPlunderTreasure", [D(bf).sign, 0, ""]);
    const dcCross = await dailyCount(p2.c);
    check(progressOf(dcCross, type) === 0,
      "C13 cướp mỏ KHÔNG cộng nhầm nhiệm vụ \"" + dailyRow.name + "\" (" + progressOf(dcCross, type) + "/" + target + ")");
    await c.close(); await p2.c.close();
  }

  // ====================================================================================
  // D. HOẠT ĐỘNG "Cướp mỏ 1 lần" (types 20) — thắng VÀ thua đều tính
  // ====================================================================================
  const evRow = A.activity[0];
  if (!evRow) {
    check(false, "D không có dòng Hoạt động Cứ Điểm để kiểm");
  } else {
    const evTarget = Number(String(evRow.conditions).split(",")[0]) || 0;
    const rewardGold = (evRow.rewards || []).reduce((s, r) => s + (Number(r.type) === 3 ? Number(r.amount) || 0 : 0), 0);
    for (const win of [0, 1]) {
      const p = await freshAccount("act" + win);
      const c = p.c;
      const heroes = await heroIds(c);
      const found = D(await c.ask("SearchTreasure", [])).treasure || {};
      const bf = await c.ask("BeforePlunderTreasure", [found.player_id, found.id, heroIdParam(heroes)]);
      check(!errOf(bf), "D1." + win + " BeforePlunderTreasure mở trận cướp (mỏ #" + found.id + ")");
      const before = await procOf(c, evRow.id);
      const af = await c.ask("AfterPlunderTreasure", [D(bf).sign, win, ""]);
      const after = await procOf(c, evRow.id);
      const dc = await dailyCount(c);
      check(!errOf(af) && after === before + 1,
        "D2." + win + " cướp " + (win ? "THẮNG" : "THUA") + " → Hoạt động #" + evRow.id + " \"" + evRow.title + "\" " + before + "→" + after +
        " (đếm mọi lượt: ActiveView.js:1266 掠夺次数)");
      check(Number(dc.PLUNDER_COUNT) === 1, "D3." + win + " PLUNDER_COUNT = 1 (mất lượt cả khi thua — kho_bau.md mục 4)");
      if (after >= evTarget) {
        const a0 = await attr(c);
        const claim = await c.ask("ReceivedEventAward", [0, evRow.id]);
        const a1 = await attr(c);
        check(!errOf(claim), "D4." + win + " nhận thưởng Hoạt động #" + evRow.id + " thành công");
        check(Number(a1.gold) - Number(a0.gold) === rewardGold,
          "D5." + win + " quà về túi: vàng +" + (Number(a1.gold) - Number(a0.gold)) + " = config " + rewardGold);
        const again = await c.ask("ReceivedEventAward", [0, evRow.id]);
        const a2 = await attr(c);
        check(!!errOf(again) && Number(a2.gold) === Number(a1.gold),
          "D6." + win + " nhận lần 2 bị từ chối (mã " + (errOf(again) && errOf(again).code) + "), không cộng thêm quà");
      } else {
        check(false, "D4." + win + " tiến độ " + after + " chưa đạt mốc " + evTarget + " nên không nhận được");
      }
      await c.close();
    }
  }

  // ====================================================================================
  // E. THU HOẠCH KHI OFFLINE RỒI LOGIN LẠI (mỏ phải sống qua lần đóng game)
  // ====================================================================================
  {
    const p = await freshAccount("offline");
    let c = p.c;
    const heroes = await heroIds(c);
    const dugReply = await c.ask("DugTreasure", [2, String(heroes[0])]); // Cảng: EXP + kim cương + thẻ
    check(!errOf(dugReply), "E1 chiếm cứ điểm loại Cảng (types 2) trước khi thoát game");
    await c.close();
    const dbTr = await dbMines(p.accId);
    check(Array.isArray(dbTr) && dbTr.length === 1,
      "E2 ĐÓNG GAME: mỏ vẫn nằm trong DB của nhân vật (" + (Array.isArray(dbTr) ? dbTr.length : "?") + " mỏ) — trước #131 bị xoá khi rớt kết nối");
    // Tua đồng hồ cho mỏ "đã đào đủ 4 giờ" (chỉnh thời gian trong test, không đổi thời lượng khai thác).
    await ripenMines(p.accId, MINERAL.DIG_SECONDS + 300);
    c = await connect();
    await c.ask("Login", [p.accId, (await auth("signin", [p.user, p.pw]))[1], 1]);
    await c.ask("PlayerInfo", []);
    const list = D(await c.ask("PlayerTreasure", [])).treasures || [];
    check(list.length === 1 && Number(list[0].can_pick) === 1,
      "E3 LOGIN LẠI: thấy 1 mỏ đã chín (can_pick=" + (list[0] && list[0].can_pick) + ") — thu hoạch được");
    if (list.length === 1) {
      const t = list[0];
      const want = MINERAL.yieldOf(t.types, t.player_lv, Number(t.plunder_time) - Number(t.create_time), Number(t.status) === 2);
      const a0 = await attr(c);
      const bag0 = await bagItems(c);
      const rv = await c.ask("ReviceTreasure", [t.id]);
      const a1 = await attr(c);
      const bag1 = await bagItems(c);
      check(!errOf(rv), "E4 thu hoạch thành công (lỗi: " + JSON.stringify(errOf(rv)) + ")");
      check(Number(a1.gold) - Number(a0.gold) === (Number(t.types) === 1 ? want.primary : 0),
        "E5 vàng nhận = công thức client " + (Number(t.types) === 1 ? want.primary : 0));
      const gotExp = teamExpGained(a0, a1);
      check(gotExp === (Number(t.types) === 2 ? want.primary : 0),
        "E6 exp đội nhận = công thức client " + (Number(t.types) === 2 ? want.primary : 0) + " (được " + gotExp + ")");
      check(Number(a1.stone) - Number(a0.stone) === Number(want.stone),
        "E7 kim cương nhận = công thức client " + want.stone);
      check((Number(bag1[40010]) || 0) - (Number(bag0[40010]) || 0) === Number(want.cards),
        "E8 thẻ càn quét 40010 vào túi = công thức client " + want.cards);
      const left = D(await c.ask("PlayerTreasure", [])).treasures || [];
      check(left.length === 0, "E9 thu hoạch xong mỏ biến khỏi danh sách");
    } else {
      check(false, "E4-E9 không có mỏ để thu hoạch");
    }
    // Mỏ còn hạn KHÔNG được dọn khi đăng nhập lại (chỉ mỏ quá TTL.MINE mới bị dọn).
    const dug2 = await c.ask("DugTreasure", [1, String((await heroIds(c))[0])]);
    check(!errOf(dug2), "E10 chiếm mỏ mới");
    await c.close();
    const tr2 = await dbMines(p.accId);
    check(tr2.length === 1, "E11 đóng game lần 2 vẫn còn mỏ (" + tr2.length + ")");
    await c.close();
  }

  // ====================================================================================
  // F. BỘ ĐẾM QUA MỐC 05:00 (reset ngày; không khoá vĩnh viễn)
  // ====================================================================================
  if (dailyRow) {
    const type = Number(dailyRow.task_type);
    const p = await freshAccount("tick");
    const c = p.c;
    const heroes = await ensureTwoHeroes(c);   // ninja đang trấn giữ mỏ vẫn bận sau mốc 05:00
    await c.ask("DugTreasure", [1, String(heroes[0])]);
    const before = await dailyCount(c);
    check(progressOf(before, type) === 1 && Number(before.DUG_COUNT) === 1,
      "F1 trước 05:00: nhiệm vụ #" + type + " 1, DUG_COUNT 1");
    // Hook đồng hồ của bản test (MOCK_TEST=1, chỉ loopback): chạy vòng "đến hạn" ở mốc 05:00 ngày kế.
    const next = new Date(); next.setDate(next.getDate() + 1); next.setHours(5, 0, 1, 0);
    await new Promise((res) => http.get("http://127.0.0.1:" + PORT + "/__tick?now=" + Math.floor(next.getTime() / 1000), (r) => { r.resume(); r.on("end", res); }).on("error", res));
    const after = await dailyCount(c);
    check(progressOf(after, type) === 0 && Number(after.DUG_COUNT) === 0 && Number(after.PLUNDER_COUNT) === 0,
      "F2 qua 05:00: tiến độ nhiệm vụ #" + type + " và DUG_COUNT/PLUNDER_COUNT về 0 (không giữ tiến độ hôm qua)");
    const claim = await c.ask("DailyTaskAward", [type]);
    check(!!errOf(claim) && Number(errOf(claim).code) === 23001, "F3 sau reset, nhận khi chưa làm lại bị từ chối (mã " + (errOf(claim) && errOf(claim).code) + ")");
    const r2 = await c.ask("DugTreasure", [1, String(heroes[1] || heroes[0])]);
    const dc2 = await dailyCount(c);
    check(!errOf(r2) && progressOf(dc2, type) === 1 && Number(dc2.DUG_COUNT) === 1,
      "F4 ngày mới chiếm lại được và bộ đếm chạy lại từ 1 (không bị khoá)");
    await c.close();
  }

  // ====================================================================================
  // G. ĐỐI CHỨNG ÂM — nạp NGUYÊN VĂN code của commit trước khi sửa
  // ====================================================================================
  function loadOld(relPath) {
    const src = execFileSync("git", ["show", BASE_COMMIT + ":" + relPath], { cwd: REPO, encoding: "utf8", maxBuffer: 1 << 26 });
    const file = path.join(SERVER, path.basename(relPath).replace(/\.js$/, "_T14C_old.js"));
    const m = new Module(file, null);
    m.filename = file;
    m.paths = Module._nodeModulePaths(path.dirname(file));
    m._compile(src, file);
    return m.exports;
  }
  let oldSide = null, oldLive = null, oldErr = "";
  try { oldSide = loadOld("work/server/side_effects.js"); } catch (e) { oldErr = String(e && e.message || e); }
  try { oldLive = loadOld("work/server/live_state.js"); } catch (e) { oldErr += " | " + String(e && e.message || e); }

  if (!oldSide || !oldLive) {
    check(false, "G1 đối chứng âm: nạp được code cũ " + BASE_COMMIT + " (" + oldErr.slice(0, 160) + ")");
  } else {
    const bDug = oldSide.resolve({ cmd: "DugTreasure", params: [1, "10070"] });
    check(!(Number((bDug.daily || {})[16]) > 0),
      "G2 đối chứng âm: code cũ KHÔNG cộng nhiệm vụ ngày khi DugTreasure ⇒ phép kiểm C4 đỏ (daily=" + JSON.stringify(bDug.daily) + ")");
    const bLoss = oldSide.resolve({ cmd: "AfterPlunderTreasure", params: ["sign", 0, ""] });
    check(!(Number((bLoss.activity || {})[20]) > 0),
      "G3 đối chứng âm: code cũ không tính lượt cướp THUA vào Hoạt động types 20 ⇒ D2.0 đỏ (activity=" + JSON.stringify(bLoss.activity) + ")");
    const st = { misc: { treasures: [{ id: 1, create_time: Math.floor(Date.now() / 1000), plunder_time: Math.floor(Date.now() / 1000) + 3600 }] } };
    oldLive.clearFor(st);
    check(st.misc.treasures.length === 0,
      "G4 đối chứng âm: code cũ XOÁ mỏ khi thoát game (clearFor) ⇒ phép kiểm E2/E3 đỏ (" + st.misc.treasures.length + " mỏ còn lại)");
  }
  // Code MỚI: mỏ còn hạn phải sống qua clearFor, chỉ quá TTL.MINE mới bị dọn.
  const LIVE = require(path.join(SERVER, "live_state"));
  const nowSec = Math.floor(Date.now() / 1000);
  const stNew = { player: { id: 900999 }, misc: { treasures: [{ id: 1, create_time: nowSec, plunder_time: nowSec + 3600 }, { id: 2, create_time: nowSec - 9e5, plunder_time: nowSec - 9e5 }] } };
  LIVE.clearFor(stNew);
  check(stNew.misc.treasures.length === 2, "G5 code mới: clearFor KHÔNG xoá mỏ còn hạn (" + stNew.misc.treasures.length + "/2)");
  LIVE.sweep(stNew, Date.now() + LIVE.TTL.MINE);
  check(stNew.misc.treasures.length === 1 && Number(stNew.misc.treasures[0].id) === 1,
    "G6 code mới: mỏ quá TTL.MINE bị sweep dọn, mỏ còn hạn giữ nguyên");

  console.log("---------------------------------------------");
  console.log("T14c #131: " + passes + " PASS / " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => {
  console.log("LỖI TEST: " + (e && e.stack || e));
  console.log("T14c #131: " + passes + " PASS / " + (fails + 1) + " FAIL");
  process.exit(1);
});
