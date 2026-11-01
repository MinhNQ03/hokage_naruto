// T12c — Đấu trường: bảng xếp hạng (ArenaRank → PkRankView → PkRankItemRender) và 5 ô đối thủ
// (MatchFighters → PkFoeItemRender) phải đúng HỢP ĐỒNG mà client đọc, để hàng hạng 1-3 không "bể".
//
// Lỗi người dùng báo: "UI top1 đấu trường đang bị bể" — mở BXH thì bảng TRẮNG + toast
// "Có lỗi khi hiển thị dữ liệu". Bằng chứng: reproduces/T12c/83_rankview.png (trước), 85_rank_fixed.png (sau),
// JS: `LISTENER ArenaRank: Cannot read properties of undefined (reading 'textureLoaded')`.
//
// Nguyên nhân gốc (tầng client, PkRankView.js:45-49): `ranks` là MẢNG PkVo (mỗi dòng đã có `rank`), nhưng
// view lấy KHOÁ MẢNG làm hạng (`pkVo.rank = parseInt(i)`) ⇒ dòng đầu = hạng 0 ⇒ PkRankItemRender.js:20-27
// chọn `#pvp_panel_0.png` + `#pvp_win_0.png` (không có trong pvp.plist) ⇒ cc.Sprite.create trả undefined ⇒
// listener ném lỗi ⇒ cả bảng không dựng. Cùng view, ArenaLimitedView.js:773-778 đọc `ranks[i].rank` nên
// mảng + trường `rank` mới là dạng chuẩn.
//
// Phép kiểm ở đây bám đúng thứ client làm: dựng lại hạng theo cả hai đường (trường `rank` và fallback
// `index+1`), rồi kiểm ảnh `pvp_panel_<hạng>.png` có thật trong pvp.plist — nếu server trả hạng 0 hoặc
// hạng > 3 cho nhánh đặc biệt thì FAIL ngay tại đây thay vì phải mở trình duyệt.
// Chạy: MOCK_PORT=8974 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j74,public" \
//       node work/tools/tests/t12c_arena.js
const fs = require("fs");
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));

const PORT = Number(process.env.MOCK_PORT || 8899);
const CLIENT_RES = path.join(__dirname, "../../client/res_vn/res");
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };

