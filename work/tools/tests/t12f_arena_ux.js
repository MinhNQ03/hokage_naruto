// T12f — Đấu trường: 2 lỗi người dùng báo khi chơi web (2026-11-01).
//
// #116 (major) Nút "Đổi" (PkView.js:432-465 onChange -> MatchFighters) KHÔNG đổi danh sách: server trả
//   cùng 5 hạng cố định theo hạng của mình (công thức cũ trong arena_ladder.matchRanks). Luật mới: mỗi
//   lần MatchFighters bốc 5 hạng KHÁC lần trước, vẫn đều cao hơn mình, không trùng, không gồm chính
//   mình (hạng ≤ 6 thì giữ 1..6); danh sách lần gần nhất lưu theo NHÂN VẬT (S.misc.arenaFoes) để
//   ArenaFight chỉ nhận đối thủ ĐANG HIỆN (và giữ #115: mọi đối thủ hiện ra đều đánh được).
// #117 (major) Bấm "Đánh" không vào cảnh đánh mà hiện thẳng bảng kết quả, gần như luôn "thất bại":
//   ArenaFight trả skipReply=1 + isWin do server so tổng chiến lực. Luật mới: server KHÔNG đoán kết quả
//   — nó cấp đội thủ (`def_heros`) + hạt giống để client chạy trận thật (như PvE), rồi hạng/lịch sử áp
//   theo kết quả TRẬN báo ở ArenaFightReport. Trận có biên bản replay (client ghi) được lưu để xem lại
//   từ Lịch sử + chia sẻ qua chat. Lượt/CD 600 s tiêu ĐÚNG MỘT lần mỗi trận.
//   LUẬT người dùng (sửa lại, bản prompt trước viết sai): thoát/bấm bỏ qua giữa trận CHỈ LÀ BỎ QUA PHẦN
//   XEM — trận vẫn tính đến hết, kết quả do TRẬN quyết định (PkTeamSet.js:566 "Skip battle show? (Be
//   added to the battle record)"). Vì vậy KHÔNG có chuyện "rớt kết nối giữa trận = thua": không ai được
//   bịa kết quả; client mô phỏng nốt bằng cùng seed rồi báo (FightScene.finishArenaFight).
//
// Chạy trong regress (mock có MOCK_PORT + PGDATABASE=ninja_test):
//   MOCK_PORT=10701 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j97,public" \
//   node work/tools/tests/t12f_arena_ux.js
//
// ĐỐI CHỨNG ÂM: mục 2 kiểm công thức CŨ (oldMatchRanks) — trả 3 lần GIỐNG NHAU nên FAIL luật "Đổi phải
// khác"; mục 4 kiểm dạng reply CŨ ({skipReply:1, isWin}) — không có đội thủ/seed nên không vào được
// cảnh đánh. Chạy test này trên code trước khi sửa ra FAIL (xem reports/T12f/negative_old_code.txt).
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const ARENA = require("../arena_foe");

const PORT = Number(process.env.MOCK_PORT || 8899);
const DAILY_FIGHTS = 5;  // PkView.DAILY_FIGHTS
const TEAM_SIZE = 5;     // PkView vẽ 5 ô
const E_FOE = 20003, E_CD = 20005, E_NOFIGHT = 20006, E_EXPIRED = 18006;

let passes = 0, fails = 0;
const check = (ok, msg, detail) => {
  console.log((ok ? "PASS  " : "FAIL  ") + msg + (detail ? " — " + detail : ""));
  if (ok) passes += 1; else fails += 1;
};

function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}

