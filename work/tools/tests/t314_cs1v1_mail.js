// T314 (J340, người dùng 19/11) — LSV 1v1: thư thưởng hạng 20:00 CHỈ Hoa Hồng (10120) theo hạng, số =
// dòng 10120 của rương `cs_arena_rank_box` trong `box_drop`. KHÔNG Kim cương / vàng / Chìa bạc / Duel Coin.
//   PGDATABASE=ninja_test node work/tools/tests/t314_cs1v1_mail.js
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");
const SCHEMA = process.env.T314_SCHEMA || PORTS.schema("t314");
if (!process.env.PGDATABASE) process.env.PGDATABASE = PORTS.testDatabase();
if (!process.env.PGOPTIONS) process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const SERVER = path.join(__dirname, "../../server");
const CFG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const S = require(path.join(SERVER, "state"));
const CA = require(path.join(SERVER, "cross_arena"));
const MAIL = require(path.join(SERVER, "mail_store"));
const RV = require(path.join(SERVER, "rule_vars"));
const EV = require(path.join(SERVER, "handlers/zz_events"));
const { sql } = require("../t7b_harness");
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); ok ? passes++ : fails++; };
const REAL_NOW = Date.now;
const DAY0 = Date.UTC(2025, 0, 6) / 1000;
const at = (dayOff, h) => DAY0 + dayOff * 86400 + (h - 7) * 3600;
let clock = at(0, 12);
Date.now = () => clock * 1000;
const LV = 70;
function mkPlayer(pid) {
  const st = S.makeState();
  st.attr.team_lv = LV; st.attr.cs_dark_arena_point = 0; st.attr.dark_arena_point = 0;
  S.setState(st); S.setPlayerId(Number(pid)); st.player.name = "P" + pid;
  return st;
}
const prm = (m) => (typeof m.params === "string" ? JSON.parse(m.params) : m.params) || {};
const items = (m) => prm(m).items || [];
const mailsOf = async (st) => (await MAIL.refresh(st)).filter((m) => /^cross_1v1_/.test(prm(m).kind || "") && (check(Number(m.message_type) === 3 && prm(m).bonus_point === undefined && /Xếp hạng Liên server 1v1 ngày \d\d\/\d\d: hạng \d+/.test(prm(m).intro), "thư render loại 3 + intro hạng, không bonus_point"), true));
const roseOf = (m) => items(m).filter((a) => Number(a.item_id) === 10120).reduce((s, a) => s + Number(a.amount), 0);
const bag = (id) => Number((S.items || {})[id]) || 0;
const BOX_ROSE = (() => {   // bảng kỳ vọng ĐỘC LẬP: đọc thẳng ConfigData.box_drop
  const out = {};
  for (const r of CFG.box_drop || []) if (Number(r.type) === 1 && Number(r.item_id) === 10120) out[Number(r.box_id)] = Number(r.amount);
  return out;
})();
const rose4Rank = (rank) => {
  const box = (CFG.cs_arena_rank_box || []).find((x) => Number(x.level) === LV && rank >= Number(x.rank_start) && rank <= Number(x.rank_end));
  return box ? BOX_ROSE[Number(box.box_id)] || 0 : 0;
};

