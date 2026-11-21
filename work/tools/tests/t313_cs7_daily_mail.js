// T313 — LSV 7vs7: thư thưởng hạng HẰNG NGÀY (22:00, CS_ShadowExplain_rule điều 1) = Duel Coin bonus_point.
//   PGDATABASE=ninja_test node work/tools/tests/t313_cs7_daily_mail.js
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");
const SCHEMA = process.env.T313_SCHEMA || PORTS.schema("t313");
if (!process.env.PGDATABASE) process.env.PGDATABASE = PORTS.testDatabase();
if (!process.env.PGOPTIONS) process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const SERVER = path.join(__dirname, "../../server");
const S = require(path.join(SERVER, "state"));
const CA = require(path.join(SERVER, "cross_arena"));
const MAIL = require(path.join(SERVER, "mail_store"));
const RV = require(path.join(SERVER, "rule_vars"));
const EV = require(path.join(SERVER, "handlers/zz_events"));
const { sql } = require("../t7b_harness");
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); ok ? passes++ : fails++; };

const REAL_NOW = Date.now;
const DAY0 = Date.UTC(2025, 0, 6) / 1000;               // 07:00 VN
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
function seedBoard(kind, pairs) {
  const d = CA.data();
  d.boards[kind] = {}; d.boards[kind][String(LV)] = { byRank: {}, cards: {} };
  for (const [rank, pid] of pairs) d.boards[kind][String(LV)].byRank[rank] = pid;
  d.snap = {}; d.points = {};
}
const coinOf = (m) => ((typeof m.params === "string" ? JSON.parse(m.params) : m.params).items || []).filter((a) => Number(a.type) === 11).reduce((s, a) => s + a.amount, 0);
// T316: view() đổi thư 16/18 có quà sang loại 3 (items ActiveItem 11) để client vẽ đủ.
const mailsOf = async (st, type) => (await MAIL.refresh(st)).filter((m) => (JSON.parse(m.params).kind || "").startsWith(type === 16 ? "cross_7v7_" : "cross_1v1_") && Number(m.message_type) === 3 && /Xếp hạng Liên server/.test(JSON.parse(m.params).intro || ""));
const prm = (m) => { const o = (typeof m.params === "string" ? JSON.parse(m.params) : m.params) || {}; const c = coinOf(m); return c > 0 ? Object.assign({}, o, { bonus_point: c }) : o; };