const PUSH = ["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast"];
function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (PUSH.indexOf(pkg.func_name) >= 0) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
    else console.log("THỪA GÓI (không ai chờ): " + pkg.func_name);
  });
  const api = {
    ws,
    ask: (fn, params) => new Promise((res) => {
      const t = setTimeout(() => { pending = null; res({ timeout: true, func_name: fn }); }, 6000);
      pending = (pkg) => {
        clearTimeout(t);
        // Reply phải đúng lệnh vừa gửi: lệch = test đọc nhầm gói của lệnh khác (PASS/FAIL giả).
        if (pkg.func_name !== fn) { console.log("LỆCH GÓI: gửi " + fn + " nhận " + pkg.func_name); pkg = { func_name: fn, error: { code: 0, msg: "lệch gói " + pkg.func_name } }; }
        res(pkg);
      };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
    close: () => ws.close(),
  };
  return new Promise((res) => ws.on("open", () => res(api)));
}

const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const codeOf = (r) => Number((errOf(r) || {}).code) || 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const info = async (s) => D(await s.ask("ArenaInfo", []));
const rankOf = async (s) => Number(((await info(s)).rank || {}).rank);
const hist = async (s) => D(await s.ask("ArenaFightHistory", [])).history || [];
// 5 ô client vẽ: work/tools/arena_foe.js (MỘT chỗ đọc MatchFighters, không viết cứng fighter_id).
const foesOf = async (s) => ARENA.foes((cmd, params) => s.ask(cmd, params));
const rowsOf = async (s) => Object.values(D(await s.ask("MatchFighters", []))).filter((x) => x && Number(x.fighter_id));
const ranksOf = (rows) => rows.map((x) => Number(x.rank));
const idsOf = (rows) => rows.map((x) => Number(x.fighter_id));

async function login(name, pw) {
  const s = await connect();
  const r = await s.ask("Login", [name, pw, 1]);
  if (!D(r).player_id) console.log("FAIL  đăng nhập không được: " + JSON.stringify(r));
  return s;
}

// Công thức CŨ của arena_ladder.matchRanks (trước #116) — dùng làm ĐỐI CHỨNG ÂM: nó là hàm CỐ ĐỊNH
// theo hạng nên gọi 3 lần ra đúng một danh sách (đó là lỗi người dùng báo).
function oldMatchRanks(myRank) {
  const r = Number(myRank) || 0;
  if (!r) return [];
  if (r <= 6) return [1, 2, 3, 4, 5, 6].filter((x) => x !== r).slice(0, 5);
  const step = Math.max(1, Math.round(r / 25));
  const out = [];
  for (let k = 1; k <= 5; k++) out.push(Math.max(1, r - step * k));
  return Array.from(new Set(out)).filter((x) => x !== r);
}

// Hợp đồng #117 mà client (PkTeamSet.js) cần để CHẠY ĐƯỢC TRẬN: đội thủ đầy đủ + hạt giống, và KHÔNG
// có kết quả do server đoán.
function canRunFight(d) {
  if (!d || d.timeout) return false;
  if (d.local_fight !== 1 || d.skipReply) return false;
  if (d.isWin !== undefined) return false;              // kết quả phải do TRẬN quyết định
  if (!(Number(d.seed) > 0)) return false;
  let heros = [];
  try { heros = JSON.parse(d.def_heros || "[]"); } catch (e) { heros = []; }
  if (!Array.isArray(heros) || !heros.length) return false;
  // Bản ghi ninja PHẢI đủ chỉ số để client dựng BattleUnit (Hero.initUpdate đọc quality/skill/equip và
  // hp/atk/def/mp): thiếu chỉ số = client dựng ra ninja 0 máu (trận rỗng).
  return heros.every((h) => Number(h.hero_id) > 0 && Number(h.hp) > 0 && Number(h.atk) > 0);
}

// Biên bản replay ĐÚNG DẠNG client gửi kèm ArenaFightReport (FightScene.arenaReplayData =
// ReplayData.getStringFromData + seed/arena_protocol/maxframetime). Không phải replay giả của server:
// server chỉ LƯU nguyên văn thứ client ghi ra từ trận nó vừa chạy.
function clientRecord(seed, isWin, over) {
  const rec = {
    bm: "1,20,14,0,0,0",
    16: { p: { 1: [0, 1, 900, 40, 120, 300], 6: [0, -1, 950, 45, 700, 300] } },
    32: { p: { 1: [0, 1, 800, 42, 130, 300], 6: [0, -1, 900, 47, 680, 300] }, e: [] },
    d: { 1: 1200, 6: 900 },
    result: !!isWin,
    seed: Number(seed),
    arena_protocol: 2,
    maxframetime: 3200,
  };
  return JSON.stringify(Object.assign(rec, over || {}));
}

(async () => {
  console.log("== mock=" + PORT + " ==");
  const stamp = Date.now() + "_" + Math.floor(Math.random() * 1e6);
  const up = await auth("signup", ["t12f_ux_" + stamp, "pw" + stamp]);
  if (!up || !up[0]) { console.log("FAIL  không đăng ký được tài khoản"); process.exit(1); }
  let A = await login(up[0], up[1]);
  const ai0 = await info(A);
  const myRank0 = Number((ai0.rank || {}).rank);
  check(myRank0 >= 2000 && myRank0 <= 4000, "vào Đấu trường: hạng ban đầu " + myRank0 + " (2000–4000)");
  check(Number(ai0.fightCount) === 0 && Number(ai0.lastFightTime) === 0, "tài khoản mới: chưa dùng lượt, chưa chờ");

  // ---------------------------------------------------------------- 1. #116 "Đổi" phải ĐỔI danh sách
  const l1 = await rowsOf(A);
  const l2 = await rowsOf(A);
  const l3 = await rowsOf(A);
  const legal = (rows) => {
    const rs = ranksOf(rows);
    return rows.length === TEAM_SIZE && new Set(rs).size === TEAM_SIZE
      && rs.every((r) => r >= 1 && r < myRank0) && !rs.includes(myRank0);
  };
  check(legal(l1) && legal(l2) && legal(l3),
    "3 lần MatchFighters: mỗi lần 5 hạng, KHÔNG trùng, đều cao hơn mình (không gồm chính mình) — " +
    [ranksOf(l1), ranksOf(l2), ranksOf(l3)].map((r) => r.join("/")).join(" → "));
  check(ranksOf(l2).join() !== ranksOf(l1).join(),
    "bấm \"Đổi\" lần 2: danh sách KHÁC lần 1 (#116) — " + ranksOf(l1).join("/") + " → " + ranksOf(l2).join("/"));
  check(ranksOf(l3).join() !== ranksOf(l2).join(),
    "bấm \"Đổi\" lần 3: danh sách KHÁC lần 2 — " + ranksOf(l2).join("/") + " → " + ranksOf(l3).join("/"));
  check(new Set([ranksOf(l1).join(), ranksOf(l2).join(), ranksOf(l3).join()]).size === 3,
    "3 lần liên tiếp ra 3 danh sách KHÁC NHAU (đúng lỗi người dùng báo: trước đây bấm không đổi gì)");

  // ---------------------------------------------------------------- 2. ĐỐI CHỨNG ÂM của #116
  const o1 = oldMatchRanks(myRank0), o2 = oldMatchRanks(myRank0), o3 = oldMatchRanks(myRank0);
  check(o1.join() === o2.join() && o2.join() === o3.join(),
    "ĐỐI CHỨNG ÂM: công thức CŨ (hàm cố định theo hạng) trả 3 lần GIỐNG NHAU ⇒ code cũ FAIL luật \"Đổi phải khác\" — " + o1.join("/"));
  check(ranksOf(l1).join() !== o1.join(),
    "ĐỐI CHỨNG ÂM: danh sách MỚI khác danh sách mà công thức cũ trả về — mới " + ranksOf(l1).join("/") + " ≠ cũ " + o1.join("/"));

  // ---------------------------------------------------------------- 3. đối thủ ĐANG hiện đều đánh được
  // Đánh ô đầu (tiêu 1 lượt) rồi mới dò: các ô còn lại bị chặn bởi CD 600 s (20005) chứ KHÔNG phải
  // 20003 "chưa tìm thấy đối thủ" — tức chúng vẫn là đối thủ hợp lệ đang hiện trên màn (#115).
  const shown = l3;
  const foe0 = shown[0];
  // Đúng đường client: bấm đối thủ ⇒ PlayerArenaInfo (PkFoeItemRender.onPk → PkFoeDetial) ⇒ ArenaFight.
  const det = await A.ask("PlayerArenaInfo", [Number(foe0.fighter_id)]);
  check(!errOf(det) && String(D(det).def_heros || "").length > 2,
    "PlayerArenaInfo đối thủ đang hiện: trả đội thủ thật (def_heros) — " + String(D(det).def_heros || "").slice(0, 40) + "…");
  const fight0 = await A.ask("ArenaFight", [Number(foe0.fighter_id), "FIGHT_SCENE", "", 2, "t12f_1"]);
  const d0 = D(fight0);
  check(!errOf(fight0) && canRunFight(d0),
    "ArenaFight trả trận cho CLIENT tự chạy: local_fight=1, seed=" + d0.seed + ", def_heros " +
    (() => { try { return JSON.parse(d0.def_heros || "[]").length; } catch (e) { return "?"; } })() +
    " ninja, KHÔNG có isWin do server đoán (skipReply " + d0.skipReply + ")");
  check(d0.arena_request_id === "t12f_1", "reply mang arena_request_id = requestId client gửi (PkTeamSet.js:507)");
  check(!d0.fight_data, "reply KHÔNG kèm fight_data rỗng giả (server không có engine ⇒ để client chạy trận)");
  const ai1 = await info(A);
  check(Number(ai1.fightCount) === 1 && Number(ai1.lastFightTime) > 0,
    "một trận tiêu ĐÚNG 1 lượt (fightCount=1) + đặt chờ 600 s (lastFightTime=" + ai1.lastFightTime + ")");

  for (const row of shown) {
    const p = await A.ask("ArenaFight", [Number(row.fighter_id), "FIGHT_SCENE", "", 2, "probe" + row.fighter_id]);
    check(codeOf(p) !== E_FOE,
      "đối thủ ĐANG hiện (hạng " + row.rank + ", id " + row.fighter_id + ") đánh được: KHÔNG phải lỗi 20003 — " +
      (codeOf(p) || "chấp nhận"));
  }
  // Đối thủ của danh sách CŨ (đã bị "Đổi" thay) không còn trên màn ⇒ phải bị từ chối (giữ luật "chỉ nhận
  // đối thủ đang hiện"). Code cũ chấp nhận mọi hàng trong bảng xếp hạng.
  const gone = l1.filter((x) => !idsOf(l3).includes(Number(x.fighter_id)));
  if (gone.length) {
    const p = await A.ask("ArenaFight", [Number(gone[0].fighter_id), "FIGHT_SCENE", "", 2, "gone"]);
    check(codeOf(p) === E_FOE,
      "đối thủ của danh sách CŨ (hạng " + gone[0].rank + ") không còn hiện ⇒ ArenaFight từ chối 20003 — " + JSON.stringify(errOf(p) || {}).slice(0, 90));
  }
  const far = ARENA.npcId(1);
  const pFar = await A.ask("ArenaFight", [far, "FIGHT_SCENE", "", 2, "far"]);
  check(codeOf(pFar) === E_FOE, "đối thủ KHÔNG có trong danh sách đang hiện (NPC hạng 1) ⇒ 20003 — " + JSON.stringify(errOf(pFar) || {}));

  // ---------------------------------------------------------------- 4. #117 kết quả do TRẬN quyết định
  const h0 = await hist(A);
  check(h0.length === 0, "chưa báo kết quả: lịch sử CÒN RỖNG (server không tự đoán thắng/thua) — n=" + h0.length);
  // ĐỐI CHỨNG ÂM: dạng reply cũ không cho client chạy trận nào.
  check(!canRunFight({ skipReply: 1, isWin: 0, settled: 1, seed: 0, fight_data: "" }),
    "ĐỐI CHỨNG ÂM: reply CŨ {skipReply:1, isWin:0, fight_data:\"\"} KHÔNG qua được hợp đồng trận thật (không có đội thủ/seed, có isWin server đoán)");

  const rankBefore = await rankOf(A);
  const rec1 = clientRecord(d0.seed, false);
  const repLoss = await A.ask("ArenaFightReport", [Number(foe0.fighter_id), 0, Number(d0.seed) || 0, rec1]);
  check(!errOf(repLoss) && Number(D(repLoss).isWin) === 0 && Number(D(repLoss).replay) === 1,
    "ArenaFightReport báo THUA + biên bản replay: " + JSON.stringify(errOf(repLoss) || D(repLoss)));
  const h1 = await hist(A);
  check(h1.length === 1 && Number(h1[0].is_atk_win) === 0 && Number(h1[0].rank_change) === 0,
    "lịch sử sau trận THUA: 1 dòng is_atk_win=0, rank_change=0 — " + JSON.stringify({ is_atk_win: h1[0] && h1[0].is_atk_win, rank_change: h1[0] && h1[0].rank_change }));
  check(Number(h1[0].def_id) === Number(foe0.fighter_id) && Number(h1[0].atk_id) > 0,
    "dòng lịch sử đúng hai bên: atk_id=" + h1[0].atk_id + ", def_id=" + h1[0].def_id);
  check(Number(await rankOf(A)) === rankBefore, "thua thì KHÔNG đổi hạng (" + rankBefore + ")");
  const dup = await A.ask("ArenaFightReport", [Number(foe0.fighter_id), 0, Number(d0.seed) || 0, rec1]);
  const h1b = await hist(A);
  check(!errOf(dup) && h1b.length === 1, "báo lại cùng kết quả: không ghi thêm dòng lịch sử nào (n=" + h1b.length + ")");

  // ---------------------------------------------------------------- 5. xem lại từ LỊCH SỬ đúng trận đó
  // Client: PkNotesItemRender.onVideo → GetChatFightData [note.id] → history.fight_data → ReplayScene.
  const noteId = Number(D(repLoss).note_id) || Number(h1[0].id);
  const reaplayLoss = D(await A.ask("GetChatFightData", [noteId])).history || "";
  const rpLoss = typeof reaplayLoss === "string" ? null : reaplayLoss;
  check(!!rpLoss && rpLoss.fight_data === rec1,
    "Lịch sử → xem lại: GetChatFightData trả ĐÚNG biên bản của trận vừa đánh (cùng seed/kết quả) — " +
    (rpLoss ? "seed=" + JSON.parse(rpLoss.fight_data).seed + " result=" + JSON.parse(rpLoss.fight_data).result : "KHÔNG có"));
  check(!!rpLoss && Number(rpLoss.def_id) === Number(foe0.fighter_id),
    "biên bản xem lại gắn đúng đối thủ (def_id=" + (rpLoss && rpLoss.def_id) + ")");

  // ---------------------------------------------------------------- 6. KHÔNG phục vụ replay giả
  // Biên bản sai dạng (kết quả lệch / protocol lạ / seed lệch) KHÔNG được lưu ⇒ xem lại không có dữ liệu
  // (client hiện ERROR_REPLAYDATA). Đây là lớp chặn "replay giả" của mock.
  await A.ask("ClearArenaFightCD", []);
  const l4 = await rowsOf(A);
  const foeBad = l4[0];
  const fBad = await A.ask("ArenaFight", [Number(foeBad.fighter_id), "FIGHT_SCENE", "", 2, "t12f_bad"]);
  const dBad = D(fBad);
  check(!errOf(fBad) && canRunFight(dBad), "mở trận thứ hai (để thử biên bản SAI dạng), đối thủ hạng " + foeBad.rank);
  const repBad = await A.ask("ArenaFightReport",
    [Number(foeBad.fighter_id), 0, Number(dBad.seed) || 0, clientRecord(dBad.seed, true)]);
  check(!errOf(repBad) && Number(D(repBad).replay) === 0,
    "biên bản SAI dạng (kết quả trong biên bản khác isWin): KHÔNG lưu (replay=0) nhưng kết quả trận vẫn áp — " + JSON.stringify(D(repBad)));
  const hBad = await hist(A);
  const noRep = D(await A.ask("GetChatFightData", [Number(D(repBad).note_id) || Number(hBad[0].id)])).history;
  // #119: `history` LUÔN là ĐỐI TƯỢNG (client đọc `history.fight_data`); trận không lưu được biên bản thì
  // `fight_data` rỗng — KHÔNG phải chuỗi rỗng (chuỗi làm listener ném TypeError ⇒ toast chung).
  check(noRep && typeof noRep === "object" && noRep.fight_data === "",
    "xem lại trận có biên bản sai: KHÔNG có dữ liệu (server không bịa replay) — typeof=" + (typeof noRep) +
    ", fight_data=" + JSON.stringify(noRep && noRep.fight_data));

  // ---------------------------------------------------------------- 7. thắng ⇒ đổi hạng theo TRẬN + chia sẻ
  await A.ask("ClearArenaFightCD", []);
  const l5 = await rowsOf(A);
  const foeW = l5[0];
  const fightsBefore = Number((await info(A)).fightCount);
  const rBefore = await rankOf(A);
  const fW = await A.ask("ArenaFight", [Number(foeW.fighter_id), "FIGHT_SCENE", "", 2, "t12f_win"]);
  check(!errOf(fW) && canRunFight(D(fW)), "trận thứ ba cũng là trận client tự chạy (local_fight=1), đối thủ hạng " + foeW.rank);
  // ArenaInfo/MatchFighters KHÔNG được tự áp kết quả (chỉ báo cáo mới áp).
  await info(A); await rowsOf(A);
  check((await hist(A)).length === 2, "mở lại ArenaInfo/MatchFighters khi trận đang chạy: lịch sử không tự thêm dòng nào");
  const recWin = clientRecord(D(fW).seed, true);
  const repWin = await A.ask("ArenaFightReport", [Number(foeW.fighter_id), 1, Number(D(fW).seed) || 0, recWin]);
  const rAfter = await rankOf(A);
  check(!errOf(repWin) && rAfter === Number(foeW.rank) && rAfter < rBefore,
    "báo THẮNG ⇒ hạng đổi theo trận: " + rBefore + " → " + rAfter + " (= hạng đối thủ " + foeW.rank + ")");
  const h2 = await hist(A);
  check(Number(h2[0].is_atk_win) === 1 && Number(h2[0].rank_change) === rBefore - rAfter,
    "lịch sử dòng mới nhất: is_atk_win=1, rank_change=" + h2[0].rank_change);
  check(Number((await info(A)).fightCount) === fightsBefore + 1, "trận thắng cũng chỉ tiêu 1 lượt");
  const winNote = Number(D(repWin).note_id) || Number(h2[0].id);
  const replayWin = D(await A.ask("GetChatFightData", [winNote])).history;
  check(!!replayWin && replayWin.fight_data === recWin
    && JSON.parse(replayWin.fight_data).result === true,
    "trận THẮNG cũng xem lại được: biên bản đúng trận, result=true (cùng kết quả với lịch sử)");
  // Chia sẻ trận qua chat (PkSharePopup → LsvChatSend ["", note.id]): NGƯỜI NHẬN phải mở được đúng trận.
  const share = await A.ask("LsvChatSend", ["", winNote]);
  check(!errOf(share), "chia sẻ trận vào chat Liên SV: " + JSON.stringify(errOf(share) || { ok: 1 }));
  const upB = await auth("signup", ["t12f_ux_b_" + stamp, "pw" + stamp]);
  const B = await login(upB[0], upB[1]);
  await info(B);
  const gotB = D(await B.ask("GetChatFightData", [winNote])).history;
  check(!!gotB && gotB.fight_data === recWin,
    "NGƯỜI KHÁC mở trận được chia sẻ: nhận đúng biên bản replay (fight_data dài " +
    (gotB && gotB.fight_data ? String(gotB.fight_data).length : 0) + " ký tự, cùng kết quả)");
  B.close();
  const stale = await A.ask("ArenaFightReport", [ARENA.npcId(2), 1, 0]);
  check(codeOf(stale) === E_EXPIRED, "báo kết quả cho trận KHÔNG có = lỗi 18006 — " + JSON.stringify(errOf(stale) || {}));

  // ---------------------------------------------------------------- 8. thoát giữa trận KHÔNG phải thua
  // Người dùng: thoát/bỏ qua giữa trận CHỈ bỏ qua phần XEM — trận vẫn tính đến hết, kết quả do TRẬN
  // quyết định. Client mô phỏng nốt (cùng seed) rồi báo; nếu client biến mất hẳn (đóng tab/rớt mạng)
  // thì server KHÔNG có kết quả ⇒ KHÔNG ghi dòng lịch sử nào (không ai được bịa "thua").
  await A.ask("ClearArenaFightCD", []);
  const l6 = await rowsOf(A);
  const foeQ = l6[0];
  const rQ = await rankOf(A);
  const nQ = Number((await info(A)).fightCount);
  const histQ = (await hist(A)).length;
  const fQ = await A.ask("ArenaFight", [Number(foeQ.fighter_id), "FIGHT_SCENE", "", 2, "t12f_quit"]);
  check(!errOf(fQ), "mở trận rồi BỎ ĐI (không báo kết quả), đối thủ hạng " + foeQ.rank);
  A.ws.close();
  await sleep(400);
  A = await login(up[0], up[1]);
  const h3 = await hist(A);
  check(h3.length === histQ,
    "rớt kết nối giữa trận: KHÔNG thêm dòng lịch sử nào (thoát không phải thua — không bịa kết quả) — n " + histQ + "→" + h3.length);
  check(Number(await rankOf(A)) === rQ, "bỏ trận không đổi hạng (" + rQ + ")");
  const aiQ = await info(A);
  check(Number(aiQ.fightCount) === nQ + 1, "lượt của trận bị bỏ KHÔNG quay lại: fightCount=" + aiQ.fightCount);
  check(!errOf(aiQ), "đăng nhập lại vào Đấu trường được (không treo cờ trạng thái)");
  const repQ = await A.ask("ArenaFightReport", [Number(foeQ.fighter_id), 0, Number(D(fQ).seed) || 0]);
  check(codeOf(repQ) === E_EXPIRED, "báo kết quả muộn cho trận đã bị bỏ = 18006 (không ăn gian được) — " + JSON.stringify(errOf(repQ) || {}));
  await A.ask("ClearArenaFightCD", []);
  const l7 = await rowsOf(A);
  const f7 = await A.ask("ArenaFight", [Number(l7[0].fighter_id), "FIGHT_SCENE", "", 2, "t12f_after"]);
  check(!errOf(f7) && canRunFight(D(f7)), "sau khi bỏ trận vẫn mở được trận mới (không kẹt isFighting)");
  const rep7 = await A.ask("ArenaFightReport", [Number(l7[0].fighter_id), 0, Number(D(f7).seed) || 0, clientRecord(D(f7).seed, false)]);
  check(!errOf(rep7), "và báo được kết quả cho trận mới (đường báo cáo vẫn chạy sau khi bỏ trận)");

  // ---------------------------------------------------------------- 9. hết 5 lượt/ngày vẫn đúng
  for (let i = 0; i < DAILY_FIGHTS; i++) {
    const maybe = await info(A);
    if (Number(maybe.fightCount) >= DAILY_FIGHTS) break;
    await A.ask("ClearArenaFightCD", []);
    const f = await rowsOf(A);
    const r = await A.ask("ArenaFight", [Number(f[0].fighter_id), "FIGHT_SCENE", "", 2, "q" + i]);
    if (!errOf(r)) await A.ask("ArenaFightReport", [Number(f[0].fighter_id), 0, Number(D(r).seed) || 0, clientRecord(D(r).seed, false)]);
  }
  await A.ask("ClearArenaFightCD", []);
  const aiOver = await info(A);
  const overFoes = await rowsOf(A);
  const over = await A.ask("ArenaFight", [Number(overFoes[0].fighter_id), "FIGHT_SCENE", "", 2, "over"]);
  check(Number(aiOver.fightCount) >= DAILY_FIGHTS && codeOf(over) === E_NOFIGHT,
    "hết " + DAILY_FIGHTS + " lượt/ngày = 20006, fightCount=" + aiOver.fightCount + " — " + JSON.stringify(errOf(over) || {}));

  A.close();
  console.log("\n== t12f_arena_ux: PASS " + passes + " · FAIL " + fails + " ==");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("CRASH " + e.message + "\n" + (e.stack || "").split("\n")[1]); process.exit(1); });
