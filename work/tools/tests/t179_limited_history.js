// T179 — Lịch sử/chiến báo Đấu Trường Giới Hạn: dòng cho CẢ 2 bên (tên/cấp đối thủ, vai, thắng/thua, hạng),
// xem lại được (GetChatFightData), chia sẻ chat (LsvChatSend ["", id]) và người khác mở được trận;
// đối chứng âm: ArenaFightHistory (Đấu trường thường) không đổi dạng.
// Chạy: MOCK_PORT=60300 PGDATABASE=ninja_test node work/tools/tests/t179_limited_history.js
const path = require("path");
const PORTS = require("../ports");
const DB = PORTS.testDatabase();
const SCHEMA = process.env.T179_SCHEMA || PORTS.schema("t179");
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, SERVER, sql } = require("../t7b_harness");
const WSC = require("../ws_client");
const LAADMIN = require(path.join(SERVER, "../admin/api/limitedarena"));
const ADJUST = require(path.join(SERVER, "../admin/api/adjust"));
const CFG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const CATALOG = (CFG.hero || []).map((r) => Number(r.id)).sort((a, b) => a - b);
const LA = require(path.join(SERVER, "limited_arena"));
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(179, "T179_MOCK_PORT") });
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const check = (ok, msg, detail) => H.check(msg, !!ok, detail);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });
const STAMP = Date.now().toString(36);
const boardWrite = (data) => sql(
  "INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3, now()) ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()",
  [1, LA.BOARD_NAME, data], SCHEMA);
const boardRead = async () => (((await sql("SELECT data FROM server_state WHERE server_id = $1 AND name = $2", [1, LA.BOARD_NAME], SCHEMA))[0] || {}).data) || null;

async function signup(user) {
  const r = await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, "Abc123456"]) });
  const j = await r.json();
  return { accountId: Number(j[0]), key: j[1] };
}
async function login(acc) {
  const s = await WSC.connect(H.mockPort, { defaultTimeoutMs: 15000 });
  const r = await s.ask("Login", [acc.accountId, acc.key, 1]);
  s.playerId = Number(D(r).player_id) || 0;
  if (!s.playerId) throw new Error("Login lỗi");
  await s.ask("PlayerInfo", []);
  if (acc.name) await s.ask("CreateRole", [acc.name]);
  return s;
}
async function heroesOf(s) { return Object.keys(D(await s.ask("GetHeros", [])).heros || {}).map(Number).sort((a, b) => a - b); }