(async () => {
  await sql("CREATE SCHEMA IF NOT EXISTS " + SCHEMA, [], SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: process.env, stdio: "pipe" });
  const ids = [9301, 9302, 9303, 9304, 9305];
  await sql("DELETE FROM mail WHERE character_id = ANY($1::bigint[])", [ids], SCHEMA);
  await sql("DELETE FROM characters WHERE id = ANY($1::bigint[])", [ids], SCHEMA);
  await sql("DELETE FROM accounts WHERE id = ANY($1::bigint[])", [ids], SCHEMA);
  for (const id of ids) {
    await sql("INSERT INTO accounts (id, username, pass_hash) VALUES ($1,$2,'x:y')", [id, "t313_" + id], SCHEMA);
    await sql("INSERT INTO characters (id, account_id, server_id, name, level) VALUES ($1,$1,1,$2,70)", [id, "T313_" + id], SCHEMA);
  }
  await CA.ensureLoaded();

  check(CA.KINDS["7v7"].mailHour === 22 && RV.build().cs7_mail_hour === 22, "giờ thư 7v7 = 22 và rule_vars cs7_mail_hour khớp");

  // ---- rank 1 / 150 / 250
  seedBoard("7v7", [[1, 9301], [150, 9302], [250, 9303]]);
  const sts = { 9301: mkPlayer(9301), 9302: mkPlayer(9302), 9303: mkPlayer(9303) };
  clock = at(0, 12);
  for (const p of [9301, 9302, 9303]) { S.setState(sts[p]); S.setPlayerId(p); await CA.due(sts[p], clock); }   // đặt mốc kỳ
  clock = at(1, 22) + 60;                                                    // qua 22:00 hôm sau
  CA.snapshotAll(clock);
  for (const p of [9301, 9302, 9303]) { S.setState(sts[p]); S.setPlayerId(p); await CA.due(sts[p], clock); }
  const m1 = await mailsOf(sts[9301], 16), m2 = await mailsOf(sts[9302], 16), m3 = await mailsOf(sts[9303], 16);
  // J340 người dùng 19/11: thư 7v7 22:00 = Chìa bạc 10420 + Duel Coin theo REWARD_7V7 (KHÔNG còn
  // hourRate×bonus_rate); hạng 1: 400 chìa + 6000 coin, hạng 150: 40 chìa + 400 coin.
  const keyOf = (m) => (((typeof m.params === "string" ? JSON.parse(m.params) : m.params).items) || []).filter((a) => Number(a.item_id) === 10420).reduce((s, a) => s + Number(a.amount), 0);
  check(m1.length === 1 && prm(m1[0]).bonus_point === 6000 && prm(m1[0]).rank === 1 && keyOf(m1[0]) === 400, "A1 hạng 1 ⇒ 400 Chìa bạc + 6000 Duel Coin");
  check(m1[0] && !(Number(prm(m1[0]).box_id) > 0) && Number(m1[0].box_id) === 0, "A1b box_id = 0");
  check(m2.length === 1 && prm(m2[0]).bonus_point === 400 && keyOf(m2[0]) === 40, "A2 hạng 150 ⇒ 40 chìa + 400 coin");
  check(m3.length === 0, "A3 hạng 250 không có thư (thư 7v7 chỉ top 200)");
  S.setState(sts[9301]); S.setPlayerId(9301);
  const KEY0 = Number(S.items[10420]) || 0;
  const r = EV.ReadMessage([m1[0].id]);
  check(S.attr.cs_dark_arena_point === 6000 && S.attr.dark_arena_point === 0 && (Number(S.items[10420]) || 0) - KEY0 === 400,
    "A4 nhận thư ⇒ cs_dark_arena_point +6000, túi +400 chìa bạc (" + S.attr.cs_dark_arena_point + "/" + (Number(S.items[10420]) - KEY0) + ")");
  const again = EV.ReadMessage([m1[0].id]);
  check(S.attr.cs_dark_arena_point === 6000 && (Number(S.items[10420]) || 0) - KEY0 === 400, "A5 nhận lần 2 không nhân đôi");

  // ---- offline: hạng lúc chụp, đổi sau đó
  seedBoard("7v7", [[1, 9304], [2, 9305]]);
  const off = mkPlayer(9304);
  clock = at(0, 12); await CA.due(off, clock);
  clock = at(1, 22) + 60; CA.snapshotAll(clock);
  CA.data().boards["7v7"][String(LV)].byRank = { 1: 9305, 2: 9304 };       // 9304 tụt xuống 2 sau khi chụp
  S.setState(off); S.setPlayerId(9304); await CA.due(off, clock + 600);
  const mo = await mailsOf(off, 16);
  check(mo.length === 1 && prm(mo[0]).rank === 1 && prm(mo[0]).bonus_point === 6000 && keyOf(mo[0]) === 400, "B1 offline: dùng hạng lúc chụp (1) dù giờ là 2");

  // ---- 2 ngày lỡ ⇒ 2 thư, chạy lại không trùng
  seedBoard("7v7", [[1, 9304]]);
  const ms = mkPlayer(9304);
  await sql("DELETE FROM mail WHERE character_id = 9304", [], SCHEMA);
  clock = at(0, 12); await CA.due(ms, clock);
  clock = at(1, 22) + 60; CA.snapshotAll(clock);
  clock = at(2, 22) + 60; CA.snapshotAll(clock);
  await CA.due(ms, clock);
  let list = await mailsOf(ms, 16);
  check(list.length === 2, "C1 lỡ 2 ngày ⇒ 2 thư (" + list.length + ")");
  await CA.due(ms, clock);
  check((await mailsOf(ms, 16)).length === 2, "C2 chạy lại không tạo thư trùng");
  ms.misc.crossDarkArena.mailDay = "2025-01-05";
  await CA.due(ms, clock);
  check((await mailsOf(ms, 16)).length === 2, "C3 reset mốc rồi chạy lại: ON CONFLICT chặn trùng");

  // ---- J311 A: Duel Coin/giờ = bảng gốc
  check(CA.hourRate("7v7", 1) === 300 && CA.hourRate("7v7", 150) === 20 && CA.hourRate("7v7", 10) === 80 && CA.hourRate("7v7", 201) === 0, "E1 hourRate 7v7: 300 / 20 / 80 / 0");
  const tbl = RV.build().cs7_point_table;
  check(/Hạng 1: 300/.test(tbl) && /Hạng 101~200: 20/.test(tbl) && /Hạng 11~20: 70/.test(tbl), "E2 chữ luật cs7_point_table lấy từ bảng mới");

  // ---- 1v1 (J340 người dùng 19/11: CHỈ Hoa Hồng, không KC/vàng/chìa) — chi tiết ở t314
  seedBoard("1v1", [[1, 9301]]);
  const o = mkPlayer(9301);
  clock = at(0, 12); await CA.due(o, clock);
  clock = at(1, 21) + 60; CA.snapshotAll(clock);
  await sql("DELETE FROM mail WHERE character_id = 9301 AND message_type = 18", [], SCHEMA);
  await CA.due(o, clock);
  const m18 = await mailsOf(o, 18);
  const roseOf = (m) => (((typeof m.params === "string" ? JSON.parse(m.params) : m.params).items) || []).filter((a) => Number(a.item_id) === 10120).reduce((s, a) => s + Number(a.amount), 0);
  check(m18.length === 1 && Number(m18[0].box_id) === 0 && roseOf(m18[0]) === 89 && keyOf(m18[0]) === 0,
    "D1 1v1 hạng 1 (cấp 70): chỉ 89 Hoa Hồng, không chìa/coin");

  // ---- J311 D: work/deploy/send_cs7_topmail.js
  const TOP = require(path.join(SERVER, "../deploy/send_cs7_topmail"));
  seedBoard("7v7", [[1, 9301], [2, 9302], [250, 9303]]);
  await sql("DELETE FROM mail WHERE character_id = ANY($1::bigint[])", [[9301, 9302, 9303]], SCHEMA);
  const tp = { 9301: mkPlayer(9301), 9302: mkPlayer(9302) };
  clock = at(0, 12);
  for (const p of [9301, 9302]) { S.setState(tp[p]); S.setPlayerId(p); await CA.due(tp[p], clock); }
  clock = at(1, 22) + 60; CA.snapshotAll(clock);
  const dayKey = Object.keys(CA.data().snap["7v7"]).sort().pop();
  CA.data().snap["7v7"][dayKey] = { 9301: 2, 9302: 1 };                  // ảnh chụp KHÁC bảng hiện tại
  const dry = await TOP.run({ day: dayKey });
  check(dry.rows.length === 2 && dry.rows[0].pid === 9302 && dry.rows[0].rank === 1 && dry.rows[0].amount === 600 && dry.rows[1].amount === 500 && dry.applied === 0, "F1 dry-run: dùng hạng ảnh chụp (9302=1⇒600, 9301=2⇒500), không có NPC/hạng 250");
  check((await mailsOf(tp[9301], 16)).length === 0, "F2 dry-run không ghi thư");
  const ap = await TOP.run({ day: dayKey, apply: true });
  const f1 = await mailsOf(tp[9301], 16), f2 = await mailsOf(tp[9302], 16);
  check(ap.applied === 2 && f1.length === 1 && prm(f1[0]).bonus_point === 500 && prm(f1[0]).kind === "cross_7v7_" + dayKey && f2.length === 1 && prm(f2[0]).bonus_point === 600, "F3 apply: 2 thư đúng kind/số");
  const ap2 = await TOP.run({ day: dayKey, apply: true });
  check(ap2.applied === 0 && ap2.rows.every((x) => x.skip), "F4 chạy lại không trùng");
  for (const p of [9301, 9302]) { S.setState(tp[p]); S.setPlayerId(p); await CA.due(tp[p], clock); }
  check((await mailsOf(tp[9301], 16)).length === 1 && (await mailsOf(tp[9302], 16)).length === 1, "F5 thư thường tới sau không nhân đôi");
  S.setState(tp[9302]); S.setPlayerId(9302);
  EV.ReadMessage([f2[0].id]);
  check(S.attr.cs_dark_arena_point === 600, "F6 nhận thư script ⇒ cs_dark_arena_point +600");
  CA.data().snap = {};                                                    // không có ảnh chụp ⇒ hạng hiện tại
  const cur = await TOP.run({ day: "2030-01-01" });
  check(cur.rows.length === 2 && cur.rows[0].pid === 9301 && cur.rows[0].source === "hạng hiện tại", "F7 không ảnh chụp ⇒ hạng hiện tại");

  Date.now = REAL_NOW;
  console.log("\n" + passes + " PASS, " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { Date.now = REAL_NOW; console.log("ERROR " + (e && e.stack || e)); process.exit(1); });
