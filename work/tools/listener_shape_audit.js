// listener_shape_audit.js — bug class "handler giả/thiếu trường ⇒ client đọc thẳng ⇒ listener văng
// 'Có lỗi khi hiển thị dữ liệu' / màn trống" (#182; J117 để lại: GroupFightInfo `g3.js:50 () => ({})`
// mà war/JoinWarView.js:161 đọc `_myData.group.icon` không guard).
//
// check_paths/shape_audit chỉ kiểm field CẤP 1 có/đúng dạng. File này kiểm ĐƯỜNG DẪN SÂU:
//   - quét MỌI file client có `EventDispatcher.addListener(SVRCMD.X, function (cmd, data) {...})`;
//   - trong thân listener (và qua biến gán từ reply: `this._X = data.data` → `this._X.a.b`) lấy các
//     chuỗi truy cập `data.data.a.b`, `data.data.a[i].b`, bỏ chỗ client đã guard (`&&`, `||`, `?:` cùng
//     dòng hoặc nằm trong khối `if (root...)`);
//   - gọi chính lệnh đó qua WebSocket bằng tài khoản MỚI và tài khoản CÓ BANG;
//   - ĐỎ khi một khúc GIỮA của đường dẫn là undefined/null — đúng chỗ client sẽ văng TypeError và
//     EventDispatcher báo "Có lỗi khi hiển thị dữ liệu" (EventDispatcher.js:305).
// Index động (`[i]`) được đi xuyên: mảng rỗng ⇒ không kết luận (không có phần tử để đọc).
//
// usage: MOCK_PORT=55400 node work/tools/listener_shape_audit.js     exit 0 = xanh
const fs = require("fs");
const path = require("path");
const WSC = require("./ws_client");

const PORT = Number(process.env.MOCK_PORT || 8899);
const SRC = path.join(__dirname, "../client/src");
const ROOT = path.join(__dirname, "..");

// Reply "RỖNG HỢP LỆ" theo đúng code client: client tự kiểm trước khi đọc sâu, nên null/[] ở đây KHÔNG
// phải lỗi. Mỗi mục phải dẫn được dòng client làm bằng chứng (không phải danh sách miễn trừ tuỳ ý).
const ABSENT_OK = {
  // UnionView.js:46 `if (this._data.playerGroup)` + UnionManageView.js:52 đọc trong nhánh đã có bang;
  // tài khoản chưa có bang ⇒ playerGroup/group = null là dạng rỗng HỢP LỆ (zz_guild.js:44).
  PlayerGroupInfo: (d) => d && d.playerGroup === null && d.group === null,
  // OpponentInfo (J237, zz_guild.js:345): bang CHƯA ghép đối thủ ⇒ data = null là hành vi ĐÚNG của game gốc.
  // UnionWarView.js:162-166 và :184-188 kiểm `!data.data` để hiện "Chưa ghép đối thủ" (LANSTR.UnionWarView_meiyoupipeidao)
  // rồi return, không đọc sâu. JoinWarView (đọc _opponentData.group...) chỉ mở qua toJoinWar (UnionWarView.js:590)
  // sau nhánh đó, hoặc từ FightEndView/PkVideoEnd/ExitBattlePanel khi vừa đánh với đối thủ ⇒ luôn đã ghép.
  OpponentInfo: (d) => d === null,
};

// `?` (ternary) chỉ tính là guard khi ĐIỀU KIỆN của nó đã test tới prefix NGAY TRƯỚC khúc cuối:
// `data && data.season ? data.season.xpPerLevel : 0` = guarded; `data ? data.season.xpPerLevel : 0` = KHÔNG
// (mới test `data`, `data.season` vẫn có thể undefined). Cùng luật với listener_shape_deep.js.
function ternaryTestsPrefix(before, rootText, segs) {
  const q = before.indexOf("?");
  if (q === -1) return true;
  let cond = before.slice(0, q);
  const cut = Math.max(cond.lastIndexOf(";"), cond.lastIndexOf(","), cond.lastIndexOf("("),
    cond.lastIndexOf("{"), cond.lastIndexOf("&&"), cond.lastIndexOf("||"));
  if (cut >= 0) cond = cond.slice(cut + 1);
  const p = segs.slice(0, -1);
  const pref = p.length && p.every((x) => x !== null) ? rootText + "." + p.join(".") : rootText;
  if (cond.indexOf(pref) !== -1) return true;
  // Dạng RẤT phổ biến trong code cũ: ternary ngay trên CHÍNH giá trị đang đọc —
  // `data["atk_lv"]?data["atk_lv"]:""`, `x.hero_info ? x.hero_info : ""`. Điều kiện test đúng biểu thức
  // đó nên đây LÀ guard thật; thiếu nhánh này thì mỗi lần chạy còn ~11 mục nhiễu (MineralNotesVo.js:25-47).
  // Chỉ nhận khi điều kiện nhắc tới cả gốc lẫn khúc cuối, tránh nhận bừa một cái tên trùng.
  const last = segs[segs.length - 1];
  if (typeof last === "string" && last && cond.indexOf(rootText) !== -1) {
    if (segs.every((x) => x !== null) && cond.indexOf(rootText + "." + segs.join(".")) !== -1) return true;
    if (cond.indexOf("." + last) !== -1 || cond.indexOf('["' + last + '"]') !== -1
      || cond.indexOf("['" + last + "']") !== -1) return true;
  }
  return false;
}
// Chỗ đọc mà LUẬT CŨ coi là guarded (chỉ cần có `?` cùng dòng) nhưng LUẬT MỚI thì không — để thấy
// ngay tác động của việc siết luật (giống listener_shape_deep.js).
const TERNARY_NEW = new Set();

