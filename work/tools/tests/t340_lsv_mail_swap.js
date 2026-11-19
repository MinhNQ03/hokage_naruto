// T340 (J340, người dùng chốt 19/11) — LSV: hai thư hạng bị TRÁO từ J311.
//   • Thư 7v7 22:00 = Chìa bạc 10420 + Duel Coin LSV (type 14 → bonus_point) theo bảng REWARD_7V7, top 200.
//   • Thư 1v1 20:00 = CHỈ Hoa Hồng 10120, số = dòng 10120 trong box_drop của rương cs_arena_rank_box.
//   • Admin "Quà xếp hạng": mặc định == thư đang trao; cross_7v7_mail sửa thư 22:00, cross_7v7 giữ Xu/GIỜ.
//   • work/deploy/send_cs1_rose_comp.js bù Hoa Hồng cho ảnh chụp hạng 1v1 ngày 19/11.
// Chạy thật qua handler ReadMessage (client view() → params.items), không chỉ gọi hàm quà.
//   PGDATABASE=ninja_test node work/tools/tests/t340_lsv_mail_swap.js
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");
const SCHEMA = process.env.T340_SCHEMA || PORTS.schema("t340");
if (!process.env.PGDATABASE) process.env.PGDATABASE = PORTS.testDatabase();
if (!process.env.PGOPTIONS) process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const SERVER = path.join(__dirname, "../../server");
const CFG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const S = require(path.join(SERVER, "state"));
const CA = require(path.join(SERVER, "cross_arena"));
const RR = require(path.join(SERVER, "rank_rewards"));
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
const IDS = [9501, 9502, 9503, 9504, 9505, 9506, 9511, 9512, 9513, 9601, 9602, 9603, 9604, 9605];
function mkPlayer(pid, lv) {
  const st = S.makeState();
  st.attr.team_lv = lv || 70; st.attr.cs_dark_arena_point = 0; st.attr.dark_arena_point = 0;
  S.setState(st); S.setPlayerId(Number(pid)); st.player.name = "P" + pid;
  return st;
}
const P = (m) => (typeof m.params === "string" ? JSON.parse(m.params) : m.params) || {};
const items = (m) => P(m).items || [];
const keyOf = (m) => items(m).filter((a) => Number(a.item_id) === 10420).reduce((s, a) => s + Number(a.amount), 0);
const coinOf = (m) => items(m).filter((a) => Number(a.type) === 11).reduce((s, a) => s + Number(a.amount), 0);
const roseOf = (m) => items(m).filter((a) => Number(a.item_id) === 10120).reduce((s, a) => s + Number(a.amount), 0);
const badOf = (m) => items(m).filter((a) => [4, 5, 9, 14].indexOf(Number(a.type)) >= 0 || (Number(a.item_id) === 10420 && Number(a.type) !== 1));
const bag = (id) => Number((S.items || {})[id]) || 0;
const mailsOf = async (st, kind) => (await MAIL.refresh(st)).filter((m) => (P(m).kind || "").indexOf("cross_" + kind + "_comp_") !== 0
  && String(P(m).kind || "").indexOf("cross_" + kind + "_") === 0 && Number(m.message_type) === 3);
const seed = (kind, lv, pairs) => {
  const d = CA.data();
  d.boards[kind] = {}; d.boards[kind][String(lv)] = { byRank: {}, cards: {} };
  for (const [r, pid] of pairs) d.boards[kind][String(lv)].byRank[r] = pid;
  d.snap = {}; d.points = {};
};
const DAY_D = (off, h) => { clock = at(off, h) + 60; CA.snapshotAll(clock); };
async function runDue(ids, sts) { for (const p of ids) { S.setState(sts[p]); S.setPlayerId(p); await CA.due(sts[p], clock); } }
// bảng kỳ vọng 7v7, chép TAY từ luật người dùng chốt (không đọc hằng server ⇒ bắt được hằng bị sửa sai)
const R7 = { 1: [150, 2000], 2: [130, 1800], 3: [115, 1600], 5: [105, 1400], 15: [85, 1000], 150: [40, 400] };
const BOX_ROSE = (() => {
  const out = {};
  for (const r of CFG.box_drop || []) if (Number(r.type) === 1 && Number(r.item_id) === 10120) out[Number(r.box_id)] = Number(r.amount);
  return out;
})();
const roseAt = (lv, rank) => {
  const b = (CFG.cs_arena_rank_box || []).find((x) => Number(x.level) === lv && rank >= Number(x.rank_start) && rank <= Number(x.rank_end));
  return b ? BOX_ROSE[Number(b.box_id)] || 0 : 0;
};

