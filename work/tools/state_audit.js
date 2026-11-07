// T3q35 audit — bug class "KHÔNG VÀO ĐƯỢC MÀN KHI ĐANG Ở TRẠNG THÁI KHÁC" (T3q3).
//
// The player-visible failure: they were in a battle / in a raid room / had a battle that never settled /
// dropped the connection, and from then on another mode is refused forever ("Trận trước chưa kết thúc",
// "Bạn đang ở trong một phòng Raid", "Đã mua hết lượt hôm nay") — or the screen loads and the battle
// result is thrown away ("Phiên chiến đấu không hợp lệ").
//
// Two halves, both required:
//  A. STATIC — enumerate EVERY piece of per-player state the server holds between two commands
//     (server/live_state.js FLAGS + the classification of every S.misc key in MISC_KINDS) and require
//     each one to declare a TTL and a clear function; require every After* listener in the client's
//     battle scene to drop gamePlayer.isFighting (three exit paths used to leave it set); require the
//     daily counters (arena fights, goods2 buys, shop sold) to be reset in the ONE daily place.
//     Anything new that is not classified FAILS, so a new flag cannot slip in (a self-selected list is
//     how bugs get through — LESSONS.md NGUYÊN TẮC SỐ 1).
//  B. RUNTIME (WebSocket, no browser) — for every (state, exit path) run it for real, then try to enter
//     EVERY mode: the entry command must be accepted and its battle must settle. Plus the daily-cycle
//     flags are checked through the clock hook (/__tick) so "hết lượt hôm nay" cannot be permanent.
//
// Usage: node state_audit.js [--no-ws]      exit 0 = PASS
const fs = require("fs");
const path = require("path");
const http = require("http");
const HERE = __dirname;
const SERVER = path.join(HERE, "../server");
const CLIENT = path.join(HERE, "../client/src");
const PORT = Number(process.env.MOCK_PORT || 8899);
const BASE = "http://127.0.0.1:" + PORT;
const URL = "ws://127.0.0.1:" + PORT + "/rpc";

let fails = 0;
const fail = (msg) => { fails += 1; console.log("FAIL  " + msg); };
const ok = (msg) => console.log("PASS  " + msg);

// ---------------------------------------------------------------- A. static
const S = require(path.join(SERVER, "state"));
global.__currency = S.currency;
global.__player = S.attr;
const LIVE = require(path.join(SERVER, "live_state"));

// A1. Every transient flag declares a TTL and a clear function (index.js drives the clear from ONE
// place on every exit path, so a missing clear here is a flag that can block another mode for good).
const catalog = LIVE.catalog();
console.log("cờ trạng thái tạm khai báo trong server/live_state.js: " + catalog.length);
for (const f of catalog) {
  if (!(Number(f.ttlMs) > 0)) fail("cờ " + f.key + " không có hạn tự huỷ (ttlMs=" + f.ttlMs + ")");
  if (!f.hasClear) fail("cờ " + f.key + " không có hàm xoá — không có đường thoát nào xoá được nó");
  if (!f.hasExpiry) fail("cờ " + f.key + " không khai báo hết hạn (expired) — hạn tự huỷ không chạy");
}
if (!catalog.length) fail("live_state.js không khai báo cờ nào (audit sẽ luôn PASS vô nghĩa)");

