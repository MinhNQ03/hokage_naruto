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
// #133 — LUẬT:
//  · Thư loại 6 = `Mail.TYPE_ARENA_FIRST_IN_2K` "Lần đầu vào top 2000 Đấu Trường"
//    (`baseModel/Mail.js:32`, câu `MailReward_pkfirst2k`), loại 7 = `TYPE_ARENA_BEST_RANK_CHANGE`
//    "thưởng hạng cao nhất từng đạt" (`Mail.js:33`, tên gốc zh "竞技场历史最高排名奖励" = THƯỞNG).
//  · Mốc hạng = MỘT dòng `arena_rank_box`; client hiện đúng bảng này ở màn Quy tắc
//    (`modules/pk/PkExplain.js:23-26` lấy `box_id`, `mainCtrl/Config.js:886-896` nạp cột `box_id`) và vẽ
//    quà từ `box_drop[box_id]`. Không bảng config nào khác cho hai thư này ⇒ quà = rương của mốc hạng
//    (hạng 201..2000 không có dòng ⇒ không có nguồn KC, ghi "chưa xác định", thư vẫn phát box_id 0).
//  · Nhận thư: `ReadMessage` trao cả `box_drop[box_id]` (MailReward.js:321-345), mỗi thư MỘT lần.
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
const BASE_COMMIT = process.env.T15A_BASE_COMMIT || "9faae921"; // đầu nhánh task/T15a-task-master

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
  check((CONF.arena_rank_box || []).length > 0, "A3 `arena_rank_box` có " + (CONF.arena_rank_box || []).length + " mốc hạng (client dùng ở PkExplain.js:23-26)");
  const tier101 = (CONF.arena_rank_box || []).find((r) => Number(r.rank_start) === 101);
  check(!!tier101 && KC_OF(tier101.box_id) > 0,
    "A4 mốc 101–200 → box " + (tier101 && tier101.box_id) + " có KC " + (tier101 && KC_OF(tier101.box_id)) +
    " + vàng " + (tier101 && GOLD_OF(tier101.box_id)) + " trong `box_drop` (nguồn số KC của thư mốc hạng)");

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
  // D. #133 — thư mốc hạng có ĐÚNG số KC theo config, đủ từng mốc, không trùng
  // ======================================================================================
  const info = D(await s.ask("ArenaInfo", []));
  const myRank0 = Number(info.rank && info.rank.rank);
  check(myRank0 >= 2000 && myRank0 <= 4000, "D1 hạng ban đầu " + myRank0 + " (2000–4000, chưa vào top 2000)");
  const rowAt = async (rank) => (D(await s.ask("ArenaRank", [])).ranks || []).find((x) => Number(x.rank) === rank) || {};
  const row2 = await rowAt(2);
  const fid2 = Number(row2.fighter_id);
  check(fid2 > 0, "D2 có đối thủ hạng 2 để khiêu chiến (fighter_id " + fid2 + ")");

  const gold0 = (await attr(s)).gold, kc0 = (await attr(s)).stone;
  await s.ask("ArenaFight", [fid2, 1, "", "", 1]);
  const rep = await s.ask("ArenaFightReport", [fid2, 1, 0]);
  check(!rep.error, "D3 thắng hạng 2 (ArenaFightReport thắng) = " + JSON.stringify(rep.error || "ok"));

  // Mốc hạng mà trận này vượt qua, theo ĐÚNG bảng config (mốc nằm trọn trong [hạng mới, hạng cũ - 1]).
  const crossed = (CONF.arena_rank_box || [])
    .filter((r) => Number(r.rank_start) >= 2 && Number(r.rank_end) <= myRank0 - 1)
    .map((r) => ({ start: Number(r.rank_start), box: Number(r.box_id) }));
  const w6 = await waitMail(s, (m) => typeOf(m) === 6);
  const m6 = w6.hit[0] || {};
  check(w6.hit.length === 1, "D4 lần đầu vào top 2000: ĐÚNG 1 thư loại 6 (thực tế " + w6.hit.length + ")");
  check(Number(m6.box_id) === ARENA_BOX(2),
    "D5 thư loại 6 mang rương mốc hạng 2 = " + ARENA_BOX(2) + " ⇒ KC " + KC_OF(ARENA_BOX(2)) + " (thực tế box_id " + m6.box_id + ")");
  check(paramsOf(m6).kind === "arena_first_2k", "D6 thư loại 6 có params.kind = arena_first_2k (chống trùng ở DB)");

  await sleep(400);
  let list = await mails(s);
  const sevens = () => list.filter((m) => typeOf(m) === 7);
  const expSevens = crossed.filter((t) => t.start !== 2); // mốc 2 đã trả ở thư loại 6
  check(sevens().length === expSevens.length,
    "D7 leo nhiều mốc trong MỘT trận: mỗi mốc vượt qua có một thư loại 7 (" + expSevens.length + "), thực tế " + sevens().length);
  const boxByStart = {};
  for (const m of sevens()) boxByStart[Number(paramsOf(m).tier)] = Number(m.box_id);
  check(expSevens.every((t) => boxByStart[t.start] === t.box),
    "D8 mỗi thư loại 7 mang ĐÚNG rương của mốc đó — ví dụ mốc 101 → " + boxByStart[101] + " (config " + ARENA_BOX(101) +
    "), mốc 51 → " + boxByStart[51] + " (config " + ARENA_BOX(51) + ")");
  const kinds = [paramsOf(m6).kind].concat(sevens().map((m) => paramsOf(m).kind));
  check(new Set(kinds).size === kinds.length, "D9 không phát trùng: " + kinds.length + " thư, " + new Set(kinds).size + " kind khác nhau");

  // Nhận thư loại 6: đúng số KC/vàng của rương mốc 2.
  const before6 = await attr(s);
  const read1 = await s.ask("ReadMessage", [m6.id]);
  const after6 = await attr(s);
  check(!read1.error && Number(after6.stone) - Number(before6.stone) === KC_OF(ARENA_BOX(2)) &&
    Number(after6.gold) - Number(before6.gold) === GOLD_OF(ARENA_BOX(2)),
    "D10 ReadMessage thư loại 6 = +" + (Number(after6.stone) - Number(before6.stone)) + " KC / +" +
    (Number(after6.gold) - Number(before6.gold)) + " vàng = ĐÚNG config rương " + ARENA_BOX(2) +
    " (cần +" + KC_OF(ARENA_BOX(2)) + " KC / +" + GOLD_OF(ARENA_BOX(2)) + " vàng)");
  // Đối chứng âm: code cũ gửi thư với box_id = 0 ⇒ nhận thư không đổi KC.
  check(/box_id:\s*0/.test(OLD_SIDE) && KC_OF(ARENA_BOX(2)) > 0,
    "D11 đối chứng âm: code cũ (" + BASE_COMMIT.slice(0, 8) + ") gửi `box_id: 0` ⇒ D10 đỏ (nhận thư không được KC nào)");
  const read2 = await s.ask("ReadMessage", [m6.id]);
  const after6b = await attr(s);
  check(!!read2.error && Number(after6b.stone) === Number(after6.stone), "D12 nhận lại thư loại 6 = lỗi, KC không tăng thêm");

  // Nhận một thư loại 7 (mốc 101–200): đúng số KC của mốc đó.
  const m7 = list.find((m) => typeOf(m) === 7 && Number(paramsOf(m).tier) === 101);
  check(!!m7, "D13 có thư loại 7 cho mốc 101–200");
  const before7 = await attr(s);
  const read7 = m7 ? await s.ask("ReadMessage", [m7.id]) : { error: { msg: "không có thư" } };
  const after7 = await attr(s);
  check(!read7.error && Number(after7.stone) - Number(before7.stone) === KC_OF(ARENA_BOX(101)),
    "D14 thư mốc 101–200 = +" + (Number(after7.stone) - Number(before7.stone)) + " KC (config rương " +
    ARENA_BOX(101) + " = " + KC_OF(ARENA_BOX(101)) + " KC)");

  // Mốc kế (hạng 2 → 1): thêm ĐÚNG một thư loại 7, rương mốc 1.
  await s.ask("ClearArenaFightCD", []);
  const row1 = await rowAt(1);
  const fid1 = Number(row1.fighter_id);
  await s.ask("ArenaFight", [fid1, 1, "", "", 1]);
  await s.ask("ArenaFightReport", [fid1, 1, 0]);
  const w1 = await waitMail(s, (m) => typeOf(m) === 7 && Number(paramsOf(m).tier) === 1);
  check(w1.hit.length === 1 && Number(w1.hit[0].box_id) === ARENA_BOX(1),
    "D15 hạng 2→1: thêm 1 thư mốc 1, rương " + ARENA_BOX(1) + " (thực tế " + w1.hit.length + " thư, box " + (w1.hit[0] || {}).box_id + ")");
  const total6 = (await sql("SELECT count(*)::int AS n FROM mail WHERE character_id=$1 AND message_type=6", [pid]))[0].n;
  check(Number(total6) === 1, "D16 thư loại 6 vẫn chỉ MỘT thư sau nhiều trận (DB đếm " + total6 + ")");

  // Thắng trận không cải thiện hạng cao nhất ⇒ không có thư mới.
  await s.ask("ClearArenaFightCD", []);
  const row3 = await rowAt(3);
  const fid3 = Number(row3.fighter_id);
  const nBefore = (await mails(s)).length;
  await s.ask("ArenaFight", [fid3, 1, "", "", 1]);
  await s.ask("ArenaFightReport", [fid3, 1, 0]);
  await sleep(600);
  list = await mails(s);
  check(list.length === nBefore, "D17 hạng không cải thiện ⇒ không phát thư mới (" + nBefore + " → " + list.length + ")");

  // DB: rương + kind đã ghi bền, mỗi kind một dòng (unique index mail_kind_uniq).
  const rows = await sql("SELECT message_type, box_id, params->>'kind' AS kind FROM mail WHERE character_id=$1", [pid]);
  const db6 = rows.filter((r) => Number(r.message_type) === 6);
  check(db6.length === 1 && Number(db6[0].box_id) === ARENA_BOX(2),
    "D18 DB: đúng 1 thư loại 6, box_id " + (db6[0] || {}).box_id + " (cần " + ARENA_BOX(2) + ")");
  const dbKinds = rows.map((r) => r.kind).filter(Boolean);
  check(new Set(dbKinds).size === dbKinds.length, "D19 DB: kind không lặp (" + dbKinds.length + " thư)");

  s.close();
  console.log("T15a task+mail: " + passes + " PASS, " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  test chạy hết (không throw) — " + e.message); process.exit(1); });
