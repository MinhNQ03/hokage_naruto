// J64 — bug #139: TRẬN LÔI ĐÀI KAGE 3 VÁN chưa đánh được.
//
// Gốc: `handlers/zzz_dark_arena.js` từ chối `DarkArenaFight` bằng 42000 (ERROR_REPLAYDATA) vì mock
// không có engine sinh `fightData1..3`, còn client chỉ PHÁT LẠI 3 biên bản đó. Nay làm ĐÚNG cách Đấu
// trường thường (#117): server trả `local_fight` + 3 đội thủ + 3 seed, CLIENT tự chạy 3 ván như PvE rồi
// báo kết quả THẬT qua `ArenaFightReport`; server áp hạng (ShadowExplain_rule điều 7) + ghi Lịch sử +
// lưu biên bản từng ván để xem lại.
//
// Test này là ĐỐI CHỨNG ÂM theo từng luật: báo thắng phải đổi hạng; báo thua KHÔNG đổi; báo gian (không
// có trận mở, seed sai, kết quả chung lệch số ván) bị TỪ CHỐI, không tiêu/ghi gì; lượt chỉ tiêu 1 lần
// mỗi trận; Lịch sử có dòng + xem lại được từng ván; hạng đã đổi vẫn còn sau khi offline/restart.
//
// Chạy: MOCK_PORT=39000 PGDATABASE=ninja_test T15D_SCHEMA=j93 \
//       node work/tools/tests/t15d_loi_dai_fight.js
const path = require("path");
const PORTS = require("../ports");
const SCHEMA = process.env.T15D_SCHEMA || PORTS.schema("t15d_fight");
const DB = PORTS.testDatabase();
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(64, "T15D_FIGHT_MOCK_PORT") });
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const codeOf = (r) => Number((errOf(r) || {}).code) || 0;
const HEROES = [10010, 10020, 10030, 10040, 10050, 10060, 10070, 10080, 10090, 10100, 10110, 10120, 10130, 10140, 10150];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Dùng bộ đếm của Harness để dòng "TỔNG: … PASS / … FAIL" ở cuối là kết quả thật của file này.
function check(ok, msg, detail) {
  return H.check(msg, !!ok, detail);
}

async function signup(user, pass) {
  const r = await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) });
  return r.json();
}
async function login(accountId, sessionKey, serverId) {
  const s = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
  const r = await s.ask("Login", [accountId, sessionKey, serverId || 1]);
  const me = Number(D(r).player_id) || 0;
  if (!me) throw new Error("Login lỗi: " + JSON.stringify(errOf(r) || r).slice(0, 200));
  s.playerId = me;
  await s.ask("PlayerInfo", []);
  return s;
}
async function adminId() {
  const rows = await sql("SELECT id FROM admin_users ORDER BY id LIMIT 1", [], SCHEMA);
  return Number(rows[0] && rows[0].id) || 0;
}
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });
async function waitOffline(characterId) {
  for (let i = 0; i < 60; i += 1) {
    const rows = await sql("SELECT online_at FROM characters WHERE id = $1", [characterId], SCHEMA);
    if (!rows.length || rows[0].online_at === null) return true;
    await sleep(200);
  }
  return false;
}
async function waitPending(characterId) {
  for (let i = 0; i < 80; i += 1) {
    const rows = await sql("SELECT status, count(*)::int AS n FROM admin_pending_changes WHERE character_id = $1 GROUP BY status", [characterId], SCHEMA);
    if (!rows.length || !rows.some((r) => r.status !== "applied")) return true;
    await sleep(150);
  }
  return false;
}
const heroesOf = (data) => {
  const bag = (data && data.heros) || {};
  return (Array.isArray(bag) ? bag : Object.values(bag)).map((h) => String((h && (h.hero_id || h.id)) || "")).filter(Boolean);
};
// Biên bản đúng dạng client ghi: `bm` chuỗi, result/seed/arena_protocol/maxframetime (arena_replay.validRecord).
const replayOf = (seed, isWin, tag) => JSON.stringify({ bm: "t15d_" + tag, result: !!isWin, seed: Number(seed), arena_protocol: 2, maxframetime: 160 });