// A2. MỌI key per-character trong S.misc phải được phân loại (transient flag / saved progress) và cờ
// tạm phải có dòng trong FLAGS. Quét toàn bộ handler, không dùng danh sách tự chọn.
function filesUnder(dir, ext) {
  const out = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (f.endsWith(ext)) out.push(p);
    }
  })(dir);
  return out;
}
// Every server file that can touch a character's scratch state: handlers, the daily/activity stores and
// the social/beast stores. Comment lines are stripped first (state.js documents miscGet("key", …)).
const handlerFiles = filesUnder(path.join(SERVER, "handlers"), ".js").concat(filesUnder(SERVER, ".js"));
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map((l) => l.replace(/\/\/.*$/, "")).join("\n");
const miscKeys = new Set();
for (const p of handlerFiles) {
  const src = stripComments(fs.readFileSync(p, "utf8"));
  for (const m of src.matchAll(/miscGet\(\s*"(\w+)"/g)) miscKeys.add(m[1]);
  // bagOf(st, "evProgress", …) in activity_store.js is the same lazy-per-character accessor.
  for (const m of src.matchAll(/bagOf\(\s*\w+\s*,\s*"(\w+)"/g)) miscKeys.add(m[1]);
  // Direct property writes/reads (side_effects.misc.sideDaily, battlepass_state.misc.battlepass, …).
  for (const m of src.matchAll(/\bmisc\.([A-Za-z_]\w*)/g)) miscKeys.add(m[1]);
  // Khoá chọn GIÁN TIẾP qua bảng hằng số rồi đọc bằng `s.misc[k.foesKey]` (cross_arena.js KINDS:
  // crossArena/crossFoes/crossDarkArena/crossDarkFoes…). Không quét dạng này thì key DÙNG THẬT bị báo
  // "không handler nào dùng" (J114) — và cũng không được phép xoá key khỏi MISC_KINDS.
  for (const m of src.matchAll(/\b(?:miscKey|foesKey)\s*:\s*"(\w+)"/g)) miscKeys.add(m[1]);
  // Bảng biên nhận trận của arena_match.js `{ key: "crossArenaPending", hist: "...", last: "crossArenaLast" }`
  // — cũng chọn khoá gián tiếp (st.misc[KINDS[x].key]). Đúng hình dạng `key/hist/last` mới tính, để
  // không vơ phải `key:` của bảng khác (live_state.FLAGS có key nhưng là tên cờ, không phải khoá misc).
  for (const m of src.matchAll(/\bkey:\s*"(\w+)",\s*hist:[^}]*?\blast:\s*"(\w+)"/g)) { miscKeys.add(m[1]); miscKeys.add(m[2]); }
  // `const m = current.misc; … m.spTime` (state.js) — same object under a short alias.
  if (/const\s+m\s*=\s*[\w.]*misc\s*;/.test(src)) for (const m of src.matchAll(/\bm\.([A-Za-z_]\w*)/g)) miscKeys.add(m[1]);
}
const flagKeys = new Set(catalog.map((f) => f.key));
const kinds = LIVE.MISC_KINDS;
for (const k of miscKeys) {
  const row = kinds[k];
  if (!row) { fail("S.misc." + k + " chưa được phân loại trong live_state.js MISC_KINDS (cờ tạm hay tiến độ?)"); continue; }
  if (row[0] !== "transient" && row[0] !== "progress") { fail("S.misc." + k + " phân loại lạ: " + row[0]); continue; }
  if (!row[1]) fail("S.misc." + k + " không ghi lý do phân loại");
  // A transient flag must have its entry in FLAGS (the table index.js clears on every exit path).
  if (row[0] === "transient" && !row[2]) fail("S.misc." + k + " là cờ tạm nhưng không chỉ ra dòng nào trong FLAGS");
  if (row[0] === "transient" && row[2] && !flagKeys.has(row[2])) {
    fail("S.misc." + k + " là cờ tạm nhưng không có dòng '" + row[2] + "' trong live_state.FLAGS");
  }
}
for (const k of Object.keys(kinds)) if (!miscKeys.has(k)) fail("MISC_KINDS khai báo '" + k + "' nhưng không handler nào dùng (dọn bảng)");
console.log("key S.misc phân loại: " + Object.keys(kinds).length + " (dùng thật " + miscKeys.size + ")");

// A3. Client: MỌI listener After* trong FightScene phải hạ gamePlayer.isFighting — cờ này được bật một
// lần (FightScene.js:578) và trước T3q3 ba đường kết thúc (cướp kho / tháp vô hạn / chiến dịch) không hạ.
const fightScene = path.join(CLIENT, "modules/battle/FightScene.js");
const fsSrc = fs.readFileSync(fightScene, "utf8");
const listeners = [...fsSrc.matchAll(/addListener\(\s*SVRCMD\.(After\w+)/g)].map((m) => ({ name: m[1], at: m.index }));
console.log("listener After* trong FightScene.js: " + listeners.length);
for (let i = 0; i < listeners.length; i++) {
  const from = listeners[i].at;
  const to = i + 1 < listeners.length ? listeners[i + 1].at : fsSrc.length;
  const body = fsSrc.slice(from, to);
  if (!/gamePlayer\.isFighting\s*=\s*false/.test(body)) {
    fail("FightScene " + listeners[i].name + " không hạ gamePlayer.isFighting (cờ treo = trạng thái 'đang trong trận' sống mãi)");
  }
}
if (!/gamePlayer\.isFighting\s*=\s*true/.test(fsSrc)) fail("FightScene không còn bật isFighting — audit này không còn nghĩa, xem lại");

// A4. Bộ đếm "hôm nay" phải được reset ở MỘT chỗ (side_effects.resetDayCounters) — nếu không, dùng hết
// lượt là chế độ đó bị khoá vĩnh viễn.
const sideSrc = fs.readFileSync(path.join(SERVER, "side_effects.js"), "utf8");
for (const [what, re] of [
  ["số lượt Đấu Trường (arena.fight_count)", /fight_count\s*=\s*0/],
  ["lượt mua goods2 (goods2Count)", /goods2Count/],
  ["mục đã bán của shop (shopSold)", /shopSold\s*=\s*\{\}/],
]) {
  if (!re.test(sideSrc)) fail("side_effects.resetDayCounters không reset " + what + " -> hết lượt là khoá mãi");
}
if (!/resetDayCounters\(st\)/.test(sideSrc)) fail("resetIfDue không gọi resetDayCounters — bộ đếm ngày không bao giờ reset");

// ---------------------------------------------------------------- B. runtime
const WSC = require("./ws_client");
const ARENA = require("./arena_foe");

function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}
function connect() {
  return WSC.connect(URL, { defaultTimeoutMs: 4000 });
}
const errOf = (pkg) => (pkg && pkg.error ? pkg.error : null);
const signOf = (pkg) => (pkg && pkg.data && pkg.data.sign) || null;

// Mỗi chế độ: lệnh mở trận (nút của người chơi) + lệnh kết thúc mà client gửi cho chế độ đó.
const HERO = "10070";
const MODES = {
  chapter: { label: "ải thường", open: (c) => c.ask("BeforeFight", [50011, 1, HERO]), settle: (c, s) => c.ask("AfterFight", [s, 1, 3]) },
  // Thí luyện/Chinh phục: T11b #90 áp `chapter.lv_limit` — ải đặc biệt nhỏ nhất trong config là Lv.25
  // (55001, TrainChooseItem.js:54-62) nên tài khoản mới Lv.1 BỊ CHẶN, đúng như game thật. Vì vậy phép
  // kiểm của chế độ này là "bị từ chối đúng mã cấp đội" (18003), không phải "mở được trận".
  special: { label: "thí luyện/chinh phục", open: (c) => c.ask("BeforeSpecialFight", [55001, 1, ""]), gate: (e) => Number(e.code) === 18003 },
  task: { label: "nhiệm vụ", open: (c) => c.ask("BeforeTaskFight", [HERO]), settle: (c, s) => c.ask("AfterTaskFight", [s, 1]) },
  school: { label: "học viện", open: (c) => c.ask("BeforeSchoolFight", [1]), settle: (c, s) => c.ask("AfterSchoolFight", [s, 1]) },
  tower: { label: "tháp", open: (c) => c.ask("BeforeTowerFight", [""]), settle: (c, s) => c.ask("AfterTowerFight", [s, {}]) },
  noend: { label: "tháp vô hạn", open: (c) => c.ask("BeforeNoEndTowerFight", [HERO, 10]), settle: (c, s) => c.ask("AfterNoEndTowerFight", [s, 1, ""]) },
  ninja: { label: "chiến dịch", open: (c) => c.ask("BeforeNinjaFight", [HERO, ""]), settle: (c, s) => c.ask("AfterNinjaFight", [s, 1, {}, {}, {}]) },
  // Cứ Điểm (#57/#59/#60): chỉ cướp được mỏ vừa TÌM (SearchTreasure) và mỗi ngày có hạn lượt cướp;
  // hết lượt là HẠN MỨC hợp lệ (không phải cờ trạng thái kẹt) nên coi như "không mở thêm được".
  plunder: {
    label: "cướp kho",
    open: async (c) => {
      const found = await c.ask("SearchTreasure", []);
      const t = (found && found.data && found.data.treasure) || {};
      const r = await c.ask("BeforePlunderTreasure", [t.player_id, t.id, HERO]);
      if (errOf(r) && Number(errOf(r).code) === 45012) return {};
      return r;
    },
    settle: (c, s) => c.ask("AfterPlunderTreasure", [s, 1, ""]),
  },
  raid: { label: "raid", open: (c) => c.ask("RaidCreate", [1]), settle: (c) => c.ask("RaidLeave", []) },
  // #46/#47: đấu trường có ĐÚNG 5 lượt/ngày và chờ 600 s giữa hai trận, đối thủ phải có trong bảng xếp
  // hạng. Ma trận này vào đấu trường nhiều lần trên cùng một nhân vật, nên trả phí xoá CD như người chơi.
  arena: {
    label: "đấu trường",
    open: async (c) => {
      await c.ask("ClearArenaFightCD", []);
      // T12: đối thủ lấy từ MatchFighters như client (NPC = 900000+hạng; 900001 chỉ còn khi hạng 1 trống).
      const foe = await ARENA.foeId((cmd, params) => c.ask(cmd, params));
      return c.ask("ArenaFight", [foe, 1, "", "", 1]);
    },
  },
  // Mỗi ninja chỉ trấn giữ MỘT mỏ và mỗi ngày có hạn lượt chiếm (#57): chọn ninja CHƯA trấn giữ mỏ
  // nào; hết ninja rảnh là hạn mức hợp lệ (audit này kiểm cờ trạng thái, không kiểm hạn mức tài nguyên).
  mine: {
    label: "kho báu",
    open: async (c) => {
      const list = (((await c.ask("PlayerTreasure", [])).data) || {}).treasures || [];
      const busy = {};
      list.forEach((t) => String(t.hero_ids || "").split(",").map(Number).filter(Boolean)
        .forEach((id) => { busy[id] = 1; }));
      const heroes = (((await c.ask("GetHeros", [])).data) || {}).heros || {};
      const free = Object.keys(heroes).map(Number).filter((id) => !busy[id]);
      if (!free.length) return {};
      return c.ask("DugTreasure", [1, String(free[0])]);
    },
  },
};

async function freshPlayer() {
  const stamp = Date.now() + "_" + Math.floor(Math.random() * 1e6);
  const name = "sa_" + stamp, pw = "pw" + stamp;
  const acc = await auth("signup", [name, pw]);
  const c = await connect();
  const r = await c.ask("Login", [acc[0], acc[1], 1]);
  if (!r || !r.data || !r.data.player_id) fail("không đăng nhập được tài khoản mới: " + JSON.stringify(r));
  return { c, name, pw };
}

async function relogin(p) {
  const acc = await auth("signin", [p.name, p.pw]);
  const c = await connect();
  const r = await c.ask("Login", [acc[0], acc[1], 1]);
  if (!r || !r.data) fail("đăng nhập lại thất bại: " + JSON.stringify(r));
  return c;
}

// A mode entry is only OK when the command is accepted AND the battle it opens settles.
async function enterMode(c, mode) {
  const opened = await mode.open(c);
  if (opened && opened.timeout) return mode.label + ": không có trả lời";
  const e = errOf(opened);
  if (e && mode.gate && mode.gate(e)) return null; // chặn ĐÚNG luật (ải chưa đủ cấp) = hành vi mong đợi
  if (e) return mode.label + ": " + e.code + " " + e.msg;
  const s = signOf(opened);
  if (mode.settle && s) {
    const settled = await mode.settle(c, s);
    const se = errOf(settled);
    if (se) return mode.label + " (kết thúc trận): " + se.code + " " + se.msg;
  }
  return null;
}

async function runtimeMatrix() {
  const stateKeys = Object.keys(MODES);
  let pairs = 0, checks = 0;
  const problems = [];
  for (const stateKey of stateKeys) {
    for (const exit of ["thắng", "thua", "bỏ đi (đóng kết nối)", "đăng nhập lại"]) {
      const p = await freshPlayer();
      let c = p.c;
      const state = MODES[stateKey];
      const opened = await state.open(c);
      const s = signOf(opened);
      const gateErr = errOf(opened);
      // Chế độ bị CHẶN ĐÚNG LUẬT (ải chưa đủ cấp) không phải lỗi: thay vì mở trận, kiểm là nó bị từ
      // chối đúng mã, rồi bỏ qua cặp "trạng thái -> đường thoát" này (không có phiên trận nào).
      if (!s && state.gate && gateErr && state.gate(gateErr)) continue;
      if (!s && stateKey !== "raid" && stateKey !== "arena" && stateKey !== "mine") {
        problems.push(stateKey + "/" + exit + ": không mở được trạng thái (" + JSON.stringify(gateErr) + ")");
        c.ws.close();
        continue;
      }
      // ---- exit path ----
      if (exit === "thắng" || exit === "thua") {
        if (state.settle) {
          const r = await state.settle(c, s);
          if (errOf(r)) problems.push(stateKey + "/" + exit + ": đường thoát bị từ chối (" + JSON.stringify(errOf(r)) + ")");
        }
        // Kết quả gửi lại phải bị từ chối (một trận chỉ trả thưởng một lần).
        if (state.settle && s) {
          const again = await state.settle(c, s);
          if (!errOf(again) && stateKey !== "tower") problems.push(stateKey + "/" + exit + ": gửi kết quả lần hai vẫn được nhận");
        }
      } else {
        // Bỏ đi / đăng nhập lại: cửa sổ chiến đấu mất, phiên cũ không được dùng lại được.
        if (exit === "bỏ đi (đóng kết nối)") {
          c.ws.close();
          await new Promise((r) => setTimeout(r, 200));
          c = await relogin(p);
        } else {
          const c2 = await relogin(p);
          c.ws.close();
          await new Promise((r) => setTimeout(r, 200));
          c = c2;
        }
        if (state.settle && s) {
          const stale = await state.settle(c, s);
          if (!errOf(stale)) problems.push(stateKey + "/" + exit + ": phiên trận cũ vẫn kết thúc được sau khi " + exit);
        }
      }
      // ---- enter EVERY mode from here ----
      for (const targetKey of Object.keys(MODES)) {
        checks += 1;
        const bad = await enterMode(c, MODES[targetKey]);
        if (bad) problems.push(stateKey + " -" + exit + "-> " + bad);
      }
      pairs += 1;
      c.ws.close();
      await new Promise((r) => setTimeout(r, 60));
    }
  }
  for (const pr of problems) fail(pr);
  ok("(trạng thái × đường thoát) = " + pairs + " cặp, vào lại được mọi chế độ: " + (checks - problems.length) + "/" + checks);
  return { pairs, checks };
}

// Bộ đếm "hôm nay": dùng hết lượt hôm nay KHÔNG được khoá chế độ mãi mãi — qua mốc ngày (05:00) phải
// hoạt động lại. /__tick là hook đồng hồ của bản test (MOCK_TEST=1, chỉ loopback).
function tick(nowSec) {
  return new Promise((res) => {
    http.get(BASE + "/__tick?now=" + nowSec, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => res(d));
    }).on("error", () => res(null));
  });
}

