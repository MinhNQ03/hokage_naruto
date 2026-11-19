// T314 (J311) — LSV 1v1: thư thưởng hạng 20:00 = Chìa bạc (10420) + Duel Coin LSV (bonus_point → attr.cs_dark_arena_point,
// ô tiền của shop LSV: ShopNinja.js:435 SHOP_CS_SHADOW hiện gamePlayer.cs_dark_arena_point; 1v1 dùng chung shop).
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
const coinOf = (m) => ((typeof m.params === "string" ? JSON.parse(m.params) : m.params).items || []).filter((a) => Number(a.type) === 11).reduce((s, a) => s + a.amount, 0);
// T316: client chỉ vẽ thư 18 bằng bonus_point/box ⇒ view() đổi thư có quà sang loại 3 (items + ActiveItem 11 = Duel Coin).
const mailsOf = async (st) => (await MAIL.refresh(st)).filter((m) => /^cross_1v1_/.test(JSON.parse(m.params).kind || "") && (check(Number(m.message_type) === 3 && JSON.parse(m.params).bonus_point === undefined && /Xếp hạng Liên server 1v1 ngày \d\d\/\d\d: hạng \d+/.test(JSON.parse(m.params).intro), "thư render loại 3 + intro hạng, không bonus_point"), true));
const prm = (m) => { const o = (typeof m.params === "string" ? JSON.parse(m.params) : m.params) || {}; const c = coinOf(m); return c > 0 ? Object.assign({}, o, { bonus_point: c }) : o; };
const att = (m) => (prm(m).items || []).filter((a) => Number(a.type) !== 11);
const bag = (id) => Number((S.getState().items || {})[id]) || 0;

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
  check((CFG.item || []).some((r) => r.id === 10420 && r.name === "Chìa bạc") && CA.SILVER_KEY_ID === 10420, "item 10420 = Chìa bạc");
  const EXP = [[1, 150, 2000], [2, 130, 1800], [3, 115, 1600], [5, 105, 1400], [10, 95, 1200], [12, 85, 1000], [20, 85, 1000], [50, 70, 800], [100, 55, 600], [200, 40, 400]];
  check(EXP.every(([r, k, c]) => CA.silverKeys1v1(r) === k && CA.coin1v1(r) === c) && CA.silverKeys1v1(201) === 0 && CA.coin1v1(201) === 0, "bảng chìa bạc + coin theo hạng (hạng 12 = 85 + 1000)");
  const rv = RV.build();
  check(/hạng 1: 150/.test(rv.cs1_key_table) && /hạng 101-200: 400/.test(rv.cs1_coin_table), "rule_vars cs1_key_table/cs1_coin_table cùng bảng");

  const d = CA.data(); d.boards["1v1"] = { [String(LV)]: { byRank: { 1: 9401, 12: 9402, 250: 9403 }, cards: {} } }; d.snap = {}; d.points = {};
  const sts = { 9401: mkPlayer(9401), 9402: mkPlayer(9402), 9403: mkPlayer(9403) };
  clock = at(0, 12);
  for (const p of [9401, 9402, 9403]) { S.setState(sts[p]); S.setPlayerId(p); await CA.due(sts[p], clock); }
  clock = at(1, 20) + 60; CA.snapshotAll(clock);
  for (const p of [9401, 9402, 9403]) { S.setState(sts[p]); S.setPlayerId(p); await CA.due(sts[p], clock); }
  const m1 = await mailsOf(sts[9401]), m2 = await mailsOf(sts[9402]), m3 = await mailsOf(sts[9403]);
  check(m1.length === 1 && Number(m1[0].box_id) === 0 && prm(m1[0]).bonus_point === 2000 && att(m1[0]).some((a) => Number(a.item_id) === 10420 && a.amount === 150 && Number(a.type) === 1), "hạng 1: không rương, 150 Chìa bạc + bonus_point 2000");
  check(m2.length === 1 && prm(m2[0]).bonus_point === 1000 && att(m2[0])[0].amount === 85, "hạng 12: 85 chìa + 1000 coin");
  check(m3.length === 0, "hạng 250: không thư");
  S.setState(sts[9401]); S.setPlayerId(9401);
  const k0 = bag(10420);
  EV.ReadMessage([m1[0].id]);
  check(S.attr.cs_dark_arena_point === 2000 && S.attr.dark_arena_point === 0, "nhận thư hạng 1 ⇒ cs_dark_arena_point +2000 (ô shop LSV), dark_arena_point giữ 0");
  check(bag(10420) - k0 === 150, "nhận thư hạng 1 ⇒ túi Chìa bạc +150 (" + (bag(10420) - k0) + ")");
  EV.ReadMessage([m1[0].id]);
  check(S.attr.cs_dark_arena_point === 2000, "nhận lần 2 không nhân đôi");
  S.setState(sts[9402]); S.setPlayerId(9402);
  const k1 = bag(10420);
  EV.ReadMessage([m2[0].id]);
  check(S.attr.cs_dark_arena_point === 1000 && bag(10420) - k1 === 85, "nhận thư hạng 12 ⇒ đúng 85 Chìa bạc + 1000 coin trong túi/attr");

  // admin override cross_1v1 (danh sách) ưu tiên: không coin mặc định, không chìa mặc định
  const RR = require(path.join(SERVER, "rank_rewards"));
  const realFor = RR.rewardFor;
  RR.rewardFor = (k, r, o) => (k === "cross_1v1" ? [{ type: 1, item_id: 10040, amount: 7 }] : realFor(k, r, o));
  const st4 = mkPlayer(9402); d.boards["1v1"][String(LV)].byRank = { 1: 9402 };
  await sql("DELETE FROM mail WHERE character_id = 9402", [], SCHEMA);
  clock = at(2, 12); d.snap = {}; await CA.due(st4, clock);
  clock = at(3, 20) + 60; CA.snapshotAll(clock);
  await CA.due(st4, clock);
  const mo = await mailsOf(st4);
  check(mo.length === 1 && prm(mo[0]).bonus_point === undefined && att(mo[0]).length === 1 && Number(att(mo[0])[0].item_id) === 10040, "override admin ưu tiên hơn bảng mặc định");
  RR.rewardFor = realFor;

  Date.now = REAL_NOW;
  console.log("\n" + passes + " PASS, " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { Date.now = REAL_NOW; console.log("ERROR " + (e && e.stack || e)); process.exit(1); });
