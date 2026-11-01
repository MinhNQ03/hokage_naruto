// T12c — ROBUSTNESS cho đúng vùng file của job: mọi lệnh Đấu trường (handlers/zz_arena.js) và
// Vĩ thú (handlers/zzz_beast.js + zz_fix_lists.js + beast_store.js + arena_ladder.js) phải chịu được
// params xấu (`undefined`, `[]`, `[1]`, `[1,1]`, `["x","y"]`, object) theo TASKS_NEXT mục 1:
// "Handler phải chịu được params undefined, [], [1], [1,1], [\"x\",\"y\"] không throw" và
// "Lỗi trả {error:{code,msg}} (msg tiếng Việt)".
//
// Lớp lỗi này (bug-scan class 1 "crash on action" + class 5 "báo lỗi sai"): người chơi bấm một nút,
// server ném TypeError ⇒ `index.js` bọc thành lỗi nội bộ, client hiện toast lạ/không hiện gì, hoặc tệ
// hơn là trả thành công giả. Phép kiểm ở đây KHÔNG kiểm luật chơi (đã có t11c_arena/t11i_beast/
// t12c_arena) mà kiểm: (a) luôn có reply (không treo), (b) không có câu lỗi kiểu JS, (c) mọi lỗi là
// tiếng Việt có mã, (d) lệnh ĐỌC không được trả lỗi khi params rỗng.
// Chạy: MOCK_PORT=8599 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j75,public" \
//       node work/tools/tests/t12c_robust.js
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));

const PORT = Number(process.env.MOCK_PORT || 8899);
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };

function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}

const PUSH = ["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast", "Chat", "Lantern"];
function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let pending = null;
  const api = { ws };
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (PUSH.indexOf(pkg.func_name) >= 0 && !pending) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  api.ask = (fn, params) => new Promise((res) => {
    const t = setTimeout(() => { pending = null; res({ timeout: true, func_name: fn }); }, 6000);
    pending = (pkg) => { clearTimeout(t); res(pkg); };
    // `params` undefined phải gửi như KHÔNG có trường (index.js chuẩn hoá thành mảng) — giống client
    // cũ gửi thiếu tham số.
    const pkg = { func_name: fn };
    if (params !== undefined) pkg.params = params;
    ws.send(JSON.stringify(pkg));
  });
  return new Promise((res) => ws.on("open", () => res(api)));
}

// Câu lỗi kiểu JS/lập trình viên — không bao giờ được lộ ra cho người chơi.
const JS_LEAK = /(Cannot read|undefined is not|is not a function|TypeError|ReferenceError|NaN|\[object Object\]|at Object\.)/i;
const CODES = new Set(); // để in ra mã lỗi đã gặp, dễ đối chiếu errors.js
const SHAPES = [undefined, [], [1], [1, 1], ["x", "y"], [{}], [{ a: 1 }], [null, null], [-1, -1]];

// Lệnh ĐỌC của vùng: params rỗng vẫn phải trả dữ liệu, không được lỗi.
const READ_ONLY = ["ArenaInfo", "ArenaRank", "MatchFighters", "ArenaFightHistory", "BeastInfo"];
// Lệnh GHI/đọc-theo-id: params xấu phải trả lỗi tiếng Việt (không throw, không im lặng thành công).
const MUTATING = ["PlayerArenaInfo", "ArenaFight", "ArenaFightReport", "SetArenaLineup",
  "UnlockBreast", "Beast", "UpgradeBeastByStone", "UpgradeBeastByEquip"];

(async () => {
  console.log("== mock=" + PORT + " ==");
  const stamp = Date.now();
  const up = await auth("signup", ["t12c_rb_" + stamp, "pw" + stamp]);
  const A = await connect();
  const login = await A.ask("Login", [up[0], up[1], 1]);
  await A.ask("PlayerInfo", []);
  const me = Number((login.data || {}).player_id) || 0;
  check(me > 0, "đăng nhập tài khoản mới (id " + me + ")");

  const bad = [];
  for (const fn of READ_ONLY.concat(MUTATING)) {
    for (const shape of SHAPES) {
      const r = await A.ask(fn, shape);
      const tag = fn + " " + JSON.stringify(shape);
      if (r.timeout) { bad.push(tag + " → KHÔNG trả lời (treo)"); continue; }
      const e = r.error;
      if (e) {
        CODES.add(Number(e.code));
        if (JS_LEAK.test(String(e.msg)) || /[A-Za-z]{6,}/.test(String(e.msg).replace(/[^\x20-\x7E]/g, "")) && !/[àáâãèéêìíòóôõùúýăđĩũơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(String(e.msg))) {
          bad.push(tag + " → câu lỗi không phải tiếng Việt: " + e.msg);
        }
        if (!(Number(e.code) > 0)) bad.push(tag + " → lỗi thiếu mã: " + JSON.stringify(e));
        continue;
      }
      if (READ_ONLY.indexOf(fn) >= 0) {
        const d = r.data || {};
        if (!Object.keys(d).length) bad.push(tag + " → lệnh ĐỌC trả data rỗng");
      }
    }
  }
  check(bad.length === 0, "9 bộ params × " + (READ_ONLY.length + MUTATING.length) +
    " lệnh Đấu trường/Vĩ thú: không treo, không lộ câu lỗi JS, lỗi nào cũng có mã + tiếng Việt" +
    (bad.length ? "\n      " + bad.slice(0, 8).join("\n      ") : ""));
  check(CODES.size > 0, "có mã lỗi thật được dùng cho params xấu: " + JSON.stringify(Array.from(CODES).sort((a, b) => a - b)));

  // Lệnh ĐỌC với params rỗng: dữ liệu phải đúng DẠNG mà client đọc (không phải "thành công rỗng").
  const info = (await A.ask("ArenaInfo", [])).data || {};
  check(info.rank && typeof info.rank === "object" && Number(info.rank.rank) > 0,
    "ArenaInfo.params=[] vẫn trả PkVo của mình (rank.rank = " + ((info.rank || {}).rank) + ")");
  const beasts = (await A.ask("BeastInfo", [])).data || {};
  check(beasts.Beasts && typeof beasts.Beasts === "object",
    "BeastInfo.params=[] trả `Beasts` (object theo hero id) — không phải undefined");
  const singleBeast = (await A.ask("Beast", [])).data || {};
  check(Array.isArray(singleBeast.beast),
    "Beast.params=[] trả `beast` là MẢNG (lệnh đọc) — push `Beast` mới là MỘT bản ghi");
  // Đối thủ không tồn tại: phải là lỗi, không được bịa dữ liệu (cùng họ với #46/#47).
  const ghost = await A.ask("PlayerArenaInfo", [987654]);
  check(!!ghost.error, "PlayerArenaInfo id rác → lỗi (mã " + ((ghost.error || {}).code) + "): không bịa đội hình");
  // Trận chưa mở: ArenaFightReport phải từ chối bằng mã "trận hết hiệu lực", không áp kết quả bừa.
  const ghostReport = await A.ask("ArenaFightReport", [123456, 1, 0]);
  check(!!ghostReport.error, "ArenaFightReport không có phiên → lỗi (mã " + ((ghostReport.error || {}).code) + ")");

  A.ws.close();
  console.log("\n== t12c_robust: " + passes + " PASS, " + fails + " FAIL ==");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error("t12c_robust lỗi: " + (e && e.stack || e)); process.exit(1); });
