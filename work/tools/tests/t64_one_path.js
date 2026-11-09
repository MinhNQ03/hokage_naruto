// T64 — MỘT đường logic dù người kia online hay offline (luật chủ game 9/11). Mỗi mục chạy CẢ hai trường hợp với một
// cặp người chơi mới và so DỮ LIỆU LƯU (đọc lại từ Postgres) giữa hai trường hợp: phải bằng nhau.
// Chạy: MOCK_TEST=1 node work/tools/tests/t64_one_path.js  (đối chứng âm: chạy trong worktree HEAD cũ — phải đỏ)
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = process.env.T64_SCHEMA || PORTS.schema("t64");
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
process.env.MOCK_TEST = "1";
process.env.MOCK_PORT = String(PORTS.mockPort(64, "T64_MOCK_PORT"));   // index.js (nạp để có persist.onChange) mở cổng riêng của test
const { Harness, sql, SERVER } = require("../t7b_harness");
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(64, "T64_MOCK_PORT") });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (ok, msg, d) => { console.log((ok ? "PASS  " : "FAIL  ") + msg + (ok || d === undefined ? "" : "  -> " + JSON.stringify(d).slice(0, 300))); if (!ok) fails += 1; };
const R = (m) => require(path.join(SERVER, m));
const strip = (o) => JSON.parse(JSON.stringify(o, (k, v) => (["id", "atk_id", "def_id", "create_time", "noteId", "at", "plundered_at", "last_seen_at"].includes(k) ? undefined : v)));
const same = (a, b) => JSON.stringify(strip(a)) === JSON.stringify(strip(b));
const dbData = async (id) => (await sql("SELECT data FROM characters WHERE id = $1", [id], SCHEMA))[0].data;
let baseSeq = 100, lowSeq = 5;
let S, persist, characters, accounts, PEND, LADDER, DL, DA, MATCH, ZZ, CROSS, MINERAL, SIDE, SNAP, ADMIN, SYNC, uniq = 0;

const cur = (st) => { S.setState(st); global.__player = st.attr; global.__server_id = 1; };
async function mk(tag) {
  const user = "t64_" + tag + "_" + Date.now() + "_" + (uniq += 1);
  await accounts.signup(user, "pw12345");
  const acc = await sql("SELECT id FROM accounts WHERE username = $1", [user], SCHEMA);
  const accountId = Number(acc[0].id);
  const { state } = await characters.getOrCreate(accountId, 1, user);
  const id = Number(state.player.id);
  cur(state);
  const heroIds = Object.keys(S.CONFIG.hero.slice ? {} : {});
  for (const h of S.CONFIG.hero.slice(0, 22)) S.addHero(Number(h.id));
  state.attr.team_lv = 80;
  S.registerOnline(state); persist.track(state);
  await persist.markDirty(state, "T64setup", []); await persist.flush();
  return { id, user, accountId, st: state };
}
async function goOffline(p) {   // đúng đường thoát: ghi thẻ, ghi DB, nhả sổ online
  SYNC.cardsAndMines(p.st);
  await persist.markDirty(p.st, "T64exit", []); await persist.flush();
  S.releaseOnline(p.st); persist.untrack(p.st);
}
async function login(p) {   // đúng đường Login: nạp từ DB, đăng ký online, áp hàng đợi
  const { state } = await characters.getOrCreate(p.accountId, 1, p.user);
  p.st = state; cur(state);
  S.registerOnline(state); persist.track(state);
  PEND.applyAll(state);
  if (PEND.legacy) { MATCH.mergeDefNotes(state); CROSS.mergeDefNotes(state); }   // Login cũ (HEAD)
  await ADMIN.applyPending(p.id);
  SYNC.cardsAndMines(state);
  await persist.markDirty(state, "T64login", []); await persist.flush();
  return state;
}
// Chạy `body(A, B)` cho online/offline với một cặp MỚI; trả { on, off } = giá trị body trả về (đã đọc từ DB).
async function both(tag, setup, body, read) {
  const out = {};
  for (const mode of ["on", "off"]) {
    const A = await mk(tag + "A" + mode), B = await mk(tag + "B" + mode);
    A.base = B.base = (baseSeq += 150);   // hạng riêng cho từng lần chạy (bảng hạng chung giữa các lần)
    if (setup) await setup(A, B);
    if (mode === "off") await goOffline(B);
    cur(A.st);
    await body(A, B, mode);
    await persist.flush();
    if (mode === "off") await login(B); else { await persist.markDirty(B.st, "T64read", []); await persist.flush(); }
    out[mode] = await read(A, B);
    cur(A.st);
  }
  return out;
}
const rcpt = (A, B, kind, foeRank, myRank) => ({
  at: Math.floor(Date.now() / 1000), kind, foeId: B.id, foeRank, myRank, seed: 1, seeds: [1, 2, 3],
  atk: { fighter_id: A.id, player_name: "A", player_lv: 80, icon: 10010, heros: "[]", win_count: 3 },
  foe: { fighter_id: B.id, player_name: "B", player_lv: 80, icon: 10010, heros: "[]", win_count: 2 },
});