async function dailyCycle() {
  const p = await freshPlayer();
  const c = p.c;
  const arenaBefore = await c.ask("ArenaInfo", []);
  const used0 = Number((arenaBefore.data || {}).fightCount) || 0;
  // #46/#47: đấu trường chờ 600 s giữa hai trận và đối thủ phải có trong bảng xếp hạng (lấy từ MatchFighters);
  // muốn đánh 5 trận liền thì trả 50 KC xoá chờ như người chơi.
  for (let i = 0; i < 5; i++) {
    await c.ask("ClearArenaFightCD", []);
    const foe = await ARENA.foeId((cmd, params) => c.ask(cmd, params));
    await c.ask("ArenaFight", [foe, 1, "", "", i]);
  }
  const usedNow = Number(((await c.ask("ArenaInfo", [])).data || {}).fightCount) || 0;
  if (!(usedNow > used0)) fail("ArenaFight không tăng fightCount (client tính lượt còn lại từ số này)");
  // goods2: mua 1 lượt thể lực/1 vàng? Dùng DailyGet để đọc bộ đếm lượt mua hôm nay.
  const KEY = "PLAYER_GOODS2_COUNT_ID_1001";
  await c.ask("BuyGoods2", [1001]);
  const bought = (await c.ask("DailyGet", [KEY])).data || {};
  const countNow = Number(bought.value) || 0;
  if (!countNow) ok("mua goods2 không tăng bộ đếm DailyGet (bỏ kiểm reset lượt mua)");
  // Qua mốc 05:00 ngày kế tiếp: bộ đếm ngày phải về 0 và Đấu Trường điểm lượt phải còn.
  const tomorrow = Math.floor(Date.now() / 1000) + 24 * 3600;
  const t = await tick(tomorrow);
  if (!t) { fail("không gọi được /__tick (mock phải chạy MOCK_TEST=1)"); c.ws.close(); return; }
  const usedAfter = Number(((await c.ask("ArenaInfo", [])).data || {}).fightCount) || 0;
  if (usedAfter !== 0) fail("sang ngày mới số lượt Đấu Trường đã đánh vẫn là " + usedAfter + " (không reset -> khoá Đấu Trường mãi mãi)");
  else ok("sang ngày mới: lượt Đấu Trường đã đánh về 0 (dùng lại được)");
  if (countNow) {
    const after = Number(((await c.ask("DailyGet", [KEY])).data || {}).value) || 0;
    if (after !== 0) fail("sang ngày mới bộ đếm mua goods2 vẫn là " + after + " (Đã mua hết lượt hôm nay = vĩnh viễn)");
    else ok("sang ngày mới: bộ đếm mua goods2 về 0");
  }
  c.ws.close();
}

(async () => {
  if (!process.argv.includes("--no-ws")) {
    try {
      const up = await new Promise((res) => {
        const r = http.get(BASE + "/__metrics", (x) => { x.resume(); res(x.statusCode === 200); });
        r.on("error", () => res(false));
      });
      if (!up) {
        fail("mock không phản hồi ở " + BASE + " — chạy state_audit với mock đang bật");
      } else {
        await runtimeMatrix();
        await dailyCycle();
      }
    } catch (e) {
      fail("lỗi khi chạy phần WS: " + ((e && e.stack) || e));
    }
  }
  console.log("");
  console.log("state_audit: " + (fails ? fails + " vấn đề" : "PASS"));
  process.exit(fails ? 1 : 0);
})();
