// T28a — Đấu trường / Lôi Đài: #169 LỊCH SỬ KHI BỊ ĐÁNH (không chỉ bên công).
//
// Gốc: mọi trận chỉ ghi MỘT dòng vào lịch sử của CHÍNH người báo kết quả (`ArenaFightReport` →
// `arena_match.note`). Người BỊ ĐÁNH không bao giờ thấy trận mình đã thua/thắng, dù client ĐÃ có chỗ
// hiển thị phía bên thủ: `PkNoteVo.js:70-84` đọc `viewer_is_attacker`/`viewer_is_win`/`viewer_rank_change`
// (thiếu cờ thì rơi về `Netty.isHistoryAttacker`, tức là luôn coi mình là bên công), `PkNoteVo.js:83`
// lật thắng/thua theo đúng cờ đó, `PkNotesItemRender.js:23-38` vẽ mũi tên theo `rank_change`.
//
// Nay: mỗi trận giữa HAI NGƯỜI THẬT ghi thêm MỘT dòng cho người bị đánh — cùng trận (`is_atk_win` vẫn
// là kết quả bên công), `viewer_is_attacker: 0`, thắng/thua ĐẢO, `viewer_rank_change` đổi NGƯỢC; người
// bị đánh ONLINE thì ghi thẳng vào state của họ (persist.editOther), OFFLINE thì dòng chờ trong kho
// server (`arena_ladder.addDefNote`) và được giao vào lịch sử ngay lần Đăng nhập kế tiếp
// (index.js → arena_match.mergeDefNotes). NPC không có state ⇒ không ghi.
//
// Chạy: MOCK_PORT=53300 PGDATABASE=ninja_test node work/tools/tests/t28a_arena.js
const path = require("path");
const PORTS = require("../ports");
const DB = PORTS.testDatabase();
const SCHEMA = process.env.T28A_SCHEMA || PORTS.schema("t28a");
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(65, "T28A_MOCK_PORT") });
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const check = (ok, msg, detail) => H.check(msg, !!ok, detail);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HEROES = [10010, 10020, 10030, 10040, 10050, 10060, 10070, 10080, 10090, 10100, 10110, 10120, 10130, 10140, 10150];
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });

