// T65 — dựng thẻ đội thủ lúc khởi động cho người giữ hạng chưa có thẻ (dữ liệu trước T64): sau backfill người offline
// hiện ĐÚNG đội của họ (không NPC) ở Đấu trường / Lôi Đài / Liên server. Đối chứng âm: bản 2110f653 không có card_backfill ⇒ đỏ.
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = process.env.T65_SCHEMA || PORTS.schema("t65");
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
process.env.MOCK_TEST = "1";
process.env.MOCK_PORT = String(PORTS.mockPort(65, "T65_MOCK_PORT"));
const { Harness, sql, SERVER } = require("../t7b_harness");
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(65, "T65_MOCK_PORT") });
let fails = 0;
const check = (ok, msg, d) => { console.log((ok ? "PASS  " : "FAIL  ") + msg + (ok || d === undefined ? "" : "  -> " + JSON.stringify(d).slice(0, 300))); if (!ok) fails += 1; };
const R = (m) => require(path.join(SERVER, m));
let S, persist, characters, accounts, LADDER, DL, DA, ZZ, CROSS, SNAP, uniq = 0;
const cur = (st) => { S.setState(st); global.__player = st.attr; global.__server_id = 1; };
async function mk(tag, n) {
  const user = "t65_" + tag + "_" + Date.now() + "_" + (uniq += 1);
  await accounts.signup(user, "pw12345");
  const acc = await sql("SELECT id FROM accounts WHERE username = $1", [user], SCHEMA);
  const { state } = await characters.getOrCreate(Number(acc[0].id), 1, user);
  cur(state);
  for (const h of S.CONFIG.hero.slice(0, n || 12)) S.addHero(Number(h.id));
  state.attr.team_lv = 80;
  S.registerOnline(state); persist.track(state);
  await persist.markDirty(state, "T65setup", []); await persist.flush();
  return { id: Number(state.player.id), st: state };
}
async function offline(p) { await persist.markDirty(p.st, "T65exit", []); await persist.flush(); S.releaseOnline(p.st); persist.untrack(p.st); }
const lvKey = () => String(CROSS.levelOf(80));
(async () => {
  console.log("== t65_card_backfill: schema " + SCHEMA + " ==");
  await H.prepare();
  S = R("state"); persist = R("db/persist"); characters = R("db/characters"); accounts = R("db/accounts");
  LADDER = R("arena_ladder"); DL = LADDER.dark; DA = R("dark_arena"); ZZ = R("handlers/zz_arena"); CROSS = R("cross_arena"); SNAP = R("hero_snapshot");
  require(path.join(SERVER, "index.js"));
  await LADDER.ensureLoaded(1); await DA.loadLadder(1); await CROSS.ensureLoaded();
  try {
    let BF = null; try { BF = R("card_backfill"); } catch (e) { /* bản trước T65 */ }
    const N = Number(process.env.T65_N) || 3;
    const people = [];
    for (let i = 0; i < N; i += 1) {
      const A = await mk("a" + i, i === 0 ? 12 : 3);
      let ra = 4000 + i; while (LADDER.holder(ra, 1) || (CROSS.data().boards["1v1"][lvKey()] || { byRank: {} }).byRank[ra]) ra += 1;
      let rd = 4000 + i; while (DL.holder(rd, 1)) rd += 1;
      LADDER.setRank(A.id, ra, 1); DL.setRank(A.id, rd, 1);
      cur(A.st); A.st.arena.rank = ra; A.st.misc.darkArena = Object.assign(A.st.misc.darkArena || {}, { rank: rd });
      const cb = CROSS.data().boards["1v1"][lvKey()] || (CROSS.data().boards["1v1"][lvKey()] = { byRank: {}, cards: {} });
      cb.byRank[ra] = A.id;
      { const ids = Object.keys(A.st.heroes).map(Number); A.st.arena.dark_lineups = Object.assign(A.st.arena.dark_lineups || {}, { 2: [ids.slice(0, 3), ids.slice(3, 5), ids.slice(5, 6)] }); }
      ZZ.saveMyCard(A.st); DA.saveMyCard(A.st); CROSS.saveMyCard(A.st, "1v1");
      A.power = SNAP.team(A.id).recs.length && ZZ.PlayerArenaInfo([A.id]).fight_value;
      A.crossPower = cb.cards[A.id] && cb.cards[A.id].fight_value;
      await offline(A);
      people.push(A);
    }
    const A = people[0];
    check(A.power > 0 && A.crossPower > 0, "dựng: A có thẻ Đấu trường + Liên server (power " + A.power + ")");
    // Giả lập dữ liệu trước T64: xoá thẻ khỏi 3 kho + xoá cờ backfill
    for (const p of people) { delete LADDER.bag(1).cards[p.id]; delete DL.bag(1).cards[p.id]; delete CROSS.data().boards["1v1"][lvKey()].cards[p.id]; }
    LADDER.save(1); DL.save(1); await LADDER.idleAll();
    await sql("DELETE FROM server_state WHERE name = 'card_backfill'", [], SCHEMA);
    check(!LADDER.cardOf(A.id) && !DL.cardOf(A.id) && SNAP.team(A.id) === null, "trước backfill: A offline không có thẻ ⇒ team() null (sẽ hiện NPC)");
    check(!!BF, "có server/card_backfill.js");
    if (BF) {
      const t0 = Date.now(); const n = await BF.run(); const ms = Date.now() - t0;
      console.log("   backfill " + n + " thẻ / " + ms + " ms (" + N + " người)");
      check(n >= 3 * N, "backfill dựng ≥ " + 3 * N + " thẻ (Đấu trường + Lôi Đài + Liên server)", n);
      check(!!LADDER.cardOf(A.id) && !!DL.cardOf(A.id) && !!CROSS.data().boards["1v1"][lvKey()].cards[A.id], "cả 3 kho đã có thẻ của A");
      const info = ZZ.PlayerArenaInfo([A.id]);
      check(!info.error && JSON.parse(info.def_heros).length > 0 && info.fight_value === A.power, "Đấu trường: PlayerArenaInfo(A) = ĐÚNG đội của A (power " + A.power + ")", info.error || info.fight_value);
      const rf = DA.realFoeRow(A.id);
      check(!!rf && !String(rf.fighter_id).startsWith("9000"), "Lôi Đài: realFoeRow(A) có đội thật", rf && rf.fighter_id);
      check(CROSS.data().boards["1v1"][lvKey()].cards[A.id].fight_value === A.crossPower, "Liên server: thẻ A đúng power " + A.crossPower);
      // lần chạy thứ 2: cờ đã đặt ⇒ không dựng lại
      const n2 = await BF.run();
      check(n2 === 0, "chạy lại: cờ đã đặt ⇒ 0 thẻ", n2);
      // đã có thẻ ⇒ không đổi
      const before = JSON.stringify(LADDER.cardOf(A.id));
      await sql("DELETE FROM server_state WHERE name = 'card_backfill'", [], SCHEMA);
      await BF.run();
      check(JSON.stringify(LADDER.cardOf(A.id)) === before, "thẻ đã có không bị ghi đè khi chạy lại");
    }
  } catch (e) { check(false, "ngoại lệ test: " + (e && e.stack || e)); }
  await persist.flush().catch(() => {});
  console.log(fails ? "== FAIL " + fails + " ==" : "== ALL PASS ==");
  process.exit(fails ? 1 : 0);
})();
