// T61 — luật 9/11: (1) dòng lịch sử thắng/thua của người đánh KHỚP trận họ vừa xem (kết quả CLIENT báo thắng cuộc);
// (2) người bị đánh LUÔN xem lại được trận từ dòng lịch sử của họ (online/offline).
// Hybrid (BATTLE_SYNC_REPLY=0): job nền chỉ GIỮ kết quả, chốt theo ArenaFightReport hợp lệ; không báo ⇒ chốt theo server sau hạn chờ
// (rút ngắn bằng BATTLE_CLIENT_WAIT_MS), hoặc khi socket người đánh đóng, hoặc khi đánh trận mới cùng loại.
// Ca: Đấu trường (xem hết thắng/server thua · thoát không báo · rớt socket · đánh trận mới ngay · B offline), Liên server 1v1, Lôi Đài.
// Chạy: node work/tools/tests/t61_arena_client_truth.js  (đối chứng âm: chạy file này trong worktree của HEAD cũ — phải đỏ)
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = process.env.T61_SCHEMA || PORTS.schema("t61");
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");
const WAIT_MS = 4000;
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(78, "T61_MOCK_PORT") });
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const check = (ok, msg, detail) => H.check(msg, !!ok, detail);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });
const wsUrl = (sid) => "ws://127.0.0.1:" + H.mockPort + "/rpc?sid=" + sid;
// Biên bản "của client" đúng dạng arena_replay.validRecord, có dấu riêng (tag) để phân biệt với biên bản server.
const rec = (seed, isWin, tag) => JSON.stringify({ bm: "client_" + tag, result: !!isWin, seed: Number(seed), arena_protocol: 2, maxframetime: 160, pad: "x".repeat(200) });
async function login(acc, sid) {
  const s = await WSC.connect(wsUrl(sid || acc.sid), { defaultTimeoutMs: 30000 });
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
const hist = (s, cmd) => s.ask(cmd || "ArenaFightHistory", []).then((r) => D(r).history || []);
async function waitHist(s, cmd, n, ms) {
  const t = Date.now();
  while (Date.now() - t < ms) { if ((await hist(s, cmd)).length >= n) return Date.now() - t; await sleep(200); }
  return -1;
}
// Biên bản xem lại từ dòng lịch sử (GetChatFightData cho Đấu trường; *HistoryInfo cho Liên server/Lôi Đài).
async function bmOf(s, id, how) {
  const r = how === "cross" ? await s.ask("CrossArenaFightHistoryInfo", [id, 1]) : how === "dark" ? await s.ask("DarkArenaFightHistoryInfo", [id, 1]) : await s.ask("GetChatFightData", [id]);
  const h = D(r).history;
  try { return JSON.parse(h.fight_data).bm; } catch (e) { return ""; }
}

(async () => {
  console.log("== t61_arena_client_truth: mock " + H.mockPort + " · schema " + SCHEMA + " ==");
  await H.prepare();
  await H.startMock({ BATTLE_SYNC_REPLY: "0", BATTLE_CLIENT_WAIT_MS: String(WAIT_MS), MOCK_DARK_HOUR: "15" });
  const accs = [];
  try {
    const stamp = Date.now();
    const aid = Number((await sql("SELECT id FROM admin_users ORDER BY id LIMIT 1", [], SCHEMA))[0].id) || 0;
    const adjust = require(path.join(SERVER, "../admin/api/adjust"));
    const HEROES = require(path.join(SERVER, "state")).CONFIG.hero.slice(0, 35).map((h) => Number(h.id));
    await H.startAdmin(); await H.loginAdmin();
    const mk = async (tag, sid) => {
      const user = "t61_" + tag + "_" + stamp, pass = "pw" + stamp;
      const up = await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) })).json();
      const acc = { accountId: Number(up[0]), key: up[1], user, sid };
      let s = await login(acc, sid); const id = s.playerId; await offline(s);
      await adjust.adjust(actx(aid, [id], { level: 70, stone: 100000, reason: "T61" })); await waitPending(id);
      const have = new Set((await sql("SELECT hero_id FROM character_heroes WHERE character_id = $1", [id], SCHEMA)).map((x) => Number(x.hero_id)));
      const r = await H.api.post("/api/characters/" + id + "/bag", { reason: "T61 ninja", items: HEROES.filter((hid) => !have.has(hid)).map((hid) => ({ kind: "hero", ref_id: hid, delta: 1 })) });
      if (r.status !== 200) throw new Error("cấp ninja lỗi " + r.status + " " + JSON.stringify(r.body).slice(0, 200));
      await waitPending(id);
      acc.s = await login(acc, sid); acc.id = id; accs.push(acc); return acc;
    };
    const A = await mk("a", 1), B = await mk("b", 1), C = await mk("c", 2);
    const g5 = (i) => HEROES.slice(i * 5, i * 5 + 5).join(",");
    for (const x of [A, B]) await x.s.ask("SetArenaLineup", [2, g5(0), g5(1), g5(2)]).catch(() => {});
    for (const x of [A, C]) {
      await x.s.ask("CrossSetArenaLineup", [2, g5(0), g5(1), ""]);
      for (const t of [2, 1]) await x.s.ask("CrossSetDarkArenaLineup", [t].concat([0, 1, 2, 3, 4, 5, 6].map(g5)));
    }
    await A.s.ask("SetDarkArenaLineup", [2, g5(0), g5(1), g5(2)]); await A.s.ask("SetDarkArenaLineup", [1, g5(0), g5(1), g5(2)]);

    // ===================== ĐẤU TRƯỜNG: A đánh B =====================
    for (const x of [B, A]) await x.s.ask("ArenaInfo", []);
    const fight = async (att, def, force) => {
      await att.s.ask("ClearArenaFightCD", []);
      await att.s.ask("PlayerArenaInfo", [def.id]);
      const f = await att.s.ask("ArenaFight", [def.id, "FIGHT_SCENE", "", 2, "rq" + Date.now(), force]);
      if (errOf(f)) throw new Error("ArenaFight lỗi " + JSON.stringify(errOf(f)));
      return D(f);
    };
    // ca 1: XEM HẾT, client THẮNG trong khi server mô phỏng THUA, B ONLINE
    let n0 = (await hist(A.s)).length;
    let d = await fight(A, B, "LOSE");
    check(d.local_fight && d.server_settle, "(arena 1) reply local_fight + server_settle");
    let rp = await A.s.ask("ArenaFightReport", [B.id, 1, d.seed, rec(d.seed, true, "a1")], 30000);
    check(!errOf(rp) && D(rp).isWin === 1 && D(rp).replay === 1 && Number(D(rp).note_id) > 0, "(arena 1) reply báo cáo: isWin=1 (kết quả CLIENT), replay=1, note_id", JSON.stringify(errOf(rp) || D(rp)));
    let ha = await hist(A.s);
    check(ha.length === n0 + 1 && Number(ha[0].is_atk_win) === 1 && Number(ha[0].id) === Number(D(rp).note_id), "(arena 1) lịch sử A: dòng mới THẮNG, đúng note_id (khớp trận vừa xem)", JSON.stringify(ha[0]).slice(0, 120));
    check((await bmOf(A.s, ha[0].id)) === "client_a1", "(arena 1) A xem lại = biên bản CLIENT");
    let hb = await hist(B.s);
    check(hb.length >= 1 && Number(hb[0].is_atk_win) === 1 && Number(hb[0].viewer_is_attacker) === 0, "(arena 1) lịch sử B (online): bị thua theo kết quả client", JSON.stringify(hb[0]).slice(0, 120));
    check(hb.length >= 1 && (await bmOf(B.s, hb[0].id)) === "client_a1", "(arena 1) B (online) xem lại = biên bản CLIENT");
    await sleep(WAIT_MS + 1500);
    check((await hist(A.s)).length === n0 + 1, "(arena 1) hết hạn chờ KHÔNG chốt lần 2");

    // ca 2: THOÁT không báo (server THẮNG), B OFFLINE ⇒ chốt theo server sau hạn chờ, không chốt ngay
    await offline(B.s);
    n0 = (await hist(A.s)).length;
    const t2 = Date.now();
    d = await fight(A, B, "WIN");
    // T66: mở lịch sử = đã rời trận ⇒ KHÔNG đọc lịch sử trong lúc chờ (sẽ chốt ngay); chờ hết hạn rồi mới đọc.
    await sleep(WAIT_MS + 1500);
    const w2 = (await hist(A.s)).length === n0 + 1 ? 0 : -1;
    ha = await hist(A.s);
    check(w2 >= 0 && Number(ha[0].is_atk_win) === 1 && Date.now() - t2 >= WAIT_MS, "(arena 2) hết hạn chờ ⇒ chốt theo SERVER (thắng)", "sau " + (Date.now() - t2) + " ms");
    check(w2 >= 0 && (await bmOf(A.s, ha[0].id)).indexOf("client_") !== 0 && (await bmOf(A.s, ha[0].id)) !== "", "(arena 2) A xem lại được biên bản server");
    B.s = await login(B, 1);
    await B.s.ask("ArenaInfo", []);
    hb = await hist(B.s);
    check(hb.length >= 2 && Number(hb[0].viewer_is_attacker) === 0 && (await bmOf(B.s, hb[0].id)) !== "", "(arena 2) B (OFFLINE lúc bị đánh) xem lại được", "n=" + hb.length);

    // ca 3: RỚT SOCKET (server THUA) ⇒ chốt theo server NGAY khi socket đóng (không đợi hạn chờ)
    n0 = (await hist(A.s)).length;
    d = await fight(A, B, "LOSE");
    const t3 = Date.now();
    await offline(A.s);
    A.s = await login(A, 1);
    ha = await hist(A.s);
    check(ha.length === n0 + 1 && Number(ha[0].is_atk_win) === 0, "(arena 3) rớt socket ⇒ chốt theo server (thua) vào lịch sử", "n=" + ha.length + " sau " + (Date.now() - t3) + " ms");
    check(Date.now() - t3 < WAIT_MS + 3000, "(arena 3) chốt trước hạn chờ (do socket đóng)");
    // báo muộn sau khi server đã chốt: không chốt lần 2
    const late = await A.s.ask("ArenaFightReport", [B.id, 1, d.seed, rec(d.seed, true, "late")], 30000);
    check((await hist(A.s)).length === n0 + 1, "(arena 3) báo muộn không chốt lần 2", JSON.stringify(errOf(late) || D(late)).slice(0, 100));

    // ca 4: ĐÁNH TRẬN MỚI NGAY (không báo trận trước) ⇒ trận trước chốt theo server trước
    n0 = (await hist(A.s)).length;
    await fight(A, B, "WIN");
    await fight(A, B, "LOSE");
    const w4 = await waitHist(A.s, "ArenaFightHistory", n0 + 1, 8000);
    check(w4 >= 0 && w4 < WAIT_MS, "(arena 4) trận mới ⇒ trận trước chốt ngay (không đợi hạn chờ)", "sau " + w4 + " ms");
    const w4b = await waitHist(A.s, "ArenaFightHistory", n0 + 2, 20000);
    ha = await hist(A.s);
    check(w4b >= 0 && ha.length === n0 + 2 && Number(ha[1].is_atk_win) === 1 && Number(ha[0].is_atk_win) === 0, "(arena 4) đủ 2 dòng đúng thứ tự (WIN rồi LOSE), không mất lượt", ha.slice(0, 2).map((x) => x.is_atk_win).join(","));

    // ===================== LIÊN SERVER 1v1: A (sv1) đánh C (sv2, offline) =====================
    for (const x of [C, A]) await x.s.ask("CrossArenaInfo", []);
    await offline(C.s);
    const cn0 = (await hist(A.s, "CrossArenaFightHistory")).length;
    await A.s.ask("CrossClearArenaFightCD", []);
    const cf = await A.s.ask("CrossArenaFight", [C.sid, C.id, 0, 0, "rqc", "LOSE"]);
    const cd = D(cf);
    check(!errOf(cf) && cd.local_fight && cd.server_settle, "(cross) reply local_fight + server_settle", JSON.stringify(errOf(cf) || {}).slice(0, 100));
    const cr = await A.s.ask("ArenaFightReport", [C.id, 1, cd.seed, rec(cd.seed, true, "c1")], 30000);
    check(!errOf(cr) && D(cr).isWin === 1 && D(cr).replay === 1, "(cross) reply báo cáo = kết quả CLIENT (thắng), replay=1", JSON.stringify(errOf(cr) || D(cr)).slice(0, 120));
    const ch = await hist(A.s, "CrossArenaFightHistory");
    check(ch.length === cn0 + 1 && Number(ch[0].is_atk_win) === 1 && (await bmOf(A.s, ch[0].id, "cross")) === "client_c1", "(cross) lịch sử A thắng + xem lại = biên bản client");
    C.s = await login(C, 2);
    const chc = await hist(C.s, "CrossArenaFightHistory");
    check(chc.length >= 1 && Number(chc[0].viewer_is_attacker) === 0 && Number(chc[0].is_atk_win) === 1 && (await bmOf(C.s, chc[0].id, "cross")) === "client_c1", "(cross) C (offline lúc bị đánh) bị thua + xem lại = biên bản client", chc[0] ? JSON.stringify(chc[0]).slice(0, 200) + " bm=" + (await bmOf(C.s, chc[0].id, "cross")) + " A=" + A.id + " C=" + C.id + " def_id=" + chc[0].def_id : "no rows");

    // ===================== LÔI ĐÀI: A đánh NPC, client THẮNG 3 ván, server THUA =====================
    const foes = D(await A.s.ask("MatcDarkhFighters", []));
    const foe = foes["1"] || Object.values(foes)[0];
    const fid = Number(foe.player_id);
    await A.s.ask("ClearDarkArenaFightCD", []);
    await A.s.ask("PlayerDarkArenaInfo", [fid]);
    const dn0 = (await hist(A.s, "DarkArenaFightHistory")).length;
    const df = await A.s.ask("DarkArenaFight", [fid, "LOSE", "rqd"]);
    const dd = D(df);
    check(!errOf(df) && dd.local_fight && dd.server_settle && Array.isArray(dd.seeds) && dd.seeds.length === 3, "(dark) reply local_fight + server_settle + 3 seed", JSON.stringify(errOf(df) || {}).slice(0, 100));
    const dr = await A.s.ask("ArenaFightReport", [fid, 1, "1,1,1", dd.seeds.join(","), rec(dd.seeds[0], true, "d1"), rec(dd.seeds[1], true, "d2"), rec(dd.seeds[2], true, "d3")], 30000);
    check(!errOf(dr) && D(dr).isWin === 1 && Number(D(dr).replay) === 3, "(dark) reply báo cáo = kết quả CLIENT (thắng), 3 biên bản", JSON.stringify(errOf(dr) || D(dr)).slice(0, 120));
    const dh = await hist(A.s, "DarkArenaFightHistory");
    check(dh.length === dn0 + 1 && Number(dh[0].is_atk_win) === 1 && (await bmOf(A.s, dh[0].id, "dark")) === "client_d1", "(dark) lịch sử A thắng + xem lại ván 1 = biên bản client");
    // ===================== T66: mở màn/lịch sử/ArenaFightQuit = đã rời trận ⇒ chốt theo server NGAY =====================
    {
      const E6 = await mk("e", 1);                       // người đánh mới: lượt đấu trường của A đã hết (5/ngày)
      await E6.s.ask("SetArenaLineup", [2, g5(0), g5(1), g5(2)]).catch(() => {});
      await E6.s.ask("ArenaInfo", []);
      // (a) mở lịch sử ngay sau trận, không báo cáo ⇒ có dòng mới
      const t0 = (await hist(E6.s)).length;
      const f66 = await fight(E6, B, "WIN");
      check(!errOf(f66) && f66.local_fight && f66.server_settle, "(T66 arena) reply local_fight + server_settle");
      const h66 = await hist(E6.s);
      check(h66.length === t0 + 1, "(T66 arena) mở lịch sử ngay sau trận (không báo cáo) đã có dòng mới", "n=" + h66.length + " n0=" + t0);
      check(h66.length > 0 && !!(await bmOf(E6.s, h66[0].id, "server")), "(T66 arena) dòng mới có biên bản để xem lại");
      // (b) ArenaFightQuit (client thoát) ⇒ trả kết quả đã chốt; lịch sử A VÀ B (online) có dòng ngay
      const bn = (await hist(B.s)).length;
      const f66b = await fight(E6, B, "LOSE");
      check(!errOf(f66b) && f66b.server_settle, "(T66 quit) trận thứ 2 mở");
      const q66 = await E6.s.ask("ArenaFightQuit", [B.id]);
      check(!errOf(q66) && D(q66).isWin === 0 && D(q66).note_id > 0, "(T66 quit) ArenaFightQuit trả kết quả đã chốt (thua)", JSON.stringify(errOf(q66) || D(q66)).slice(0, 120));
      check((await hist(E6.s)).length === t0 + 2, "(T66 quit) lịch sử người đánh có dòng ngay sau Quit");
      check((await hist(B.s)).length === bn + 1, "(T66 quit) lịch sử người bị đánh (B online) có dòng ngay sau Quit");
      const q0 = await E6.s.ask("ArenaFightQuit", [B.id]);
      check(!errOf(q0) && Object.keys(D(q0)).length === 0 || D(q0).isWin === 0, "(T66 quit) Quit thứ 2 không chốt lần 2 (không lỗi)");
      // (c) Lôi Đài: đánh rồi Quit ⇒ lịch sử ngay
      const fo66 = D(await A.s.ask("MatcDarkhFighters", []));
      const fid66 = Number((fo66["1"] || Object.values(fo66)[0]).player_id);
      await A.s.ask("ClearDarkArenaFightCD", []);
      await A.s.ask("PlayerDarkArenaInfo", [fid66]);
      const dn66 = (await hist(A.s, "DarkArenaFightHistory")).length;
      const df66 = await A.s.ask("DarkArenaFight", [fid66, "WIN", "rqd66"]);
      check(!errOf(df66) && D(df66).local_fight, "(T66 dark) trận Lôi Đài mở", JSON.stringify(errOf(df66) || {}).slice(0, 100));
      const dq66 = await A.s.ask("ArenaFightQuit", [fid66]);
      check(!errOf(dq66) && D(dq66).isWin === 1, "(T66 dark) ArenaFightQuit trả kết quả Lôi Đài (thắng)", JSON.stringify(errOf(dq66) || D(dq66)).slice(0, 120));
      const dh66 = await hist(A.s, "DarkArenaFightHistory");
      check(dh66.length === dn66 + 1, "(T66 dark) lịch sử Lôi Đài có dòng ngay sau Quit", "n=" + dh66.length + " n0=" + dn66);
    }
  } catch (e) {
    check(false, "test chạy hết (không throw)", e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e.message);
  } finally {
    for (const a of accs) { try { if (a.s) a.s.close(); } catch (e) { /* */ } }
    await H.finish();
  }
  console.log("\nTỔNG: " + H.pass + " PASS / " + H.fail + " FAIL");
  process.exit(H.fail ? 1 : 0);
})();