async function signup(user, pass) {
  const r = await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) });
  return r.json();
}
async function login(acc) {
  const s = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
  const r = await s.ask("Login", [acc.accountId, acc.key, 1]);
  s.playerId = Number(D(r).player_id) || 0;
  if (!s.playerId) throw new Error("Login lỗi: " + JSON.stringify(errOf(r) || r).slice(0, 200));
  await s.ask("PlayerInfo", []);
  return s;
}
async function offline(s) {
  s.close();
  for (let i = 0; i < 60; i += 1) {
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
const rankOf = (s) => s.ask("ArenaInfo", []).then((r) => Number((D(r).rank || {}).rank) || 0);
const histA = (s) => s.ask("ArenaFightHistory", []).then((r) => D(r).history || []);
const histD = (s) => s.ask("DarkArenaFightHistory", []).then((r) => D(r).history || []);
// Đúng đường client: ClearArenaFightCD → PlayerArenaInfo (bấm đối thủ) → ArenaFight → báo kết quả.
async function attack(s, foeId, isWin) {
  await s.ask("ClearArenaFightCD", []);
  const info = await s.ask("PlayerArenaInfo", [foeId]);
  if (errOf(info)) return info;
  const f = await s.ask("ArenaFight", [foeId, "FIGHT_SCENE", "", 2, 1, isWin ? "WIN" : "LOSE"]);
  if (errOf(f)) return f;
  // T45: server đã CHỐT kết quả trong ArenaFight (note_id nằm trong reply). Client vẫn báo như cũ: phải là no-op.
  await s.ask("ArenaFightReport", [foeId, isWin ? 1 : 0, 0]);
  return f;
}

(async () => {
  console.log("== t28a_arena: mock " + H.mockPort + " · schema " + SCHEMA + " · DB " + DB + " ==");
  await H.prepare();
  await H.startMock();
  const stamp = Date.now();
  const accs = [];
  let A = null, B = null;
  try {
    const aid = Number((await sql("SELECT id FROM admin_users ORDER BY id LIMIT 1", [], SCHEMA))[0].id) || 0;
    const adjust = require(path.join(SERVER, "../admin/api/adjust"));
    const mk = async (tag) => {
      const user = "t28a_" + tag + "_" + stamp, pass = "pw" + stamp;
      const up = await signup(user, pass);
      const acc = { accountId: Number(up[0]), key: up[1], user, pass };
      let s = await login(acc);
      const id = s.playerId;
      await offline(s);
      // Đấu trường mở ở cấp 10 (MainScene.js:336 chặn ở client) — dựng đúng như người chơi thật.
      await adjust.adjust(actx(aid, [id], { level: 10, reason: "T28a: mở Đấu trường" }));
      await waitPending(id);
      s = await login(acc);
      acc.s = s;
      accs.push(acc);
      return acc;
    };
    A = await mk("a");
    B = await mk("b");
    const ra = await rankOf(A.s), rb = await rankOf(B.s);
    check(ra !== rb, "hai tài khoản có hạng đấu trường KHÁC nhau", "A=" + ra + " B=" + rb);

    // ---------- (1) B OFFLINE, A đánh và thắng ----------
    const hi = ra < rb ? A : B;
    const lo = ra < rb ? B : A;
    const hiRank = await rankOf(hi.s), loRank = await rankOf(lo.s);
    check(await offline(hi.s), "người BỊ ĐÁNH (" + hi.user + ") offline trước trận");
    let r = await attack(lo.s, hi.s.playerId, true);
    check(!errOf(r) && Number(D(r).note_id) > 0, "bên công báo THẮNG: có dòng lịch sử của mình", JSON.stringify(errOf(r) || D(r)));
    const loH = await histA(lo.s);
    check(loH.length === 1 && Number(loH[0].viewer_is_attacker) === 1 && Number(loH[0].is_atk_win) === 1,
      "bên công thấy ĐÚNG 1 dòng, view_is_attacker=1, is_atk_win=1", JSON.stringify(loH[0] || {}).slice(0, 120));
    check((await rankOf(lo.s)) === hiRank, "bên công lên đúng hạng người bị đánh (" + hiRank + ")");

    // ---------- (2) người bị đánh đăng nhập lại: thấy dòng "BỊ ĐÁNH" ----------
    hi.s = await login(hi);
    const hiH = await histA(hi.s);
    const row = hiH[0] || {};
    check(hiH.length === 1, "người BỊ ĐÁNH (offline lúc bị đánh) đăng nhập: thấy ĐÚNG 1 dòng lịch sử", "n=" + hiH.length);
    check(Number(row.viewer_is_attacker) === 0, "dòng đó là góc nhìn BÊN THỦ (viewer_is_attacker=0) — PkNoteVo.js:70", JSON.stringify(row.viewer_is_attacker));
    check(Number(row.is_atk_win) === 1 && Number(row.viewer_is_win) === 0,
      "cùng trận (is_atk_win=1) nhưng THẮNG/THUA ĐẢO cho bên thủ (viewer_is_win=0) — PkNoteVo.js:83");
    check(Number(row.viewer_rank_change) < 0 && Math.abs(Number(row.viewer_rank_change)) === loRank - hiRank,
      "bên thủ tụt hạng ĐÚNG " + (loRank - hiRank) + " bậc (viewer_rank_change âm) — PkNotesItemRender.js:23-38",
      "viewer_rank_change=" + row.viewer_rank_change);
    check(Number(row.atk_id) === lo.s.playerId && Number(row.def_id) === hi.s.playerId,
      "dòng giữ đúng atk_id/def_id (bên thủ nhìn thấy ĐỐI THỦ là bên công)", row.atk_id + "/" + row.def_id);
    check((await rankOf(hi.s)) === loRank, "hạng của bên thủ đã đổi xuống hạng cũ của bên công (" + loRank + ")");

    // ---------- (3) báo lại kết quả cũ: KHÔNG nhân đôi ----------
    const again = await lo.s.ask("ArenaFightReport", [hi.s.playerId, 1, 0]);
    check(!errOf(again), "bên công báo lại đúng trận cũ: nhận kết quả đã áp, không lỗi", JSON.stringify(errOf(again) || "ok"));
    await offline(hi.s);
    hi.s = await login(hi);
    const hiH2 = await histA(hi.s);
    check(hiH2.length === 1 && hiH2[0].id === row.id, "báo lại + đăng nhập lại: lịch sử bên thủ VẪN 1 dòng (không nhân đôi)", "n=" + hiH2.length);
    check((await histA(lo.s)).length === 1, "lịch sử bên công cũng không nhân đôi");

    // ---------- (4) người bị đánh đang ONLINE: thấy dòng ngay ----------
    const ra2 = await rankOf(A.s), rb2 = await rankOf(B.s);
    const hi2 = ra2 < rb2 ? A : B;
    const lo2 = ra2 < rb2 ? B : A;
    const lo2H0 = (await histA(lo2.s)).length, hi2H0 = (await histA(hi2.s)).length;
    r = await attack(lo2.s, hi2.s.playerId, true);
    check(!errOf(r), "đánh người đang ONLINE: báo kết quả thành công", JSON.stringify(errOf(r) || "ok"));
    const hi2H = await histA(hi2.s);
    check(hi2H.length === hi2H0 + 1 && Number(hi2H[0].viewer_is_attacker) === 0 && Number(hi2H[0].viewer_is_win) === 0,
      "người bị đánh ĐANG ONLINE thấy dòng 'bị đánh' NGAY (không cần đăng nhập lại)",
      "n=" + hi2H0 + "→" + hi2H.length + " viewer_is_attacker=" + hi2H[0].viewer_is_attacker);
    check((await histA(lo2.s)).length === lo2H0 + 1, "bên công vẫn có dòng của mình (mỗi bên 1 dòng/trận)");

    // ---------- (5) ĐỐI CHỨNG ÂM: đánh NPC thì KHÔNG sinh dòng cho ai ----------
    const npcFoes = D(await lo2.s.ask("MatchFighters", [])) || {};
    const npc = Object.values(npcFoes).find((x) => Number(x.fighter_id) >= 800000) || null;
    const before = (await histA(hi2.s)).length;
    if (npc) {
      r = await attack(lo2.s, Number(npc.fighter_id), true);
      check(!errOf(r) && Number(D(r).note_id) > 0, "đánh NPC hạng " + npc.rank + ": vẫn ghi dòng cho bên công", JSON.stringify(errOf(r) || D(r)));
    }
    check((await histA(hi2.s)).length === before, "NPC không có lịch sử: tài khoản kia KHÔNG bị thêm dòng nào", "n=" + (await histA(hi2.s)).length);

    // ---------- (6) LÔI ĐÀI: NPC không ghi "bị đánh"; dòng Lôi Đài của mình vẫn đủ 3 cột ván ----------
    const vnHour = new Date(Date.now() + 7 * 3600 * 1000).getUTCHours();
    if (vnHour < 8) {
      console.log("SKIP  Lôi Đài: 0h–8h đóng cửa (ShadowExplain_rule điều 12) — bỏ phần Lôi Đài");
    } else {
      // Hồ sơ Lôi Đài: cấp 52 (DARK_ARENA_OPEN_LV) + ≥15 ninja. Ninja thêm bằng MỘT lệnh nhiều mục
      // (`body.items`) của console GM — đó là đường ghi THẲNG khi nhân vật offline (adjust.js#149).
      A.s = await login(A);
      const have = new Set(Object.values(D(await A.s.ask("GetHeros", [])).heros || {}).map((h) => Number(h.hero_id)));
      await offline(A.s);
      const add = HEROES.filter((hid) => !have.has(hid)).map((hid) => ({ kind: "hero", ref_id: hid, delta: 1 }));
      await adjust.grantBag(actx(aid, [A.s.playerId], { items: add, reason: "T28a: 15 ninja cho 3 đội Lôi Đài" }));
      await adjust.adjust(actx(aid, [A.s.playerId], { level: 52, reason: "T28a: mở Lôi Đài" }));
      await waitPending(A.s.playerId);
      A.s = await login(A);
      const owned = Object.values(D(await A.s.ask("GetHeros", [])).heros || {}).map((h) => Number(h.hero_id || h.id)).filter(Boolean);
      const teams = [owned.slice(0, 5), owned.slice(5, 10), owned.slice(10, 15)];
      const set = await A.s.ask("SetDarkArenaLineup", [1, teams[0].join(","), teams[1].join(","), teams[2].join(",")]);
      const setD = await A.s.ask("SetDarkArenaLineup", [2, teams[0].join(","), teams[1].join(","), teams[2].join(",")]);
      const foes = D(await A.s.ask("MatcDarkhFighters", [])) || {};
      const foe = Object.values(foes).find((x) => Number(x.player_id) >= 800000) || null;
      check(owned.length >= 15 && !errOf(set) && !errOf(setD) && !!foe,
        "Lôi Đài: đủ 15 ninja + 3 đội hình + 3 đối thủ NPC",
        "ninja=" + owned.length + " set1=" + JSON.stringify(errOf(set) || "ok") + " set2=" + JSON.stringify(errOf(setD) || "ok")
          + " foe=" + (foe ? foe.player_id : "KHÔNG CÓ"));
      if (foe) {
        const bDark = (await histD(B.s)).length;
        const f = await A.s.ask("DarkArenaFight", [Number(foe.player_id)]);
        // T45: server mô phỏng + chốt cả 3 ván ngay ở DarkArenaFight (settled) — client không báo kết quả nữa
        // (ArenaFightReport với biên nhận do server chốt bị từ chối 18006). Kiểm: reply đã chốt + đúng 1 dòng
        // lịch sử, 3 cột ván khớp wins của server, view_is_attacker=1.
        const fd = D(f);
        const aDark = await histD(A.s);
        const w = Array.isArray(fd.wins) ? fd.wins.map(Number) : [];
        check(!errOf(f) && fd.settled === true && w.length === 3 && aDark.length === 1
          && Number(aDark[0].viewer_is_attacker) === 1
          && Number(aDark[0].is_atk_win_1) === w[0] && Number(aDark[0].is_atk_win_2) === w[1] && Number(aDark[0].is_atk_win_3) === w[2],
          "Lôi Đài: server chốt, bên công có 1 dòng, 3 cột ván khớp wins, view_is_attacker=1",
          JSON.stringify(errOf(f) || "n=" + aDark.length + " wins=" + w.join()));
        check((await histD(B.s)).length === bDark,
          "Lôi Đài đối thủ là NPC ⇒ KHÔNG ghi dòng 'bị đánh' cho người chơi khác", "B n=" + (await histD(B.s)).length);
      }
    }
    // ---------- (7) #167 DẢI MỘT NỬA HẠNG — mức HÀM THUẦN, 200 lần bốc mỗi hạng ----------
    // Luật (người dùng quan sát game gốc 2026-11-07): r > 10 ⇒ dải [floor(r/2), r-1]; r ≤ 10 ⇒ [1, r-1].
    // Công thức cũ `step = round(r/25)` (f223c82b) không có nguồn — bỏ.
    const LADDER = require(path.join(SERVER, "arena_ladder"));
    const seeded = (seed) => {
      let s = seed >>> 0;
      return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    };
    for (const r of [2000, 1000, 130, 65, 49, 25, 21, 11, 10, 7, 5]) {
      const band = LADDER.rankBand(r);
      const lo = r > 10 ? Math.floor(r / 2) : 1;
      const head = band[0], tail = band[band.length - 1];
      const bad = [];
      if (band.length !== r - lo) bad.push("dải " + band.length + " hạng, phải " + (r - lo));
      if (head !== lo || tail !== r - 1) bad.push("dải không phải [" + lo + ", " + (r - 1) + "]");
      // 200 lần bốc: rnd CỐ ĐỊNH (LCG ghim seed) và NGẪU NHIÊN; mọi hạng trong dải, không trùng,
      // "Đổi" phải khác lần trước (chỉ bỏ khi dải chỉ có 1 hạng — không còn cách nào khác).
      for (const mode of ["cố định", "ngẫu nhiên"]) {
        const rnd = mode === "cố định" ? seeded(7) : Math.random;
        let prev = [], min = Infinity, same = 0;
        for (let i = 0; i < 200; i += 1) {
          const cur = LADDER.matchRanks(r, prev, rnd, 5);
          if (!cur.length) bad.push(mode + ": lần " + i + " rỗng");
          if (new Set(cur).size !== cur.length) bad.push(mode + ": trùng hạng trong một lần bốc");
          if (cur.some((x) => x < lo || x > r - 1)) bad.push(mode + ": có hạng NGOÀI dải: " + JSON.stringify(cur));
          // "Đổi" chỉ có thể KHÁC lần trước khi dải RỘNG HƠN số ô hỏi (5 ô) — dải ≤ 5 hạng thì bắt buộc
          // ra lại đúng bộ cũ (hạng 5 ⇒ [1..4] chỉ có 4 hạng).
          if (i && band.length > 5 && cur.join() === prev.join()) same += 1;
          for (const x of cur) if (x < min) min = x;
          prev = cur;
        }
        if (same) bad.push(mode + ": " + same + " lần 'Đổi' ra y nguyên lần trước");
        if (min < lo) bad.push(mode + ": bốc được hạng " + min + " thấp hơn đáy dải " + lo);
      }
      // ĐÁY DẢI phải bốc ĐƯỢC: đưa cả dải (trừ `lo`) vào danh sách cần tránh ⇒ lần bốc sau buộc phải
      // có `lo`. Đây là phép kiểm ĐỊNH LƯỢNG cho "hạng nhỏ nhất thấy được", không phụ thuộc may rủi.
      const forced = LADDER.matchRanks(r, band.slice(1), seeded(11), 5);
      if (forced.indexOf(lo) < 0) bad.push("không bốc ra được đáy dải " + lo + " dù đã tránh hết phần còn lại");
      check(bad.length === 0, "#167 hạng " + r + ": 400 lần bốc đều trong dải [" + lo + ", " + (r - 1)
        + "], không trùng, Đổi khác lần trước, bốc được đáy " + lo,
        bad.length ? bad.slice(0, 3).join("; ") : "dải " + band.length + " hạng · bốc được " + JSON.stringify(forced));
    }

    // ---------- (7b) J99 TOP 4: dải = {1,2,3,4} \ {mình}, mỗi hạng ĐÚNG 3 ô ----------
    // Luật người dùng chốt từ game gốc 2026-11-07, nguyên văn: "hạng 1 thấy 2,3,4; hạng 2 thấy 1,3,4;
    // hạng 3 thấy 1,2,4; hạng 4 thấy 1,2,3 (= {1,2,3,4} trừ chính mình, 3 ô, cả Đấu trường lẫn Lôi Đài,
    // 'Đổi' vẫn trả đúng 3 ô này)". Đấu trường hỏi 5 ô, Lôi Đài hỏi 3 ô ⇒ CẢ HAI đều chỉ ra đúng 3 hạng.
    for (const r of [1, 2, 3, 4]) {
      const want = [1, 2, 3, 4].filter((x) => x !== r);
      const bad = [];
      const band = LADDER.rankBand(r).slice().sort((a, b) => a - b);
      if (band.join() !== want.join()) bad.push("rankBand=" + JSON.stringify(band));
      for (const mode of ["cố định", "ngẫu nhiên"]) {
        const rnd = mode === "cố định" ? seeded(7) : Math.random;
        let prev = [];
        for (let i = 0; i < 50; i += 1) {
          for (const count of [5, 3]) {
            const cur = LADDER.matchRanks(r, prev, rnd, count).slice().sort((a, b) => a - b);
            if (cur.join() !== want.join()) bad.push(mode + " hỏi " + count + " ô lần " + i + ": " + JSON.stringify(cur));
          }
          prev = LADDER.matchRanks(r, prev, rnd, 5);
        }
      }
      check(bad.length === 0, "J99 hạng " + r + " (top 4): 'Đổi' nhiều lần LUÔN ra ĐÚNG 3 ô "
        + JSON.stringify(want) + " (Đấu trường hỏi 5 ô, Lôi Đài hỏi 3 ô)", bad.slice(0, 2).join("; ") || "ok");
    }
    check(LADDER.rankBand(5).join() === "1,2,3,4", "J99 hạng 5: dải giữ nguyên [1..4] (r ≤ 10)",
      JSON.stringify(LADDER.rankBand(5)));
    check(LADDER.rankBand(11).join() === "5,6,7,8,9,10", "J99 hạng 11: dải [5..10] (floor(11/2) = 5)",
      JSON.stringify(LADDER.rankBand(11)));

    // ---------- (8) #167 WS: Đấu trường hạng 2000 ⇒ 5 ô trong [1000, 1999] ----------
    // Hạng nằm trong bảng `server_state` tên 'arena' (nạp MỘT lần lúc Login) ⇒ ghim hạng 2000 vào DB
    // rồi khởi động lại mock; session cũ mất nên đăng nhập lại bằng /auth?api=signin.
    if (!(await offline(A.s))) console.log("GHI CHÚ  A chưa kịp offline trước khi tắt mock (mock tắt dứt điểm nên không ảnh hưởng)");
    await H.stopMock();
    await sql("INSERT INTO server_state (server_id, name, data, updated_at) VALUES (1, 'arena', $1::jsonb, now()) "
      + "ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data",
      [JSON.stringify({ byRank: { 2000: A.s.playerId }, cards: {}, defNotes: {} })], SCHEMA);
    await H.startMock();
    const back = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([A.user, A.pass]) })).json();
    A.s = await login({ accountId: Number(back[0]), key: back[1], user: A.user });
    const r2000 = await rankOf(A.s);
    check(r2000 === 2000, "ghim hạng 2000 vào bảng xếp hạng: tài khoản A có hạng 2000", "r=" + r2000);
    const ranksOf = async () => Object.keys(D(await A.s.ask("MatchFighters", [])) || {}).map(Number).sort((a, b) => a - b);
    const m1 = await ranksOf(), m2 = await ranksOf();
    check(m1.length === 5 && new Set(m1).size === 5 && m1.every((x) => x >= 1000 && x <= 1999),
      "WS MatchFighters hạng 2000: 5 hạng KHÁC nhau, tất cả trong [1000, 1999]", JSON.stringify(m1));
    check(m2.length === 5 && m2.every((x) => x >= 1000 && x <= 1999) && m2.join() !== m1.join(),
      "bấm 'Đổi' (MatchFighters lần 2): danh sách KHÁC lần trước, vẫn trong [1000, 1999]", JSON.stringify(m2));

    // ---------- (9) #167 Lôi Đài 3 ô dùng CHUNG dải một nửa ----------
    if (vnHour < 8) {
      console.log("SKIP  Lôi Đài: 0h–8h đóng cửa (ShadowExplain_rule điều 12) — bỏ phần dải hạng Lôi Đài");
    } else {
      const dinfo = D(await A.s.ask("DarkArenaInfo", [])) || {};
      const dr = Number((dinfo.rank || {}).rank) || 0;
      const dfoes = D(await A.s.ask("MatcDarkhFighters", [])) || {};
      const dranks = Object.values(dfoes).map((x) => Number(x.rank)).filter((x) => x > 0).sort((a, b) => a - b);
      const dlo = dr > 10 ? Math.floor(dr / 2) : 1;
      check(dranks.length === 3 && new Set(dranks).size === 3 && dranks.every((x) => x >= dlo && x < dr),
        "#167 Lôi Đài 3 ô bốc trong CÙNG dải một nửa của hạng " + dr + " ([" + dlo + ", " + (dr - 1) + "])",
        "hạng=" + JSON.stringify(dranks));
    }
    // ---------- (10) J99 WS: top 4 thấy nhau ĐÚNG 3 ô + đánh XUỐNG hạng KHÔNG đổi hạng ai ----------
    // Ghim A = hạng 2, B = hạng 4 vào bảng xếp hạng (`server_state` name 'arena', nạp MỘT lần lúc Login)
    // rồi restart mock; session cũ mất nên đăng nhập lại bằng /auth?api=signin như mục (8).
    for (const a of [A, B]) { try { a.s.close(); } catch (e) { /* */ } }
    await H.stopMock();
    await sql("INSERT INTO server_state (server_id, name, data, updated_at) VALUES (1, 'arena', $1::jsonb, now()) "
      + "ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data",
      [JSON.stringify({ byRank: { 2: A.s.playerId, 4: B.s.playerId }, cards: {}, defNotes: {} })], SCHEMA);
    await H.startMock();
    const signin = async (acc) => {
      const b = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([acc.user, acc.pass]) })).json();
      acc.accountId = Number(b[0]); acc.key = b[1];
      acc.s = await login(acc);
      return acc.s;
    };
    await signin(A); await signin(B);
    const tA = await rankOf(A.s), tB = await rankOf(B.s);
    check(tA === 2 && tB === 4, "J99 ghim hạng: A = 2, B = 4", "A=" + tA + " B=" + tB);
    const fights2 = async (s) => Object.keys(D(await s.ask("MatchFighters", [])) || {}).map(Number).sort((x, y) => x - y);
    const m1b = await fights2(A.s), m2b = await fights2(A.s);
    check(m1b.join() === "1,3,4" && m2b.join() === "1,3,4",
      "J99 WS hạng 2: MatchFighters (bấm 'Đổi' 2 lần) LUÔN trả ĐÚNG 3 ô [1,3,4]", JSON.stringify(m1b) + " / " + JSON.stringify(m2b));
    const mb = await fights2(B.s);
    check(mb.join() === "1,2,3", "J99 WS hạng 4: MatchFighters trả ĐÚNG 3 ô [1,2,3]", JSON.stringify(mb));

    // (10a) hạng 2 ĐÁNH XUỐNG hạng 4 và THẮNG ⇒ không đổi hạng ai, lịch sử hai bên vẫn ghi (rank_change 0).
    const aH0 = (await histA(A.s)).length, bH0 = (await histA(B.s)).length;
    let r2 = await attack(A.s, B.s.playerId, true);
    check(!errOf(r2) && Number(D(r2).note_id) > 0, "J99 hạng 2 đánh THẮNG hạng 4: trận được áp, có dòng lịch sử",
      JSON.stringify(errOf(r2) || D(r2)));
    const nA = await rankOf(A.s), nB = await rankOf(B.s);
    check(nA === 2 && nB === 4, "J99 đánh XUỐNG hạng mà THẮNG: hạng HAI BÊN GIỮ NGUYÊN (A=2, B=4)", "A=" + nA + " B=" + nB);
    const aH1b = await histA(A.s), bH1b = await histA(B.s);
    check(aH1b.length === aH0 + 1 && Number(aH1b[0].rank_change) === 0,
      "J99 lịch sử bên CÔNG vẫn ghi dòng, rank_change = 0",
      "n=" + aH0 + "→" + aH1b.length + " rank_change=" + (aH1b[0] || {}).rank_change);
    check(bH1b.length === bH0 + 1 && Number(bH1b[0].rank_change) === 0 && Number(bH1b[0].viewer_rank_change) === 0,
      "J99 lịch sử bên THỦ vẫn ghi dòng (bị đánh), rank_change = 0",
      "n=" + bH0 + "→" + bH1b.length + " rank_change=" + (bH1b[0] || {}).rank_change);

    // (10b) ĐỐI CHỨNG DƯƠNG: hạng 4 ĐÁNH LÊN hạng 2 và THẮNG ⇒ ĐỔI hạng (điều 2 PkExplain_pkintro3).
    r2 = await attack(B.s, A.s.playerId, true);
    check(!errOf(r2) && Number(D(r2).note_id) > 0, "J99 hạng 4 đánh THẮNG hạng 2: trận được áp", JSON.stringify(errOf(r2) || D(r2)));
    const uA = await rankOf(A.s), uB = await rankOf(B.s);
    check(uA === 4 && uB === 2, "J99 đánh LÊN hạng mà THẮNG ⇒ ĐỔI hạng hai bên (B 4→2, A 2→4)", "A=" + uA + " B=" + uB);
    const aH3b = await histA(A.s), bH3b = await histA(B.s);
    check(Number((bH3b[0] || {}).rank_change) === 2, "J99 bên công LÊN 2 bậc (rank_change = +2)", String((bH3b[0] || {}).rank_change));
    check(Number((aH3b[0] || {}).viewer_rank_change) === -2, "J99 bên thủ TỤT 2 bậc (viewer_rank_change = -2)", String((aH3b[0] || {}).viewer_rank_change));
  } catch (e) {
    check(false, "test chạy hết (không throw)", e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e.message);
  } finally {
    for (const a of accs) { try { if (a.s) a.s.close(); } catch (e) { /* */ } }
    await H.finish();
  }
  console.log("\nTỔNG: " + H.pass + " PASS / " + H.fail + " FAIL");
  process.exit(H.fail ? 1 : 0);
})();