// ---------- 1. file client + listener của từng lệnh ----------
const FILES = [];
// Thư viện VENDOR dán vào client (CryptoJS trong `utils/Aes.js`) có `this._data` riêng — quét nó chỉ sinh
// dương tính giả kiểu `CrossArenaInfo rank.def_heros_1.length — Aes.js:9`. Bỏ hẳn khỏi phạm vi quét.
const VENDOR = [path.join(SRC, "utils/Aes.js")];
(function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (f.endsWith(".js") && VENDOR.indexOf(p) === -1) FILES.push(p);
  }
})(SRC);

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const rel = (f) => path.relative(ROOT, f);

// Listener có callback KHÔNG phải `function (...) {...}` inline (vd `this.onFoo`, `.bind`) — bộ quét
// không đọc được thân hàm nên phải ĐẾM và in ra, để "xanh" không bị hiểu là "đã phủ mọi listener".
const UNSCANNED = new Set();
const LISTENED = new Set(); // MỌI lệnh client nghe (kể cả listener không có chuỗi đọc sâu)
// Tên chuỗi KHÔNG phải lúc nào cũng là lệnh server: anySDK và dispatch nội bộ cũng đăng ký bằng chuỗi
// (`addListener("login_success")`, `dispatchEvent("ChatBlackAdded")`). Nhận hết thì LISTENED /
// NO_CANDIDATE phồng ~15 mục rác và báo nhầm "lệnh nghe mà không có handler" cho event của máy.
const LOCAL_EVENTS = new Set([
  "init_sdk_failure", "login_success", "login_failure", "logout_success",
  "pay_success", "pay_failure", "pay_cancel", "switch_account", "memory_warning", "exit_game",
  "_game_event_show_", "_game_event_hide_", "_guestid_changed_success_", "_guestid_changed_cancelled_",
  "ChatBlackAdded",
]);

