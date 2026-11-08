// T45d — Liên server 1v1 + 7v7: SERVER mô phỏng trong worker + chốt ngay; 7v7 dừng khi một bên đủ 4 thắng.
// Chạy: node work/tools/tests/t45d_cross_server.js
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");
const DB = PORTS.testDatabase();
const SCHEMA = process.env.T45D_SCHEMA || PORTS.schema("t45d");
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");
const LADDER = require(path.join(SERVER, "arena_ladder"));

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(68, "T45D_MOCK_PORT") });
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
  console.log("== t45d_cross_server: mock " + H.mockPort + " · schema " + SCHEMA + " ==");
  await H.prepare();
  await H.startMock();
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
      const r = await H.api.post("/api/characters/" + id + "/bag", { reason: "T45d: đủ 35 ninja", items: missing.map((hid) => ({ kind: "hero", ref_id: hid, delta: 1 })) });
      if (r.status !== 200) throw new Error("cấp ninja lỗi: " + JSON.stringify(r.body).slice(0, 200));
    };
    const adjust = require(path.join(SERVER, "../admin/api/adjust"));
    const mk = async (tag, sid) => {
      const user = "t45d_" + tag + "_" + stamp, pass = "pw" + stamp;
      const up = await signup(user, pass);
      const acc = { accountId: Number(up[0]), key: up[1], user, pass, sid };
      let s = await login(acc, sid);
      const id = s.playerId;
      await offline(s);
      await adjust.adjust(actx(aid, [id], { level: 70, stone: 100000, reason: "T45d: mở Liên server" }));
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

    // ---------- 1v1 ----------
    const ra = await rankIn(A.s, "CrossArenaInfo"), rb = await rankIn(B.s, "CrossArenaInfo");
    const atk = rb > ra ? B : A, def = rb > ra ? A : B;
    const atkRank0 = Math.max(ra, rb), defRank0 = Math.min(ra, rb);
    await offline(def.s);
    const t1 = Date.now();
    const f = await atk.s.ask("CrossArenaFight", [def.sid, def.id, 0, 0, "rq1", "WIN"]);
    const ms1 = Date.now() - t1;
    const d = D(f), r1 = rounds(d, 1);
    check(!errOf(f) && d.settled === true && d.isWin === 1 && r1.length === 1 && r1[0].arena_protocol === 2 && r1[0].seed === d.seed && Number(d.useZip) === 0, "1v1 THẮNG: settled, fightData1 đúng định dạng, không local_fight", JSON.stringify(errOf(f) || { s: d.settled, w: d.isWin }));
    check((await rankIn(atk.s, "CrossArenaInfo")) === defRank0, "1v1 thắng người hạng cao hơn: đổi hạng NGAY (" + atkRank0 + " → " + defRank0 + ")");
    const ha = await histOf(atk, "CrossArenaFightHistory");
    check(ha.length === 1 && Number(ha[0].is_atk_win) === 1 && Number(ha[0].id) === Number(d.note_id), "1v1: lịch sử bên công có 1 dòng thắng đúng note_id");
    const hi = D(await atk.s.ask("CrossArenaFightHistoryInfo", [Number(d.note_id), 1]));
    check(((hi.history || {}).fight_data || "").length > 100 && JSON.parse(hi.history.fight_data).seed === d.seed, "1v1: xem lại từ lịch sử trả đúng biên bản");
    def.s = await login(def, def.sid);
    const hd = await histOf(def, "CrossArenaFightHistory");
    check(hd.length === 1 && Number(hd[0].viewer_is_attacker) === 0 && (await rankIn(def.s, "CrossArenaInfo")) === atkRank0, "1v1: người bị đánh (offline, server khác) nhận dòng + bị đổi xuống hạng cũ của bên công");
    console.log("INFO  CrossArenaFight 1v1: " + ms1 + " ms (gồm nạp worker nếu trận đầu)");

    // THUA: giữ hạng
    await clearCd(atk, "CrossClearArenaFightCD");
    const rk = await rankIn(atk.s, "CrossArenaInfo");
    const t2 = Date.now();
    const L = await atk.s.ask("CrossArenaFight", [def.sid, def.id, 0, 0, "rq2", "LOSE"]);
    const ms2 = Date.now() - t2;
    check(!errOf(L) && D(L).isWin === 0 && D(L).settled === true && rounds(D(L), 1)[0].result === false, "1v1 THUA: isWin=0, biên bản result=false", JSON.stringify(errOf(L) || { w: D(L).isWin }));
    check((await rankIn(atk.s, "CrossArenaInfo")) === rk && (await histOf(atk, "CrossArenaFightHistory")).length === 2, "1v1 thua: giữ hạng, lịch sử +1");
    console.log("INFO  CrossArenaFight 1v1 (thua): " + ms2 + " ms");

    // ledger: ClearCd chen vào lúc 1v1 còn chờ worker
    await clearCd(atk, "CrossClearArenaFightCD");
    await sleep(600);
    const maxId = Number((await sql("SELECT COALESCE(MAX(id),0) m FROM ledger WHERE character_id = $1", [atk.id], SCHEMA))[0].m);
    const pf = atk.s.ask("CrossArenaFight", [def.sid, def.id, 0, 0, "rq3", "LOSE"]);
    const pc = atk.s.ask("CrossClearArenaFightCD", []);
    const [rf, rc] = await Promise.all([pf, pc]);
    await sleep(1200);
    const lrows = await sql("SELECT cmd, kind, before, after FROM ledger WHERE character_id = $1 AND id > $2 ORDER BY id", [atk.id, maxId], SCHEMA);
    const keys = lrows.map((x) => [x.cmd, x.kind, x.before, x.after].join("|"));
    check(!errOf(rf) && !errOf(rc) && new Set(keys).size === keys.length && lrows.filter((x) => x.kind === "stone").length === 1, "1v1 ledger: lệnh chen vào lúc chờ worker không ghi trùng", keys.join(" ; "));

    // hết lượt (5/ngày) ⇒ chặn
    let blocked = null;
    for (let i = 0; i < 4 && !blocked; i += 1) { await clearCd(atk, "CrossClearArenaFightCD"); const x = await atk.s.ask("CrossArenaFight", [def.sid, def.id, 0, 0, "rqx", "LOSE"]); if (errOf(x)) blocked = x; }
    check(blocked && errOf(blocked), "1v1 quá lượt/ngày bị chặn (luật cũ)", JSON.stringify(errOf(blocked) || "không bị chặn"));

    // ---------- 7v7 ----------
    const a7 = await rankIn(A.s, "CrossDarkArenaInfo"), b7 = await rankIn(B.s, "CrossDarkArenaInfo");
    const atk7 = b7 > a7 ? B : A, def7 = b7 > a7 ? A : B;
    const defRank7 = Math.min(a7, b7), atkRank7 = Math.max(a7, b7);
    atk7.s = atk7.s.closed ? await login(atk7, atk7.sid) : atk7.s;
    const t7 = Date.now();
    const W = await atk7.s.ask("CrossDarkArenaFight", [def7.sid, def7.id, 0, 0, "rq7", "WIN"]);
    const ms7 = Date.now() - t7;
    const dw = D(W), rw = rounds(dw, 7);
    check(!errOf(W) && dw.settled === true && dw.isWin === 1 && rw.length === 4 && rw.every((r) => r.result === true && r.arena_protocol === 2), "7v7 THẮNG ép 4-0: dừng ngay khi đủ 4 thắng (4 biên bản), settled", JSON.stringify(errOf(W) || { n: rw.length, w: dw.wins }));
    check(!dw.fightData5 && dw.rounds === 4, "7v7: ván sau khi đã quyết không mô phỏng (fightData5 rỗng)");
    check((await rankIn(atk7.s, "CrossDarkArenaInfo")) === defRank7, "7v7 thắng: đổi hạng NGAY (" + atkRank7 + " → " + defRank7 + ")");
    const h7 = await histOf(atk7, "CrossDarkArenaFightHistory");
    check(h7.length === 1 && Number(h7[0].is_atk_win) === 1 && Number(h7[0].id) === Number(dw.note_id), "7v7: lịch sử có 1 dòng thắng đúng note_id");
    let allRoundsOk = true;
    for (let i = 1; i <= 4; i += 1) {
      const hh = D(await atk7.s.ask("CrossDarkArenaFightHistoryInfo", [Number(dw.note_id), i]));
      let ok = false; try { ok = JSON.parse(hh.history.fight_data).bm === rw[i - 1].bm && JSON.parse(hh.history.fight_data).seed === rw[i - 1].seed; } catch (e) { /* */ }
      if (!ok) allRoundsOk = false;
    }
    check(allRoundsOk, "7v7: xem lại từng ván 1..4 từ lịch sử trả đúng biên bản ván đó");
    console.log("INFO  CrossDarkArenaFight 7v7 (4 ván): " + ms7 + " ms");
    await clearCd(atk7, "CrossClearDarkArenaFightCD");
    const rk7 = await rankIn(atk7.s, "CrossDarkArenaInfo");
    const t8 = Date.now();
    const L7 = await atk7.s.ask("CrossDarkArenaFight", [def7.sid, def7.id, 0, 0, "rq8", "LOSE"]);
    const ms8 = Date.now() - t8;
    const rl = rounds(D(L7), 7);
    check(!errOf(L7) && D(L7).isWin === 0 && rl.length === 4 && rl.every((r) => r.result === false), "7v7 THUA ép 0-4: dừng khi đối thủ đủ 4 thắng, isWin=0", JSON.stringify(errOf(L7) || { n: rl.length }));
    check((await rankIn(atk7.s, "CrossDarkArenaInfo")) === rk7, "7v7 thua: giữ hạng");
    console.log("INFO  CrossDarkArenaFight 7v7 (thua 0-4): " + ms8 + " ms");
    // tự nhiên: 4..7 ván, đúng 4 thắng cho bên thắng
    await clearCd(atk7, "CrossClearDarkArenaFightCD");
    const t9 = Date.now();
    const N7 = await atk7.s.ask("CrossDarkArenaFight", [def7.sid, def7.id]);
    const rn = rounds(D(N7), 7);
    const aw = rn.filter((r) => r.result).length, dwn = rn.length - aw;
    check(!errOf(N7) && rn.length >= 4 && rn.length <= 7 && Math.max(aw, dwn) === 4 && (D(N7).isWin === 1) === (aw === 4), "7v7 tự nhiên: " + rn.length + " ván, bên thắng đúng 4 ván, isWin khớp", JSON.stringify(errOf(N7) || { n: rn.length, aw }));
    console.log("INFO  CrossDarkArenaFight 7v7 (tự nhiên, " + rn.length + " ván): " + (Date.now() - t9) + " ms");
  } catch (e) {
    check(false, "test chạy hết (không throw)", e.stack ? e.stack.split("\n").slice(0, 4).join(" | ") : e.message);
  } finally {
    for (const acc of accounts) if (acc.s) { try { acc.s.close(); } catch (e) { /* */ } }
    await H.finish();
  }
  console.log("\nTỔNG: " + H.pass + " PASS / " + H.fail + " FAIL");
  process.exit(H.fail ? 1 : 0);
})();
