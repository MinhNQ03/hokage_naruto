// T45d — HYBRID Lôi Đài (3 ván): DarkArenaFight trả NGAY `local_fight` + `server_settle:1` (gói nhỏ), server mô phỏng NỀN (mỗi ván một
// job) rồi tự chốt: hạng, lịch sử (3 cột), lượt, lưu DB. Kiểm: (1) reply nhỏ + cờ; (2) không báo ⇒ tự chốt; (3) báo TRƯỚC khi job
// xong ⇒ reply giữ rồi trả kết quả SERVER dù client báo ngược; (5) ngắt kết nối trước khi job xong ⇒ vẫn vào DB; (8) báo muộn không chốt 2 lần.
// Chạy: PGDATABASE=ninja_test node work/tools/tests/t45g_dark.js
const path = require("path");
const PORTS = require("../ports");
const SCHEMA = process.env.T45GD_SCHEMA || PORTS.schema("t45gd");
const DB = PORTS.testDatabase();
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(77, "T45GD_MOCK_PORT") });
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
  console.log("== t45gd_dark_server: mock " + H.mockPort + " · schema " + SCHEMA + " ==");
  await H.prepare();
  await H.startMock({ MOCK_DARK_HOUR: "15", BATTLE_SYNC_REPLY: "0", BATTLE_BG_TEST_DELAY_MS: "1500" });
  try {
    const stamp = Date.now();
    const up = await signup("t45gd_" + stamp, "pw" + stamp);
    let w = await login(up[0], up[1], 1);
    const myId = Number(w.playerId) || 0;
    w.close();
    check(await waitOffline(myId), "nhân vật offline trước khi dựng hồ sơ");
    const aid = await adminId();
    const adjust = require(path.join(SERVER, "../admin/api/adjust"));
    await adjust.adjust(actx(aid, [myId], { level: 51, reason: "T45g: lên cấp mở Lôi Đài" }));
    for (const hid of HEROES) await adjust.grantBag(actx(aid, [myId], { kind: "hero", ref_id: hid, delta: 1, reason: "T45g: ninja cho 3 đội" }));
    await waitPending(myId);
    w = await login(up[0], up[1], 1);
    // Lệnh admin áp cho nhân vật offline có thể tới sau lần đăng nhập khi máy tải nặng (chạy song song): chờ THEO
    // TRẠNG THÁI (đủ ninja đã cấp) thay vì đoán thời gian.
    let owned = heroesOf(D(await w.ask("GetHeros", [])));
    for (let i = 0; i < 60 && HEROES.some((hid) => !owned.includes(String(hid))); i += 1) {
      await sleep(250);
      owned = heroesOf(D(await w.ask("GetHeros", [])));
    }
    const teams = [owned.slice(0, 5).join(","), owned.slice(5, 10).join(","), owned.slice(10, 15).join(",")];
    for (const type of [2, 1]) await w.ask("SetDarkArenaLineup", [type, teams[0], teams[1], teams[2]]);
    const info = async () => D(await w.ask("DarkArenaInfo", []));
    const hist = async () => D(await w.ask("DarkArenaFightHistory", [])).history || [];
    const rankNow = async () => Number(((await info()).rank || {}).rank) || 0;
    const foes = D(await w.ask("MatcDarkhFighters", []));
    const foe = foes["1"] || Object.values(foes)[0];
    const foeId = Number(foe.player_id), foeRank = Number(foe.rank);
    const fightFoe = async (fid, force) => {
      await w.ask("ClearDarkArenaFightCD", []);
      await w.ask("PlayerDarkArenaInfo", [fid]);
      const r = await w.ask("DarkArenaFight", [fid, force || "WIN", "rq" + Date.now()]);
      return { r, d: D(r), bytes: JSON.stringify(r).length };
    };
    const waitHist = async (n, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if ((await hist()).length >= n) return Date.now() - t; await sleep(200); } return -1; };
    const rank0g = await rankNow(), fc0g = Number((await info()).fightCount) || 0;
    // (1)
    const F1 = await fightFoe(foeId, "WIN");
    check(!errOf(F1.r) && F1.d.local_fight === 1 && F1.d.server_settle === 1 && !F1.d.settled && Array.isArray(F1.d.seeds) && F1.d.seeds.length === 3 && F1.d.def_heros_1,
      "(1) DarkArenaFight trả local_fight:1 + server_settle:1 + 3 seed + đội thủ", JSON.stringify(errOf(F1.r) || { lf: F1.d.local_fight, ss: F1.d.server_settle }));
    check(F1.bytes < 20000, "(1) reply nhỏ < 20 KB", F1.bytes + " byte");
    check((Number((await info()).fightCount) || 0) === fc0g + 1, "(1) lượt trừ đúng 1 ngay lúc vào trận");
    // (2)
    const ms2 = await waitHist(1, 20000);
    check(ms2 >= 0, "(2) KHÔNG gửi report: server tự chốt 3 ván, lịch sử +1 sau " + ms2 + " ms");
    check((await rankNow()) === foeRank, "(2) hạng đổi " + rank0g + " → " + foeRank, "now=" + (await rankNow()));
    const row = (await hist())[0] || {};
    check([1, 2, 3].every((i) => Number(row["is_atk_win_" + i]) === 1), "(2) lịch sử 3 cột thắng (ép WIN)", JSON.stringify([row.is_atk_win_1, row.is_atk_win_2, row.is_atk_win_3]));
    check((Number((await info()).fightCount) || 0) === fc0g + 1, "(2) lượt vẫn đúng c0+1");
    // (8) báo muộn, client nói THUA ⇒ trả kết quả server, không chốt lại
    const late = await w.ask("ArenaFightReport", [foeId, 0, "2,2,2", F1.d.seeds.join(",")]);
    check(!errOf(late) && D(late).isWin === 1 && (await hist()).length === 1 && (await rankNow()) === foeRank, "(8) báo muộn (client thua) ⇒ trả thắng của SERVER, vẫn 1 dòng lịch sử, hạng không đổi", JSON.stringify(errOf(late) || D(late)));
    // (3) báo TRƯỚC khi job xong
    const foes2 = D(await w.ask("MatcDarkhFighters", []));
    const foe2 = Object.values(foes2).sort((a, b) => Number(a.rank) - Number(b.rank))[0];
    const F2 = await fightFoe(Number(foe2.player_id), "WIN");
    const t3 = Date.now();
    const rep3 = await w.ask("ArenaFightReport", [Number(foe2.player_id), 0, "2,2,2", F2.d.seeds.join(",")]);
    check(!errOf(rep3) && D(rep3).isWin === 1 && Date.now() - t3 >= 700, "(3) report TRƯỚC job: reply bị giữ " + (Date.now() - t3) + " ms rồi trả kết quả SERVER (thắng)", JSON.stringify(errOf(rep3) || D(rep3)));
    check((await hist()).length === 2 && (await rankNow()) === Number(foe2.rank), "(3) đúng 1 dòng thêm + hạng " + foe2.rank, "hist=" + (await hist()).length + " rank=" + (await rankNow()));
    // (5) ngắt kết nối trước khi job xong
    const foes3 = D(await w.ask("MatcDarkhFighters", []));
    const foe3 = Object.values(foes3).sort((a, b) => Number(a.rank) - Number(b.rank))[0];
    const F3 = await fightFoe(Number(foe3.player_id), "WIN");
    w.close();
    await sleep(8000);
    const si2 = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify(["t45gd_" + stamp, "pw" + stamp]) })).json();
    w = await login(si2[0], si2[1], 1);
    check((await hist()).length === 3 && (await rankNow()) === Number(foe3.rank), "(5) ngắt kết nối trước khi job xong ⇒ lịch sử 3 dòng + hạng " + foe3.rank + " ĐÃ vào DB", "hist=" + (await hist()).length + " rank=" + (await rankNow()));
    check(/\[battle\] nền dark sim=[\d.]+ms chờ=[\d.]+ms hàng=\d+ ván=3/.test(H.mockSvc.logs.join("")), "log '[battle] nền dark sim=… ván=3'");
    // (6) J303 best-of-3 dừng sớm: client báo 2-0 (ván 3 = 0) ⇒ server chấp nhận, lịch sử ghi 1,1,0 (không có ván 3).
    const foes6 = D(await w.ask("MatcDarkhFighters", []));
    const foe6 = Object.values(foes6).sort((a, b) => Number(a.rank) - Number(b.rank))[0];
    const F6 = await fightFoe(Number(foe6.player_id), "WIN");
    const rep6 = await w.ask("ArenaFightReport", [Number(foe6.player_id), 1, "1,1,0", F6.d.seeds.join(","), replayOf(F6.d.seeds[0], true, "w1"), replayOf(F6.d.seeds[1], true, "w2"), ""]);
    check(!errOf(rep6) && D(rep6).isWin === 1, "(6) report 2-0 (ván3=0) được chấp nhận", JSON.stringify(errOf(rep6) || D(rep6)));
    const row6 = (await hist())[0] || {};
    check(row6.is_atk_win_1 === 1 && row6.is_atk_win_2 === 1 && row6.is_atk_win_3 === 0 && row6.is_atk_win === 1, "(6) lịch sử 1,1,0 (2 ván thắng, không ván 3)", JSON.stringify([row6.is_atk_win_1, row6.is_atk_win_2, row6.is_atk_win_3, row6.is_atk_win]));
    // (7) J303 0-2 (ván 3 = 0) ⇒ thua, lịch sử 2,2,0.
    const foes7 = D(await w.ask("MatcDarkhFighters", []));
    const foe7 = Object.values(foes7).sort((a, b) => Number(a.rank) - Number(b.rank))[0];
    const F7 = await fightFoe(Number(foe7.player_id), "LOSE");
    const rep7 = await w.ask("ArenaFightReport", [Number(foe7.player_id), 0, "2,2,0", F7.d.seeds.join(","), replayOf(F7.d.seeds[0], false, "l1"), replayOf(F7.d.seeds[1], false, "l2"), ""]);
    check(!errOf(rep7) && D(rep7).isWin === 0, "(7) report 0-2 (ván3=0) được chấp nhận", JSON.stringify(errOf(rep7) || D(rep7)));
    const row7 = (await hist())[0] || {};
    check(row7.is_atk_win_1 === 2 && row7.is_atk_win_2 === 2 && row7.is_atk_win_3 === 0 && row7.is_atk_win === 0, "(7) lịch sử 2,2,0", JSON.stringify([row7.is_atk_win_1, row7.is_atk_win_2, row7.is_atk_win_3, row7.is_atk_win]));
  } catch (e) {
    check(false, "test chạy hết (không throw)", e.stack ? e.stack.split("\n").slice(0, 4).join(" | ") : e.message);
  } finally {
    try { if (w) w.close(); } catch (e) { /* */ }
    await H.finish();
  }
  console.log("\nTỔNG: " + H.pass + " PASS / " + H.fail + " FAIL");
  process.exit(H.fail ? 1 : 0);
})();