// Thân hàm callback của mỗi addListener(SVRCMD.X, function (cmd, data) { ... })
function callbackScopes(src) {
  const out = [];
  // Bắt cả listener TÊN CHUỖI (`addListener("LimitedArenaInfo", ...)`) — chỗ mù đã làm lọt #182 của
  // Đấu Trường Giới Hạn; client gửi `sendPackage("LimitedArenaX")` cùng tên.
  const re = /addListener\(\s*(?:SVRCMD\.([A-Za-z0-9_]+)|["']([A-Za-z0-9_]+)["'])\s*,/g;
  let m;
  while ((m = re.exec(src))) {
    if (!m[1] && m[2] && LOCAL_EVENTS.has(m[2])) continue; // event anySDK/nội bộ, không phải lệnh server
    if (!m[1] && m[2]) m[1] = m[2]; // tên chuỗi = đúng tên lệnh client gửi
    const after = src.slice(m.index, m.index + 500);
    const fm = /function\s*\([^)]*\)\s*\{/.exec(after);
    LISTENED.add(m[1]);
    if (!fm) { UNSCANNED.add(m[1]); continue; }
    const start = m.index + fm.index + fm[0].length;
    let depth = 1, i = start;
    for (; i < src.length && depth > 0; i++) {
      if (src[i] === "{") depth++;
      else if (src[i] === "}") depth--;
    }
    out.push({ cmd: m[1], start, end: i - 1 });
  }
  return out.sort((a, b) => a.start - b.start);
}

// chuỗi truy cập -> khúc đường dẫn. `["Beasts"]` = khoá thật ; `[i]`/`[k.id]` = index động (null)
function segments(s) {
  const out = [];
  const re = /\.[A-Za-z_$][A-Za-z0-9_$]*|\[\s*([^\]]*)\s*\]/g;
  let m;
  while ((m = re.exec(s))) {
    if (m[0][0] === ".") { out.push(m[0].slice(1)); continue; }
    const inside = (m[1] || "").trim();
    const lit = /^(["'])(.*)\1$/.exec(inside);
    if (lit) out.push(lit[2]);
    else out.push(null); // index/khoá động
  }
  return out;
}

// `this._x = data.data(.a.b)` trong một thân callback
function replyAliases(body) {
  const out = [];
  const re = /(this\.[A-Za-z0-9_$]+|[A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*data\.data((?:\.[A-Za-z_$][A-Za-z0-9_$]*|\[\s*[^\]]*\s*\])*)/g;
  let m;
  while ((m = re.exec(body))) out.push({ name: m[1], base: segments(m[2]) });
  // Bậc 2: `var list = data.data.ranks; ... var item = list[i]; new X(item)` — reply đi qua 2 biến
  // (đúng đường J117: cross_arena allRankInfo -> CrossPKMainViewItem đọc `data.data.icon`). Lặp tới khi
  // không thêm được gì; mỗi bậc nối thêm các khúc của vế phải.
  const re2 = /([A-Za-z_$][A-Za-z0-9_$.]*)\s*=\s*([A-Za-z_$][A-Za-z0-9_$]*)((?:\.[A-Za-z_$][A-Za-z0-9_$]*|\[\s*[^\]]*\s*\])+)/g;
  for (let pass = 0; pass < 3; pass++) {
    let added = false;
    re2.lastIndex = 0;
    let m2;
    while ((m2 = re2.exec(body))) {
      if (m2[1] === m2[2]) continue;
      if (out.some((a) => a.name === m2[1])) continue;
      const src2 = out.find((a) => a.name === m2[2]);
      if (!src2) continue;
      out.push({ name: m2[1], base: src2.base.concat(segments(m2[3])) });
      added = true;
    }
    if (!added) break;
  }
  return out;
}

// ---------- 2. khối `if (cond)` bao quanh từng dòng (client đã guard chưa) ----------
function guardStacks(src) {
  const stacks = [];
  const stack = [];
  let line = 0, i = 0, buf = "";
  let inStr = null, inLineC = false, inBlockC = false;
  while (i < src.length) {
    const ch = src[i], nx = src[i + 1];
    if (ch === "\n") { stacks[line] = stack.slice(); line++; buf = buf.slice(-400); inLineC = false; i++; continue; }
    if (inLineC) { i++; continue; }
    if (inBlockC) { if (ch === "*" && nx === "/") { inBlockC = false; i += 2; continue; } i++; continue; }
    if (inStr) { if (ch === "\\") { i += 2; continue; } if (ch === inStr) inStr = null; i++; continue; }
    if (ch === "/" && nx === "/") { inLineC = true; i += 2; continue; }
    if (ch === "/" && nx === "*") { inBlockC = true; i += 2; continue; }
    if (ch === '"' || ch === "'") { inStr = ch; i++; continue; }
    // Ghi cả `if`/`for`/`while`: `for (k in x.all_ranks) { ... x.all_ranks[k] ... }` KHÔNG văng khi
    // all_ranks undefined (for-in trên undefined là no-op) -> chuỗi trong thân vòng lặp ấy coi như guarded.
    if (ch === "{") { const m = /(?:if|for|while)\s*\(([^{}]*)\)\s*$/.exec(buf); stack.push(m ? m[1] : null); }
    else if (ch === "}") stack.pop();
    buf += ch;
    i++;
  }
  stacks[line] = stack.slice();
  return stacks;
}

// ---------- 3. quét tĩnh ----------
const CANDIDATES = [];
// Trường client `JSON.parse()` trong listener. Guard kiểu `if (!x.hero_info) return;` là ĐỦ, nhưng guard
// lỏng `if (x.hero_info != "")` với `undefined` lại là TRUE ⇒ `JSON.parse(undefined)` ⇒ SyntaxError
// (đúng bug GetGroupFighter/WarEmbattleView.js:54). Vì vậy trường này phải TỒN TẠI và là chuỗi.
const JSONFIELDS = [];
// Bộ quét dùng lại được cho file KHÁC (reply truyền sang class khác: `new CrossPKMainViewItem(item)`
// — đúng lỗi J117). Cache nội dung + ngăn xếp guard theo file.
const EXTERN = new Map();
function scanExtern(absPath, from, to, rootRe, cmd, base, rootText) {
  let cache = EXTERN.get(absPath);
  if (!cache) {
    const text = fs.readFileSync(absPath, "utf8");
    cache = { text, stacks: guardStacks(text), scopes: callbackScopes(text) };
    EXTERN.set(absPath, cache);
  }
  const text = cache.text, stacks = cache.stacks;
  const re = new RegExp(rootRe + "((?:\\.[A-Za-z_$][A-Za-z0-9_$]*|\\[[^\\]]*\\])+)", "g");
  const sub = text.slice(from, to);
  let m;
  while ((m = re.exec(sub))) {
    const at = from + m.index;
    // Listener lồng trong thân ctor có tham số `data` RIÊNG (che tham số ctor) -> không quy cho reply này.
    if (cache.scopes.some((sc) => sc.start < at && at < sc.end)) continue;
    const segs = base.concat(segments(m[1]));
    if (segs.length < 2) continue;
    const lineNo = text.slice(0, at).split("\n").length;
    const lineStart = text.lastIndexOf("\n", at) + 1;
    const lineEnd = text.indexOf("\n", at) === -1 ? text.length : text.indexOf("\n", at);
    const line = text.slice(lineStart, lineEnd);
    const before1 = line.slice(0, at - lineStart);
    if (/&&|\|\|/.test(before1)) continue;
    if (/\?/.test(before1)) {
      if (ternaryTestsPrefix(before1, rootText, segs)) continue;
      TERNARY_NEW.add(cmd + " " + rootText + "." + segs.map((x) => (x === null ? "[]" : x)).join(".") + " — " + rel(absPath) + ":" + lineNo);
    }
    const conds = stacks[lineNo - 1] || [];
    if (conds.some((c) => c && (c.includes(rootText + "." + segs[0])
      || new RegExp("(^|[^\\w$.])" + esc(rootText) + "\\b").test(c)))) continue;
    CANDIDATES.push({ cmd, path: segs, file: rel(absPath), line: lineNo, src: line.trim().slice(0, 110) });
  }
}
// Đếm số chỗ `new Class(` trong toàn client: chỉ class có ĐÚNG 1 chỗ dựng mới quy được reply truyền vào
// (nhiều chỗ dựng thì không biết tham số ở chỗ này có phải reply không — vd TrainView dựng từ nhiều màn).
const NEW_COUNT = new Map();
// Định nghĩa method toàn client: tên -> danh sách file (`name : function (`). Chỉ tên có ĐÚNG 1 định
// nghĩa mới quy được reply truyền vào (vd `Player.updateTails(data.data.beast)`), tránh `update`/`init`.
const METHOD_FILES = new Map();
for (const f of FILES) {
  const text = fs.readFileSync(f, "utf8");
  const re = /new\s+([A-Z][A-Za-z0-9_$]*)\s*\(/g;
  let m;
  while ((m = re.exec(text))) NEW_COUNT.set(m[1], (NEW_COUNT.get(m[1]) || 0) + 1);
  const dre = /([A-Za-z_$][A-Za-z0-9_$]*)\s*:\s*function\s*\(/g;
  while ((m = dre.exec(text))) {
    const arr = METHOD_FILES.get(m[1]) || [];
    if (arr.indexOf(f) === -1) arr.push(f);
    METHOD_FILES.set(m[1], arr);
  }
}
// Thân `name : function (p) {...}` của định nghĩa DUY NHẤT trong client.
function uniqueMethodBody(name) {
  const files = METHOD_FILES.get(name);
  if (!files || files.length !== 1) return null;
  const abs = files[0];
  const text = (EXTERN.get(abs) || { text: fs.readFileSync(abs, "utf8") }).text;
  const m = new RegExp("[\\s,]" + esc(name) + "\\s*:\\s*function\\s*\\(([^)]*)\\)\\s*\\{").exec(text);
  if (!m) return null;
  const pstart = m.index + m[0].length;
  let depth = 1, j = pstart;
  for (; j < text.length && depth > 0; j++) { if (text[j] === "{") depth++; else if (text[j] === "}") depth--; }
  return { abs, params: m[1].split(",").map((x) => x.trim()), start: pstart, end: j - 1 };
}
const CLASS_FILE = new Map();
for (const f of FILES) {
  const base = path.basename(f).replace(/\.js$/, "");
  if (!CLASS_FILE.has(base)) CLASS_FILE.set(base, f);
}
// Thân `ctor : function (p) {...}` của một class khác trong client/src.
function ctorBody(absPath) {
  const text = (EXTERN.get(absPath) || { text: fs.readFileSync(absPath, "utf8") }).text;
  const m = /ctor\s*:\s*function\s*\(([^)]*)\)\s*\{/.exec(text);
  if (!m) return null;
  const pstart = m.index + m[0].length;
  let depth = 1, j = pstart;
  for (; j < text.length && depth > 0; j++) { if (text[j] === "{") depth++; else if (text[j] === "}") depth--; }
  return { params: m[1].split(",").map((x) => x.trim()), start: pstart, end: j - 1 };
}
for (const file of FILES) {
  const src = fs.readFileSync(file, "utf8");
  if (!/addListener\(\s*(?:SVRCMD\.|["'])/.test(src)) continue;
  const scopes = callbackScopes(src);
  if (!scopes.length) continue;
  const stacks = guardStacks(src);
  const inner = (at) => scopes.filter((s) => s.start < at && at < s.end).length > 0;

  const isGuarded = (lineNo, rootText, firstSeg) => {
    const conds = stacks[lineNo - 1] || [];
    return conds.some((c) => c && (c.includes(rootText + "." + firstSeg)
      || new RegExp("(^|[^\\w$.])" + esc(rootText) + "\\b").test(c)));
  };

  const scan = (from, to, rootRe, cmd, base, rootText, skipNested) => {
    const text = src.slice(from, to);
    const re = new RegExp(rootRe + "((?:\\.[A-Za-z_$][A-Za-z0-9_$]*|\\[[^\\]]*\\])+)", "g");
    let m;
    while ((m = re.exec(text))) {
      const at = from + m.index;
      if (skipNested && inner(at)) continue; // chuỗi này thuộc listener LỒNG bên trong
      const segs = base.concat(segments(m[1]));
      if (segs.length < 2) continue; // 1 khúc: `data.data.x` — check_paths lo
      const lineNo = src.slice(0, at).split("\n").length;
      const lineStart = src.lastIndexOf("\n", at) + 1;
      const lineEnd = src.indexOf("\n", at) === -1 ? src.length : src.indexOf("\n", at);
      const line = src.slice(lineStart, lineEnd);
      const before2 = line.slice(0, at - lineStart); // cùng dòng đã guard?
      if (/&&|\|\|/.test(before2)) continue;
      if (/\?/.test(before2)) {
        if (ternaryTestsPrefix(before2, rootText, segs)) continue;
        TERNARY_NEW.add(cmd + " " + rootText + "." + segs.map((x) => (x === null ? "[]" : x)).join(".") + " — " + rel(file) + ":" + lineNo);
      }
      if (isGuarded(lineNo, rootText, segs[0])) continue; // trong khối `if (root...)`
      CANDIDATES.push({ cmd, path: segs, file: rel(file), line: lineNo, src: line.trim().slice(0, 110) });
    }
  };

  const member = [];
  const PARAM_BASE = new Map(); // method -> base của tham số 1 khi được gọi bằng reply
  // Thân hàm `name : function (p1, p2) {...}` trong CÙNG file (để đi theo reply truyền sang hàm khác).
  const methodBody = (name) => {
    const re = new RegExp("[\\s,]" + esc(name) + "\\s*:\\s*function\\s*\\(([^)]*)\\)\\s*\\{");
    const m = re.exec(src);
    if (!m) return null;
    const pstart = m.index + m[0].length;
    let depth = 1, j = pstart;
    for (; j < src.length && depth > 0; j++) { if (src[j] === "{") depth++; else if (src[j] === "}") depth--; }
    return { params: m[1].split(",").map((x) => x.trim()), start: pstart, end: j - 1 };
  };
  const localsByScope = new Map();
  // Giải một BIỂU THỨC đối số về đường dẫn gốc reply: data.data..., this.<alias thành viên><suffix>,
  // hoặc <alias cục bộ><suffix>. null = không quy được (biến thường, không từ reply).
  const resolveArg = (argText, locals) => {
    if (argText.indexOf("data.data") === 0) return segments(argText.slice(9));
    const al = locals.concat(member).filter((a) => argText.indexOf(a.name) === 0
      && !/[A-Za-z0-9_$]/.test(argText[a.name.length] || "")).sort((x, y) => y.name.length - x.name.length)[0];
    return al ? al.base.concat(segments(argText.slice(al.name.length))) : null;
  };
  for (const sc of scopes) {
    const body = src.slice(sc.start, sc.end);
    const locals = replyAliases(body);
    localsByScope.set(sc, locals);
    for (const a of locals) {
      if (/^this\./.test(a.name)) member.push({ ...a, cmd: sc.cmd });
      else scan(sc.start, sc.end, esc(a.name) + "(?![A-Za-z0-9_$])", sc.cmd, a.base, a.name, true);
    }
    scan(sc.start, sc.end, "data\\.data", sc.cmd, [], "data.data", true);
  }

  // JSON.parse(<chuỗi từ reply>): ghi lại (lệnh, đường dẫn) để kiểm TỒN TẠI lúc chạy.
  for (const sc of scopes) {
    const text = src.slice(sc.start, sc.end);
    const reJson = /JSON\.parse\(\s*([A-Za-z_$][A-Za-z0-9_$.]*(?:\[[^\]]*\])*)\s*\)/g;
    let mj;
    while ((mj = reJson.exec(text))) {
      const expr = mj[1];
      let base = null;
      if (expr.indexOf("data.data") === 0) base = segments(expr.slice(9));
      else {
        const al = (localsByScope.get(sc) || []).concat(member)
          .filter((a) => expr.indexOf(a.name) === 0 && !/[A-Za-z0-9_$]/.test(expr[a.name.length] || ""))
          .sort((x, y) => y.name.length - x.name.length)[0];
        if (al) base = al.base.concat(segments(expr.slice(al.name.length)));
      }
      if (!base || !base.length || base.some((x) => x === null)) continue;
      const at = sc.start + mj.index;
      JSONFIELDS.push({ cmd: sc.cmd, path: base, file: rel(file), line: src.slice(0, at).split("\n").length, src: "JSON.parse(" + expr + ")" });
    }
  }
  // Reply đem TRUYỀN sang hàm khác trong cùng file (`this.init_prepare(data.data)`, `this.show(g)`):
  // trước J118 bỏ sót — UnionWarView.js:168 gọi `init_prepare(data.data)` rồi :425 đọc `data.group.name`.
  for (const sc of scopes) {
    const body = src.slice(sc.start, sc.end);
    const callRe = /this\.([A-Za-z0-9_$]+)\s*\(\s*(data\.data((?:\.[A-Za-z_$][A-Za-z0-9_$]*|\[[^\]]*\])*)|(?:this|[A-Za-z_$])[A-Za-z0-9_$.]*(?:\[[^\]]*\])*)\s*[,)]/g;
    let cm;
    while ((cm = callRe.exec(body))) {
      const base = resolveArg(cm[2], localsByScope.get(sc));
      if (!base) continue;
      const def = methodBody(cm[1]);
      if (!def || !def.params[0]) continue;
      PARAM_BASE.set(cm[1], base); // để đi tiếp qua `this.X.push(<tham số>)`
      scan(def.start, def.end, esc(def.params[0]) + "(?![A-Za-z0-9_$])", sc.cmd, base, def.params[0], true);
    }
  }
  // Reply đem sang CLASS KHÁC: `new XxxItem(data.data)` / `new Xxx(data.data.x, ...)` -> đọc thân `ctor`
  // của file `Xxx.js` trong client/src với root là tham số (đúng lỗi J117: CrossPKMainViewItem đọc
  // `data.data.icon` của mốc cấp do cross_arena trả thiếu `data`).
  for (const sc of scopes) {
    const body = src.slice(sc.start, sc.end);
    const newRe = /new\s+([A-Z][A-Za-z0-9_$]*)\s*\(\s*(data\.data((?:\.[A-Za-z_$][A-Za-z0-9_$]*|\[[^\]]*\])*)|(?:this|[A-Za-z_$])[A-Za-z0-9_$.]*(?:\[[^\]]*\])*)\s*[,)]/g;
    let nm;
    while ((nm = newRe.exec(body))) {
      const base = resolveArg(nm[2], localsByScope.get(sc));
      if (!base) continue;
      if ((NEW_COUNT.get(nm[1]) || 0) !== 1) continue; // nhiều chỗ new -> không quy được
      const cls = CLASS_FILE.get(nm[1]);
      if (!cls) continue;
      const def = ctorBody(cls);
      if (!def || !def.params[0]) continue;
      scanExtern(cls, def.start, def.end, esc(def.params[0]) + "(?![A-Za-z0-9_$])", sc.cmd, base, def.params[0]);
      // Mắt xích còn thiếu (đối chứng âm GetGroupFighter): ctor lưu tham số vào BIẾN THÀNH VIÊN
      // (`WarEmbattleView.js:40 this._personData = personData`) rồi method khác trong file
      // `JSON.parse(this._personData.hero_info)` (`:57`). Đăng ký alias thành viên đó với base của tham số
      // rồi kiểm JSON.parse toàn file — nếu không, guard lỏng `!= ""` với undefined vẫn lọt.
      const ctorText = (EXTERN.get(cls) || { text: fs.readFileSync(cls, "utf8") }).text;
      for (let pi = 0; pi < def.params.length; pi += 1) {
        const pname = def.params[pi];
        if (!pname) continue;
        const assign = new RegExp("this\\.([A-Za-z0-9_$]+)\\s*=\\s*" + esc(pname) + "\\s*[;\\n]").exec(ctorText);
        if (!assign) continue;
        const memName = "this." + assign[1];
        const reJ2 = new RegExp("JSON\\.parse\\(\\s*" + esc(memName)
          + "((?:\\.[A-Za-z_$][A-Za-z0-9_$]*|\\[[^\\]]*\\])*)\\s*\\)", "g");
        let mj2;
        while ((mj2 = reJ2.exec(ctorText))) {
          const segs2 = base.concat(segments(mj2[1]));
          if (!segs2.length || segs2.some((x) => x === null)) continue;
          const lineNo2 = ctorText.slice(0, mj2.index).split("\n").length;
          JSONFIELDS.push({ cmd: sc.cmd, path: segs2, file: rel(cls), line: lineNo2, src: "JSON.parse(" + memName + mj2[1] + ")" });
        }
      }
    }
  }
  // Reply đưa vào MODEL dùng chung: `Player.updateTails(data.data.beast)`, `gamePlayer.setX(g)` -> quét
  // thân method đó (chỉ tên có đúng 1 định nghĩa trong client) với root là tham số.
  for (const sc of scopes) {
    const body = src.slice(sc.start, sc.end);
    const mdlRe = /(?!this\b)([A-Za-z_$][A-Za-z0-9_$]*)\s*\.\s*([A-Za-z0-9_$]+)\s*\(\s*(data\.data((?:\.[A-Za-z_$][A-Za-z0-9_$]*|\[[^\]]*\])*)|(?:this|[A-Za-z_$])[A-Za-z0-9_$.]*(?:\[[^\]]*\])*)\s*[,)]/g;
    let mm;
    while ((mm = mdlRe.exec(body))) {
      const base = resolveArg(mm[3], localsByScope.get(sc));
      if (!base) continue;
      const def = uniqueMethodBody(mm[2]);
      if (!def || !def.params[0]) continue;
      scanExtern(def.abs, def.start, def.end, esc(def.params[0]) + "(?![A-Za-z0-9_$])", sc.cmd, base, def.params[0]);
    }
  }
  // `this._X = data.data` dùng được ở mọi hàm trong file -> quét cả file, gán về lệnh đã khai báo nó
  for (const a of member) scan(0, src.length, esc(a.name) + "(?![A-Za-z0-9_$])", a.cmd, a.base, a.name, false);

}

const byKey = new Map(); // (lệnh, đường dẫn) -> chỗ đọc đầu tiên, làm bằng chứng
for (const c of CANDIDATES) {
  const key = c.cmd + "|" + c.path.map((x) => (x === null ? "[]" : x)).join(".");
  if (!byKey.has(key)) byKey.set(key, c);
}
const LIST = [...byKey.values()];
const CMD_COUNT = new Set(LIST.map((x) => x.cmd)).size;

// ---------- 4. gọi lệnh qua WS: tài khoản mới + tài khoản có bang ----------
const auth = (api, body) => fetch(`http://127.0.0.1:${PORT}/auth?api=${api}`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
}).then((r) => r.json());

const stamp = () => Date.now() + "" + Math.floor(Math.random() * 1e4);
async function newSession(label) {
  const user = "lsa_" + label + "_" + stamp();
  const up = await auth("signup", [user, "pw_" + user]);
  if (!Array.isArray(up)) throw new Error("signup lỗi: " + JSON.stringify(up));
  const c = await WSC.connect(PORT, { defaultTimeoutMs: 8000 });
  const login = await c.ask("Login", [up[0], up[1], 0]);
  if (login && login.error) throw new Error("Login lỗi (" + label + "): " + JSON.stringify(login.error));
  return { c, me: Number((login.data || {}).player_id || 0) };
}
const kindOf = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);
const shown = (segs) => segs.map((x) => (x === null ? "[]" : x)).join(".");
const SKIP = 0; // không kết luận được (index động trên mảng rỗng / giá trị vô hướng)

// trả về: {bad: <khúc hỏng>} | null (đủ dữ liệu để client đọc)
function checkPath(data, segs) {
  let cur = data;
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const last = i === segs.length - 1;
    if (seg === null) {
      // index động: chỉ đi xuyên khi có phần tử để đọc
      if (Array.isArray(cur)) { if (!cur.length) return SKIP; cur = cur[0]; continue; }
      if (cur && typeof cur === "object") {
        const vals = Object.keys(cur).map((k) => cur[k]);
        if (!vals.length) return SKIP;
        cur = vals[0];
        continue;
      }
      return SKIP;
    }
    const nxt = cur == null ? undefined : cur[seg];
    if (!last && nxt == null) return { bad: segs.slice(0, i + 1), missing: nxt };
    if (!last && typeof nxt !== "object") return SKIP; // số/chuỗi: đọc .x ra undefined nhưng KHÔNG văng
    cur = nxt;
  }
  return null;
}

