// T63 — Lôi Đài: bảng hạng CHUNG theo server (arena_ladder.makeStore 'dark_arena'), đối thủ người thật, đổi chỗ khi thắng,
// chuyển dữ liệu cũ (trùng hạng ⇒ lực chiến 3 đội thủ cao hơn giữ hạng, người kia xuống hạng TRỐNG kế tiếp), tích luỹ Xu Kage theo
// hạng CŨ khi bị đổi chỗ (kể cả offline), khung Quán quân chỉ cho đúng người hạng 1 chung lúc chốt.
// Chạy: node work/tools/tests/t63_dark_shared_ladder.js  (đối chứng âm: chạy trong worktree của HEAD cũ — phải đỏ)
const path = require("path");
const http = require("http");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = process.env.T63_SCHEMA || PORTS.schema("t63");
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(63, "T63_MOCK_PORT") });
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const check = (ok, msg, detail) => H.check(msg, !!ok, detail);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });
const get = (p) => new Promise((res) => http.get({ host: "127.0.0.1", port: H.mockPort, path: p }, (r) => {
  let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => res(r.statusCode));
}).on("error", () => res(0)));
const tick = async (e) => { const c = await get("/__tick?now=" + Math.floor(e)); await sleep(700); return c; };
const rec = (seed, isWin, tag) => JSON.stringify({ bm: "client_" + tag, result: !!isWin, seed: Number(seed), arena_protocol: 2, maxframetime: 160, pad: "x".repeat(200) });
const wsUrl = () => "ws://127.0.0.1:" + H.mockPort + "/rpc?sid=1";
async function login(acc) {
  const s = await WSC.connect(wsUrl(), { defaultTimeoutMs: 30000 });
  const r = await s.ask("Login", [acc.accountId, acc.key, 0]);
  s.playerId = Number(D(r).player_id) || 0;
  if (!s.playerId) throw new Error("Login lỗi: " + JSON.stringify(errOf(r) || r).slice(0, 160));
  await s.ask("PlayerInfo", []);
  return s;
}
async function offline(s) {
  s.close();
  for (let i = 0; i < 120; i += 1) {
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
const hist = (s) => s.ask("DarkArenaFightHistory", []).then((r) => D(r).history || []);
const kindOf = (m) => { try { return String(JSON.parse(m.params || "{}").kind || ""); } catch (e) { return ""; } };
const champ = async (s) => (D(await s.ask("MessageInfo", [])).messages || []).filter((m) => kindOf(m).startsWith("champion_frame_dark_"));
const rankOfMe = async (s) => Number((D(await s.ask("DarkArenaInfo", [])).rank || {}).rank) || 0;
const board = async (s) => (D(await s.ask("DarkArenaRank", [])).ranks || []);

(async () => {
  console.log("== t63_dark_shared_ladder: mock " + H.mockPort + " · schema " + SCHEMA + " ==");
  await H.prepare();
  await H.startMock({ BATTLE_SYNC_REPLY: "0", BATTLE_CLIENT_WAIT_MS: "2500", MOCK_DARK_HOUR: "15" });
  const accs = [];
  try {
    const stamp = Date.now();
    const aid = Number((await sql("SELECT id FROM admin_users ORDER BY id LIMIT 1", [], SCHEMA))[0].id) || 0;
    const adjust = require(path.join(SERVER, "../admin/api/adjust"));
    const DA = require(path.join(SERVER, "dark_arena"));
    const HEROES = require(path.join(SERVER, "state")).CONFIG.hero.slice(0, 35).map((h) => Number(h.id));
    await H.startAdmin(); await H.loginAdmin();
    const mk = async (tag) => {
      const user = "t63_" + tag + "_" + stamp, pass = "pw" + stamp;
      const up = await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) })).json();
      const acc = { accountId: Number(up[0]), key: up[1], user, pass, tag };
      let s = await login(acc); const id = s.playerId; await offline(s);
      await adjust.adjust(actx(aid, [id], { level: 70, stone: 100000, reason: "T63" })); await waitPending(id);
      const have = new Set((await sql("SELECT hero_id FROM character_heroes WHERE character_id = $1", [id], SCHEMA)).map((x) => Number(x.hero_id)));
      const r = await H.api.post("/api/characters/" + id + "/bag", { reason: "T63 ninja", items: HEROES.filter((hid) => !have.has(hid)).map((hid) => ({ kind: "hero", ref_id: hid, delta: 1 })) });
      if (r.status !== 200) throw new Error("cấp ninja lỗi " + r.status);
      await waitPending(id);
      acc.s = await login(acc); acc.id = id; accs.push(acc); return acc;
    };
    const g5 = (i) => HEROES.slice(i * 5, i * 5 + 5).join(",");
    const lineups = async (x, strong) => {
      const d = strong ? [g5(0), g5(1), g5(2)] : [String(HEROES[10]), String(HEROES[11]), String(HEROES[12])];
      await x.s.ask("SetDarkArenaLineup", [2].concat(d));
      await x.s.ask("SetDarkArenaLineup", [1, g5(3), g5(4), g5(5)]);
    };
    const A = await mk("a"), B = await mk("b"), C = await mk("c"), Dd = await mk("d"), E = await mk("e");
    await lineups(A, true); await lineups(B, false); await lineups(C, true); await lineups(Dd, true); await lineups(E, true);

    // ===== DỮ LIỆU CŨ: A và B cùng hạng 1 (lúc thấy hạng riêng từng người); B lastAccrue 3 ngày trước =====
    for (const x of [A, B, C, Dd, E]) await offline(x.s);
    const nowS = Math.floor(Date.now() / 1000);
    const lastB = nowS - 3 * 86400;
    for (const [x, la] of [[A, nowS - 3600], [B, lastB]]) {
      await sql("UPDATE characters SET data = jsonb_set(data, '{misc,darkArena}', $2::jsonb) WHERE id = $1",
        [x.id, JSON.stringify({ rank: 1, fightCount: 0, totalPoint: 0, lastAccrue: la })], SCHEMA);
    }
    await sql("DELETE FROM server_state WHERE name = 'dark_arena'", [], SCHEMA);
    await H.stopMock();
    await H.startMock({ BATTLE_SYNC_REPLY: "0", BATTLE_CLIENT_WAIT_MS: "2500", MOCK_DARK_HOUR: "15" });
    for (const x of accs) { const si = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([x.user, x.pass]) })).json(); x.accountId = Number(si[0]); x.key = si[1]; }
    A.s = await login(A); C.s = await login(C); Dd.s = await login(Dd); E.s = await login(E);
    const ra = await rankOfMe(A.s);
    check(ra === 1, "(migrate) A (lực chiến đội thủ cao) giữ hạng 1", ra);
    B.s = await login(B);
    const rb = await rankOfMe(B.s);
    check(rb === 2, "(migrate) B (cùng hạng 1 cũ, yếu hơn) xuống hạng TRỐNG kế tiếp = 2", rb);
    const rc = await rankOfMe(C.s), rd = await rankOfMe(Dd.s), re = await rankOfMe(E.s);
    check([rc, rd, re].every((r) => r >= 101 && r <= 200) && new Set([ra, rb, rc, rd, re]).size === 5, "(migrate) người chưa vào Lôi Đài: hạng khởi đầu 101–200, TRỐNG, không trùng ai", [rc, rd, re].join(","));
    const dup = (await sql("SELECT count(*)::int AS n FROM server_state WHERE name = 'dark_arena'", [], SCHEMA))[0].n;
    await sleep(500);
    check(dup === 1, "(migrate) bảng chung lưu DB (server_state dark_arena)", dup);

    // ===== BXH + thông tin người thật =====
    const bA = await board(A.s), bC = await board(C.s);
    const real = (b) => b.filter((x) => Number(x.fighter_id) < 800000).map((x) => x.fighter_id + ":" + x.rank).sort().join(",");
    check(real(bA).includes(A.id + ":1") && real(bA).includes(B.id + ":2") && real(bA) === real(bC.filter((x) => x.rank <= 50)) || (real(bA.filter((x) => x.rank <= 50)) === real(bC.filter((x) => x.rank <= 50))),
      "(BXH) 2 người thấy CÙNG danh sách người thật ở top 50", real(bA) + " | " + real(bC));
    check(bA.filter((x) => x.rank === 1).length === 1, "(BXH) chỉ MỘT dòng hạng 1", bA.filter((x) => x.rank === 1).length);
    check(bC.some((x) => Number(x.fighter_id) === C.id) && bC.some((x) => Number(x.fighter_id) === A.id), "(BXH) C thấy A (người thật hạng 1) + dòng của mình");
    const info = await C.s.ask("PlayerDarkArenaInfo", [B.id]);
    check(!errOf(info) && D(info).def_heros_1 && Number(D(info).player_id) === B.id && Number(D(info).rank) === 2, "(foe) bấm người thật trong BXH ⇒ có thông tin 3 đội thủ (B offline? online)", JSON.stringify(errOf(info) || D(info)).slice(0, 120));
    await offline(B.s);
    const info2 = await C.s.ask("PlayerDarkArenaInfo", [B.id]);
    check(!errOf(info2) && D(info2).def_heros_1 && Number(D(info2).player_id) === B.id, "(foe) B OFFLINE vẫn xem được thẻ đội thủ", JSON.stringify(errOf(info2) || {}).slice(0, 100));
    const mfs = D(await C.s.ask("MatcDarkhFighters", []));
    check(Object.keys(mfs).length === 3, "(match) 3 đối thủ", Object.keys(mfs).length);

    // ===== C (hạng ~150) THẮNG B (hạng 2, OFFLINE) ⇒ đổi chỗ =====
    const fightWin = async (att, foeId, tag) => {
      await att.s.ask("ClearDarkArenaFightCD", []);
      const f = await att.s.ask("DarkArenaFight", [foeId, "WIN", "rq" + tag]);
      if (errOf(f)) throw new Error("DarkArenaFight " + JSON.stringify(errOf(f)));
      const dd = D(f);
      return att.s.ask("ArenaFightReport", [foeId, 1, "1,1,1", dd.seeds.join(","), rec(dd.seeds[0], true, tag + "1"), rec(dd.seeds[1], true, tag + "2"), rec(dd.seeds[2], true, tag + "3")], 30000);
    };
    const tSwap0 = Math.floor(Date.now() / 1000);
    const rp = await fightWin(C, B.id, "c");
    const tSwap1 = Math.floor(Date.now() / 1000);
    check(!errOf(rp) && D(rp).isWin === 1, "(swap) C thắng B (người thật offline)", JSON.stringify(errOf(rp) || D(rp)).slice(0, 120));
    const rc2 = await rankOfMe(C.s);
    check(rc2 === 2, "(swap) C lên hạng 2 (chỗ của B)", rc2);
    const hc = await hist(C.s);
    check(hc.length >= 1 && Number(hc[0].is_atk_win) === 1 && Number(hc[0].rank_change) === rc - 2, "(swap) lịch sử C: thắng, rank_change = " + (rc - 2), JSON.stringify(hc[0] || {}).slice(0, 100));
    B.s = await login(B);
    const rb2 = await rankOfMe(B.s);
    check(rb2 === rc, "(swap) B (offline lúc bị đánh) xuống đúng hạng cũ của C = " + rc, rb2);
    const hb = await hist(B.s);
    check(hb.length >= 1 && Number(hb[0].viewer_is_attacker) === 0 && Number(hb[0].is_atk_win) === 1, "(swap) B có dòng lịch sử bị thua", JSON.stringify(hb[0] || {}).slice(0, 120));
    const bi = hb[0] ? D(await B.s.ask("DarkArenaFightHistoryInfo", [hb[0].id, 1])).history : null;
    let bm = ""; try { bm = JSON.parse(bi.fight_data).bm; } catch (e) { /* */ }
    check(bm === "client_c1", "(swap) B xem lại được ván 1 (biên bản của trận)", bm);

    // ===== Xu Kage: B tích 3 ngày theo hạng CŨ (2), không theo hạng mới =====
    const tp = Number(D(await B.s.ask("DarkArenaInfo", [])).total_point) || 0;
    const lo = DA.windowHours(lastB, tSwap0) * DA.hourRate(2), hi = DA.windowHours(lastB, tSwap1 + 2) * DA.hourRate(2) + 3 * DA.hourRate(rc);
    const naive = DA.windowHours(lastB, Math.floor(Date.now() / 1000)) * DA.hourRate(rc);
    check(DA.hourRate(2) !== DA.hourRate(rc) && tp >= lo && tp <= hi && tp !== naive && tp > naive, "(accrue) B offline bị đổi chỗ: điểm = phần cũ theo hạng 2 (" + lo + ".." + hi + "), không theo hạng mới (" + naive + ")", tp);
    const tp2 = Number(D(await B.s.ask("DarkArenaInfo", [])).total_point) || 0;
    check(tp2 === tp, "(accrue) mở lại màn không cộng thêm/không cộng đôi phần chốt", tp + " → " + tp2);

    // ===== 2 trận chốt CÙNG LÚC cùng đánh người giữ hạng 2 (C) =====
    const rd0 = await rankOfMe(Dd.s), re0 = await rankOfMe(E.s);
    const [r1, r2] = await Promise.all([fightWin(Dd, C.id, "d"), fightWin(E, C.id, "e")]);
    await sleep(1500);
    const st = (await sql("SELECT data FROM server_state WHERE name = 'dark_arena'", [], SCHEMA))[0].data;
    const owners = Object.values(st.byRank || {}).map(Number);
    check(!errOf(r1) && !errOf(r2), "(concurrent) cả 2 báo cáo được nhận", JSON.stringify([errOf(r1), errOf(r2)]).slice(0, 120));
    check(new Set(owners).size === owners.length, "(concurrent) mỗi hạng đúng 1 người, mỗi người đúng 1 hạng", JSON.stringify(st.byRank).slice(0, 160));
    const ranks = [await rankOfMe(A.s), await rankOfMe(B.s), await rankOfMe(C.s), await rankOfMe(Dd.s), await rankOfMe(E.s)];
    check(new Set(ranks).size === 5 && ranks.filter((r) => r === 2).length === 1 && ranks[0] === 1, "(concurrent) 5 người 5 hạng khác nhau, hạng 1 vẫn là A, hạng 2 có 1 người", ranks.join(","));

    // ===== 21:00: chỉ MỘT người hạng 1 chung nhận khung Quán quân =====
    await tick(nowS); await tick(nowS + 86400);
    const n = [];
    for (const x of [A, B, C, Dd, E]) n.push((await champ(x.s)).length);
    check(n[0] === 1 && n.reduce((a, b) => a + b, 0) === 1, "(21:00) chỉ người hạng 1 chung (A) nhận thư khung 40", n.join(","));
  } catch (e) {
    check(false, "test chạy hết (không throw)", e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e.message);
  } finally {
    for (const a of accs) { try { if (a.s) a.s.close(); } catch (e) { /* */ } }
    await H.finish();
  }
  console.log("\nTỔNG: " + H.pass + " PASS / " + H.fail + " FAIL");
  process.exit(H.fail ? 1 : 0);
})();
