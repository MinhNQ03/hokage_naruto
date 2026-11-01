// T12i — #119 (major): Đấu trường → Đánh → thoát/bỏ qua NHANH giữa trận → Lịch sử có dòng "Bại" →
// bấm nút XEM LẠI (camera) ⇒ toast "Có lỗi khi hiển thị dữ liệu, vui lòng thử lại" (listener
// `GetChatFightData` ném TypeError: `history` không phải object nên `history.fight_data` = undefined →
// getVideoBattleRecData(undefined).charAt).
//
// LUẬT (người dùng): thoát giữa trận CHỈ bỏ qua phần XEM — trận vẫn tính đến hết, kết quả do TRẬN
// quyết định, và trận LUÔN xem lại được từ Lịch sử và khi chia sẻ (PkTeamSet.js:566).
//
// GỐC (3 tầng, sửa cả 3):
//  1. client/engine: nút "Thoát chiến đấu" (ExitBattlePanel) gọi `BattleManager.quit()` TRƯỚC khi cảnh
//     thoát ⇒ `FightScene.onExit → FightLayer.finishArenaFight` thấy `isBattleInRunning = false` nên
//     KHÔNG chạy nốt trận; `bm.replaydata` chỉ được đặt trong `battleEnd()` ⇒ biên bản rỗng và
//     `bm.result` vẫn là false ⇒ server ghi "Bại" mà không có replay.
//  2. client/engine: `runOutBattle()` đặt `_runningout = 1` ⇒ đồng hồ trận quay về 16 ms, nên phần chạy
//     nốt ghi frame từ 16 và ĐÈ LÊN các frame đã ghi (biên bản trận bỏ qua bị hỏng: `maxframetime` nhỏ
//     hơn frame cuối) và thời gian hiệu lực buff/kỹ năng bị dịch ⇒ kết quả chạy nốt có thể khác kết quả
//     lúc xem hết.
//  3. server + client: `GetChatFightData` trả `history: ""` (chuỗi) khi trận không có biên bản, còn
//     `PkNotesItemRender.onVideo` đọc thẳng `history.fight_data` ⇒ ném TypeError ⇒ toast chung. Nay
//     `history` LUÔN là object (`fight_data: ""`) và client hiện câu tiếng Việt rõ ràng.
//
// Test này dùng BIÊN BẢN THẬT do engine client ghi ra trong lần CLICK thật trên Chrome (bấm "Thoát chiến
// đấu" giữa trận), lưu ở tests/fixtures/:
//   t12i_skip_replay.json            — bản ĐÚNG (đồng hồ chạy nốt liền mạch): maxframetime = frame cuối
//   t12i_skip_replay_old_clock.json  — bản HỎNG của code CŨ (đồng hồ quay về 16 ms): maxframetime < frame cuối
// Fixture được dùng nguyên văn phần frame/`bm` (do engine sinh); chỉ `seed`/`result` được đặt lại theo
// trận mới, đúng như `FightScene.arenaReplayData` làm khi báo cáo.
//
// Chạy trong regress (mock có MOCK_PORT + PGDATABASE=ninja_test):
//   MOCK_PORT=10701 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j97,public" \
//   node work/tools/tests/t12i_arena_replay.js
const fs = require("fs");
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const ARENA = require("../arena_foe");