let fails = 0;
const checked = { cmds: 0, paths: 0 };

async function runSession(tag, s) {
  for (const cmd of [...new Set(LIST.map((x) => x.cmd).concat(JSONFIELDS.map((x) => x.cmd)))]) {
    const reply = await s.c.ask(cmd, []);
    if (!reply || reply.timeout || reply.error) continue; // lỗi rõ ràng là việc của error_audit
    checked.cmds++;
    if (ABSENT_OK[cmd] && ABSENT_OK[cmd](reply.data)) continue;
    for (const cand of LIST) {
      if (cand.cmd !== cmd) continue;
      checked.paths++;
      const bad = checkPath(reply.data, cand.path);
      if (bad === SKIP || !bad) continue;
      fails++;
      console.log("FAIL  [" + tag + "] " + cmd + " " + shown(cand.path) + " — khúc `" + shown(bad.bad) + "`=" + kindOf(bad.missing)
        + ", client đọc thẳng " + cand.file + ":" + cand.line + " (" + cand.src + ")");
    }
    // JSON.parse(trường) mà trường undefined/null ⇒ SyntaxError ngay cả khi client có guard lỏng `!= ""`.
    for (const jf of JSONFIELDS) {
      if (jf.cmd !== cmd) continue;
      // Miễn trừ CÓ DẪN CHỨNG: `hire_hero` chỉ được JSON.parse ở nhánh "đã dùng lính thuê"
      // (`WarEmbattleView.js:437` else của `hire_key == ""`); handler trả `hire_key: ""` = chưa dùng nên
      // nhánh đó không chạy, và KHÔNG có giá trị rỗng an toàn cho `hire_hero` (`JSON.parse(hire_hero.hero)`
      // cần object lồng). Xem T37 mục "Chưa làm".
      // BẤT BIẾN đi kèm miễn trừ này: `hire_key` của handler PHẢI luôn là chuỗi và phải là "" —
      // khác "" (hoặc bỏ trường) thì nhánh else chạy và cần `hire_hero` là CHUỖI JSON của object có
      // `hero` (vd `JSON.stringify({hero:"{}"})`), nếu không `JSON.parse(undefined)` ở
      // `WarEmbattleView.js:439` quay lại. Miễn trừ dưới đây chỉ đúng khi bất biến đó còn.
      if (/^(Cs)?GetGroupFighter fighter\.hire_hero$/.test(cmd + " " + shown(jf.path))) continue;
      checked.paths++;
      const v = jf.path.reduce((o, k) => (o == null ? undefined : o[k]), reply.data);
      if (v === undefined || v === null) {
        fails++;
        console.log("FAIL  [" + tag + "] " + cmd + " " + shown(jf.path) + "=" + kindOf(v)
          + " nhưng client JSON.parse() nó tại " + jf.file + ":" + jf.line + " (" + jf.src + ")");
      }
    }
  }
}

