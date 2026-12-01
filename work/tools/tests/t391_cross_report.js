// J391 — Liên server 7v7, đường CLIENT BÁO CÁO (prod: báo cáo hợp lệ của client được chốt — bg_settle T61 ⇒ cross_arena.report).
// Trước: dòng lịch sử khuôn 3 ván, is_atk_win_N = 0, atk_heros "[]", 1 biên bản ⇒ màn Lịch sử 7v7 trống (người chơi id 17 báo đen).
// Kiểm: (a) báo kèm kết quả + biên bản TỪNG ván ⇒ dòng đủ ván + đội JSON + xem lại từng ván; (b) client cũ (4 tham số) ⇒ vẫn có ván 1.
// Biên bản từng ván sinh bằng CHÍNH engine (engine_node.simulate, seed của trận). Chạy: node work/tools/tests/t391_cross_report.js
// server mô phỏng NỀN (1v1 = 1 job, 7v7 = tối đa 7 ván tuần tự) rồi tự chốt: hạng chung, lịch sử 2 bên (người bị đánh offline, server
// khác), lượt, lưu DB. Kiểm: (1) reply nhỏ + cờ; (2) không báo ⇒ tự chốt; (3) báo TRƯỚC job ⇒ giữ rồi trả kết quả SERVER;
// (7v7) tự chốt + lịch sử; (8) không tính lượt 2 lần khi client báo (lỗi nhân đôi của T45b). Chạy: node work/tools/tests/t45g_cross.js
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");
const DB = PORTS.testDatabase();
const SCHEMA = process.env.T391CR_SCHEMA || PORTS.schema("t391cr");
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");
const LADDER = require(path.join(SERVER, "arena_ladder"));

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(79, "T391CR_MOCK_PORT") });
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const check = (ok, msg, detail) => H.check(msg, !!ok, detail);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });
const wsUrl = (sid) => "ws://127.0.0.1:" + H.mockPort + "/rpc?sid=" + sid;

async function signup(user, pass) {
  const r = await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) });
  return r.json();
}
// Mock restart xoá phiên /auth trong RAM ⇒ phải signin lại để lấy session key mới.
async function reauth(acc) {
  const r = await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([acc.user, acc.pass]) });
  const j = await r.json();
  if (!Array.isArray(j) || j.length < 2) throw new Error("signin lại lỗi: " + JSON.stringify(j));
  acc.accountId = Number(j[0]);
  acc.key = j[1];
  return acc;
}
async function login(acc, sid) {
  const s = await WSC.connect(wsUrl(sid || acc.sid), { defaultTimeoutMs: 15000 });
  const r = await s.ask("Login", [acc.accountId, acc.key, 0]);
  s.playerId = Number(D(r).player_id) || 0;
  s.sid = sid || acc.sid;
  if (!s.playerId) throw new Error("Login lỗi S" + (sid || acc.sid) + ": " + JSON.stringify(errOf(r) || r).slice(0, 200));
  await s.ask("PlayerInfo", []);
  return s;
}
async function offline(s) {
  s.close();
  for (let i = 0; i < 80; i += 1) {
    const r = await sql("SELECT online_at FROM characters WHERE id = $1", [s.playerId], SCHEMA);
    if (!r.length || r[0].online_at === null) return true;
    await sleep(100);
  }
  return false;
}
async function waitPending(id) {
  for (let i = 0; i < 80; i += 1) {
    const rows = await sql("SELECT status FROM admin_pending_changes WHERE character_id = $1", [id], SCHEMA);
    if (!rows.length || !rows.some((r) => r.status !== "applied")) return true;
    await sleep(150);
  }
  return false;
}
const info = (s, cmd) => s.ask(cmd, []).then((r) => D(r));
const rankIn = (s, cmd) => info(s, cmd).then((d) => Number((d.rank || {}).rank) || 0);
const hist = (s, cmd) => s.ask(cmd, []).then((r) => D(r).history || []);
const fullRecords = (raw) => {
  try {
    const list = JSON.parse(raw || "[]");
    if (!Array.isArray(list) || !list.length) return false;
    return list.every((h) => Number(h.hero_id) > 0 && Number(h.hp) > 0 && Number(h.atk) > 0 && Number(h.fight_value) > 0);
  } catch (e) { return false; }
};
async function tick(whenSec) {
  const r = await fetch(H.mock + "/__tick?now=" + whenSec, { method: "GET" });
  return r.json();
}


