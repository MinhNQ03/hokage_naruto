// (mẫu từ t45b) T45b — Đấu trường: SERVER mô phỏng trận (engine client trong worker) và CHỐT kết quả ngay ở ArenaFight.
// Kiểm: fight_data đúng định dạng client đọc (PkTeamSet.js:506-562) + settled:true; lịch sử + hạng đổi NGAY
// sau reply khi thắng; thua giữ hạng; ArenaFightReport lặp không áp lại; biên bản lưu nén vẫn xem lại được
// (GetChatFightData trả JSON gốc); lượt tiêu đúng 1; trần thời gian của pool.
// Chạy: node work/tools/tests/t45b_arena_server.js
const path = require("path");
const PORTS = require("../ports");
const DB = PORTS.testDatabase();
const MODE = process.argv[2] || "";
if (!MODE) { // chạy cả 2 chế độ lần lượt
  let bad = 0;
  for (const m of ["off", "timeout", "broken"]) {
    const r = require("child_process").spawnSync(process.execPath, [__filename, m], { stdio: "inherit", env: process.env });
    if (r.status !== 0) bad++;
  }
  process.exit(bad ? 1 : 0);
}
// off = BATTLE_SERVER=0 (cờ tắt) | timeout = mọi trận quá hạn (BATTLE_TIMEOUT_MS=1) | broken = engine hỏng lúc nạp (vendor trống)
if (MODE === "off") process.env.BATTLE_SERVER = "0";
if (MODE === "timeout") process.env.BATTLE_TIMEOUT_MS = "1";
if (MODE === "broken") process.env.BATTLE_VENDOR_DIR = path.join(__dirname, "..", "reports", "T45b", "empty_vendor");
const SCHEMA = process.env.T45F_SCHEMA || PORTS.schema("t45f" + MODE.slice(0, 2));
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(MODE === "off" ? 67 : MODE === "timeout" ? 68 : 69, "T45F_MOCK_PORT") });
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const check = (ok, msg, detail) => H.check(msg, !!ok, detail);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });

async function signup(user, pass) { return (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) })).json(); }
async function login(acc) {
  const s = await WSC.connect(H.mockPort, { defaultTimeoutMs: 30000 });
  const r = await s.ask("Login", [acc.accountId, acc.key, 1]);
  s.playerId = Number(D(r).player_id) || 0;
  if (!s.playerId) throw new Error("Login lỗi");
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
const arenaInfo = (s) => s.ask("ArenaInfo", []).then((r) => D(r));
const rankOf = (s) => arenaInfo(s).then((d) => Number((d.rank || {}).rank) || 0);
const hist = (s) => s.ask("ArenaFightHistory", []).then((r) => D(r).history || []);

(async () => {
  console.log("== t45f_fallback[" + MODE + "]: mock " + H.mockPort + " · schema " + SCHEMA + " ==");
  await H.prepare();
  await H.startMock();
  let s = null;
  try {
    const stamp = Date.now();
    const aid = Number((await sql("SELECT id FROM admin_users ORDER BY id LIMIT 1", [], SCHEMA))[0].id) || 0;
    const adjust = require(path.join(SERVER, "../admin/api/adjust"));
    const acc0 = await signup("t45f_" + stamp, "pw" + stamp);
    const acc = { accountId: Number(acc0[0]), key: acc0[1] };
    s = await login(acc);
    const id = s.playerId;
    await offline(s);
    await adjust.adjust(actx(aid, [id], { level: 10, reason: "T45f: mở Đấu trường" }));
    for (let i = 0; i < 80; i += 1) {
      const rows = await sql("SELECT status FROM admin_pending_changes WHERE character_id = $1", [id], SCHEMA);
      if (!rows.length || !rows.some((r) => r.status !== "applied")) break;
      await sleep(150);
    }
    s = await login(acc);
    const my0 = await rankOf(s), h0 = (await hist(s)).length, c0 = Number((await arenaInfo(s)).fightCount) || 0;
    const m = D(await s.ask("MatchFighters", []));
    const foe = Object.values(m).sort((a, b) => Number(a.rank) - Number(b.rank))[0];
    await s.ask("ClearArenaFightCD", []);
    await s.ask("PlayerArenaInfo", [foe.fighter_id]);
    const r = await s.ask("ArenaFight", [foe.fighter_id, "FIGHT_SCENE", "", 2, "rq" + stamp, ""]);
    const d = D(r);
    check(!errOf(r), "ArenaFight KHÔNG báo lỗi (người chơi không thấy 'server gặp sự cố')", JSON.stringify(errOf(r) || "ok"));
    check(d.local_fight === 1 && !d.settled && d.seed > 0 && d.def_heros, "reply = luồng CŨ: local_fight:1, settled:false, có seed + def_heros", JSON.stringify({ lf: d.local_fight, st: d.settled, seed: d.seed }));
    check(d.arena_request_id === "rq" + stamp, "reply mang đúng arena_request_id");
    check((Number((await arenaInfo(s)).fightCount) || 0) === c0 + 1, "tiêu đúng 1 lượt (không hoàn, không tiêu đôi)");
    // Client tự đánh xong báo kết quả THẬT ⇒ áp hạng + lịch sử như trước T45.
    const rep = await s.ask("ArenaFightReport", [foe.fighter_id, 1, d.seed]);
    check(!errOf(rep), "ArenaFightReport sau local_fight được nhận", JSON.stringify(errOf(rep) || "ok"));
    check((await hist(s)).length === h0 + 1, "lịch sử có dòng mới sau báo kết quả");
    check((await rankOf(s)) === Number(foe.rank) && Number(foe.rank) < my0, "thắng người hạng cao hơn: hạng đổi (" + my0 + " → " + foe.rank + ")");
    // Lượt phải ĐÃ GHI DB: vào lại phải thấy lượt đã tiêu (lỗi gốc VPS: hoàn lượt không được lưu / state lệch).
    await offline(s);
    s = await login(acc);
    check((Number((await arenaInfo(s)).fightCount) || 0) === c0 + 1 && (await hist(s)).length === h0 + 1 && (await rankOf(s)) === Number(foe.rank), "sau thoát/vào lại: lượt đã tiêu + lịch sử + hạng được LƯU DB");
  } catch (e) {
    check(false, "test chạy hết (không throw)", e.stack ? e.stack.split("\n").slice(0, 4).join(" | ") : e.message);
  } finally {
    try { if (s) s.close(); } catch (e) { /* */ }
    await H.finish();
  }
  console.log("\nTỔNG: " + H.pass + " PASS / " + H.fail + " FAIL");
  process.exit(H.fail ? 1 : 0);
})();