const STATIC_ONLY = process.argv.includes("--static");
// Lệnh client nghe nhưng PHIẾN quét tĩnh không ra chuỗi đọc sâu nào (client không đọc sâu / callback lạ):
// in ra để con số "xanh" không bị đọc thành "đã phủ mọi lệnh nghe".
// Lệnh đã được kiểm qua `JSON.parse(<trường>)` cũng KHÔNG phải "không có chuỗi đọc sâu" — nếu tính
// thiếu, báo cáo sẽ dìm mất lớp lỗi guard lỏng `!= ""` (vụ GetGroupFighter/hire_key).
const NO_CANDIDATE = [...LISTENED].filter((c) => !LIST.some((x) => x.cmd === c)
  && !JSONFIELDS.some((x) => x.cmd === c));

if (STATIC_ONLY) {
  // Chỉ phần TĨNH: dùng khi MOCK_PORT đang bận/không có mock. Không kết luận đúng/sai dữ liệu.
  console.log("listener_shape_audit --static: " + LIST.length + " đường dẫn client đọc sâu không guard / "
    + JSONFIELDS.length + " chỗ JSON.parse(trường reply) / " + CMD_COUNT
    + " lệnh nghe (" + CANDIDATES.length + " chỗ đọc); client nghe " + LISTENED.size + " lệnh");
  if (NO_CANDIDATE.length) console.log("note  " + NO_CANDIDATE.length + " lệnh nghe không có chuỗi đọc sâu nào"
    + " (client chỉ đọc 1 cấp / không đọc): " + NO_CANDIDATE.slice(0, 12).join(", ") + (NO_CANDIDATE.length > 12 ? " …" : ""));
  if (UNSCANNED.size) console.log("note  " + UNSCANNED.size + " lệnh nghe có callback KHÔNG inline (ngoài phạm vi quét): " + [...UNSCANNED].join(", "));
  const TN = [...TERNARY_NEW];
  if (TN.length) console.log("note  " + TN.length + " chỗ đọc luật CŨ coi là guarded (có `?` cùng dòng) nhưng luật MỚI"
    + " thì KHÔNG (điều kiện ternary không test tới prefix): " + TN.slice(0, 3).join(" | "));
  if (process.argv.includes("--dump")) {
    for (const c of LIST.slice().sort((a, b) => (a.cmd + a.path.join(".")).localeCompare(b.cmd + b.path.join(".")))) {
      console.log("DUMP  " + c.cmd + " " + shown(c.path) + " — " + c.file + ":" + c.line);
    }
  }
  console.log("listener_shape_audit --static: OK (không gọi mock)");
  process.exit(0);
}