const ENG = require(path.join(SERVER, "battle/engine_node.js"));
(async () => {
  console.log("== t391_cross_report: mock " + H.mockPort + " · schema " + SCHEMA + " ==");
  await H.prepare();
  await H.startMock({ BATTLE_SERVER: "0" });   // không engine server ⇒ local_fight, chốt ở ArenaFightReport (đường prod)
  const stamp = Date.now();
  try {
    const aid = Number((await sql("SELECT id FROM admin_users ORDER BY id LIMIT 1", [], SCHEMA))[0].id) || 0;
    const HEROES = require(path.join(SERVER, "state")).CONFIG.hero.slice(0, 35).map((h) => Number(h.id));
    await H.startAdmin();
    await H.loginAdmin();
    const grantHeroes = async (id) => {
      const have = new Set((await sql("SELECT hero_id FROM character_heroes WHERE character_id = $1", [id], SCHEMA)).map((r) => Number(r.hero_id)));
      const missing = HEROES.filter((hid) => !have.has(hid));
      if (!missing.length) return;
      const r = await H.api.post("/api/characters/" + id + "/bag", { reason: "J391", items: missing.map((hid) => ({ kind: "hero", ref_id: hid, delta: 1 })) });
      if (r.status !== 200) throw new Error("cấp ninja lỗi: " + JSON.stringify(r.body).slice(0, 200));
    };
    const adjust = require(path.join(SERVER, "../admin/api/adjust"));
    const mk = async (tag, sid) => {
      const user = "t391cr_" + tag + "_" + stamp, pass = "pw" + stamp;
      const up = await signup(user, pass);
      const acc = { accountId: Number(up[0]), key: up[1], user, pass, sid };
      let s = await login(acc, sid);
      const id = s.playerId;
      await offline(s);
      await adjust.adjust(actx(aid, [id], { level: 70, stone: 100000, reason: "J391" }));
      await waitPending(id);
      await grantHeroes(id);
      await waitPending(id);
      acc.s = await login(acc, sid);
      acc.id = id;
      return acc;
    };
    const A = await mk("a", 1), B = await mk("b", 2);
    for (const acc of [A, B]) for (const bag of [1, 2]) await acc.s.ask("CrossSetDarkArenaLineup", [bag].concat([0, 1, 2, 3, 4, 5, 6].map((i) => HEROES.slice(i * 5, i * 5 + 5).join(","))));
    const a7 = await rankIn(A.s, "CrossDarkArenaInfo"), b7 = await rankIn(B.s, "CrossDarkArenaInfo");
    const atk = b7 > a7 ? B : A, def = b7 > a7 ? A : B;
    await offline(def.s);
    // Một trận như client CrossArenaLive: mỗi ván engine với seed_i, dừng khi một bên đủ 4 ván.
    const play = (d) => {
      const wins = [0, 0, 0, 0, 0, 0, 0], reps = ["", "", "", "", "", "", ""];
      let aw = 0, dw = 0;
      for (let i = 0; i < 7 && aw < 4 && dw < 4; i += 1) {
        const defs = JSON.parse(d["def_heros_" + (i + 1)] || "[]");
        const r = ENG.simulate({ atk: defs.map((h) => Object.assign({}, h, { hp: h.hp * 3, atk: h.atk * 3 })), def: defs, seed: Number(d["seed_" + (i + 1)]) || Number(d.seed) });
        wins[i] = r.result ? 1 : 2; reps[i] = r.fightData; if (r.result) aw += 1; else dw += 1;
      }
      const isWin = aw >= 4, idx = wins.findIndex((w) => (w === 1) === isWin);
      return { wins, reps, isWin, decisive: reps[idx] };
    };
    // (a) báo cáo mới: kèm kết quả + biên bản từng ván
    const f = await atk.s.ask("CrossDarkArenaFight", [def.sid, def.id, 0, 0, "rq391a"]);
    const d = D(f);
    check(!errOf(f) && d.local_fight === 1 && !d.server_settle, "(a) 7v7 đường client: local_fight, không server_settle", JSON.stringify(errOf(f) || { lf: d.local_fight, ss: d.server_settle }));
    const m = play(d);
    // J461: client quay về màn ngay sau trận ⇒ CrossDarkArenaAllRankInfo đi SÁT sau báo cáo; reply hạng phải
    // tới SAU khi trận chốt (trước đây trả hạng cũ: thắng lên top 2 vẫn hiện top 5).
    const order = [];
    const [rep, after] = await Promise.all([
      atk.s.ask("ArenaFightReport", [def.id, m.isWin ? 1 : 0, Number(d.seed), m.decisive, m.wins.join(","), JSON.stringify(m.reps)]).then((r) => (order.push("rep"), r)),
      atk.s.ask("CrossDarkArenaAllRankInfo", []).then((r) => (order.push("rank"), r)),
    ]);
    const rankNow = await atk.s.ask("CrossDarkArenaAllRankInfo", []);
    check(order.join(",") === "rep,rank" && JSON.stringify(((D(after) || {}).my_info) || null) === JSON.stringify(((D(rankNow) || {}).my_info) || null),
      "(a) J461 lệnh gửi sát sau ArenaFightReport chờ trận chốt ⇒ hạng mới", JSON.stringify({ order, a: (D(after) || {}).my_info, b: (D(rankNow) || {}).my_info }).slice(0, 240));
    check(!errOf(rep) && Number(D(rep).note_id) > 0, "(a) ArenaFightReport (6 tham số) chốt được", JSON.stringify(errOf(rep) || D(rep)).slice(0, 160));
    const h = (await hist(atk.s, "CrossDarkArenaFightHistory"))[0] || {};
    const played = [1, 2, 3, 4, 5, 6, 7].filter((i) => Number(h["is_atk_win_" + i]) === 1 || Number(h["is_atk_win_" + i]) === 2);
    const want = m.wins.filter(Boolean).length;
    check(played.length === want && JSON.stringify([1, 2, 3, 4, 5, 6, 7].map((i) => Number(h["is_atk_win_" + i]) || 0)) === JSON.stringify(m.wins),
      "(a) dòng lịch sử đủ " + want + " ván, đúng kết quả từng ván", JSON.stringify([1, 2, 3, 4, 5, 6, 7].map((i) => h["is_atk_win_" + i])) + " vs " + JSON.stringify(m.wins));
    const herosOk = played.every((i) => { try { return JSON.parse(h["atk_heros_" + i])[0].hero_id > 0 && JSON.parse(h["def_heros_" + i])[0].hero_id > 0; } catch (e) { return false; } });
    check(herosOk, "(a) atk_heros_N/def_heros_N là JSON đội từng ván (CrossNotesViewItemRender đọc hero_id)", String(h.atk_heros_1).slice(0, 120));
    const infos = await Promise.all(played.map((i) => atk.s.ask("CrossDarkArenaFightHistoryInfo", [Number(h.id), i])));
    const seen = infos.map((x, k) => { try { return JSON.parse(((D(x) || {}).history || {}).fight_data).result === (m.wins[played[k] - 1] === 1); } catch (e) { return false; } });
    check(seen.every(Boolean), "(a) xem lại TỪNG ván [id, ván] ⇒ đúng biên bản ván đó (kết quả khớp)", JSON.stringify(seen));
    def.s = await login(def, def.sid);
    const hd = (await hist(def.s, "CrossDarkArenaFightHistory"))[0] || {};
    check(Number(hd.viewer_is_attacker) === 0 && [1, 2, 3, 4, 5, 6, 7].filter((i) => Number(hd["is_atk_win_" + i]) > 0).length === want, "(a) bên thủ (server khác) cũng có dòng đủ ván", JSON.stringify([1, 2, 3, 4, 5, 6, 7].map((i) => hd["is_atk_win_" + i])));
    await offline(def.s);
    // (b) client cũ: 4 tham số ⇒ vẫn ít nhất 1 ván xem được
    await atk.s.ask("CrossClearDarkArenaFightCD", []);
    const f2 = await atk.s.ask("CrossDarkArenaFight", [def.sid, def.id, 0, 0, "rq391b"]);
    const d2 = D(f2), m2 = play(d2);
    const rep2 = await atk.s.ask("ArenaFightReport", [def.id, m2.isWin ? 1 : 0, Number(d2.seed), m2.decisive]);
    const h2 = (await hist(atk.s, "CrossDarkArenaFightHistory"))[0] || {};
    check(!errOf(rep2) && Number(h2.is_atk_win_1) === (m2.isWin ? 1 : 2) && Number(h2.is_atk_win_2) === 0, "(b) client cũ: dòng có ván 1 = kết quả chung", JSON.stringify(errOf(f2) || errOf(rep2) || [h2.is_atk_win_1, h2.is_atk_win_2]));
    const i2 = await atk.s.ask("CrossDarkArenaFightHistoryInfo", [Number(h2.id), 1]);
    check(!!(((D(i2) || {}).history || {}).fight_data), "(b) client cũ: xem lại ván 1 có biên bản");
    // (c) báo cáo từng ván GIẢ (kết quả không khớp kết quả chung) ⇒ bỏ phần từng ván, vẫn ghi ván 1
    await atk.s.ask("CrossClearDarkArenaFightCD", []);
    const f3 = await atk.s.ask("CrossDarkArenaFight", [def.sid, def.id, 0, 0, "rq391c"]);
    const d3 = D(f3), m3 = play(d3);
    const bad = m3.wins.map((w) => (w ? 3 - w : 0));
    await atk.s.ask("ArenaFightReport", [def.id, m3.isWin ? 1 : 0, Number(d3.seed), m3.decisive, bad.join(","), JSON.stringify(m3.reps)]);
    const h3 = (await hist(atk.s, "CrossDarkArenaFightHistory"))[0] || {};
    check(Number(h3.is_atk_win_1) === (m3.isWin ? 1 : 2) && Number(h3.is_atk_win_2) === 0, "(c) kết quả từng ván không khớp ⇒ không tin, lùi về 1 ván", JSON.stringify([h3.is_atk_win_1, h3.is_atk_win_2]));
  } catch (e) {
    check(false, "LỖI " + (e && e.stack || e));
  } finally {
    await H.stopAdmin();
    await H.finish();
  }
  console.log("\nTỔNG: " + H.pass + " PASS / " + H.fail + " FAIL");
  process.exit(H.fail ? 1 : 0);
})();