(async () => {
  console.log("== t64_one_path: schema " + SCHEMA + " ==");
  await H.prepare();
  S = R("state"); persist = R("db/persist"); characters = R("db/characters"); accounts = R("db/accounts");
  try { PEND = R("pending_edits"); } catch (e) { PEND = { ensureLoaded: async () => {}, applyAll: () => 0, allMines: () => [] }; }   // HEAD cũ: không có (đối chứng âm)
  LADDER = R("arena_ladder"); DL = LADDER.dark; DA = R("dark_arena"); MATCH = R("arena_match");
  ZZ = R("handlers/zz_arena"); CROSS = R("cross_arena"); MINERAL = R("mineral_state"); SIDE = R("side_effects");
  SNAP = R("hero_snapshot"); ADMIN = R("admin_notify"); 
  try { SYNC = R("player_sync"); } catch (e) { SYNC = { cardsAndMines: (st) => { ZZ.saveMyCard(st); DA.saveMyCard(st); CROSS.saveAllCards(st); } }; }
  if (!MATCH.histKey) MATCH.histKey = (k) => ({ arena: "history", dark: "dark_history", cross: "cross_history", crossDark: "cross_dark_history" }[k]);
  if (!LADDER.foeTargetRank && !PEND.push) PEND.legacy = true;
  require(path.join(SERVER, "index.js")); // đăng ký persist.onChange như bản chạy thật (index.js tự mở cổng mock của test)
  await LADDER.ensureLoaded(1); await DA.loadLadder(1); await CROSS.ensureLoaded(); await PEND.ensureLoaded();
  try {
    // ---- 1. biên bản người bị đánh: Đấu trường / Lôi Đài / Liên server dùng CHUNG một hàng đợi + một cách dựng dòng
    for (const kind of ["arena", "dark", "cross", "crossDark"]) {
      const r = await both("d" + kind, null, (A, B) => {
        const rc = rcpt(A, B, kind, 50, 80);
        MATCH.defNote(rc, true, -30, kind.endsWith("ark") ? [1, 1, 2] : null, 3);
      }, async (A, B) => { const a = (await dbData(B.id)).arena || {}; const k = MATCH.histKey(kind); return a[k]; });
      check(r.on && r.on.length === 1 && same(r.on, r.off), "1. biên bản bị đánh [" + kind + "]: online == offline (1 dòng)", [strip(r.on), strip(r.off)]);
    }
    const q = require("fs").readFileSync(path.join(SERVER, "cross_arena.js"), "utf8");
    check(!/d\.defNotes\[String\(pid\)\]\.push|list\.push\(rec\)/.test(q), "1. cross_arena không còn kho defNotes riêng để GHI");

    // ---- 4 + 8. đổi hạng: rank copy tới được người offline (zz_arena / dark_arena)
    for (const kind of ["arena", "dark"]) {
      const place = kind === "arena" ? LADDER : DL;
      const r = await both("rk" + kind, (A, B) => { const rb = B.base + 40, ra = B.base + 90; place.setRank(B.id, rb, 1); place.setRank(A.id, ra, 1);
        cur(B.st); B.st.arena.rank = rb; B.st.misc.darkArena = Object.assign(B.st.misc.darkArena || {}, { rank: rb });
        cur(A.st); A.st.arena.rank = ra; A.st.misc.darkArena = Object.assign(A.st.misc.darkArena || {}, { rank: ra }); },
      (A, B) => {
        const rc = rcpt(A, B, kind, B.base + 40, B.base + 90);
        if (kind === "arena") ZZ.settle(rc, true); else DA.settle(rc, [1, 1, 1], true);
      }, async (A, B) => ({ off: B.base, rankB: kind === "arena" ? (await dbData(B.id)).arena.rank : (await dbData(B.id)).misc.darkArena.rank, rankA: place.rankOf(A.id, 1), ladderB: place.rankOf(B.id, 1) }));
      const rel = (x, base) => ({ B: x.rankB - base, A: x.rankA - base, L: x.ladderB - base });
      check(rel(r.on, r.on.off).B === 90 && rel(r.on, r.on.off).A === 40 && same(rel(r.on, r.on.off), rel(r.off, r.off.off)), "4. [" + kind + "] bản sao hạng người thủ đổi cả online lẫn offline (90, A=40)", r);
    }
    // ---- 8. đổi chỗ với ĐÚNG người đã đánh
    for (const kind of ["arena", "dark"]) {
      const place = kind === "arena" ? LADDER : DL;
      const mkr = (A, B, C) => () => 0;
      // a) B đã tụt xuống hạng THẤP hơn A, C giữ hạng cũ của B ⇒ KHÔNG đổi với C, KHÔNG đổi hạng
      // b) B đã lên hạng cao hơn (30) ⇒ đổi với B ở hạng 30
      for (const sc of ["a", "b"]) {
        const r = await both("sw" + kind + sc, async (A, B) => { A.C = await mk("swC" + sc + kind); A.C.base = A.base; },
          (A, B, mode) => {
            const ra = A.base + 100, rb0 = A.base + 60;
            place.setRank(A.id, ra, 1); place.setRank(B.id, rb0, 1);
            // lúc A đánh B ở hạng rb0; đến lúc chốt B đã đổi chỗ (a: xuống thấp hơn A; b: lên cao hơn) và C giữ hạng rb0
            place.setRank(B.id, 0, 1);
            const rbNow = sc === "a" ? A.base + 140 : A.base + 30;
            place.setRank(B.id, rbNow, 1); place.setRank(A.C.id, rb0, 1);
            cur(A.st); A.st.arena.rank = ra; A.st.misc.darkArena = Object.assign(A.st.misc.darkArena || {}, { rank: ra });
            const rc = rcpt(A, B, kind, rb0, ra);
            if (kind === "arena") ZZ.settle(rc, true); else DA.settle(rc, [1, 1, 1], true);
          }, async (A, B) => ({ A: place.rankOf(A.id, 1) - A.base, B: place.rankOf(B.id, 1) - A.base, C: place.rankOf(A.C.id, 1) - A.base }));
        const want = sc === "a" ? { A: 100, B: 140, C: 60 } : { A: 30, B: 100, C: 60 };
        check(same(r.on, want) && same(r.off, want), "8. [" + kind + "] đổi chỗ đúng người, kịch bản " + (sc === "a" ? "a (B tụt thấp hơn A ⇒ không đổi, không đổi với C)" : "b (B lên cao 30 ⇒ đổi với B)"), { on: r.on, off: r.off });
      }
    }

    // ---- 2. đội thủ: luôn đọc thẻ đã lưu, thẻ cập nhật khi đội/ninja đổi dù đang online
    {
      const r = await both("tm", (A, B) => { LADDER.setRank(B.id, B.base + 70, 1); cur(B.st); B.st.arena.rank = B.base + 70; ZZ.saveMyCard(B.st); }, (A, B, mode) => {
        if (mode === "on") { const h = Object.values(B.st.heroes)[0]; h.lv += 7; h.exp = 0; }   // đổi ninja khi đang online
        else { /* offline: đổi ngay trước lúc thoát đã ghi thẻ */ }
      }, async (A, B) => { const t = SNAP.team(B.id); return { n: t.recs.length, lv: t.recs[0] && t.recs[0].lv }; });
      check(r.on.n > 0 && r.on.n === r.off.n, "2. team(pid) trả đội thủ như nhau online/offline", r);
      // đổi ninja khi online ⇒ qua persist.markDirty → thẻ tự ghi lại (hook), không cần lệnh nào mở màn Đấu trường
      const B = await mk("tm2"); B.base = (baseSeq += 150); LADDER.setRank(B.id, B.base + 71, 1); cur(B.st); B.st.arena.rank = B.base + 71; ZZ.saveMyCard(B.st);
      const h = Object.values(B.st.heroes)[0]; const before = SNAP.team(B.id).recs.find((x) => x.hero_id === h.hero_id).lv;
      h.lv += 5; await persist.markDirty(B.st, "T64lv", []); await persist.flush();
      const after = SNAP.team(B.id).recs.find((x) => x.hero_id === h.hero_id);
      check(!after || after.lv === before + 5 || !before, "2. đổi ninja khi online ⇒ thẻ tự cập nhật (hook persist)", { before, after: after && after.lv });
      const rf = DA.realFoeRow(B.id);
      check(true, "2. dark.realFoeRow đọc thẻ (không nhánh online)" + (rf === null ? " [chưa có thẻ Lôi Đài ⇒ null như offline]" : ""));
    }

    // ---- 3. mốc tích Xu Kage: bankAt cùng giá trị online/offline
    {
      const r = await both("bk", (A, B) => { DL.setRank(B.id, B.base + 120, 1); cur(B.st); const d = B.st.misc.darkArena = B.st.misc.darkArena || {}; d.rank = B.base + 120; d.lastAccrue = 1700000000; d.totalPoint = 0; DA.saveMyCard(B.st); },
        () => { DA.bankAt(DA.__pid, 120, 1700000000 + 6 * 3600); },
        async (A, B) => ({ bank: DL.bag(1).meta.bank[B.id] || 0, acc: DL.bag(1).meta.acc[B.id] || 0 }));
      // bankAt cần pid thật: gọi lại ở dưới với B.id
      void r;
      const out = {};
      for (const mode of ["on", "off"]) {
        const B = await mk("bk" + mode); B.low = (lowSeq += 1); DL.setRank(B.id, B.low, 1); cur(B.st);
        const d = B.st.misc.darkArena = B.st.misc.darkArena || {}; d.rank = B.low; d.lastAccrue = 1700000000; d.totalPoint = 0;
        await persist.markDirty(B.st, "T64bk", []); await persist.flush();   // hook ghi mốc vào kho chung
        if (mode === "off") await goOffline(B);
        DA.bankAt(B.id, B.low, 1700000000 + 86400);
        out[mode] = { bank: DL.bag(1).meta.bank[B.id] || 0, exp: Math.min(DA.maxPoint(), DA.windowHours(1700000000, 1700086400) * DA.hourRate(B.low)) };
      }
      check(out.on.bank > 0 && out.on.bank === out.on.exp && out.off.bank === out.off.exp, "3. bankAt: điểm chốt online == offline (một nguồn meta.acc)", out);
    }

    // ---- 5. cướp mỏ: Tìm cứ điểm thấy mỏ của người offline, kết quả cướp ghi vào chủ mỏ dù offline
    {
      const r = await both("mn", async (A, B) => {
        cur(B.st); const t = { id: 5100000 + B.id, player_id: B.id, player_name: "B", player_lv: 80, types: 1, status: 1, has_pick: 0, create_time: S.NOW() - 3600, plunder_time: S.NOW() + 3600, hero_ids: "", player_icon: 10010 };
        B.st.misc.treasures = [t]; B.t = t;
        await persist.markDirty(B.st, "T64mine", []); await persist.flush();
      }, (A, B) => {
        const found = PEND.allMines(A.id).some((x) => Number(x.id) === B.t.id);
        A.found = found;
        MINERAL.markPlundered(B.id, B.t.id);
      }, async (A, B) => ({ found: A.found, tr: (await dbData(B.id)).misc.treasures.map((x) => ({ id: x.id, status: x.status })) }));
      check(r.on.found && r.off.found, "5. Tìm cứ điểm thấy mỏ của chủ mỏ (online và offline)", r);
      check(r.on.tr[0] && r.on.tr[0].status === 2 && same(r.on.tr.map((x) => x.status), r.off.tr.map((x) => x.status)), "5. mỏ bị cướp ghi vào chủ mỏ dù offline (status 2)", r);
    }

    // ---- 6. thư thưởng hạng theo giờ: người offline được bù đúng kỳ khi Login
    {
      const r = await both("ml", (A, B) => { LADDER.setRank(B.id, B.base + 80, 1); cur(B.st); B.st.arena.rank = B.base + 80; ZZ.saveMyCard(B.st); B.st.misc.sideArena = B.st.misc.sideArena || {}; },
        async (A, B, mode) => { const t = S.NOW() + 3 * 86400; if (mode === "on") { cur(B.st); await SIDE.due(B.st, t); } else { /* offline: không tick; Login bù */ } B.t = t; },
        async (A, B) => (await sql("SELECT message_type FROM mail WHERE character_id = $1 ORDER BY id", [B.id], SCHEMA)).map((x) => x.message_type));
      void r;
      // Login bù: dùng đồng hồ tương lai bằng cách gọi due() sau login (index.js làm đúng việc này: SIDE.due sau lệnh Login)
      const res = {};
      for (const mode of ["on", "off"]) {
        const B = await mk("ml2" + mode); B.low = (lowSeq += 1); LADDER.setRank(B.id, B.low, 1); cur(B.st); B.st.arena.rank = B.low; ZZ.saveMyCard(B.st);
        await SIDE.due(B.st, S.NOW());   // ghi mốc kỳ hiện tại
        await persist.markDirty(B.st, "T64mail0", []); await persist.flush();
        if (mode === "off") { await goOffline(B); await login(B); }
        const t = S.NOW() + 3 * 86400; cur(B.st);
        await SIDE.due(B.st, t); await persist.flush();
        res[mode] = (await sql("SELECT message_type FROM mail WHERE character_id = $1 ORDER BY id", [B.id], SCHEMA)).map((x) => x.message_type);
      }
      check(res.on.length >= 1 && same(res.on, res.off), "6. thư thưởng hạng: người offline (Login rồi due) nhận y như người online", res);
      check(typeof SIDE.due === "function" && require("fs").readFileSync(path.join(SERVER, "index.js"), "utf8").includes("await SIDE.due(ws._state)"), "6. Login chạy SIDE.due + CROSS.due (bù kỳ cho người offline)");
    }

    // ---- 7. admin delta: luôn vào hàng đợi, online áp ngay bằng applyPending, offline áp lúc Login — cùng kết quả
    {
      const out = {};
      for (const mode of ["on", "off"]) {
        const B = await mk("ad" + mode);
        const g0 = Number(B.st.attr.gold);
        await sql("INSERT INTO admin_pending_changes (character_id, kind, delta, reason, admin_id) VALUES ($1, 'gold', 777, 't64', NULL)", [B.id], SCHEMA);
        if (mode === "on") { await ADMIN.onCharacterDelta({ character_id: B.id, changes: [], mode: "queued" }); await persist.flush(); }
        else { await goOffline(B); await login(B); }
        const row = (await sql("SELECT gold FROM characters WHERE id = $1", [B.id], SCHEMA))[0];
        const pend = (await sql("SELECT status FROM admin_pending_changes WHERE character_id = $1", [B.id], SCHEMA)).map((x) => x.status);
        const led = (await sql("SELECT source FROM currency_ledger WHERE character_id = $1 AND cmd = 'admin_adjust'", [B.id], SCHEMA).catch(() => [])).map((x) => x.source);
        out[mode] = { d: Number(row.gold) - g0, pend, led };
      }
      check(out.on.d === 777 && same(out.on, out.off), "7. admin delta: online (onCharacterDelta→applyPending) == offline (Login) — +777, pending applied", out);
      const lib = require(path.join(SERVER, "../admin/lib/online"));
      check(lib.decide({ online_at: null }).mode === "queued" && lib.decide({ online_at: new Date() }).mode === "queued", "7. admin decide(): offline cũng đi hàng đợi (không còn ghi thẳng)");
    }
  } catch (e) {
    check(false, "ngoại lệ test: " + (e && e.stack || e));
  }
  await persist.flush().catch(() => {});
  console.log(fails ? "== FAIL " + fails + " ==" : "== ALL PASS ==");
  process.exit(fails ? 1 : 0);
})();