(async () => {
  console.log("== t15d_loi_dai_fight: mock " + H.mockPort + " · schema " + SCHEMA + " · DB " + DB + " ==");
  await H.prepare();
  await H.startMock();

  const stamp = Date.now();
  const user = "t15dfight_" + stamp;
  const pass = "pw" + stamp;
  const up = await signup(user, pass);
  check(Array.isArray(up) && !!up[0], "đăng ký tài khoản test", JSON.stringify(up).slice(0, 80));
  let w = await login(up[0], up[1], 1);
  const myId = Number(w.playerId) || 0;
  check(myId > 0, "lấy được id nhân vật", "id=" + myId);
  w.close();
  check(await waitOffline(myId), "nhân vật offline trước khi dựng hồ sơ (online_at = NULL)");

  // Hồ sơ: cấp 52 (DARK_ARENA_OPEN_LV) + 15 ninja, đi đúng đường console GM như người vận hành.
  const aid = await adminId();
  const adjust = require(path.join(SERVER, "../admin/api/adjust"));
  await adjust.adjust(actx(aid, [myId], { level: 51, reason: "T15d fight test: lên cấp mở Lôi Đài" }));
  for (const hid of HEROES) {
    await adjust.grantBag(actx(aid, [myId], { kind: "hero", ref_id: hid, delta: 1, reason: "T15d fight test: thêm ninja cho 3 đội" }));
  }
  w = await login(up[0], up[1], 1);
  const attr = D(await w.ask("PlayerInfo", [])).player_attr || {};
  const owned = heroesOf(D(await w.ask("GetHeros", [])));
  check(Number(attr.team_lv) === 52 && owned.length >= 15, "hồ sơ Lv52 + ≥15 ninja (mở Lôi Đài, đủ 3 đội 5 người)", "lv=" + attr.team_lv + " ninja=" + owned.length);

  // Đội hình 3 đội công + 3 đội thủ = chính 15 ninja đó (client gửi [1|2, đội1, đội2, đội3]).
  const teams = [owned.slice(0, 5).join(","), owned.slice(5, 10).join(","), owned.slice(10, 15).join(",")];
  for (const type of [2, 1]) {
    const r = await w.ask("SetDarkArenaLineup", [type, teams[0], teams[1], teams[2]]);
    check(!errOf(r), "lưu đội hình " + (type === 2 ? "THỦ" : "CÔNG") + " 3 đội (điều 3)", JSON.stringify(errOf(r) || {}));
  }

  const info0 = D(await w.ask("DarkArenaInfo", []));
  const rank0 = Number((info0.rank || {}).rank) || 0;
  const fc0 = Number(info0.fightCount) || 0;
  const foes0 = D(await w.ask("MatcDarkhFighters", []));
  const foe1 = foes0["1"] || Object.values(foes0)[0] || {};
  const foeId1 = Number(foe1.player_id);
  const foeRank1 = Number(foe1.rank);
  check(rank0 > 0 && foeId1 > 800000 && foeRank1 > 0 && foeRank1 < rank0,
    "màn Lôi Đài có hạng + 3 đối thủ hạng CAO HƠN (điều 7 mới đổi hạng)", "rank=" + rank0 + " foe=" + foeId1 + "/rank " + foeRank1);

  // ĐỐI CHỨNG ÂM 1: báo kết quả khi KHÔNG có trận mở ⇒ 18006, không ghi lịch sử.
  const noMatch = await w.ask("ArenaFightReport", [foeId1, 1, "1,1,1", "1,2,3"]);
  check(codeOf(noMatch) === 18006, "báo kết quả khi KHÔNG có trận mở ⇒ 18006 (không áp hạng)", JSON.stringify(errOf(noMatch) || {}));

  // Ván 1: mở trận THUA 0-3 (client khai báo kết quả THẬT của trận nó vừa chạy).
  const f1 = await w.ask("DarkArenaFight", [foeId1]);
  const d1 = D(f1);
  const seeds1 = (Array.isArray(d1.seeds) ? d1.seeds : []).map(Number);
  const defs1 = [d1.def_heros_1, d1.def_heros_2, d1.def_heros_3].map((x) => { try { return JSON.parse(x); } catch (e) { return []; } });
  check(!errOf(f1) && Number(d1.local_fight) === 1 && seeds1.length === 3 && defs1.every((x) => x.length > 0),
    "DarkArenaFight giao trận: local_fight + 3 seed + 3 đội thủ đủ chỉ số (như ArenaFight #117)",
    JSON.stringify(errOf(f1) || { seeds: seeds1.length, defs: defs1.map((x) => x.length) }));
  const afterOpen = D(await w.ask("DarkArenaInfo", []));
  check(Number(afterOpen.fightCount) === fc0 + 1 && Number(afterOpen.lastFightTime) > 0,
    "mở trận TIÊU đúng 1 lượt (fightCount " + fc0 + "→" + afterOpen.fightCount + ") + đặt CD 600 s", "lastFightTime=" + afterOpen.lastFightTime);

  // ĐỐI CHỨNG ÂM 2: seed SAI ⇒ từ chối, KHÔNG tiêu biên nhận (trận vẫn mở để báo lại đúng).
  const wrongSeeds = [String(seeds1[0] + 1), String(seeds1[1]), String(seeds1[2])].join(",");
  const badSeed = await w.ask("ArenaFightReport", [foeId1, 0, "2,2,2", wrongSeeds]);
  const afterBad = D(await w.ask("DarkArenaInfo", []));
  check(codeOf(badSeed) === 43003 && Number(afterBad.fightCount) === Number(afterOpen.fightCount) && Number(afterBad.rank.rank) === rank0,
    "báo GIAN (seed sai) ⇒ 43003, không áp hạng/lịch sử và biên nhận vẫn còn", JSON.stringify(errOf(badSeed) || {}));

  const lossReps = seeds1.map((s, i) => replayOf(s, false, "loss" + i));
  const loss = await w.ask("ArenaFightReport", [foeId1, 0, "2,2,2", seeds1.join(","), lossReps[0], lossReps[1], lossReps[2]]);
  const lossRow = (D(await w.ask("DarkArenaFightHistory", [])).history || [])[0] || {};
  const afterLoss = D(await w.ask("DarkArenaInfo", []));
  check(!errOf(loss) && Number(D(loss).isWin) === 0 && Number(D(loss).note_id) > 0,
    "báo THUA cả trận (0-3) ⇒ nhận kết quả, có dòng lịch sử", JSON.stringify(errOf(loss) || D(loss)));
  check(Number(afterLoss.rank.rank) === rank0 && Number(lossRow.rank_change) === 0,
    "THUA KHÔNG đổi hạng (điều 7 chỉ đổi khi thắng)", "rank " + rank0 + "→" + afterLoss.rank.rank + " rank_change=" + lossRow.rank_change);
  const repInfo = D(await w.ask("DarkArenaFightHistoryInfo", [Number(lossRow.id), 2]));
  check(Number(lossRow.is_atk_win_1) === 2 && Number(lossRow.is_atk_win_2) === 2 && Number(lossRow.is_atk_win_3) === 2
    && String((repInfo.history || {}).fight_data || "") === lossReps[1],
    "Lịch sử: 3 cột is_atk_win_1..3 + xem lại được ĐÚNG biên bản ván 2 (ShadowNotesItemRender/NotesView)",
    "row=" + Number(lossRow.id) + " replay=" + String((repInfo.history || {}).fight_data || "").slice(0, 30));

  // CD 600 s: mở trận kế phải xoá CD bằng DARK_ARENA_CD_COST_STONE (50 KC) — đường có sẵn của màn.
  await adjust.adjust(actx(aid, [myId], { stone: 10000, reason: "T15d fight test: KC để xoá CD" }));
  await waitPending(myId);
  const clear = await w.ask("ClearDarkArenaFightCD", []);
  check(!errOf(clear), "xoá CD Lôi Đài bằng DARK_ARENA_CD_COST_STONE (điều 10) để đánh trận 2", JSON.stringify(errOf(clear) || {}));

  // Trận 2: THẮNG 2-1 ⇒ đổi hạng với đối thủ hạng cao hơn (điều 7).
  const foes1 = D(await w.ask("MatcDarkhFighters", []));
  const foe2 = foes1["1"] || Object.values(foes1)[0] || {};
  const foeId2 = Number(foe2.player_id);
  const foeRank2 = Number(foe2.rank);
  const f2 = await w.ask("DarkArenaFight", [foeId2]);
  const seeds2 = (Array.isArray(D(f2).seeds) ? D(f2).seeds : []).map(Number);
  check(!errOf(f2) && seeds2.length === 3, "mở trận 2 (đối thủ hạng " + foeRank2 + ")", JSON.stringify(errOf(f2) || {}));
  const winReps = [replayOf(seeds2[0], true, "win0"), replayOf(seeds2[1], true, "win1"), replayOf(seeds2[2], false, "win2")];
  // ĐỐI CHỨNG ÂM 3: nói THẮNG nhưng 3 ván đều thua ⇒ từ chối, biên nhận vẫn còn để báo lại đúng.
  const lie = await w.ask("ArenaFightReport", [foeId2, 1, "2,2,2", seeds2.join(",")]);
  check(codeOf(lie) === 43003, "báo gian (nói THẮNG nhưng 0 ván thắng) ⇒ 43003", JSON.stringify(errOf(lie) || {}));
  const win = await w.ask("ArenaFightReport", [foeId2, 1, "1,1,2", seeds2.join(","), winReps[0], winReps[1], winReps[2]]);
  const afterWin = D(await w.ask("DarkArenaInfo", []));
  const hist2 = D(await w.ask("DarkArenaFightHistory", [])).history || [];
  const winRow = hist2[0] || {};
  check(!errOf(win) && Number(D(win).isWin) === 1 && Number(D(win).replay) === 3,
    "báo THẮNG 2-1 ⇒ áp kết quả + lưu 3 biên bản", JSON.stringify(errOf(win) || D(win)));
  check(Number(afterWin.rank.rank) === foeRank2 && Number(winRow.rank_change) === rank0 - foeRank2,
    "THẮNG + đối thủ hạng cao hơn ⇒ ĐỔI HẠNG (điều 7)", "rank " + rank0 + "→" + afterWin.rank.rank + " (đối thủ " + foeRank2 + ")");
  check(hist2.length === 2 && Number(winRow.is_atk_win_1) === 1 && Number(winRow.is_atk_win_2) === 1 && Number(winRow.is_atk_win_3) === 2,
    "Lịch sử có dòng thứ 2 (mới nhất trước) đúng 3 cột thắng/thắng/thua", "rows=" + hist2.length);
  check(Number(afterWin.fightCount) === fc0 + 2, "lượt: mỗi TRẬN tiêu đúng 1 lượt (không phải mỗi ván) — fightCount=" + afterWin.fightCount);

  // ĐỐI CHỨNG ÂM 4: báo lại lần hai KHÔNG ghi trùng; đối thủ khác (không có trận mở) ⇒ 18006.
  const dup = await w.ask("ArenaFightReport", [foeId2, 1, "1,1,2", seeds2.join(","), winReps[0], winReps[1], winReps[2]]);
  const histDup = D(await w.ask("DarkArenaFightHistory", [])).history || [];
  check(!errOf(dup) && histDup.length === 2, "báo lặp ĐÚNG trận vừa áp ⇒ không ghi thêm dòng lịch sử", "rows=" + histDup.length);
  const otherFoe = Number((Object.values(D(await w.ask("MatcDarkhFighters", [])))[1] || {}).player_id);
  const stray = await w.ask("ArenaFightReport", [otherFoe, 1, "1,1,1", "1,1,1"]);
  check(codeOf(stray) === 18006, "báo kết quả cho đối thủ KHÔNG có trận mở ⇒ 18006", JSON.stringify(errOf(stray) || {}));

  // T5b: hạng + lịch sử đã đổi phải được LƯU; tắt app/đăng nhập lại + restart mock vẫn còn.
  let saved = null;
  for (let i = 0; i < 60 && !saved; i += 1) {
    const rows = await sql("SELECT data FROM characters WHERE id = $1", [myId], SCHEMA);
    const data = rows[0] && (typeof rows[0].data === "string" ? JSON.parse(rows[0].data) : rows[0].data);
    const da = data && data.misc && data.misc.darkArena;
    if (da && Number(da.rank) === foeRank2) saved = da;
    else await sleep(150);
  }
  check(!!saved, "hạng mới được T5b ghi vào characters.data (không mất khi offline)", JSON.stringify(saved || {}));
  w.close();
  await waitOffline(myId);
  await H.stopMock();
  await H.startMock();
  // Phiên cũ nằm trong RAM của mock đã chết ⇒ xin phiên mới bằng /auth?api=signin (đúng đường client).
  const re = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([user, pass]) })).json();
  check(Array.isArray(re) && !!re[0], "sau restart: xin phiên mới bằng signin", JSON.stringify(re).slice(0, 80));
  w = await login(re[0], re[1], 1);
  const infoAfter = D(await w.ask("DarkArenaInfo", []));
  const histAfter = D(await w.ask("DarkArenaFightHistory", [])).history || [];
  const repAfter = D(await w.ask("DarkArenaFightHistoryInfo", [Number(winRow.id), 1]));
  check(Number(infoAfter.rank.rank) === foeRank2 && histAfter.length === 2
    && String((repAfter.history || {}).fight_data || "") === winReps[0],
    "offline + restart mock: hạng đã đổi, Lịch sử và biên bản xem lại vẫn còn",
    "rank=" + infoAfter.rank.rank + " rows=" + histAfter.length);

  await H.finish(); // in "TỔNG: N PASS / M FAIL", DROP schema, dừng mock rồi process.exit
})().catch(async (e) => {
  console.log("LỖI TEST: " + ((e && e.stack) || e));
  try { await H.finish(); } catch (e2) { process.exit(1); }
  process.exit(1);
});