async function main() {
  await H.prepare();
  await H.startMock();
  const accs = {};
  for (const k of ["a", "b", "c"]) { accs[k] = await signup("t179" + k + "_" + STAMP); accs[k].name = { a: "Anh", b: "Bao", c: "Chi" }[k] + STAMP.replace(/[0-9]/g, "x").slice(0, 4); }
  let S = {};
  for (const k of ["a", "b", "c"]) S[k] = await login(accs[k]);
  let owned = await heroesOf(S.a);
  if (owned.length < 4) {
    for (const hid of CATALOG.filter((id) => owned.indexOf(id) < 0).slice(0, 4 - owned.length)) {
      await ADJUST.grantBag(actx(1, [S.a.playerId], { kind: "hero", ref_id: hid, delta: 1, reason: "T179" }));
    }
    await sleep(800);
    owned = await heroesOf(S.a);
  }
  const allowed = owned.slice(0, 4);
  for (const k of ["b", "c"]) {
    const have = await heroesOf(S[k]);
    for (const hid of allowed.filter((id) => have.indexOf(id) < 0)) {
      await ADJUST.grantBag(actx(1, [S[k].playerId], { kind: "hero", ref_id: hid, delta: 1, reason: "T179" }));
    }
  }
  await sleep(800);
  await LAADMIN.save(actx(1, {}, { heroes: allowed, cycle: "week", reason: "T179 test" }));
  await S.a.ask("LimitedArenaInfo", []); await sleep(1500);
  const info = {};
  for (const k of ["a", "b", "c"]) {
    info[k] = D(await S[k].ask("LimitedArenaInfo", []));
    const ids = allowed.join(",");
    const r1 = await S[k].ask("LimitedArenaLineup", ["attack", ids, info[k].day, info[k].revision]);
    const r2 = await S[k].ask("LimitedArenaLineup", ["defense", ids, info[k].day, info[k].revision]);
    check(!errOf(r1) && !errOf(r2), "Đặt đội " + k, JSON.stringify(errOf(r1) || errOf(r2) || ""));
  }
  // Dựng bảng: B hạng 3, A hạng 4, C hạng 5 (hạng ≤ 10 ⇒ đối thủ là mọi hạng 1..r-1) rồi restart để nạp lại.
  for (const k of ["a", "b", "c"]) { S[k].close && S[k].close(); }
  const board = await boardRead();
  const rowOf = (pid) => { for (const r of Object.keys(board.byRank)) if (Number(board.byRank[r].pid) === pid) { const x = board.byRank[r]; delete board.byRank[r]; return x; } return null; };
  const rb = rowOf(S.b.playerId), ra = rowOf(S.a.playerId), rc = rowOf(S.c.playerId);
  board.byRank[3] = rb; board.byRank[4] = ra; board.byRank[5] = rc;
  await H.stopMock(); await boardWrite(board); await H.startMock();
  for (const k of ["a", "b", "c"]) {
    const r = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify(["t179" + k + "_" + STAMP, "Abc123456"]) })).json();
    S[k] = await login({ accountId: Number(r[0]), key: r[1] });
  }
  for (const k of ["a", "b", "c"]) info[k] = D(await S[k].ask("LimitedArenaInfo", []));
  check(info.a.rank === 4 && info.b.rank === 3 && info.c.rank === 5, "Bảng dựng: B=3 A=4 C=5", [info.a.rank, info.b.rank, info.c.rank].join(","));

  // A đánh B
  const foesA = D(await S.a.ask("LimitedArenaOpponents", [])).fighters || [];
  const fb = foesA.find((f) => Number(f.fighter_id) === S.b.playerId);
  check(!!fb, "A thấy B trong danh sách đối thủ", foesA.map((f) => f.fighter_id).join(","));
  const fr = await S.a.ask("LimitedArenaFight", [S.b.playerId, info.a.day, info.a.revision]);
  const r1 = D(fr);
  check(!errOf(fr) && r1.fight_data && Number(r1.note_id) > 1e9, "A đánh B ok, có fight_data + note_id Limited riêng (>1e9)", JSON.stringify(errOf(fr) || "") + " id=" + r1.note_id);
  const decode = (fd) => { try { const j = JSON.parse(fd); return typeof j.bm === "string" && typeof j.result === "boolean" ? j : null; } catch (e) { return null; } };
  check(decode(r1.fight_data), "fight_data của trận decode được như client (bm + result)");
  await sleep(500);
  const hA = D(await S.a.ask("LimitedArenaHistory", [])).history || [];
  const hB = D(await S.b.ask("LimitedArenaHistory", [])).history || [];
  const nameB = String(fb && fb.player_name || "");
  check(nameB.indexOf("Bao") === 0, "Tên B trên thẻ đối thủ = tên nhân vật", nameB);
  const rowA = hA[0] || {}, rowB = hB[0] || {};
  check(hA.length === 1 && rowA.def_name === nameB && Number(rowA.def_lv) > 0 && Number(rowA.viewer_is_attacker) === 1 && Number(rowA.atk_id) === S.a.playerId,
    "A: 1 dòng, tên/cấp B, vai Tấn công", JSON.stringify({ n: rowA.def_name, lv: rowA.def_lv, v: rowA.viewer_is_attacker }));
  check(hB.length === 1 && Number(rowB.viewer_is_attacker) === 0 && Number(rowB.atk_id) === S.a.playerId && String(rowB.atk_name).indexOf("Anh") === 0 && Number(rowB.atk_lv) > 0,
    "B (bị đánh) CÓ dòng: tên/cấp A, vai Phòng thủ", JSON.stringify({ n: rowB.atk_name, v: rowB.viewer_is_attacker, len: hB.length }));
  check(rowA.result && rowB.result && Number(rowB.viewer_is_win) === 1 - Number(rowA.viewer_is_win), "Thắng/thua của B đảo A");
  check(Number(rowA.id) !== Number(rowB.id), "Mỗi bên một id dòng");
  check(rowA.result && decode(rowA.result.fight_data) && rowB.result && decode(rowB.result.fight_data), "Cả 2 dòng có fight_data decode được");
  // Xem lại bằng GetChatFightData (đường PkNotesItemRender.onVideo)
  for (const [k, row] of [["a", rowA], ["b", rowB]]) {
    const g = D(await S[k].ask("GetChatFightData", [row.id]));
    check(g.history && decode(g.history.fight_data), "GetChatFightData [id] của " + k + " trả trận xem lại được");
  }
  // Chia sẻ chat → người khác (C) mở được
  const sh = await S.a.ask("LsvChatSend", ["", rowA.id]);
  check(!errOf(sh), "A chia sẻ trận vào chat (LsvChatSend)", JSON.stringify(errOf(sh) || ""));
  const gc = D(await S.c.ask("GetChatFightData", [rowA.id]));
  check(gc.history && decode(gc.history.fight_data) && gc.history.def_name === nameB, "C (người ngoài) bấm trận trong chat xem được đúng trận", JSON.stringify(Object.keys(gc.history || {})));
  const gneg = D(await S.c.ask("GetChatFightData", [rowB.id]));
  check(!gneg.history || !gneg.history.fight_data, "Đối chứng âm: trận CHƯA chia sẻ thì C không đọc được");

  // Dòng cũ thiếu trường: chèn vào history rồi gọi lại — không lỗi
  // C đánh NPC: tên NPC
  const foesC = D(await S.c.ask("LimitedArenaOpponents", [])).fighters || [];
  const npc = foesC.find((f) => Number(f.fighter_id) >= 900000);
  const cr = await S.c.ask("LimitedArenaFight", [npc.fighter_id, info.c.day, info.c.revision]);
  check(!errOf(cr), "C đánh NPC ok", JSON.stringify(errOf(cr) || ""));
  const hC = D(await S.c.ask("LimitedArenaHistory", [])).history || [];
  check(hC.length === 1 && hC[0].def_name === npc.player_name && !!hC[0].def_name, "C: dòng lịch sử mang tên NPC như BXH", hC[0] && hC[0].def_name + " vs " + npc.player_name);
  // Đối chứng âm Đấu trường thường
  const ah = D(await S.a.ask("ArenaFightHistory", []));
  check(Array.isArray(ah.history) && ah.history.every((r) => r.result === undefined), "ArenaFightHistory (thường) giữ dạng cũ (không có result/limited)");
  const boom = H.mockSvc.logs.join("").split("\n").filter((l) => l.indexOf("handler error") >= 0);
  check(boom.length === 0, "Mock không có handler error", boom.slice(0, 2).join(" | "));
  await H.finish();
}
main().catch((e) => { console.error(e); H.fail++; H.finish(); });