(async () => {
  await sql("CREATE SCHEMA IF NOT EXISTS " + SCHEMA, [], SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: process.env, stdio: "pipe" });
  const ids = [9401, 9402, 9403];
  await sql("DELETE FROM mail WHERE character_id = ANY($1::bigint[])", [ids], SCHEMA);
  await sql("DELETE FROM characters WHERE id = ANY($1::bigint[])", [ids], SCHEMA);
  await sql("DELETE FROM accounts WHERE id = ANY($1::bigint[])", [ids], SCHEMA);
  for (const id of ids) {
    await sql("INSERT INTO accounts (id, username, pass_hash) VALUES ($1,$2,'x:y')", [id, "t314_" + id], SCHEMA);
    await sql("INSERT INTO characters (id, account_id, server_id, name, level) VALUES ($1,$1,1,$2,70)", [id, "T314_" + id], SCHEMA);
  }
  await CA.ensureLoaded();
  check((CFG.item || []).some((r) => r.id === 10120 && /Hoa Hồng/i.test(r.name)), "item 10120 = Hoa Hồng");
  check(rose4Rank(1) === 89 && rose4Rank(12) === 8 && rose4Rank(250) === 0, "box_drop: hạng 1 = 89 hoa, hạng 12 = 8 hoa, hạng 250 = 0");
  const rv = RV.build();
  check(/hạng 1: 89/.test(rv.cs1_flower_table) && /hạng 11-20: 8/.test(rv.cs1_flower_table), "rule_vars cs1_flower_table = hoa theo hạng (" + rv.cs1_flower_table + ")");
  check(rv.cs1_key_table === undefined && rv.cs1_coin_table === undefined, "rule_vars BỎ cs1_key_table/cs1_coin_table (1v1 không còn chìa/xu)");

  const d = CA.data(); d.boards["1v1"] = { [String(LV)]: { byRank: { 1: 9401, 12: 9402, 250: 9403 }, cards: {} } }; d.snap = {}; d.points = {};
  const sts = { 9401: mkPlayer(9401), 9402: mkPlayer(9402), 9403: mkPlayer(9403) };
  clock = at(0, 12);
  for (const p of ids) { S.setState(sts[p]); S.setPlayerId(p); await CA.due(sts[p], clock); }
  clock = at(1, 20) + 60; CA.snapshotAll(clock);
  for (const p of ids) { S.setState(sts[p]); S.setPlayerId(p); await CA.due(sts[p], clock); }
  const m1 = await mailsOf(sts[9401]), m2 = await mailsOf(sts[9402]), m3 = await mailsOf(sts[9403]);
  check(m1.length === 1 && Number(m1[0].box_id) === 0 && prm(m1[0]).bonus_point === undefined, "hạng 1: không rương, không bonus_point");
  check(items(m1[0]).length === 1 && roseOf(m1[0]) === 89 && Number(items(m1[0])[0].type) === 1, "hạng 1: đúng 1 dòng quà = 89 Hoa Hồng");
  check(!items(m1[0]).some((a) => Number(a.item_id) === 10420 || [4, 5, 9, 11, 14].indexOf(Number(a.type)) >= 0), "hạng 1: KHÔNG Chìa bạc / KC / vàng / xu");
  check(m2.length === 1 && roseOf(m2[0]) === 8 && items(m2[0]).length === 1, "hạng 12: đúng 8 Hoa Hồng (rương 11-20)");
  check(m3.length === 0, "hạng 250 (ngoài bảng): không thư");
  S.setState(sts[9401]); S.setPlayerId(9401);
  const k0 = bag(10120), key0 = bag(10420), coin0 = Number(S.attr.cs_dark_arena_point) || 0;
  EV.ReadMessage([m1[0].id]);
  check(bag(10120) - k0 === 89 && bag(10420) === key0 && (Number(S.attr.cs_dark_arena_point) || 0) === coin0,
    "nhận thư ⇒ túi Hoa Hồng +89, KHÔNG tăng Chìa bạc / Duel Coin");
  EV.ReadMessage([m1[0].id]);
  check(bag(10120) - k0 === 89, "nhận lần 2 không nhân đôi");
  S.setState(sts[9402]); S.setPlayerId(9402);
  const k1 = bag(10120);
  EV.ReadMessage([m2[0].id]);
  check(bag(10120) - k1 === 8, "nhận thư hạng 12 ⇒ túi Hoa Hồng +8");

  // ghi đè admin cross_1v1 (danh sách) vẫn ưu tiên hơn bảng hoa mặc định
  const RR = require(path.join(SERVER, "rank_rewards"));
  const realFor = RR.rewardFor;
  RR.rewardFor = (k, r, o) => (k === "cross_1v1" ? [{ type: 1, item_id: 10040, amount: 7 }] : realFor(k, r, o));
  const st4 = mkPlayer(9402); d.boards["1v1"][String(LV)].byRank = { 1: 9402 };
  await sql("DELETE FROM mail WHERE character_id = 9402", [], SCHEMA);
  clock = at(2, 12); d.snap = {}; await CA.due(st4, clock);
  clock = at(3, 20) + 60; CA.snapshotAll(clock);
  await CA.due(st4, clock);
  const mo = await mailsOf(st4);
  check(mo.length === 1 && items(mo[0]).length === 1 && Number(items(mo[0])[0].item_id) === 10040 && roseOf(mo[0]) === 0,
    "override admin ưu tiên hơn Hoa Hồng mặc định");
  RR.rewardFor = realFor;

  Date.now = REAL_NOW;
  console.log("\n" + passes + " PASS, " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { Date.now = REAL_NOW; console.log("ERROR " + (e && e.stack || e)); process.exit(1); });