const PORT = Number(process.env.MOCK_PORT || 8899);
const E_FOE = 20003, E_EXPIRED = 18006;
const FIX = path.join(__dirname, "fixtures", "t12i_skip_replay.json");
const FIX_OLD = path.join(__dirname, "fixtures", "t12i_skip_replay_old_clock.json");
const CLIENT = path.join(__dirname, "../../client/src");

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
      const t = setTimeout(() => { pending = null; res({ timeout: true, func_name: fn }); }, 15000);
      pending = (pkg) => {
        clearTimeout(t);
        if (pkg.func_name !== fn) { console.log("LỆCH GÓI: gửi " + fn + " nhận " + pkg.func_name); pkg = { error: { code: 0, msg: "lệch gói" } }; }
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
const info = async (s) => D(await s.ask("ArenaInfo", []));
const hist = async (s) => D(await s.ask("ArenaFightHistory", [])).history || [];
const rowsOf = async (s) => Object.values(D(await s.ask("MatchFighters", []))).filter((x) => x && Number(x.fighter_id));

async function login(name, pw) {
  const s = await connect();
  const r = await s.ask("Login", [name, pw, 1]);
  if (!D(r).player_id) console.log("FAIL  đăng nhập không được: " + JSON.stringify(r).slice(0, 120));
  return s;
}

// ---------------------------------------------------------------- biên bản THẬT (fixture từ click)
function loadFix(file) {
  const raw = fs.readFileSync(file, "utf8");
  const f = JSON.parse(raw);
  const j = JSON.parse(f.data);
  const frames = Object.keys(j).filter((k) => /^[0-9]+$/.test(k)).map(Number).sort((a, b) => a - b);
  return { f, data: f.data, j, frames };
}
// Dạng biên bản như client gửi: phần engine ghi giữ NGUYÊN, chỉ đặt lại seed/result theo trận đang báo
// (FightScene.arenaReplayData: rec.seed, rec.result, rec.arena_protocol = 2, rec.maxframetime).
function withHeader(fix, seed, isWin) {
  const rec = JSON.parse(fix.data);
  rec.seed = Number(seed) || 0;
  rec.result = !!isWin;
  rec.arena_protocol = 2;
  rec.maxframetime = fix.f.maxframetime;
  return JSON.stringify(rec);
}
// Biên bản có TỰ NHẤT QUÁN không: phát lại dừng ở `maxframetime`, nên frame cuối phải ĐÚNG mốc đó và
// không được có frame nào vượt quá; frame cuối phải khớp kết quả (bên thua chết hết). Số unit mỗi bên
// lấy từ dòng lịch sử của trận (atk_heros/def_heros) — unit id tăng dần, đội CÔNG tạo trước.
function replayConsistent(fix, expectResult) {
  const { j, frames } = fix;
  const maxf = Number(j.maxframetime) || 0;
  const last = frames.length ? frames[frames.length - 1] : 0;
  const beyond = frames.filter((t) => t > maxf).length;
  const gap = frames.length > 1 && (last - frames[0]) / 16 + 1 !== frames.length;
  const p = (j[String(last)] || {}).p || {};
  const ids = Object.keys(p).map(Number).sort((a, b) => a - b);
  const atk = ids.slice(0, fix.f.atk_count);
  const def = ids.slice(fix.f.atk_count);
  const alive = (list) => list.filter((id) => Number(p[String(id)][2]) > 0).length;
  const atkAlive = alive(atk), defAlive = alive(def);
  const resultOk = expectResult ? defAlive === 0 && atkAlive > 0 : atkAlive === 0 && defAlive > 0;
  return { ok: maxf > 0 && last === maxf && beyond === 0 && !gap && resultOk,
    maxf, last, beyond, gap: !!gap, atkAlive, defAlive };
}

// ---------------------------------------------------------------- kiểm TĨNH phía client (không có
// engine cocos trong Node): giữ đúng 3 tầng gốc bằng chính các dòng mã đã sửa.
const read = (rel) => fs.readFileSync(path.join(CLIENT, rel), "utf8");
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map((l) => l.replace(/\/\/.*$/, "")).join("\n");

(async () => {
  console.log("== mock=" + PORT + " ==");

  // ---------------------------------------------------------------- 1. biên bản THẬT: dạng + tự nhất quán
  const fix = loadFix(FIX);
  const old = loadFix(FIX_OLD);
  check(fix.frames.length > 100 && fix.data.length > 50000,
    "fixture là biên bản THẬT của engine (bấm \"Thoát chiến đấu\" giữa trận): " +
    fix.data.length + " ký tự, " + fix.frames.length + " frame, seed " + fix.f.seed);
  const rc = replayConsistent(fix, fix.f.result);
  check(rc.ok,
    "biên bản bỏ qua giữa trận TỰ NHẤT QUÁN: maxframetime = frame cuối (" + rc.maxf + "), không frame vượt mốc, " +
    "frame cuối khớp kết quả (công sống " + rc.atkAlive + ", thủ sống " + rc.defAlive + ", result=" + fix.f.result + ")");
  const rcOld = replayConsistent(old, old.f.result);
  check(!rcOld.ok && rcOld.maxf < rcOld.last && rcOld.last - rcOld.maxf > 1000,
    "ĐỐI CHỨNG ÂM: biên bản của code CŨ (đồng hồ chạy nốt quay về 16 ms) KHÔNG nhất quán — maxframetime " +
    rcOld.maxf + " < frame cuối " + rcOld.last + " ⇒ " + (rcOld.last - rcOld.maxf) + " ms frame đã ghi bị " +
    "phần chạy nốt ghi đè, phát lại ra trận khác");

  // ---------------------------------------------------------------- 2. server lưu + trả lại đúng biên bản
  const stamp = Date.now() + "_" + Math.floor(Math.random() * 1e6);
  const up = await auth("signup", ["t12i_" + stamp, "pw" + stamp]);
  if (!up || !up[0]) { console.log("FAIL  không đăng ký được tài khoản"); process.exit(1); }
  let A = await login(up[0], up[1]);
  await info(A);
  const shown = await rowsOf(A);
  if (!shown.length) { console.log("FAIL  MatchFighters không trả đối thủ nào"); process.exit(1); }
  const foe = shown[0];
  const f0 = await A.ask("ArenaFight", [Number(foe.fighter_id), "FIGHT_SCENE", "", 2, "t12i_skip"]);
  const d0 = D(f0);
  check(!errOf(f0) && Number(d0.seed) > 0, "mở trận Đấu trường (client tự chạy), seed=" + d0.seed);
  const rec = withHeader(fix, d0.seed, false);
  check(rec.length > 50000 && Number(JSON.parse(rec).maxframetime) === fix.f.maxframetime,
    "biên bản gửi kèm báo cáo giữ nguyên phần engine ghi (" + rec.length + " ký tự, maxframetime " +
    JSON.parse(rec).maxframetime + ")");
  const rep = await A.ask("ArenaFightReport", [Number(foe.fighter_id), 0, Number(d0.seed), rec]);
  check(!errOf(rep) && Number(D(rep).isWin) === 0 && Number(D(rep).replay) === 1,
    "trận BỎ QUA giữa trận vẫn báo được kết quả + biên bản: " + JSON.stringify(errOf(rep) || D(rep)).slice(0, 90));
  const h = await hist(A);
  check(h.length === 1 && Number(h[0].is_atk_win) === 0,
    "lịch sử có dòng của trận vừa bỏ (is_atk_win=0) — n=" + h.length);
  const noteId = Number(D(rep).note_id) || Number(h[0].id);
  const got = D(await A.ask("GetChatFightData", [noteId])).history;
  check(got && typeof got === "object" && typeof got.fight_data === "string" && got.fight_data === rec,
    "Lịch sử → xem lại trả ĐÚNG biên bản của trận bỏ qua (history.fight_data == biên bản đã gửi, " +
    (got && got.fight_data ? String(got.fight_data).length : 0) + " ký tự)");
  check(Number(got.def_id) === Number(foe.fighter_id) && Number(got.atk_id) > 0,
    "biên bản xem lại gắn đúng hai bên (atk_id=" + got.atk_id + ", def_id=" + got.def_id + ")");
  // Kết quả phát lại = kết quả đã báo (xem lại ra đúng trận, cùng kết quả)
  const replayObj = JSON.parse(got.fight_data);
  check(replayObj.result === false && replayObj.arena_protocol === 2 && replayObj.maxframetime === fix.f.maxframetime,
    "biên bản phát lại mang ĐÚNG kết quả/độ dài trận (result=false, protocol=2, maxframetime=" + replayObj.maxframetime + ")");

  // ---------------------------------------------------------------- 3. #119: trận KHÔNG có biên bản
  // (bản cũ: bỏ qua giữa trận ⇒ server không lưu được gì). `history` phải là OBJECT với `fight_data` rỗng
  // — KHÔNG phải chuỗi rỗng như trước (chuỗi làm client ném TypeError).
  await A.ask("ClearArenaFightCD", []);
  const shown2 = await rowsOf(A);
  const foe2 = shown2[0];
  const f1 = await A.ask("ArenaFight", [Number(foe2.fighter_id), "FIGHT_SCENE", "", 2, "t12i_norep"]);
  check(!errOf(f1), "mở trận thứ hai (sẽ báo kết quả KHÔNG kèm biên bản)");
  const rep2 = await A.ask("ArenaFightReport", [Number(foe2.fighter_id), 0, Number(D(f1).seed)]);
  check(!errOf(rep2) && Number(D(rep2).replay) === 0,
    "báo kết quả KHÔNG có biên bản: kết quả vẫn áp, replay=0 (server không bịa replay)");
  const h2 = await hist(A);
  const note2 = Number(D(rep2).note_id) || Number(h2[0].id);
  const got2 = D(await A.ask("GetChatFightData", [note2])).history;
  check(got2 && typeof got2 === "object" && got2.fight_data === "",
    "trận KHÔNG có biên bản: `history` là OBJECT với fight_data rỗng (không phải chuỗi rỗng) — " +
    "typeof=" + (typeof got2) + ", fight_data=" + JSON.stringify(got2 && got2.fight_data));
  check(typeof got2 !== "string",
    "#119 ĐỐI CHỨNG ÂM: reply kiểu CŨ (`history: \"\"`) sẽ làm client đọc `history.fight_data` = undefined ⇒ " +
    "getVideoBattleRecData(undefined) ném TypeError ⇒ toast \"Có lỗi khi hiển thị dữ liệu, vui lòng thử lại\"");
  // id không tồn tại: vẫn phải là object rỗng (client hiện câu "không có dữ liệu xem lại", không ném lỗi)
  const got3 = D(await A.ask("GetChatFightData", [1])).history;
  // id không có thật: `history` phải FALSY (null) — nhánh chat "!historyData" hiện "Không tìm thấy dữ liệu
  // trận đấu" (hợp đồng cũ, tests/t12d_chat_channels.js) và nhánh Lịch sử vẫn an toàn vì đọc có kiểm.
  check(!got3,
    "id không có thật: `history` FALSY ⇒ nhánh chat hiện \"Không tìm thấy dữ liệu trận đấu\", màn xem lại " +
    "hiện \"Trận này không có dữ liệu xem lại\" (đọc có kiểm, không ném lỗi) — " + JSON.stringify(got3));

  // ---------------------------------------------------------------- 4. chia sẻ trận ĐÃ BỎ QUA
  const share = await A.ask("LsvChatSend", ["", noteId]);
  check(!errOf(share), "chia sẻ trận bỏ qua vào chat: " + JSON.stringify(errOf(share) || { ok: 1 }));
  const upB = await auth("signup", ["t12i_b_" + stamp, "pw" + stamp]);
  const B = await login(upB[0], upB[1]);
  await info(B);
  const gotB = D(await B.ask("GetChatFightData", [noteId])).history;
  check(gotB && typeof gotB === "object" && gotB.fight_data === rec,
    "NGƯỜI NHẬN mở trận chia sẻ được đúng biên bản của trận bỏ qua (" +
    (gotB && gotB.fight_data ? String(gotB.fight_data).length : 0) + " ký tự)");
  B.close();

  // ---------------------------------------------------------------- 5. kiểm TĨNH 3 tầng gốc (engine
  // cocos không chạy được trong Node, nên giữ luật bằng chính các dòng mã đã sửa)
  const exitSrc = stripComments(read("modules/battle/ExitBattlePanel.js"));
  const iFinish = exitSrc.indexOf("finishArenaFight()");
  const iQuit = exitSrc.indexOf("BattleManager.shared().quit()");
  check(iFinish > 0 && iQuit > 0 && iFinish < iQuit,
    "ExitBattlePanel: mô phỏng nốt trận TRƯỚC khi quit() (quit xoá isBattleInRunning + reset máu unit ⇒ " +
    "sau đó không chạy nốt được) — finishArenaFight@" + iFinish + " < quit@" + iQuit);
  const mgrSrc = stripComments(read("modules/battle/BattleManager.js"));
  check(!/_runningout\s*=\s*1\s*;/.test(mgrSrc.slice(mgrSrc.indexOf("runOutBattle: function"), mgrSrc.indexOf("runOutBattle: function") + 900)),
    "runOutBattle: KHÔNG đặt lại đồng hồ trận về frame 16 (_runningout = 1) — frame ghi tiếp nối đúng mốc");
  const runSrc = mgrSrc.slice(mgrSrc.indexOf("runOutBattle: function"), mgrSrc.indexOf("runOutBattle: function") + 900);
  check(/_runningout\s*=\s*Math\.max\(1, Math\.round\(\(this\._runningprocess \* _battle_check_time\) \/ _battle_runningout_split\)\)/.test(runSrc),
    "runOutBattle: đồng hồ chạy nốt nối liền mạch từ `_runningprocess` (16 ms/bước, cùng bước với lúc xem)");
  const fsSrc = stripComments(read("modules/battle/FightScene.js"));
  const repSrc = fsSrc.slice(fsSrc.indexOf("reportArenaFight: function"), fsSrc.indexOf("finishArenaFight: function"));
  check(/var replay = this\.arenaReplayData\(bm\);/.test(repSrc) && /if \(!replay\)/.test(repSrc) && /return;/.test(repSrc),
    "reportArenaFight: KHÔNG báo trận khi chưa có biên bản (không ghi dòng lịch sử không xem lại được)");
  check(/this\.arenaReplayData\(bm\)/.test(repSrc) && !/\[Number\(bm\.arenaFoeId\), bm\.result \? 1 : 0, seedVal, this\.arenaReplayData\(bm\)\]/.test(repSrc),
    "reportArenaFight: biên bản truyền đi là biến đã kiểm (không gọi lại hàm rồi gửi chuỗi rỗng)");
  const notesSrc = stripComments(read("modules/pk/PkNotesItemRender.js"));
  check(!/var allstr = data\.data\.history\.fight_data;/.test(notesSrc),
    "PkNotesItemRender.onVideo: KHÔNG đọc thẳng `data.data.history.fight_data` (nguồn ném TypeError #119)");
  check(/var allstr = \(hist && hist\.fight_data\) \? hist\.fight_data : "";/.test(notesSrc)
    && /Trận này không có dữ liệu xem lại/.test(notesSrc),
    "PkNotesItemRender.onVideo: thiếu biên bản ⇒ câu tiếng Việt rõ ràng \"Trận này không có dữ liệu xem lại\"");
  const commonSrc = stripComments(read("utils/Common.js"));
  check(/if \(typeof allstr !== "string" \|\| !allstr\) return datasource;/.test(commonSrc)
    && /typeof datasource\.bm !== "string"/.test(commonSrc),
    "getVideoBattleRecData: trả \"\" cho mọi đầu vào không đọc được (một chỗ cho MỌI màn xem lại)");
  const socialSrc = stripComments(fs.readFileSync(path.join(__dirname, "../../server/handlers/z_seed_social.js"), "utf8"));
  check(/\|\| "" \}/.test(socialSrc) === false && /REPLAY\.ownRow\(params\[0\]\)/.test(socialSrc),
    "GetChatFightData: không còn trả chuỗi rỗng, dùng REPLAY.ownRow cho trận chưa có biên bản");
  // LIỆT KÊ TOÀN BỘ client/src: không chỗ nào đọc `.history.fight_data` mà không kiểm `history` (lớp lỗi
  // "listener ném TypeError ⇒ toast lỗi chung"). Chỉ chấp nhận đọc qua getFightDataOf(data) hoặc có guard
  // ngay trên cùng dòng.
  const offenders = [];
  (function walkJs(dir) {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      if (fs.statSync(p).isDirectory()) { walkJs(p); continue; }
      if (!f.endsWith(".js")) continue;
      stripComments(fs.readFileSync(p, "utf8")).split("\n").forEach((line, i) => {
        if (!/\.history\.fight_data/.test(line)) return;
        if (/getFightDataOf\(data\)/.test(line)) return;
        if (/\(hist && hist\.fight_data\)/.test(line)) return;
        if (/!history \|\| !history\.fight_data/.test(line)) return;
        offenders.push(path.basename(p) + ":" + (i + 1) + " " + line.trim().slice(0, 60));
      });
    }
  })(CLIENT);
  check(offenders.length === 0,
    "quét TOÀN BỘ client/src: mọi chỗ đọc `.history.fight_data` đều có kiểm (getFightDataOf/guard) — " +
    (offenders.length ? offenders.join(" | ") : "0 chỗ đọc thẳng"));

  A.close();
  console.log("\n== t12i_arena_replay: PASS " + passes + " · FAIL " + fails + " ==");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("CRASH " + e.message + "\n" + (e.stack || "").split("\n")[1]); process.exit(1); });
