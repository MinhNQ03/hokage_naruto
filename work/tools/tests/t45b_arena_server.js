// T45b — Đấu trường: SERVER mô phỏng trận (engine client trong worker) và CHỐT kết quả ngay ở ArenaFight.
// Kiểm: fight_data đúng định dạng client đọc (PkTeamSet.js:506-562) + settled:true; lịch sử + hạng đổi NGAY
// sau reply khi thắng; thua giữ hạng; ArenaFightReport lặp không áp lại; biên bản lưu nén vẫn xem lại được
// (GetChatFightData trả JSON gốc); lượt tiêu đúng 1; trần thời gian của pool.
// Chạy: node work/tools/tests/t45b_arena_server.js
const path = require("path");
const PORTS = require("../ports");
const DB = PORTS.testDatabase();
const SCHEMA = process.env.T45B_SCHEMA || PORTS.schema("t45b");
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(66, "T45B_MOCK_PORT") });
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
  console.log("== t45b_arena_server: mock " + H.mockPort + " · schema " + SCHEMA + " ==");
  await H.prepare();
  await H.startMock();
  let s = null;
  try {
    const stamp = Date.now();
    const aid = Number((await sql("SELECT id FROM admin_users ORDER BY id LIMIT 1", [], SCHEMA))[0].id) || 0;
    const adjust = require(path.join(SERVER, "../admin/api/adjust"));
    const user = "t45b_" + stamp, pass = "pw" + stamp;
    const up = await signup(user, pass);
    const acc = { accountId: Number(up[0]), key: up[1] };
    s = await login(acc);
    const id = s.playerId;
    await offline(s);
    await adjust.adjust(actx(aid, [id], { level: 10, reason: "T45b: mở Đấu trường" }));
    for (let i = 0; i < 80; i += 1) {
      const rows = await sql("SELECT status FROM admin_pending_changes WHERE character_id = $1", [id], SCHEMA);
      if (!rows.length || !rows.some((r) => r.status !== "applied")) break;
      await sleep(150);
    }
    s = await login(acc);
    const fight = async (foe, force) => {
      await s.ask("ClearArenaFightCD", []);
      await s.ask("PlayerArenaInfo", [foe.fighter_id]);
      const t = Date.now();
      const r = await s.ask("ArenaFight", [foe.fighter_id, "FIGHT_SCENE", "", 2, "rq" + t, force || ""]);
      return { r, ms: Date.now() - t };
    };
    const pickFoe = async () => {
      const m = D(await s.ask("MatchFighters", []));
      return Object.values(m).sort((a, b) => Number(a.rank) - Number(b.rank))[0];
    };

    // ---- (1) THẮNG: reply đúng hợp đồng + hạng/lịch sử đổi NGAY ----
    const my0 = await rankOf(s), h0 = (await hist(s)).length, c0 = Number((await arenaInfo(s)).fightCount) || 0;
    const foe = await pickFoe();
    check(foe && Number(foe.rank) < my0, "có đối thủ hạng cao hơn để đánh lên", "my=" + my0 + " foe=" + (foe && foe.rank));
    const { r, ms } = await fight(foe, "WIN");
    const d = D(r);
    check(!errOf(r), "ArenaFight không lỗi", JSON.stringify(errOf(r) || "ok"));
    let rep = null;
    try { rep = JSON.parse(d.fight_data); } catch (e) { /* */ }
    check(rep && typeof rep.bm === "string" && typeof rep.result === "boolean" && rep.seed === d.seed && rep.arena_protocol === 2 && rep.maxframetime > 0,
      "fight_data đúng định dạng client đọc (bm string, result boolean, seed khớp, arena_protocol 2, maxframetime>0)",
      rep ? JSON.stringify({ r: rep.result, seed: rep.seed, dseed: d.seed, p: rep.arena_protocol, mf: rep.maxframetime }) : "không parse được");
    check(d.settled === true && d.isWin === 1 && rep && rep.result === true && !d.local_fight && !d.skipReply,
      "reply: settled:true, isWin=1 khớp replay.result, không còn local_fight/skipReply", JSON.stringify({ s: d.settled, w: d.isWin, lf: d.local_fight }));
    check(String(d.arena_request_id).startsWith("rq"), "reply mang đúng arena_request_id", String(d.arena_request_id));
    check(Array.isArray(rep && rep.winsize) && rep.winsize[0] === 1136, "biên bản ghi cỡ màn hình thiết kế đã dùng (winsize)", JSON.stringify(rep && rep.winsize));
    const my1 = await rankOf(s), hh = await hist(s);
    check(my1 === Number(foe.rank), "thắng người hạng cao hơn: hạng đổi NGAY sau reply (" + my0 + " → " + foe.rank + ")", "now=" + my1);
    check(hh.length === h0 + 1 && Number(hh[0].is_atk_win) === 1 && Number(hh[0].rank_change) === my0 - Number(foe.rank), "lịch sử có dòng mới NGAY (is_atk_win=1, rank_change đúng)", JSON.stringify(hh[0] || {}).slice(0, 100));
    check((Number((await arenaInfo(s)).fightCount) || 0) === c0 + 1, "tiêu đúng 1 lượt");
    console.log("INFO  ArenaFight 1v1 (gồm hàng đợi + nạp lười + đánh lại boost nếu cần): " + ms + " ms; fight_data " + d.fight_data.length + " B");

    // ---- (2) ArenaFightReport lặp: trả kết quả đã chốt, không áp lại ----
    const again = await s.ask("ArenaFightReport", [foe.fighter_id, 1, d.seed]);
    check(!errOf(again) && (await hist(s)).length === h0 + 1 && (await rankOf(s)) === my1, "ArenaFightReport sau trận: trả kết quả đã chốt, KHÔNG áp lại", JSON.stringify(errOf(again) || D(again)));
    const lie = await s.ask("ArenaFightReport", [foe.fighter_id, 0, d.seed]);
    // T45d: kết quả do SERVER chốt là chuẩn — client báo khác (kể cả ngược) KHÔNG đổi gì và nhận lại kết quả server (đề T45d mục 3), thay vì lỗi.
    check(!errOf(lie) && D(lie).isWin === 1 && (await hist(s)).length === h0 + 1 && (await rankOf(s)) === my1, "báo kết quả KHÁC đã chốt: trả kết quả SERVER, không đổi gì", JSON.stringify(errOf(lie) || D(lie)));

    // ---- (3) biên bản nén vẫn xem lại được ----
    const noteId = Number(d.note_id);
    const gc = await s.ask("GetChatFightData", [noteId]);
    const fd = ((D(gc).history || {}).fight_data) || "";
    check(fd.charAt(0) === "{" && JSON.parse(fd).seed === d.seed, "Lịch sử → xem lại: GetChatFightData trả JSON biên bản gốc (kho lưu nén)", "len=" + fd.length);
    // J242: mỗi biên bản một dòng name='arenaReplay:<fightId>' (arena_replay.js putRecord/UPSERT)
    const stored = await sql("SELECT data FROM server_state WHERE name = 'arenaReplay:' || $1", [String(noteId)], SCHEMA);
    const raw = JSON.stringify(stored[0] ? stored[0].data : {});
    check(raw.includes("Z1:") && raw.length < d.fight_data.length, "kho lưu biên bản dạng nén (Z1:…) nhỏ hơn bản gốc", "stored=" + raw.length + " gốc=" + d.fight_data.length);

    // ---- (4) THUA: giữ hạng, vẫn có lịch sử ----
    const my2 = await rankOf(s), h2 = (await hist(s)).length;
    const foe2 = await pickFoe();
    const L = await fight(foe2, "LOSE");
    const dl = D(L.r);
    check(!errOf(L.r) && dl.isWin === 0 && dl.settled === true, "trận THUA: isWin=0, settled:true", JSON.stringify(errOf(L.r) || { w: dl.isWin, s: dl.settled }));
    check((await rankOf(s)) === my2, "thua: GIỮ hạng (" + my2 + ")");
    const hl = await hist(s);
    check(hl.length === h2 + 1 && Number(hl[0].is_atk_win) === 0 && Number(hl[0].rank_change) === 0, "thua: lịch sử có dòng (is_atk_win=0, rank_change=0)");
    check(JSON.parse(dl.fight_data).result === false, "biên bản trận thua có result=false");

    // ---- (5) trận KHÔNG ép kết quả: kết quả tự nhiên của engine khớp biên bản ----
    const foe3 = await pickFoe();
    const N = await fight(foe3, "");
    const dn = D(N.r);
    check(!errOf(N.r) && (dn.isWin === 1) === JSON.parse(dn.fight_data).result && dn.settled === true, "không ép kết quả: isWin khớp biên bản", JSON.stringify(errOf(N.r) || { w: dn.isWin }));

    // ---- (5b) ledger: lệnh KHÁC đổi tiền trong lúc ArenaFight còn chờ worker ⇒ không ghi trùng ----
    {
      const foeL = await pickFoe();
      await s.ask("ClearArenaFightCD", []);
      await s.ask("PlayerArenaInfo", [foeL.fighter_id]);
      await sleep(600); // đợi ghi DB các lệnh trước xong
      const stone0 = Number((D(await s.ask("PlayerInfo", [])).player_attr || {}).stone);
      const maxId = Number((await sql("SELECT COALESCE(MAX(id),0) m FROM ledger WHERE character_id = $1", [id], SCHEMA))[0].m);
      // Gửi liền hai lệnh, KHÔNG chờ reply ArenaFight: ClearArenaFightCD trừ kim cương khi reply Fight chưa về.
      const pf = s.ask("ArenaFight", [foeL.fighter_id, "FIGHT_SCENE", "", 2, "rqL" + Date.now(), "LOSE"]);
      const pc = s.ask("ClearArenaFightCD", []);
      const [rf, rc] = await Promise.all([pf, pc]);
      await sleep(1200);
      const rows = await sql("SELECT cmd, kind, before, after, delta FROM ledger WHERE character_id = $1 AND id > $2 ORDER BY id", [id, maxId], SCHEMA);
      const st = rows.filter((x) => x.kind === "stone");
      const stone1 = Number((D(await s.ask("PlayerInfo", [])).player_attr || {}).stone);
      check(!errOf(rf) && !errOf(rc), "ledger: ArenaFight + ClearArenaFightCD gửi liền đều thành công", JSON.stringify([errOf(rf), errOf(rc)]));
      const keys = rows.map((x) => [x.cmd, x.kind, x.before, x.after].join("|"));
      check(new Set(keys).size === keys.length, "ledger: không có dòng trùng (cmd/kind/before/after)", keys.join(" ; "));
      check(st.length === 1 && st[0].cmd === "ClearArenaFightCD", "ledger: đúng 1 dòng kim cương, thuộc ClearArenaFightCD", JSON.stringify(st));
      check(st.reduce((a, x) => a + Number(x.delta), 0) === stone1 - stone0, "ledger: tổng delta kim cương = số dư đổi (" + stone0 + " → " + stone1 + ")", JSON.stringify(st));
    }

    // ---- (6) hết lượt vẫn chặn như cũ ----
    let blocked = null;
    for (let i = 0; i < 4; i += 1) {
      const f = await pickFoe();
      const x = await fight(f, "LOSE");
      if (errOf(x.r)) { blocked = x.r; break; }
    }
    check(blocked && errOf(blocked), "quá số lượt/ngày: ArenaFight bị chặn (luật cũ)", JSON.stringify(errOf(blocked) || "không bị chặn"));
    const cnt = Number((await arenaInfo(s)).fightCount) || 0;
    check(cnt <= 5, "lượt không vượt trần", "count=" + cnt);

    // ---- (7) pool: trần thời gian, không treo, phục hồi ----
    const pool = require(path.join(SERVER, "battle/pool"));
    const cases = require("./t45_cases").CASES;
    let code = "";
    const t0 = Date.now();
    try { await pool.simulate(cases[6], { timeoutMs: 20 }); } catch (e) { code = e.code; }
    check(code === "BATTLE_TIMEOUT" && Date.now() - t0 < 2500, "pool: trận quá trần ⇒ lỗi BATTLE_TIMEOUT rõ ràng, không treo", code + " " + (Date.now() - t0) + "ms");
    const ok = await pool.simulate(cases[0]);
    check(ok && ok.result === true, "pool: sau timeout dựng worker mới, trận kế chạy bình thường");
    await pool.shutdown();
  } catch (e) {
    check(false, "test chạy hết (không throw)", e.stack ? e.stack.split("\n").slice(0, 4).join(" | ") : e.message);
  } finally {
    try { if (s) s.close(); } catch (e) { /* */ }
    await H.finish();
  }
  console.log("\nTỔNG: " + H.pass + " PASS / " + H.fail + " FAIL");
  process.exit(H.fail ? 1 : 0);
})();
