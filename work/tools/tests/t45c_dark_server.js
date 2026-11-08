// T45c — Lôi Đài: SERVER mô phỏng 3 ván + chốt kết quả ngay ở DarkArenaFight (giờ ép bằng MOCK_DARK_HOUR, chỉ MOCK_TEST).
// Chạy: node work/tools/tests/t45c_dark_server.js
const path = require("path");
const PORTS = require("../ports");
const SCHEMA = process.env.T45C_SCHEMA || PORTS.schema("t45c");
const DB = PORTS.testDatabase();
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(67, "T45C_MOCK_PORT") });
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
  console.log("== t45c_dark_server: mock " + H.mockPort + " · schema " + SCHEMA + " ==");
  await H.prepare();
  await H.startMock({ MOCK_DARK_HOUR: "3" });
  try {
    const stamp = Date.now();
    const up = await signup("t45c_" + stamp, "pw" + stamp);
    let w = await login(up[0], up[1], 1);
    const myId = Number(w.playerId) || 0;
    w.close();
    check(await waitOffline(myId), "nhân vật offline trước khi dựng hồ sơ");
    const aid = await adminId();
    const adjust = require(path.join(SERVER, "../admin/api/adjust"));
    await adjust.adjust(actx(aid, [myId], { level: 51, reason: "T45c: lên cấp mở Lôi Đài" }));
    for (const hid of HEROES) await adjust.grantBag(actx(aid, [myId], { kind: "hero", ref_id: hid, delta: 1, reason: "T45c: ninja cho 3 đội" }));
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
    const rank0 = await rankNow(), fc0 = Number((await info()).fightCount) || 0;
    check(rank0 > foeRank && foeId > 800000, "đối thủ hạng cao hơn", "rank=" + rank0 + " foe=" + foeRank);

    // ---- (1) GIỜ KHOÁ 0h-8h (ép MOCK_DARK_HOUR=3): từ chối, không tiêu lượt, không mô phỏng ----
    const closed = await w.ask("DarkArenaFight", [foeId, "WIN"]);
    check(codeOf(closed) === 20008, "giờ khoá 0h–8h ⇒ 20008", JSON.stringify(errOf(closed) || D(closed)).slice(0, 100));
    check((Number((await info()).fightCount) || 0) === fc0 && (await hist()).length === 0, "giờ khoá: không tiêu lượt, không có lịch sử");
    w.close();
    await H.stopMock();
    await H.startMock({ MOCK_DARK_HOUR: "15" });
    const si = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify(["t45c_" + stamp, "pw" + stamp]) })).json();
    w = await login(si[0], si[1], 1);

    const fight = async (fid, force) => {
      await w.ask("ClearDarkArenaFightCD", []);
      await w.ask("PlayerDarkArenaInfo", [fid]);
      const t = Date.now();
      const r = await w.ask("DarkArenaFight", [fid, force || "", "rq" + t]);
      return { r, ms: Date.now() - t };
    };
    const rounds = (d) => [d.fightData1, d.fightData2, d.fightData3].map((x) => { try { return JSON.parse(x); } catch (e) { return null; } });

    // ---- (2) THẮNG: 3 biên bản đúng định dạng client, đổi hạng + lịch sử NGAY ----
    const W = await fight(foeId, "WIN");
    const d = D(W.r);
    const rp = rounds(d);
    check(!errOf(W.r) && !d.local_fight && d.settled === true && d.isWin === 1 && Number(d.useZip) === 0, "reply: settled, isWin=1, không local_fight, useZip=0", JSON.stringify(errOf(W.r) || { s: d.settled, w: d.isWin, lf: d.local_fight }));
    check(rp.every((x, i) => x && typeof x.bm === "string" && typeof x.result === "boolean" && x.seed === d.seeds[i] && x.arena_protocol === 2 && x.maxframetime > 0), "fightData1..3 đúng định dạng client đọc (bm, result, seed từng ván, arena_protocol 2)");
    check(rp.filter((x) => x.result).length >= 2 && d.wins.length === 3, "thắng cả trận = ≥2/3 ván", JSON.stringify(d.wins));
    const rank1 = await rankNow(), h1 = await hist();
    check(rank1 === foeRank, "thắng: đổi hạng NGAY (" + rank0 + " → " + foeRank + ")", "now=" + rank1);
    check(h1.length === 1 && Number(h1[0].rank_change) === rank0 - foeRank && [1, 2, 3].every((i, k) => Number(h1[0]["is_atk_win_" + i]) === (d.wins[k] === 1 ? 1 : 0)), "lịch sử có 1 dòng: rank_change + is_atk_win_1..3 khớp từng ván", JSON.stringify(h1[0] || {}).slice(0, 160));
    check((Number((await info()).fightCount) || 0) === fc0 + 1, "tiêu đúng 1 lượt");
    const hi = await w.ask("DarkArenaFightHistoryInfo", [Number(d.note_id), 2]);
    const hfd = D(hi).history && D(hi).history.fight_data;
    check(typeof hfd === "string" && JSON.parse(hfd).seed === d.seeds[1], "xem lại ván 2 từ lịch sử trả đúng biên bản", String(hfd).slice(0, 40));
    console.log("INFO  DarkArenaFight 3 ván: " + W.ms + " ms; fightData " + [d.fightData1, d.fightData2, d.fightData3].map((x) => x.length).join("+") + " B");

    // ---- (3) báo lặp từ client: không áp lại; báo khác bị từ chối ----
    const again = await w.ask("ArenaFightReport", [foeId, 1, d.wins.join(","), d.seeds.join(",")]);
    check(!errOf(again) && (await hist()).length === 1 && (await rankNow()) === rank1, "ArenaFightReport sau trận: KHÔNG áp lại", JSON.stringify(errOf(again) || D(again)));
    const lie = await w.ask("ArenaFightReport", [foeId, 0, "2,2,2", d.seeds.join(",")]);
    // T45d: kết quả SERVER là chuẩn — báo khác không đổi gì và nhận lại kết quả server (thay vì lỗi).
    check(!errOf(lie) && D(lie).isWin === 1 && (await hist()).length === 1 && (await rankNow()) === rank1, "báo kết quả KHÁC: trả kết quả SERVER, không đổi gì", JSON.stringify(errOf(lie) || D(lie)).slice(0, 80));

    // ---- (4) THUA: giữ hạng, vẫn có lịch sử ----
    const foes2 = D(await w.ask("MatcDarkhFighters", []));
    const foe2 = Object.values(foes2).sort((a, b) => Number(a.rank) - Number(b.rank))[0];
    const rb = await rankNow();
    const L = await fight(Number(foe2.player_id), "LOSE");
    const dl = D(L.r);
    check(!errOf(L.r) && dl.isWin === 0 && dl.settled === true && rounds(dl).filter((x) => x.result).length <= 1, "THUA: isWin=0, ≤1 ván thắng", JSON.stringify(errOf(L.r) || { w: dl.isWin, wins: dl.wins }));
    check((await rankNow()) === rb, "thua: GIỮ hạng (" + rb + ")");
    const h2 = await hist();
    check(h2.length === 2 && Number(h2[0].rank_change) === 0, "thua: lịch sử có dòng mới, rank_change=0");
    console.log("INFO  DarkArenaFight (thua): " + L.ms + " ms");

    // ---- (5) kết quả tự nhiên (không ép): isWin khớp số ván thắng ----
    const N = await fight(Number(foe2.player_id), "");
    const dn = D(N.r);
    check(!errOf(N.r) && (dn.isWin === 1) === (rounds(dn).filter((x) => x.result).length >= 2), "không ép: isWin khớp số ván thắng", JSON.stringify(errOf(N.r) || { w: dn.isWin }));

    // ---- (6) ledger: lệnh khác đổi kim cương trong lúc DarkArenaFight chờ worker ⇒ không ghi trùng ----
    {
      await w.ask("ClearDarkArenaFightCD", []);
      await w.ask("PlayerDarkArenaInfo", [Number(foe2.player_id)]);
      await sleep(600);
      const maxId = Number((await sql("SELECT COALESCE(MAX(id),0) m FROM ledger WHERE character_id = $1", [myId], SCHEMA))[0].m);
      const pf = w.ask("DarkArenaFight", [Number(foe2.player_id), "LOSE", "rqL"]);
      const pc = w.ask("ClearDarkArenaFightCD", []);
      const [rf, rc] = await Promise.all([pf, pc]);
      await sleep(1200);
      const rows = await sql("SELECT cmd, kind, before, after FROM ledger WHERE character_id = $1 AND id > $2 ORDER BY id", [myId, maxId], SCHEMA);
      const keys = rows.map((x) => [x.cmd, x.kind, x.before, x.after].join("|"));
      check(!errOf(rf) && !errOf(rc) && new Set(keys).size === keys.length && rows.filter((x) => x.kind === "stone").length === 1, "ledger: không dòng trùng khi lệnh khác chen vào lúc chờ worker", keys.join(" ; "));
    }

    // ---- (7) hết lượt vẫn chặn (20006) ----
    let blocked = null;
    for (let i = 0; i < 6 && !blocked; i += 1) { const x = await fight(Number(foe2.player_id), "LOSE"); if (errOf(x.r)) blocked = x.r; }
    check(blocked && codeOf(blocked) === 20006, "quá lượt/ngày ⇒ 20006", JSON.stringify(errOf(blocked) || "không bị chặn"));
  } catch (e) {
    check(false, "test chạy hết (không throw)", e.stack ? e.stack.split("\n").slice(0, 4).join(" | ") : e.message);
  } finally {
    await H.finish();
  }
  console.log("\nTỔNG: " + H.pass + " PASS / " + H.fail + " FAIL");
  process.exit(H.fail ? 1 : 0);
})();