(async () => {
  await sql("CREATE SCHEMA IF NOT EXISTS " + SCHEMA, [], SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: process.env, stdio: "pipe" });
  await sql("DELETE FROM mail WHERE character_id = ANY($1::bigint[])", [IDS], SCHEMA);
  await sql("DELETE FROM characters WHERE id = ANY($1::bigint[])", [IDS], SCHEMA);
  await sql("DELETE FROM accounts WHERE id = ANY($1::bigint[])", [IDS], SCHEMA);
  await sql("DELETE FROM server_state WHERE server_id = 0 AND name = 'cs1RoseComp'", [], SCHEMA);
  for (const id of IDS) {
    await sql("INSERT INTO accounts (id, username, pass_hash) VALUES ($1,$2,'x:y')", [id, "t340_" + id], SCHEMA);
    await sql("INSERT INTO characters (id, account_id, server_id, name, level) VALUES ($1,$1,1,$2,$3)", [id, "T340_" + id, id === 9513 ? 230 : 70], SCHEMA);
  }
  await CA.ensureLoaded();

  // ============================================================ A. THƯ 7v7 22:00
  const a7 = [9501, 9502, 9503, 9504, 9505, 9506];
  seed("7v7", 70, [[1, 9501], [2, 9502], [5, 9503], [15, 9504], [150, 9505], [201, 9506]]);
  const st7 = {}; for (const p of a7) st7[p] = mkPlayer(p, 70);
  clock = at(0, 12); await runDue(a7, st7);
  clock = at(1, 22); DAY_D(1, 22); await runDue(a7, st7);
  const m7 = {}; for (const p of a7) m7[p] = await mailsOf(st7[p], "7v7");
  let okA = true, detailA = [];
  for (const p of [9501, 9502, 9503, 9504, 9505]) {
    const rank = { 9501: 1, 9502: 2, 9503: 5, 9504: 15, 9505: 150 }[p];
    const [k, c] = R7[rank];
    const one = m7[p].length === 1 && keyOf(m7[p][0]) === k && coinOf(m7[p][0]) === c
      && badOf(m7[p][0]).every((a) => Number(a.type) === 11) && Number(m7[p][0].box_id) === 0;
    if (!one) { okA = false; detailA.push(`hạng ${rank}: chìa ${m7[p].length ? keyOf(m7[p][0]) : "-"}/${k} coin ${m7[p].length ? coinOf(m7[p][0]) : "-"}/${c}`); }
  }
  check(okA, "A1 thư 7v7 22:00 hạng 1/2/5/15/150 ⇒ đúng bảng REWARD_7V7 (chìa + Duel Coin, không rương)" + (detailA.length ? " — " + detailA.join("; ") : ""));
  check(m7[9506].length === 0, "A2 hạng 201: KHÔNG có thư 7v7 (thư chỉ top 200)");
  check(R7[1][0] === 150 && keyOf(m7[9501][0]) === 150, "A3 hạng 1 = 150 chìa bạc (KHÔNG phải 95/55 như bảng Xu theo giờ)");
  const k0 = bag(10420);
  S.setState(st7[9501]); S.setPlayerId(9501);
  EV.ReadMessage([m7[9501][0].id]);
  check(bag(10420) - k0 === 150 && Number(S.attr.cs_dark_arena_point) === 2000, "A4 nhận thư hạng 1 ⇒ túi +150 chìa bạc, +2000 Duel Coin");
  EV.ReadMessage([m7[9501][0].id]);
  check(bag(10420) - k0 === 150, "A5 nhận lại không nhân đôi");
  S.setState(st7[9505]); S.setPlayerId(9505);
  const k5 = bag(10420), c5 = Number(S.attr.cs_dark_arena_point);
  EV.ReadMessage([m7[9505][0].id]);
  check(bag(10420) - k5 === 40 && Number(S.attr.cs_dark_arena_point) - c5 === 400, "A6 nhận thư hạng 150 ⇒ +40 chìa, +400 coin");

  // ============================================================ B. THƯ 1v1 20:00 = CHỈ HOA HỒNG
  const b1 = [9511, 9512, 9513];
  const d = CA.data();
  d.boards["1v1"] = { "70": { byRank: { 1: 9511, 12: 9512 }, cards: {} }, "230": { byRank: { 1: 9513 }, cards: {} } };
  d.snap = {}; d.points = {};
  const st1 = { 9511: mkPlayer(9511, 70), 9512: mkPlayer(9512, 70), 9513: mkPlayer(9513, 230) };
  clock = at(2, 12); await runDue(b1, st1);
  clock = at(3, 20); DAY_D(3, 20); await runDue(b1, st1);
  const m1 = {}; for (const p of b1) m1[p] = await mailsOf(st1[p], "1v1");
  const exp1 = { 9511: roseAt(70, 1), 9512: roseAt(70, 12), 9513: roseAt(230, 1) };
  check(exp1[9511] === 89 && exp1[9512] === 8 && exp1[9513] === 89, "B0 box_drop: hạng 1 = 89 hoa, hạng 12 = 8 hoa (mọi dải cấp)");
  let okB = true;
  for (const p of b1) {
    const m = m1[p][0];
    const one = m1[p].length === 1 && roseOf(m) === exp1[p] && items(m).length === 1 && Number(items(m)[0].item_id) === 10120
      && keyOf(m) === 0 && coinOf(m) === 0 && badOf(m).length === 0 && Number(m.box_id) === 0;
    if (!one) okB = false;
  }
  check(okB, "B1 thư 1v1 hạng 1 (cấp 70), hạng 12 (cấp 70), hạng 1 (cấp 230) ⇒ CHỈ Hoa Hồng đúng số, không KC/vàng/chìa/coin");
  S.setState(st1[9513]); S.setPlayerId(9513);
  const r0 = bag(10120), kb = bag(10420), cb = Number(S.attr.cs_dark_arena_point);
  EV.ReadMessage([m1[9513][0].id]);
  check(bag(10120) - r0 === 89 && bag(10420) === kb && Number(S.attr.cs_dark_arena_point) === cb,
    "B2 nhận thư 1v1 cấp 230 ⇒ túi +89 Hoa Hồng, không tăng chìa/coin");

  // ============================================================ C. Admin: mặc định == thư, ghi đè đổi thư
  const d1 = RR.defaults("cross_1v1");
  let cOk = true, cN = 0;
  for (const lv of [70, 90, 110, 130, 150, 170, 190, 210, 230]) for (const rk of [1, 2, 3, 4, 6, 11, 21, 51, 101, 200]) {
    const want = roseAt(lv, rk);
    const row = d1.find((x) => rk >= x.rank_start && rk <= x.rank_end && Number(x.level) === lv);
    if (!(want > 0)) { if (row) cOk = false; continue; }
    cN++;
    if (!row || !row.items.some((it) => Number(it.item_id) === 10120 && Number(it.amount) === want)) cOk = false;
    if (row && row.items.some((it) => Number(it.type) !== 1)) cOk = false;
  }
  check(cOk && cN > 0, "C1 admin cross_1v1 mặc định == thư 1v1 đang trao (" + cN + " ô hạng×cấp, chỉ Hoa Hồng)");
  const d7m = RR.defaults("cross_7v7_mail");
  let c7 = true;
  for (const rk of Object.keys(R7).map(Number)) {
    const [k, c] = R7[rk];
    const row = d7m.find((x) => rk >= x.rank_start && rk <= x.rank_end);
    const it = row && row.items.find((x) => Number(x.type) === 1 && Number(x.item_id) === 10420);
    const co = row && row.items.find((x) => Number(x.type) === 14);
    if (!row || !it || !co || Number(it.amount) !== k || Number(co.amount) !== c) c7 = false;
  }
  check(c7, "C2 admin cross_7v7_mail mặc định == bảng thư 22:00 (chìa 10420 + Duel Coin type 14)");
  const d7h = RR.defaults("cross_7v7");
  check(d7h.length > 0 && d7h.find((x) => x.rank_start === 1 && x.rank_end === 1).point === 300, "C3 admin cross_7v7 GIỮ Xu theo giờ (hạng 1 = 300/giờ) — không bị thư 22:00 ghi đè");

  // ghi đè admin (đường lưu thật: RR.rewardFor đọc server_state) ⇒ thư đổi theo, cho CẢ hai khoá
  const realFor = RR.rewardFor;
  RR.rewardFor = (k, r, o) => {
    if (k === "cross_1v1") return [{ type: 1, item_id: 10040, amount: 3 }];
    if (k === "cross_7v7_mail") return [{ type: 1, item_id: 10430, amount: 9 }];
    return realFor(k, r, o);
  };
  const c1 = [9511, 9501];
  d.boards["1v1"] = { "70": { byRank: { 1: 9511 }, cards: {} } };
  d.boards["7v7"] = { "70": { byRank: { 1: 9501 }, cards: {} } };
  d.snap = {}; d.points = {};
  await sql("DELETE FROM mail WHERE character_id = ANY($1::bigint[])", [c1], SCHEMA);
  const cs = { 9511: mkPlayer(9511, 70), 9501: mkPlayer(9501, 70) };
  clock = at(4, 12); await runDue(c1, cs);
  clock = at(5, 22); DAY_D(5, 22); await runDue(c1, cs);
  const o1 = await mailsOf(cs[9511], "1v1"), o7 = await mailsOf(cs[9501], "7v7");
  check(o1.length === 1 && items(o1[0]).length === 1 && Number(items(o1[0])[0].item_id) === 10040 && roseOf(o1[0]) === 0,
    "C4 ghi đè admin cross_1v1 ⇒ thư 1v1 theo ghi đè (không còn Hoa Hồng mặc định)");
  check(o7.length === 1 && items(o7[0]).length === 1 && Number(items(o7[0])[0].item_id) === 10430 && keyOf(o7[0]) === 0,
    "C5 ghi đè admin cross_7v7_mail ⇒ thư 7v7 theo ghi đè (khoá riêng của thư 22:00)");
  RR.rewardFor = realFor;
  await sql("DELETE FROM mail WHERE character_id = ANY($1::bigint[])", [c1], SCHEMA);

  // ============================================================ D. Xu theo GIỜ của 7v7 không đổi
  check(CA.hourRate("7v7", 1) === 300 && CA.hourRate("7v7", 10) === 80 && CA.hourRate("7v7", 11) === 70 && CA.hourRate("7v7", 150) === 20 && CA.hourRate("7v7", 201) === 0,
    "D1 hourRate 7v7 giữ nguyên 300/80/70/20/0 (Xu theo giờ KHÔNG bị đổi)");
  check(CA.bonusPoint7(1) === 600 && CA.bonusPoint7(150) === 40, "D2 bonusPoint7 (Xu/giờ × hệ số) giữ nguyên 600 / 40");
  const rv = RV.build();
  check(/Hạng 1: 300/.test(rv.cs7_point_table) && /Hạng 101~200: 20/.test(rv.cs7_point_table), "D3 chữ luật Xu/giờ cs7_point_table giữ nguyên");
  check(/hạng 1: 150/.test(rv.cs7_key_table) && /hạng 101-200: 40/.test(rv.cs7_key_table) && /hạng 1: 2000/.test(rv.cs7_coin_table),
    "D4 rule_vars cs7_key_table/cs7_coin_table = bảng thư 22:00");
  check(/hạng 1: 89/.test(rv.cs1_flower_table) && /hạng 11-20: 8/.test(rv.cs1_flower_table) && rv.cs1_key_table === undefined && rv.cs1_coin_table === undefined,
    "D5 rule_vars cs1_flower_table = Hoa Hồng (bỏ cs1_key_table/cs1_coin_table)");

  // ============================================================ E. Script bù Hoa Hồng 1v1 ngày 19/11
  const COMP = require(path.join(SERVER, "../deploy/send_cs1_rose_comp"));
  d.snap = { "1v1": { "2026-11-19": { 9601: 1, 9602: 2, 9603: 3, 9604: 150, 9605: 250, 9606: 5 } } };
  d.boards["1v1"] = { "70": { byRank: { 1: 9601, 2: 9602 }, cards: {} } };   // 9603/9604 offline (chỉ có trong ảnh chụp)
  const cnt = async () => Number((await sql("SELECT count(*) AS n FROM mail WHERE character_id = ANY($1::bigint[])", [[9601, 9602, 9603, 9604, 9605]], SCHEMA))[0].n);
  const before = await cnt();
  const dry = await COMP.run({ day: "2026-11-19" });
  check(dry.rows.length === 4 && dry.rows.map((x) => x.rank).join(",") === "1,2,3,150" && dry.total === 89 + 55 + 34 + 2 && dry.applied === 0,
    "E1 soil --dry-run: 4 người thật (hạng 1,2,3,150), tổng " + dry.total + " Hoa Hồng, không gửi");
  check((await cnt()) === before, "E2 dry-run KHÔNG ghi thư nào");
  check(dry.rows.find((x) => x.pid === 9603).level === 70 && !d.boards["1v1"]["70"].byRank[3], "E3 người offline vẫn được bù theo ảnh chụp");
  const ap = await COMP.run({ day: "2026-11-19", apply: true });
  check(ap.applied === 4 && ap.tried === 4, "E4 chạy thật: đúng 4 thư (NPC 9606 + hạng 250 bị bỏ)");
  check((await cnt()) === before + 4, "E5 DB có thêm đúng 4 thư");
  const rows9602 = await MAIL.refresh(mkPlayer(9602, 70));
  const cm = rows9602.filter((m) => String(P(m).kind) === "cross_1v1_comp_2026-11-19");
  const raw6 = await sql("SELECT title FROM mail WHERE character_id = 9602", [], SCHEMA);
  check(cm.length === 1 && roseOf(cm[0]) === 55 && roseOf(cm[0]) === Number(P(cm[0]).rank === 2 ? 55 : -1)
    && raw6.length === 1 && String(raw6[0].title) === "Bù thưởng hạng Liên server 1v1 ngày 19/11: hạng 2",
    "E6 nội dung thư bù: tiêu đề 'Bù thưởng … ngày 19/11: hạng 2' + đúng 55 Hoa Hồng");
  const mk = await sql("SELECT data FROM server_state WHERE server_id = 0 AND name = 'cs1RoseComp'", [], SCHEMA);
  check(mk.length === 1 && mk[0].data && mk[0].data["2026-11-19"] && Object.keys(mk[0].data["2026-11-19"].pids || {}).length === 4,
    "E7 ghi dấu đã bù (server_state cs1RoseComp: 4 pid)");
  const ap2 = await COMP.run({ day: "2026-11-19", apply: true });
  check(ap2.applied === 0 && (await cnt()) === before + 4, "E8 chạy lại: 0 thư, không nhân đôi");
  let msg = "";
  try { await COMP.run({ day: "2026-11-18", apply: true }); } catch (e) { msg = String(e && e.message || e); }
  check(/Chưa có ảnh chụp hạng 1v1 ngày 2026-11-18/.test(msg) && (await cnt()) === before + 4, "E9 ngày không có ảnh chụp ⇒ báo rõ, không gửi, không crash");

  Date.now = REAL_NOW;
  console.log("\n" + passes + " PASS, " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { Date.now = REAL_NOW; console.log("ERROR " + (e && e.stack || e)); process.exit(1); });