(async () => {
  const fresh = await newSession("new");
  await runSession("mới", fresh);

  const gUser = "lsa_guild_" + stamp();
  const up = await auth("signup", [gUser, "pw_" + gUser]);
  const g = await WSC.connect(PORT, { defaultTimeoutMs: 8000 });
  const login2 = await g.ask("Login", [up[0], up[1], 0]);
  if (login2 && login2.error) throw new Error("Login (bang) lỗi: " + JSON.stringify(login2.error));
  const made = await g.ask("CreateGroup", ["LsaBang" + String(Date.now()).slice(-5), 20806]);
  if (made && made.error) console.log("note  không tạo được bang: " + JSON.stringify(made.error));
  await runSession("có bang", { c: g });

  fresh.c.close(); g.close();
  console.log("");
  console.log("listener_shape_audit: " + CANDIDATES.length + " chỗ đọc sâu không guard / " + LIST.length + " đường dẫn / " + CMD_COUNT
    + " lệnh nghe; " + checked.cmds + " lượt gọi (tài khoản mới + có bang)");
  console.log(fails ? "listener_shape_audit: " + fails + " ĐỎ — client sẽ văng 'Có lỗi khi hiển thị dữ liệu'"
    : "listener_shape_audit: XANH — mọi đường dẫn client đọc thẳng đều có dữ liệu");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  " + ((e && e.stack) || e)); process.exit(1); });
