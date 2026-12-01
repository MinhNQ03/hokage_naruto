// T45d — HYBRID Liên server 1v1 + 7v7: CrossArenaFight/CrossDarkArenaFight trả NGAY `local_fight` + `server_settle:1` (gói nhỏ),
// server mô phỏng NỀN (1v1 = 1 job, 7v7 = tối đa 7 ván tuần tự) rồi tự chốt: hạng chung, lịch sử 2 bên (người bị đánh offline, server
// khác), lượt, lưu DB. Kiểm: (1) reply nhỏ + cờ; (2) không báo ⇒ tự chốt; (3) báo TRƯỚC job ⇒ giữ rồi trả kết quả SERVER;
// (7v7) tự chốt + lịch sử; (8) không tính lượt 2 lần khi client báo (lỗi nhân đôi của T45b). Chạy: node work/tools/tests/t45g_cross.js
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");
const DB = PORTS.testDatabase();
const SCHEMA = process.env.T45GC_SCHEMA || PORTS.schema("t45gc");
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");
const LADDER = require(path.join(SERVER, "arena_ladder"));

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(78, "T45GC_MOCK_PORT") });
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

(async () => {
  console.log("== t45gc_cross_server: mock " + H.mockPort + " · schema " + SCHEMA + " ==");
  await H.prepare();
  await H.startMock({ BATTLE_SYNC_REPLY: "0", BATTLE_BG_TEST_DELAY_MS: "1500" });
  const stamp = Date.now();
  const accounts = [];
  let A = null, B = null;
  try {
    const aid = Number((await sql("SELECT id FROM admin_users ORDER BY id LIMIT 1", [], SCHEMA))[0].id) || 0;
    const HEROES = require(path.join(SERVER, "state")).CONFIG.hero.slice(0, 35).map((h) => Number(h.id));
    await H.startAdmin();
    await H.loginAdmin();
    const grantHeroes = async (id) => {
      const have = new Set((await sql("SELECT hero_id FROM character_heroes WHERE character_id = $1", [id], SCHEMA)).map((r) => Number(r.hero_id)));
      const missing = HEROES.filter((hid) => !have.has(hid));
      if (!missing.length) return;
      const r = await H.api.post("/api/characters/" + id + "/bag", { reason: "T45g: đủ 35 ninja", items: missing.map((hid) => ({ kind: "hero", ref_id: hid, delta: 1 })) });
      if (r.status !== 200) throw new Error("cấp ninja lỗi: " + JSON.stringify(r.body).slice(0, 200));
    };
    const adjust = require(path.join(SERVER, "../admin/api/adjust"));
    const mk = async (tag, sid) => {
      const user = "t45gc_" + tag + "_" + stamp, pass = "pw" + stamp;
      const up = await signup(user, pass);
      const acc = { accountId: Number(up[0]), key: up[1], user, pass, sid };
      let s = await login(acc, sid);
      const id = s.playerId;
      await offline(s);
      await adjust.adjust(actx(aid, [id], { level: 70, stone: 100000, reason: "T45g: mở Liên server" }));
      await waitPending(id);
      await grantHeroes(id);
      await waitPending(id);
      acc.s = await login(acc, sid);
      acc.id = id;
      accounts.push(acc);
      return acc;
    };
    A = await mk("a", 1);
    B = await mk("b", 2);
    for (const acc of [A, B]) await acc.s.ask("CrossSetArenaLineup", [2, HEROES.slice(0, 5).join(","), HEROES.slice(5, 10).join(","), ""]);
    for (const acc of [A, B]) await acc.s.ask("CrossSetDarkArenaLineup", [2].concat([0, 1, 2, 3, 4, 5, 6].map((i) => HEROES.slice(i * 5, i * 5 + 5).join(","))));
    for (const acc of [A, B]) await acc.s.ask("CrossSetDarkArenaLineup", [1].concat([0, 1, 2, 3, 4, 5, 6].map((i) => HEROES.slice(i * 5, i * 5 + 5).join(","))));
    const rounds = (d, n) => Array.from({ length: n }, (_, i) => { try { return JSON.parse(d["fightData" + (i + 1)]); } catch (e) { return null; } }).filter(Boolean);
    const clearCd = (acc, cmd) => acc.s.ask(cmd, []);
    const histOf = (acc, cmd) => hist(acc.s, cmd);
    const waitFor = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return Date.now() - t; await sleep(200); } return -1; };
    const countOf = async (acc, cmd) => Number((await info(acc.s, cmd)).fightCount) || Number((await info(acc.s, cmd)).day_count) || 0;
    // ---------- 1v1 ----------
    const ra = await rankIn(A.s, "CrossArenaInfo"), rb = await rankIn(B.s, "CrossArenaInfo");
    const atk = rb > ra ? B : A, def = rb > ra ? A : B;
    const atkRank0 = Math.max(ra, rb), defRank0 = Math.min(ra, rb);
    await offline(def.s);
    const f = await atk.s.ask("CrossArenaFight", [def.sid, def.id, 0, 0, "rq1", "WIN"]);
    const d = D(f);
    check(!errOf(f) && d.local_fight === 1 && d.server_settle === 1 && !d.settled, "(1) 1v1: CrossArenaFight trả local_fight:1 + server_settle:1", JSON.stringify(errOf(f) || { lf: d.local_fight, ss: d.server_settle }));
    check(JSON.stringify(f).length < 20000, "(1) 1v1: reply nhỏ < 20 KB", JSON.stringify(f).length + " byte");
    const ms2 = await waitFor(async () => (await histOf(atk, "CrossArenaFightHistory")).length === 1, 20000);
    check(ms2 >= 0, "(2) 1v1: KHÔNG gửi report, server tự chốt, lịch sử bên công +1 sau " + ms2 + " ms");
    check((await rankIn(atk.s, "CrossArenaInfo")) === defRank0, "(2) 1v1 thắng người hạng cao hơn: hạng đổi (" + atkRank0 + " → " + defRank0 + ")");
    // Báo muộn (client nói THUA) ⇒ trả kết quả server; không chốt/tính lượt lần 2
    const late = await atk.s.ask("ArenaFightReport", [def.id, 0, d.seed]);
    check(!errOf(late) && D(late).isWin === 1 && (await histOf(atk, "CrossArenaFightHistory")).length === 1 && (await rankIn(atk.s, "CrossArenaInfo")) === defRank0,
      "(8) 1v1 báo muộn ⇒ trả kết quả SERVER, không chốt lại", JSON.stringify(errOf(late) || D(late)));
    def.s = await login(def, def.sid);
    const hd = await histOf(def, "CrossArenaFightHistory");
    check(hd.length === 1 && Number(hd[0].viewer_is_attacker) === 0 && (await rankIn(def.s, "CrossArenaInfo")) === atkRank0, "(2) 1v1: người bị đánh (offline, server khác) nhận dòng 'bị đánh' + bị đổi hạng xuống");
    // (3) báo TRƯỚC khi job xong, client báo ngược
    await atk.s.ask("CrossClearArenaFightCD", []);
    const f2 = await atk.s.ask("CrossArenaFight", [def.sid, def.id, 0, 0, "rq2", "WIN"]);
    const t3 = Date.now();
    // J461: màn Liên SV hỏi hạng NGAY khi quay về ⇒ lệnh đó phải chờ reply ArenaFightReport (đang giữ) rồi mới chạy.
    const order = [];
    const [rep, info3] = await Promise.all([
      atk.s.ask("ArenaFightReport", [def.id, 0, D(f2).seed]).then((r) => (order.push("rep"), r)),
      atk.s.ask("CrossArenaAllRankInfo", []).then((r) => (order.push("info"), r)),
    ]);
    const info3b = await atk.s.ask("CrossArenaAllRankInfo", []);
    const mr = (r) => (D(r).my_info || {}).cur_rank;
    check(order.join(",") === "rep,info" && mr(info3) === mr(info3b),
      "(3) J461: CrossArenaAllRankInfo (màn Liên SV khi quay về) gửi sát sau report chờ trận chốt (thứ tự " + order.join(",") + ")", JSON.stringify([mr(info3), mr(info3b)]));
    check(!errOf(rep) && D(rep).isWin === 1 && Date.now() - t3 >= 700, "(3) 1v1: report TRƯỚC job: reply giữ " + (Date.now() - t3) + " ms rồi trả kết quả SERVER", JSON.stringify(errOf(rep) || D(rep)));
    check((await histOf(atk, "CrossArenaFightHistory")).length === 2, "(3) 1v1: đúng 1 dòng thêm");
    // ---------- 7v7 ----------
    const a7 = await rankIn(A.s, "CrossDarkArenaInfo"), b7 = await rankIn(B.s, "CrossDarkArenaInfo");
    const atk7 = b7 > a7 ? B : A, def7 = b7 > a7 ? A : B;
    const atkRank7 = Math.max(a7, b7), defRank7 = Math.min(a7, b7);
    const W = await atk7.s.ask("CrossDarkArenaFight", [def7.sid, def7.id, 0, 0, "rq7", "WIN"]);
    const dw = D(W);
    check(!errOf(W) && dw.local_fight === 1 && dw.server_settle === 1 && JSON.stringify(W).length < 40000, "(1) 7v7: local_fight + server_settle, reply nhỏ (< 40 KB: mang 7 đội thủ đầy đủ chỉ số để client tự đánh, không có biên bản)", JSON.stringify(errOf(W) || { lf: dw.local_fight, ss: dw.server_settle, bytes: JSON.stringify(W).length }));
    const ms7 = await waitFor(async () => (await histOf(atk7, "CrossDarkArenaFightHistory")).length === 1, 40000);
    check(ms7 >= 0, "(2) 7v7: server tự chốt (tới 4 ván tuần tự), lịch sử +1 sau " + ms7 + " ms");
    check((await rankIn(atk7.s, "CrossDarkArenaInfo")) === defRank7, "(2) 7v7 thắng: đổi hạng (" + atkRank7 + " → " + defRank7 + ")");
    check(/\[battle\] nền crossDark sim=[\d.]+ms chờ=[\d.]+ms hàng=\d+ ván=[4-7]/.test(H.mockSvc.logs.join("")), "log '[battle] nền crossDark sim=… ván=4..7'");
    check(/\[battle\] nền cross sim=/.test(H.mockSvc.logs.join("")), "log '[battle] nền cross sim=…'");
  } catch (e) {
    check(false, "test chạy hết (không throw)", e.stack ? e.stack.split("\n").slice(0, 4).join(" | ") : e.message);
  } finally {
    for (const acc of accounts) { try { acc.s.close(); } catch (e) { /* */ } }
    await H.stopAdmin();
    await H.finish();
  }
  console.log("\nTỔNG: " + H.pass + " PASS / " + H.fail + " FAIL");
  process.exit(H.fail ? 1 : 0);
})();