// Bộ ảnh mà PkRankItemRender.js:20-26 dùng cho hạng ≤ 3 (mọi hạng khác dùng pvp_panel + font số).
let PLIST = "";
function spriteFrames() {
  if (!PLIST) PLIST = fs.readFileSync(path.join(CLIENT_RES, "pvp.plist"), "utf8");
  return PLIST;
}
const hasFrame = (name) => spriteFrames().includes(">" + name + "<");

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
  });
  const api = {
    ws,
    ask: (fn, params) => new Promise((res) => {
      const t = setTimeout(() => { pending = null; res({ timeout: true, func_name: fn }); }, 5000);
      pending = (pkg) => { clearTimeout(t); res(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
    close: () => ws.close(),
  };
  return new Promise((res) => ws.on("open", () => res(api)));
}
const D = (r) => (r && r.data) || {};

async function login(name, pw) {
  const s = await connect();
  await s.ask("Login", [name, pw, 1]);
  await s.ask("PlayerInfo", []);
  return s;
}

(async () => {
  console.log("== mock=" + PORT + " ==");
  check(hasFrame("pvp_panel.png") && hasFrame("pvp_panel_1.png") && hasFrame("pvp_panel_3.png") &&
    hasFrame("pvp_win_1.png") && hasFrame("pvp_win_3.png"),
    "tài nguyên: pvp.plist có pvp_panel_{1,2,3}.png + pvp_win_{1,2,3}.png (hạng ≤ 3 vẽ bằng ảnh riêng)");
  check(!hasFrame("pvp_panel_0.png"),
    "tài nguyên: KHÔNG có pvp_panel_0.png ⇒ hạng 0 là lỗi hiển thị, không phải trường hợp cần xử lý");

  const stamp = Date.now();
  const up = await auth("signup", ["t12c_ar_" + stamp, "pw" + stamp]);
  const A = await login(up[0], up[1]);

  // ---------- 1. ArenaRank: mảng PkVo, mỗi dòng có `rank` = hạng thật 1..N ----------
  const info = D(await A.ask("ArenaInfo", []));
  const mineRank = Number((info.rank || {}).rank);
  const rankReply = D(await A.ask("ArenaRank", []));
  const rows = rankReply.ranks;
  check(Array.isArray(rows) && rows.length >= 50,
    "ArenaRank.ranks là MẢNG PkVo ≥ 50 dòng (client: `for (var i in ranks)` + `ranks[i]`)");
  const r0 = (rows || [])[0] || {};
  check(Number(r0.rank) === 1, "dòng đầu bảng xếp hạng có rank=1 (không phải 0) — rank=" + r0.rank);

  // Dựng lại ĐÚNG hai đường mà PkRankView.js dùng, rồi kiểm hạng hiển thị.
  const view = (rows || []).map((row, i) => ({ row, shown: Number(row.rank) || (i + 1) }));
  const badShown = view.filter((x) => !(x.shown >= 1));
  check(badShown.length === 0, "mọi hạng HIỂN THỊ ≥ 1 (PkRankItemRender không rơi vào ảnh pvp_panel_0)");
  // Top 50 phải đúng 1..50; dòng CUỐI có thể là hàng của mình khi hạng > 50 (zz_arena.js push thêm) —
  // PkRankView sort theo `rank` nên hàng đó xuống cuối, không được lẫn vào 50 hạng đầu.
  const head = view.slice(0, Math.min(50, view.length));
  const mismatch = head.filter((x, i) => x.shown !== i + 1).slice(0, 3);
  check(mismatch.length === 0, "50 hạng đầu hiển thị đúng 1..50 (không lệch 1 bậc): " +
    JSON.stringify(mismatch.map((x) => x.shown)));
  const tail = view.slice(50);
  check(tail.every((x) => x.shown > 50), "dòng thêm sau 50 hạng là hàng của mình (hạng thật > 50): " +
    JSON.stringify(tail.map((x) => x.shown)));
  const top3 = view.slice(0, 3).map((x) => x.shown);
  const missingImg = top3.filter((r) => !hasFrame("pvp_panel_" + r + ".png") || !hasFrame("pvp_win_" + r + ".png"));
  check(missingImg.length === 0, "hạng 1-3 vẽ được ảnh pvp_panel_N/pvp_win_N: " + JSON.stringify(top3));
  // `player_name` rỗng là ĐƯỢC (PkRankItemRender.js:38-40 thay bằng LANSTR.nonameteam), thiếu hẳn thì không.
  const badRow = view.map((x) => x.row).filter((row) => typeof row.player_name !== "string" ||
    !(Number(row.icon) > 0) || !(Number(row.player_lv) >= 1) || !(Number(row.fighter_id) > 0));
  check(badRow.length === 0, "mỗi dòng có player_name (chuỗi)/icon/player_lv/fighter_id (PkVo không ra undefined): " +
    JSON.stringify(badRow[0] || {}));
  const names = view.map((x) => String(x.row.player_name || ""));
  check(!names.some((n) => n.length > 24), "tên không quá dài (ô tên rộng 320 px, cỡ 24): max=" +
    Math.max.apply(null, names.map((n) => n.length)));

  // ---------- 2. Dòng của CHÍNH mình: hạng khớp ArenaInfo (PkVo của mình) ----------
  const mineRow = view.find((x) => Number(x.row.fighter_id) === mineRank || Number(x.row.rank) === mineRank);
  check(!!mineRow && mineRank >= 1,
    "có dòng của chính mình trên bảng, hạng = ArenaInfo.rank.rank (" + mineRank + ")");

  // ---------- 3. MatchFighters: 5 ô đối thủ, KHOÁ = hạng, mỗi PkVo đủ trường ----------
  const foes = D(await A.ask("MatchFighters", []));
  const keys = Object.keys(foes || {});
  check(keys.length === 5, "MatchFighters trả 5 ô đối thủ (PkView vẽ 5 ô): " + keys.length);
  const badKey = keys.filter((k) => !(Number(k) >= 1) || Number((foes[k] || {}).rank) !== Number(k));
  check(badKey.length === 0, "khoá MatchFighters = hạng của chính dòng (client gán rank = khoá): " + JSON.stringify(keys));
  const badFoe = keys.map((k) => foes[k]).filter((f) => !(Number(f.fighter_id) > 0) ||
    !String(f.player_name || "").trim() || !(Number(f.icon) > 0) || !(Number(f.fight_value) >= 0));
  check(badFoe.length === 0, "mỗi đối thủ có fighter_id/player_name/icon/fight_value (PkFoeItemRender đọc)");

  // ---------- 4. PlayerArenaInfo của đối thủ: PkFoeDetial đọc def_heros/fight_value/win_count ----------
  // id đối thủ nằm ở `fighter_id` của dòng (khoá là HẠNG, không phải id) — PkRankItemRender.js:64 gửi
  // `[this._data.fighter_id]`.
  const fid = Number((foes[keys[0]] || {}).fighter_id);
  const det = D(await A.ask("PlayerArenaInfo", [fid]));
  let heros = [];
  try { heros = JSON.parse(det.def_heros || "[]"); } catch (e) { heros = null; }
  check(Array.isArray(heros) && heros.length > 0 && heros.every((h) => Number(h.hero_id) > 0),
    "PlayerArenaInfo trả def_heros là JSON mảng {hero_id} (PkFoeDetial vẽ đội hình NPC)");
  check(Number(det.fight_value) >= 0 && Number(det.win_count) >= 0,
    "PlayerArenaInfo có fight_value/win_count là số (không undefined)");

  // ---------- 5. Chặn tái phát ở client: không lấy khoá mảng làm hạng ----------
  const viewSrc = fs.readFileSync(path.join(__dirname, "../../client/src/modules/pk/PkRankView.js"), "utf8");
  check(!/pkVo\.rank\s*=\s*parseInt\(i\)\s*;/.test(viewSrc),
    "PkRankView.js: không còn gán hạng bằng khoá mảng (`pkVo.rank = parseInt(i);`)");
  check(/pkVo\.rank\s*=\s*Number\(pkVo\.rank\)/.test(viewSrc),
    "PkRankView.js: hạng lấy từ chính dòng PkVo (fallback index+1 cho dòng thiếu rank)");

  A.close();
  console.log("\n== t12c_arena: " + passes + " PASS, " + fails + " FAIL ==");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error("t12c_arena lỗi: " + (e && e.stack || e)); process.exit(1); });
