// listener_shape_deep.js — bug class "handler server trả thiếu trường / `{}` ⇒ client đọc thẳng
// đường dẫn SÂU NHIỀU BƯỚC không guard ⇒ listener văng TypeError 'Có lỗi khi hiển thị dữ liệu'"
// (J117 thật: CrossPKMainViewItem.js:31 đọc `data.data.icon` của phần tử rankList do
// CrossArenaAllRankInfo trả về thiếu `data`).
//
// Bản NÔNG work/tools/listener_shape_audit.js --static đã phủ: listener → alias `this._X = data.data`
// → hàm CÙNG file (1 bước) → `new Xxx(arg)` (class đúng 1 chỗ dựng) → method model dùng chung (1 bước).
// File này đi chuỗi NHIỀU BƯỚC, mỗi bước giữ nguyên đường dẫn gốc (các khúc sau `data.data`):
//   1. listener: biến cục bộ / alias thành viên `this._X = data.data` (bậc 2 cũng đi: `var b = a.b`);
//   2. `this.M(arg)` → thân `M : function (p)` CÙNG file, ĐỆ QUY TỐI ĐA 3 BƯỚC, visited set chống lặp;
//      truyền nguyên bộ "nguồn" xuống nên hàm KHÔNG tham số (`this.initBg()`) vẫn đọc được container
//      của file — đây đúng là mắt xích J117;
//   3. container: `this.X.push(<elem>)` ghi nhớ đường dẫn của PHẦN TỬ, rồi `this.X[i]` đọc ra đúng
//      đường dẫn ấy (`this.rankList.push(data)` → `var data = this.rankList[n]`);
//   4. `new Class(arg...)` → đọc `ctor` của file `Class.js` trong client/src, quy đối số THEO VỊ TRÍ
//      (`new CrossPKMainViewItem(data, ...)` → ctor param 0 = `data`).
// Guard: bỏ chỗ đã guard — `&&`/`||`/`?:` cùng dòng, hoặc nằm trong khối if/for/while có điều kiện
// nhắc tới gốc; bỏ chỗ đọc nằm trong listener LỒNG (tham số `data` riêng che biến ngoài).
// Index động (`[i]`) không in được khoá nên in dạng `[]`.
//
// Nguồn thứ 2 (nhãn `~` = SUY ĐOÁN, không chắc như SVRCMD): listener đăng ký bằng BIẾN
// (`addListener(cmd, function (cmd, pkg) {...})`) trong file có `this.request('X', ...)` — lớp màn tự
// viết như Battle Pass/Guild growth, `scan_commands.py` và mọi scanner SVRCMD đều không thấy. Ở đây ta
// ghép MỌI listener-biến của file với MỌI tên trong `request('X'` của file nên cặp có thể sai;
// vì vậy in nhãn `~` để không ai nhầm là chắc chắn.
// Chỉ ĐỌC file JS trong work/client/src (không quét frameworks/decoded/ipa), không gọi mạng/mock.
// usage: node work/tools/listener_shape_deep.js [--dump]
// exit 0 = kiểm chứng bắt được chuỗi CrossPKMainViewItem; 1 = không (in chẩn đoán phần gần nhất).

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const SRC = path.join(ROOT, "client/src");
const MAX_MEMBER_DEPTH = 3; // đệ quy qua hàm thành viên `this.M(...)`, đúng yêu cầu J118
const MAX_CLASS_DEPTH = 4; // số lần băng qua `new Class(...)` (mỗi class là một biên riêng)
const MAX_WALK = 400000; // chặn nổ tổ hợp trên 505 file
const ROUNDS = 2; // vòng 1 phát hiện alias/container, vòng 2 dùng chúng để đi xuyên hàm

// ---------- 0. hạ tầng đọc file + cache ----------
const FILES = [];
(function collect(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) collect(p);
    else if (f.endsWith(".js")) FILES.push(p);
  }
})(SRC);

const rel = (f) => path.relative(ROOT, f);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const RE_CACHE = new Map();
// Regex có cờ `g` phải là instance MỚI mỗi lần dùng: vòng lặp `while ((m = r.exec(body)))` lồng nhau
// (đi vào hàm thành viên) dùng chung một object sẽ ăn mất `lastIndex` của nhau ⇒ bỏ sót lời gọi
// (đã gặp: `this.rewardSlot(...)` trong renderRewards của MainScene không bao giờ được đi tiếp).
const re = (s, fl) => {
  if (fl && fl.indexOf("g") !== -1) return new RegExp(s, fl);
  const k = s + "|" + fl;
  let r = RE_CACHE.get(k);
  if (!r) { r = new RegExp(s, fl); RE_CACHE.set(k, r); }
  return r;
};

const INFO = new Map(); // abs -> {text, stacks?}
function fileInfo(abs) {
  let i = INFO.get(abs);
  if (!i) { i = { text: fs.readFileSync(abs, "utf8"), stacks: null, _file: rel(abs) }; INFO.set(abs, i); }
  return i;
}

function lineOf(text, at) {
  let n = 1;
  for (let i = 0; i < at; i++) if (text.charCodeAt(i) === 10) n++;
  return n;
}
function lineTextAt(text, at) {
  const s = text.lastIndexOf("\n", at) + 1;
  const e = text.indexOf("\n", at) === -1 ? text.length : text.indexOf("\n", at);
  return { line: text.slice(s, e), col: at - s };
}

// Tên chuỗi KHÔNG phải lúc nào cũng là lệnh server: anySDK và dispatch nội bộ cũng đăng ký bằng chuỗi
// (`addListener("login_success")`). Nhận hết sẽ phồng danh sách "lệnh nghe" bằng event của máy và báo
// nhầm "nghe lệnh mà không có handler" — giữ cùng danh sách với listener_shape_audit.js.
const LOCAL_EVENTS = new Set([
  "init_sdk_failure", "login_success", "login_failure", "logout_success",
  "pay_success", "pay_failure", "pay_cancel", "switch_account", "memory_warning", "exit_game",
  "_game_event_show_", "_game_event_hide_", "_guestid_changed_success_", "_guestid_changed_cancelled_",
  "ChatBlackAdded",
]);

// ---------- 1. listener + khối guard (dùng lại đúng cách của bản nông) ----------
// `addListener(SVRCMD.X, function (cmd, data) {...})` và cả `addListener("TênLệnh", function...)` —
// dạng TÊN CHUỖI là chỗ mù đã làm lọt bug #182 của Đấu Trường Giới Hạn (`pk/ArenaLimitedView.js` gửi
// `sendPackage("LimitedArenaX")`, listener cùng tên chuỗi), mọi scanner chỉ bắt SVRCMD đều không thấy.
function callbackScopes(text) {
  const out = [];
  const r = re("addListener\\(\\s*(?:SVRCMD\\.([A-Za-z0-9_]+)|[\"']([A-Za-z0-9_]+)[\"'])\\s*,", "g");
  let m;
  while ((m = r.exec(text))) {
    if (!m[1] && m[2]) m[1] = m[2]; // tên chuỗi: đúng tên lệnh client gửi
    if (LOCAL_EVENTS.has(m[1])) continue; // event anySDK/dispatch nội bộ, không phải lệnh server
    const after = text.slice(m.index, m.index + 500);
    const fm = re("function\\s*\\([^)]*\\)\\s*\\{").exec(after);
    if (!fm) { UNSCANNED.add(m[1]); continue; }
    const start = m.index + fm.index + fm[0].length;
    const end = matchBodyEnd(text, start - 1); // start-1 = vị trí '{'
    out.push({ cmd: m[1], start, end });
    LISTENED.add(m[1]);
  }
  return out;
}
const UNSCANNED = new Set();
const LISTENED = new Set();
function matchBodyEnd(text, braceIdx) {
  let depth = 1, i = braceIdx + 1;
  let inStr = null, inLine = false, inBlock = false;
  for (; i < text.length && depth > 0; i++) {
    const ch = text[i], nx = text[i + 1];
    if (inLine) { if (ch === "\n") inLine = false; continue; }
    if (inBlock) { if (ch === "*" && nx === "/") { inBlock = false; i++; } continue; }
    if (inStr) { if (ch === "\\") { i++; continue; } if (ch === inStr) inStr = null; continue; }
    if (ch === "/" && nx === "/") { inLine = true; i++; continue; }
    if (ch === "/" && nx === "*") { inBlock = true; i++; continue; }
    if (ch === '"' || ch === "'") { inStr = ch; continue; }
    if (ch === "{") depth++;
    else if (ch === "}") depth--;
  }
  return i - 1;
}

// Ngăn xếp điều kiện `if`/`for`/`while` bao quanh từng dòng: dùng để biết client đã guard chưa.
// Ghi cả `for`: `for (k in x.ranks) { x.ranks[k] }` không văng khi ranks undefined (for-in là no-op).
function guardStacks(text) {
  const stacks = [];
  const stack = [];
  let line = 0, i = 0, buf = "";
  let inStr = null, inLineC = false, inBlockC = false;
  while (i < text.length) {
    const ch = text[i], nx = text[i + 1];
    if (ch === "\n") { stacks[line] = stack.slice(); line++; buf = buf.slice(-400); inLineC = false; i++; continue; }
    if (inLineC) { i++; continue; }
    if (inBlockC) { if (ch === "*" && nx === "/") { inBlockC = false; i += 2; continue; } i++; continue; }
    if (inStr) { if (ch === "\\") { i += 2; continue; } if (ch === inStr) inStr = null; i++; continue; }
    if (ch === "/" && nx === "/") { inLineC = true; i += 2; continue; }
    if (ch === "/" && nx === "*") { inBlockC = true; i += 2; continue; }
    if (ch === '"' || ch === "'") { inStr = ch; i++; continue; }
    if (ch === "{") { const m = re("(?:if|for|while)\\s*\\(([^{}]*)\\)\\s*$").exec(buf); stack.push(m ? m[1] : null); }
    else if (ch === "}") stack.pop();
    buf += ch;
    i++;
  }
  stacks[line] = stack.slice();
  return stacks;
}

// ---------- 2. giải đường dẫn ----------
// chuỗi truy cập -> khúc đường dẫn. `["khoá"]` = khoá thật ; `[i]`/`[k.id]` = index động (null)
function segments(s) {
  const out = [];
  const r = re("\\.[A-Za-z_$][A-Za-z0-9_$]*|\\[\\s*([^\\]]*)\\s*\\]", "g");
  let m;
  while ((m = r.exec(s))) {
    if (m[0][0] === ".") { out.push(m[0].slice(1)); continue; }
    const lit = /^(["'])(.*)\1$/.exec((m[1] || "").trim());
    out.push(lit ? lit[2] : null);
  }
  return out;
}
const shown = (segs) => segs.map((x) => (x === null ? "[]" : x)).join(".");

// Biểu thức đối số -> đường dẫn gốc, dựa trên các "nguồn" đang có (root + base).
// Chỉ nhận biểu thức là MỘT chuỗi truy cập thuần: `x`, `x.a`, `this._x[k]` — không toán tử/gọi hàm.
function resolveExpr(expr, sources) {
  const e = String(expr).trim();
  if (!/^[A-Za-z_$][A-Za-z0-9_$.]*(?:\[[^\]]*\])*$/.test(e)) return null;
  const cands = sources.slice().sort((a, b) => b.root.length - a.root.length);
  for (const s of cands) {
    if (!e.startsWith(s.root)) continue;
    if (/[A-Za-z0-9_$]/.test(e[s.root.length] || "")) continue;
    let rest = e.slice(s.root.length);
    if (s.kind === "container") {
      // container: chỉ phần tử `this.X[i]` mới mang đường dẫn của push; `.length`/`.sort` không.
      const m = re("^\\[[^\\]]*\\]").exec(rest);
      if (!m) continue;
      rest = rest.slice(m[0].length);
    }
    return s.base.concat(segments(rest));
  }
  return null;
}
const skey = (s) => s.kind + ":" + s.root + ":" + s.base.map((x) => (x === null ? "*" : x)).join(".");
function addSrc(list, s) {
  const k = skey(s);
  if (!list.some((x) => skey(x) === k)) list.push(s);
  return list;
}

// ---------- 3. bảng tra toàn client ----------
const CLASS_FILE = new Map(); // CrossPKMainViewItem -> abs của CrossPKMainViewItem.js
const NEW_COUNT = new Map(); // tên class -> số chỗ `new` (chỉ =1 mới quy được tham số)
for (const f of FILES) {
  const base = path.basename(f).replace(/\.js$/, "");
  if (!CLASS_FILE.has(base)) CLASS_FILE.set(base, f);
  const text = fileInfo(f).text;
  const r = re("new\\s+([A-Z][A-Za-z0-9_$]*)\\s*\\(", "g");
  let m;
  while ((m = r.exec(text))) NEW_COUNT.set(m[1], (NEW_COUNT.get(m[1]) || 0) + 1);
}
// Nguồn thành viên/container phát hiện được ở vòng trước, TÁCH THEO LỆNH: cùng một file có nhiều
// listener, không được gán alias của lệnh này cho lệnh khác.
const FILE_SOURCES = new Map(); // abs -> Map(key -> {kind, root, base, cmd})
function remember(abs, s, cmd) {
  let m = FILE_SOURCES.get(abs);
  if (!m) { m = new Map(); FILE_SOURCES.set(abs, m); }
  const k = skey(s) + "|" + cmd;
  if (!m.has(k)) m.set(k, { kind: s.kind, root: s.root, base: s.base, cmd });
}
function fileSources(abs, cmd) {
  const m = FILE_SOURCES.get(abs);
  if (!m) return [];
  return [...m.values()].filter((s) => s.cmd === cmd);
}

// ---------- 4. thân hàm / ctor ----------
function methodDef(text, name) {
  const m = re("[\\s,{]" + esc(name) + "\\s*:\\s*function\\s*\\(([^)]*)\\)\\s*\\{").exec(text);
  if (!m) return null;
  const open = m.index + m[0].length - 1;
  return { params: splitParams(m[1]), start: open + 1, end: matchBodyEnd(text, open) };
}
function ctorDef(text) {
  const m = re("ctor\\s*:\\s*function\\s*\\(([^)]*)\\)\\s*\\{").exec(text);
  if (!m) return null;
  const open = m.index + m[0].length - 1;
  return { params: splitParams(m[1]), start: open + 1, end: matchBodyEnd(text, open) };
}
const splitParams = (s) => s.split(",").map((x) => x.trim()).filter(Boolean);

// Đối số của lời gọi tại vị trí dấu '(' — cắt theo phẩy mức 0, tôn trọng chuỗi.
function callArgs(text, openIdx) {
  let depth = 0, i = openIdx, inStr = null;
  const parts = [];
  let cur = "";
  for (; i < text.length; i++) {
    const ch = text[i];
    if (inStr) { cur += ch; if (ch === "\\") { cur += text[i + 1] || ""; i++; continue; } if (ch === inStr) inStr = null; continue; }
    if (ch === '"' || ch === "'") { inStr = ch; cur += ch; continue; }
    if (ch === "(" || ch === "[" || ch === "{") { depth++; if (depth === 1 && ch === "(") continue; cur += ch; continue; }
    if (ch === ")" || ch === "]" || ch === "}") { depth--; if (!depth) break; cur += ch; continue; }
    if (ch === "," && depth === 1) { parts.push(cur.trim()); cur = ""; continue; }
    cur += ch;
  }
  parts.push(cur.trim());
  return parts.filter((x) => x.length);
}

// ---------- 5. chi tiết guard ----------
// Vị trí nằm trong comment? (code cũ còn nhiều dòng `// if(this._x.y ...)` đã bỏ — không phải chỗ đọc
// thật, báo vào là rác.) Quét một lượt, tra bằng binary search.
function commentSpans(text) {
  const spans = [];
  let i = 0, inStr = null;
  while (i < text.length) {
    const ch = text[i], nx = text[i + 1];
    if (inStr) { if (ch === "\\") { i += 2; continue; } if (ch === inStr) inStr = null; i++; continue; }
    if (ch === '"' || ch === "'") { inStr = ch; i++; continue; }
    if (ch === "/" && nx === "/") { const s = i; const e = text.indexOf("\n", i); i = e === -1 ? text.length : e; spans.push([s, i]); continue; }
    if (ch === "/" && nx === "*") { const s = i; const e = text.indexOf("*/", i); i = e === -1 ? text.length : e + 2; spans.push([s, i]); continue; }
    i++;
  }
  return spans;
}
function inComment(info, at) {
  if (!info.comments) info.comments = commentSpans(info.text);
  const sp = info.comments;
  let lo = 0, hi = sp.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (at < sp[mid][0]) hi = mid - 1;
    else if (at >= sp[mid][1]) lo = mid + 1;
    else return true;
  }
  return false;
}
// PREFIX NGAY TRƯỚC khúc cuối: `data.data.a.b` ⇒ `data.data.a`. Toán tử `?` chỉ tính là guard khi
// điều kiện của nó đã test tới prefix này; test mỗi gốc (`data ? data.season.x`) KHÔNG cứu được
// `data.season` undefined (đúng ca "reading 'xpPerLevel'" của Battle Pass).
function prefixText(root, chain) {
  const p = chain.slice(0, -1);
  if (!p.length) return root; // đường dẫn chỉ 1 khúc: guard ở gốc là đủ
  if (p.some((x) => x === null)) return root; // có index động: không so được chính xác, giữ luật cũ
  return root + "." + p.join(".");
}
// Điều kiện của ternary (phần trước dấu `?` đầu tiên, cắt về biểu thức gần nhất) có test tới prefix?
function ternaryTestsPrefix(before, root, chain) {
  const q = before.indexOf("?");
  if (q === -1) return true; // không có ternary trước chỗ đọc
  let cond = before.slice(0, q);
  const cut = Math.max(cond.lastIndexOf(";"), cond.lastIndexOf(","), cond.lastIndexOf("("),
    cond.lastIndexOf("{"), cond.lastIndexOf("&&"), cond.lastIndexOf("||"));
  if (cut >= 0) cond = cond.slice(cut + 1);
  if (cond.indexOf(prefixText(root, chain)) !== -1) return true;
  // Dạng phổ biến trong code cũ: ternary ngay trên CHÍNH giá trị đang đọc —
  // `h.atk_lv ? h.atk_lv : ""`, `data["lv"]?data["lv"]:""` (MineralNotesVo.js:25-47). Điều kiện test
  // đúng khúc cuối nên đây LÀ guard thật; thiếu nhánh này thì ~11 dòng nhiễu ở nhóm "historys".
  const last = chain[chain.length - 1];
  if (typeof last === "string" && last && cond.indexOf(root) !== -1) {
    if (chain.every((x) => x !== null) && cond.indexOf(root + "." + chain.join(".")) !== -1) return true;
    if (cond.indexOf("." + last) !== -1 || cond.indexOf('["' + last + '"]') !== -1
      || cond.indexOf("['" + last + "']") !== -1) return true;
  }
  return false;
}
// Chỗ đọc đã guard? (1) `&&`/`||` TRƯỚC nó trên cùng dòng; (1b) `?` TRƯỚC nó trên cùng dòng nhưng chỉ
// khi điều kiện test tới prefix ngay trước khúc cuối; (2) nằm trong khối if/for/while mà điều kiện nhắc
// tới gốc (đọc trong nhánh đã kiểm tra gốc thì không văng).
function guarded(info, at, root, firstSeg, chain) {
  if (inComment(info, at)) return true;
  const lt = lineTextAt(info.text, at);
  const before = lt.line.slice(0, lt.col);
  if (/&&|\|\|/.test(before)) return true;
  if (/\?/.test(before)) return ternaryTestsPrefix(before, root, chain);
  if (!info.stacks) info.stacks = guardStacks(info.text);
  const lineNo = lineOf(info.text, at);
  const conds = info.stacks[lineNo - 1] || [];
  return conds.some((c) => c && (c.indexOf(root + "." + firstSeg) !== -1
    || re("(^|[^\\w$.])" + esc(root) + "\\b").test(c)));
}

// Chỗ đọc / lời gọi nằm trong listener LỒNG khác: tham số `data` của nó che biến ngoài, nên không
// quy cho lệnh đang đi (nếu không sẽ gán lệnh NGOÀI cho dữ liệu của lệnh TRONG).
function inNestedListener(abs, at, curScope) {
  return NESTED.some((sc) => {
    if (sc.abs !== abs || !(sc.start < at && at < sc.end)) return false;
    // chính scope đang đi, hoặc scope TỔ TIÊN (listener lồng trong listener nhưng mỗi cái là gốc riêng
    // của lệnh nó nghe — tham số `data` của nó là của chính nó, không bị ai che)
    if (curScope && curScope.abs === abs && sc.start <= curScope.start) return false;
    return true; // listener CON nằm trong scope đang đi ⇒ tham số `data` của nó che biến ngoài
  });
}

// Đếm chỗ đọc mà LUẬT CŨ coi là guarded (chỉ cần có `?` trước nó trên dòng) nhưng LUẬT MỚI thì không
// (điều kiện ternary không test tới prefix) — để thấy ngay tác động của việc siết luật.
const TERNARY_NEW = new Map();
function noteTernaryNew(info, at, root, chain, cmd) {
  const lt = lineTextAt(info.text, at);
  const before = lt.line.slice(0, lt.col);
  if (!/\?/.test(before) || /&&|\|\|/.test(before)) return;
  if (ternaryTestsPrefix(before, root, chain)) return;
  const lineNo = lineOf(info.text, at);
  const key = cmd + "|" + root + "." + shown(chain) + "|" + lineNo;
  if (!TERNARY_NEW.has(key)) TERNARY_NEW.set(key, { cmd, root, chain, file: info._file || "", line: lineNo });
}

// ---------- 6. đi chuỗi ----------
const FOUND = new Map(); // key -> {cmd, path, file, line, src, trail}
const SEEN = new Set();
let GUESS = false; // true khi đang đi từ listener đăng ký bằng BIẾN (nhãn ~, cặp có thể sai)
const NW = { walked: 0, aborted: false, calls: 0, news: 0, ctorTried: new Map() };

function emit(abs, at, cmd, segs, trail) {
  if (segs.length < 2) return; // 1 khúc: bản nông (check_paths) lo
  const info = fileInfo(abs);
  const lineNo = lineOf(info.text, at);
  const key = cmd + "|" + shown(segs) + "|" + rel(abs) + ":" + lineNo;
  const prev = FOUND.get(key);
  FOUND.set(key, {
    cmd, guess: GUESS && !(prev && !prev.guess), path: segs, file: rel(abs), line: lineNo,
    src: lineTextAt(info.text, at).line.trim().slice(0, 110), trail: trail.slice(),
  });
}

function walk(abs, start, end, params, sources, cmd, depth, classDepth, trail, curScope) {
  if (NW.aborted) return;
  if (++NW.walked > MAX_WALK) { NW.aborted = true; return; }
  const info = fileInfo(abs);
  const text = info.text;
  const body = text.slice(start, end);
  // nguồn của scope = đối số truyền vào + nguồn thành viên/container đã biết của FILE cho LỆNH này
  let srcs = [];
  for (const s of sources.concat(fileSources(abs, cmd))) addSrc(srcs, s);
  srcs = srcs.slice(0, 60);
  const key = abs + "|" + start + "|" + depth + "|" + classDepth + "|" + srcs.map(skey).sort().join(";");
  if (SEEN.has(key)) return;
  SEEN.add(key);

  const all = () => srcs;
  // --- 6a. alias cục bộ + alias thành viên + container: lặp tới khi ổn định (push thường đứng SAU
  // chỗ gán biến, nên phải nhiều lượt mới đủ: `var data = datas[k]` rồi `this.rankList.push(data)`).
  for (let pass = 0; pass < 4; pass++) {
    let added = false;
    let m;
    // `var x = <expr>` / `x = <expr>` — kể cả gán lại trong vòng lặp (`var data = datas[k]`).
    const ra = re("(?:^|[^.\\w$])(?:var\\s+|let\\s+|const\\s+)?([A-Za-z_$][A-Za-z0-9_$]*)\\s*=\\s*([^;,\\n]+)", "g");
    while ((m = ra.exec(body))) {
      if (/^(if|for|while|switch|return|function)$/.test(m[1])) continue;
      // Gán nằm trong listener LỒNG: biến/`data` ở đó là của listener con ⇒ không thuộc reply đang đi
      // (nếu thu hoạch sẽ ra đường dẫn nhân đôi kiểu `playerSchool.data.playerSchool.school_1`).
      if (inNestedListener(abs, start + m.index, curScope)) continue;
      const b = resolveExpr(m[2], all());
      if (!b) continue;
      if (srcs.some((s) => s.root === m[1]) && srcs.length) continue;
      addSrc(srcs, { kind: "value", root: m[1], base: b });
      added = true;
    }
    // `this._X = <expr>`: alias thành viên, dùng được ở MỌI hàm của file ⇒ nhớ cho vòng sau.
    const rm = re("(?:this|self)\\.([A-Za-z0-9_$]+)\\s*=\\s*([^;,\\n]+)", "g");
    while ((m = rm.exec(body))) {
      if (inNestedListener(abs, start + m.index, curScope)) continue;
      if (m[2][0] === "=") continue; // `==`
      const b = resolveExpr(m[2], all());
      if (!b) continue;
      const s = { kind: "value", root: "this." + m[1], base: b };
      remember(abs, s, cmd);
      if (!srcs.some((x) => skey(x) === skey(s))) { addSrc(srcs, s); added = true; }
    }
    // `this.X.push(<elem>)`: phần tử của container mang đúng đường dẫn của <elem>.
    const rp = re("this\\.([A-Za-z0-9_$]+)\\s*\\.\\s*push\\s*\\(\\s*([^)]*)\\)", "g");
    while ((m = rp.exec(body))) {
      if (inNestedListener(abs, start + m.index, curScope)) continue;
      const args = m[2].split(",");
      const b = resolveExpr(args[0], all());
      if (!b) continue;
      const s = { kind: "container", root: "this." + m[1], base: b };
      remember(abs, s, cmd);
      if (!srcs.some((x) => skey(x) === skey(s))) { addSrc(srcs, s); added = true; }
    }
    if (!added) break;
  }

  // --- 6b. chỗ client đọc thẳng (đường dẫn ≥2 khúc), chưa guard ⇒ ứng viên văng TypeError
  for (const s of all()) {
    const rootR = esc(s.root) + "(?![A-Za-z0-9_$])";
    const r = s.kind === "container"
      ? re(rootR + "\\[[^\\]]*\\]((?:\\.[A-Za-z_$][A-Za-z0-9_$]*|\\[[^\\]]*\\])*)", "g")
      : re(rootR + "((?:\\.[A-Za-z_$][A-Za-z0-9_$]*|\\[[^\\]]*\\])*)", "g");
    let m;
    while ((m = r.exec(body))) {
      const at = start + m.index;
      // listener LỒNG: tham số `data` của nó che biến ngoài ⇒ chỗ đọc này không thuộc reply đang đi
      if (inNestedListener(abs, at, curScope)) continue;
      const chain = segments(m[1] || "");
      const segs = s.base.concat(chain);
      // Bắt buộc phải có khúc TRUY CẬP THÊM: đứng một mình (`foo(this._x)`, `var len = this._x.length`
      // rồi `len <= 0`) không phải chỗ client đọc sâu — chỗ đọc thật đã tính ở nơi gán.
      if (!(m[1] || "").length || segs.length < 2) continue;
      noteTernaryNew(info, at, s.root, chain, cmd);
      if (guarded(info, at, s.root, segs[0], chain)) continue;
      emit(abs, at, cmd, segs, trail.concat(rel(abs) + ":" + lineOf(text, at) + " " + s.root));
    }
  }

  // --- 6c. reply đi tiếp qua hàm thành viên CÙNG file (đệ quy ≤ MAX_MEMBER_DEPTH)
  const rc = re("(?:this|self)\\.([A-Za-z0-9_$]+)\\s*\\(", "g");
  let cm;
  while ((cm = rc.exec(body))) {
    // Lời gọi nằm trong listener LỒNG: đối số `data.data` ở đó là của listener con ⇒ bỏ.
    if (inNestedListener(abs, start + cm.index, curScope)) continue;
    const def = methodDef(text, cm[1]);
    if (!def) continue;
    if (depth + 1 > MAX_MEMBER_DEPTH) continue;
    const args = callArgs(text, start + cm.index + cm[0].length - 1);
    const next = [];
    for (let i = 0; i < args.length; i++) {
      if (!def.params[i]) break;
      const b = resolveExpr(args[i], all());
      if (b) addSrc(next, { kind: "value", root: def.params[i], base: b });
    }
    // Hàm KHÔNG tham số vẫn phải vào nếu thân nó chạm container/alias của file (J117: initBg→initScorll).
    const bodyMentions = all().some((s) => text.slice(def.start, def.end).indexOf(s.root) !== -1);
    if (!next.length && !bodyMentions) continue;
    // Không có đối số thì chỉ mang theo nguồn THÀNH VIÊN (this._x / this.X): tham số của hàm gọi là
    // biến cục bộ của scope cha, đem sang scope con sẽ gán sai nguồn.
    const inherit = next.length ? next : sources.filter((s) => s.root.indexOf("this.") === 0);
    NW.calls++;
    walk(abs, def.start, def.end, def.params, inherit, cmd, depth + 1, classDepth,
      trail.concat(rel(abs) + ":" + lineOf(text, start + cm.index) + " this." + cm[1] + "()"), curScope);
  }

  // --- 6d. reply đi sang CLASS khác: `new Xxx(arg)` → thân `ctor` của Xxx.js (đọc đối số theo vị trí)
  const rn = re("new\\s+([A-Z][A-Za-z0-9_$]*)\\s*\\(", "g");
  let nm;
  while ((nm = rn.exec(body))) {
    if (inNestedListener(abs, start + nm.index, curScope)) continue;
    if (classDepth + 1 > MAX_CLASS_DEPTH) continue;
    const name = nm[1];
    if ((NEW_COUNT.get(name) || 0) !== 1) { NW.ctorTried.set(name, "nhiều chỗ new"); continue; }
    const cls = CLASS_FILE.get(name);
    if (!cls) { NW.ctorTried.set(name, "không có file " + name + ".js trong client/src"); continue; }
    const def = ctorDef(fileInfo(cls).text);
    if (!def) { NW.ctorTried.set(name, "không thấy ctor"); continue; }
    const args = callArgs(text, start + nm.index + nm[0].length - 1);
    const next = [];
    for (let i = 0; i < args.length; i++) {
      if (!def.params[i]) break;
      const b = resolveExpr(args[i], all());
      if (b) addSrc(next, { kind: "value", root: def.params[i], base: b });
    }
    if (!next.length) { NW.ctorTried.set(name, "đối số không quy được về reply"); continue; }
    NW.ctorTried.set(name, "đã vào ctor");
    NW.news++;
    walk(cls, def.start, def.end, def.params, next, cmd, depth, classDepth + 1,
      trail.concat(rel(abs) + ":" + lineOf(text, start + nm.index) + " new " + name + "()"), curScope);
  }
}

// Tên lệnh client gửi bằng API tự viết: `this.request('X', ...)` / `Netty.sendPackage('X', ...)`.
function requestNames(text) {
  const out = new Set();
  const r = re("(?:request|sendPackage)\\(\\s*[\'\"]([A-Za-z0-9_]+)[\'\"]", "g");
  let m;
  while ((m = r.exec(text))) out.add(m[1]);
  return [...out];
}

// `addListener(<biến>, function (cmd, pkg) {...})` — tham số đầu là BIẾN (không phải SVRCMD.X /
// EventConst.X), nên tên lệnh phải suy ra từ `request('X')`. Trả về {start, end, params, text}.
function variableListenerScopes(text) {
  const out = [];
  const r = re("addListener\\(\\s*([A-Za-z_$][A-Za-z0-9_$]*)\\s*,\\s*function\\s*\\(([^)]*)\\)\\s*\\{", "g");
  let m;
  while ((m = r.exec(text))) {
    const open = m.index + m[0].length - 1;
    out.push({ params: splitParams(m[2]), start: open + 1, end: matchBodyEnd(text, open), text });
  }
  return out;
}

// ---------- 7. chạy 2 vòng (vòng 1 học alias/container, vòng 2 đi xuyên hàm) ----------
const NESTED = []; // mọi listener của mọi file, để bỏ chỗ đọc nằm trong listener lồng
const FILES_WITH_LISTENER = [];
// Listener đăng ký bằng BIẾN (`addListener(cmd, function (cmd, pkg) {...})`) — màn tự viết như
// Battle Pass / Guild growth. Chỉ ghép với các tên trong `this.request('X'`/`sendPackage('X'` của
// CÙNG file, và đánh nhãn `~` vì cặp ghép là suy đoán.
const VAR_SCOPES = [];
for (const f of FILES) {
  const text = fileInfo(f).text;
  const varScopes = variableListenerScopes(text);
  for (const sc of varScopes) { sc.abs = f; NESTED.push(sc); VAR_SCOPES.push(sc); }
  if (!/addListener\(\s*(?:SVRCMD\.|["'])/.test(text)) continue;
  const scopes = callbackScopes(text);
  if (!scopes.length) continue;
  for (const sc of scopes) NESTED.push({ ...sc, abs: f });
  FILES_WITH_LISTENER.push({ abs: f, scopes, text });
}

for (let round = 0; round < ROUNDS; round++) {
  SEEN.clear();
  NW.walked = 0;
  GUESS = false;
  for (const { abs, scopes } of FILES_WITH_LISTENER) {
    for (const sc of scopes) {
      // gốc = `data.data`; đường dẫn ban đầu rỗng (các khúc sau `data.data`)
      walk(abs, sc.start, sc.end, [], [{ kind: "value", root: "data.data", base: [] }],
        sc.cmd, 0, 0, [], { ...sc, abs });
    }
  }
  // Nguồn thứ 2: mỗi listener-biến × mỗi tên `request('X')` của file (nhãn ~ = suy đoán).
  for (const sc of VAR_SCOPES) {
    GUESS = true;
    for (const name of requestNames(sc.text)) {
      walk(sc.abs, sc.start, sc.end, [], [{ kind: "value", root: (sc.params[1] || "data") + ".data", base: [] }],
        name, 0, 0, [], sc);
    }
  }
  GUESS = false;
}

// --- 7b. alias thành viên dùng ở hàm KHÔNG gọi từ listener: quét cả file (bằng bản nông) để không
// mất các chỗ đọc sâu kiểu `this._data.a.b` trong hàm mở màn.
for (const [abs, m] of FILE_SOURCES) {
  const info = fileInfo(abs);
  for (const s of m.values()) {
    // chỉ alias thành viên dạng GIÁ TRỊ: container đọc qua `[i]` chứ không phải `this.X.length`,
    // `this.X.push` (quét kiểu giá trị sẽ sinh rác `[].length`, `[].push`).
    if (s.root.indexOf("this.") !== 0 || s.kind !== "value") continue;
    const r = re(esc(s.root) + "(?![A-Za-z0-9_$])((?:\\.[A-Za-z_$][A-Za-z0-9_$]*|\\[[^\\]]*\\])+)", "g");
    let mm;
    while ((mm = r.exec(info.text))) {
      const at = mm.index;
      if (NESTED.some((sc) => sc.abs === abs && sc.start < at && at < sc.end)) continue; // listener lồng
      const chain7 = segments(mm[1]);
      const segs = s.base.concat(chain7);
      if (segs.length < 2) continue;
      noteTernaryNew(info, at, s.root, chain7, s.cmd);
      if (guarded(info, at, s.root, segs[0], chain7)) continue;
      emit(abs, at, s.cmd, segs, [rel(abs) + ":" + lineOf(info.text, at) + " " + s.root + " (toàn file)"]);
    }
  }
}

// ---------- 8. in kết quả ----------
const LIST = [...FOUND.values()].sort((a, b) =>
  (a.cmd + "|" + shown(a.path) + "|" + a.file).localeCompare(b.cmd + "|" + shown(b.path) + "|" + b.file));
const CMDS = new Set(LIST.map((x) => x.cmd));
const DUMP = process.argv.includes("--dump");
// Nhãn `~` = lệnh SUY ĐOÁN từ nhánh `this.request('X')` (listener đăng ký bằng biến) — xem đầu file.
const line = (c) => (c.guess ? "~" : "") + c.cmd + " " + shown(c.path) + " — " + c.file + ":" + c.line;

console.log("listener_shape_deep: " + LIST.length + " chỗ đọc sâu không guard / " + CMDS.size + " lệnh / "
  + FILES.length + " file client/src; " + FILES_WITH_LISTENER.length + " file có listener, " + LISTENED.size
  + " lệnh nghe; " + NW.walked + " scope đã đi" + (NW.aborted ? " (DỪNG do chạm trần " + MAX_WALK + ")" : "")
  + "; " + NW.news + " lần vào ctor, " + NW.calls + " lần vào hàm thành viên");
if (UNSCANNED.size) console.log("note  " + UNSCANNED.size + " lệnh nghe có callback KHÔNG inline (ngoài phạm vi): "
  + [...UNSCANNED].slice(0, 10).join(", "));

const SHOWN = DUMP ? LIST.length : 20;
for (const c of LIST.slice(0, SHOWN)) console.log((DUMP ? "DUMP  " : "") + line(c));
if (!DUMP && LIST.length > SHOWN) console.log("…  còn " + (LIST.length - SHOWN) + " dòng, chạy lại với --dump để in đủ");
// Tác động của việc siết luật `?`: chỗ đọc mà luật cũ coi là guarded nhưng luật mới thì không.
const TN = [...TERNARY_NEW.values()];
if (TN.length) {
  console.log("note  " + TN.length + " chỗ đọc luật CŨ coi là guarded (có `?` cùng dòng) nhưng luật MỚI thì"
    + " KHÔNG (điều kiện ternary không test tới prefix): "
    + TN.slice(0, 3).map((x) => x.cmd + " " + x.root + "." + shown(x.chain) + " — " + x.file + ":" + x.line).join(" | "));
}

// Dấu hiệu GÁN SAI GỐC: đường dẫn có khúc `data` xuất hiện 2 lần (vd `playerSchool.data.playerSchool.x`)
// — thường do lấy thân hàm nhận tham số tên `data` làm nguồn ngoài. Chỉ in số lượng + ví dụ.
const DUP_ROOT = LIST.filter((c) => c.path.filter((x) => x === "data").length > 1);
if (DUP_ROOT.length) {
  console.log("note  " + DUP_ROOT.length + " đường dẫn NGHI GÁN SAI GỐC (có khúc `data` lặp): "
    + DUP_ROOT.slice(0, 3).map(line).join(" | "));
}

// ---------- 9. kiểm chứng bắt buộc (J117) ----------
const WANT = ["CrossArenaAllRankInfo", "CrossDarkArenaAllRankInfo"];
const hit = LIST.filter((c) => /CrossPKMainViewItem\.js$/.test(c.file) && c.cmd && WANT.includes(c.cmd)
  && c.path.indexOf("data") !== -1 && c.path.indexOf("icon") !== -1);
if (hit.length) {
  for (const c of hit) console.log("verify OK  " + line(c) + "   (chuỗi: " + c.trail.join(" → ") + ")");
  console.log("listener_shape_deep: VERIFY OK — bắt được CrossPKMainViewItem đọc `data.data.icon` từ "
    + hit[0].cmd + " (J117).");
} else {
  // Không bắt được: in phần GẦN NHẤT để biết đứt ở mắt xích nào.
  console.log("verify FAIL  không có dòng CrossPKMainViewItem.js `…data.icon` cho " + WANT.join("/"));
  for (const [abs, m] of FILE_SOURCES) {
    if (!/CrossPKMainView\.js$/.test(abs)) continue;
    console.log("  nguồn học được ở " + rel(abs) + ":");
    for (const s of m.values()) console.log("    " + s.cmd + "  " + s.kind + " " + s.root + " = " + shown(s.base));
  }
  const near = LIST.filter((c) => /crossPK\//.test(c.file) && WANT.includes(c.cmd));
  console.log("  gần nhất (" + near.length + " dòng trong crossPK):");
  for (const c of near.slice(0, 12)) console.log("    " + line(c) + "   [" + c.trail.join(" → ") + "]");
  for (const [k, v] of NW.ctorTried) if (/CrossPK|CrossPk/.test(k)) console.log("  ctor " + k + ": " + v);
}

// ---------- 10. --ws: kiểm chứng ĐỘNG trên mock đang chạy ----------
// Chỉ phần tĩnh thì không biết handler có trả đủ trường hay không. Ở chế độ --ws, hỏi thẳng mock:
// gọi từng lệnh (mock ĐÃ chạy sẵn — tool này KHÔNG start/kill mock) rồi đi dọc đường dẫn đã phát hiện.
// Một khúc GIỮA (không phải khúc cuối) là undefined/null ⇒ đúng chỗ client văng TypeError.
const WS_MODE = process.argv.includes("--ws");
const WS_PORT = Number(process.env.MOCK_PORT || 55400);

// null = không kết luận được (index động trên mảng rỗng / đã gặp giá trị vô hướng).
function checkPath(data, segs) {
  let cur = data;
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const last = i === segs.length - 1;
    if (seg === null) {
      // index động: mảng/object rỗng ⇒ không có phần tử để đọc ⇒ bỏ qua, không kết luận
      if (Array.isArray(cur)) { if (!cur.length) return null; cur = cur[0]; continue; }
      if (cur && typeof cur === "object") {
        const vals = Object.keys(cur).map((k) => cur[k]);
        if (!vals.length) return null;
        cur = vals[0];
        continue;
      }
      return null;
    }
    const nxt = cur == null ? undefined : cur[seg];
    if (!last && nxt == null) return { bad: segs.slice(0, i + 1) }; // khúc giữa thiếu ⇒ ĐỎ
    if (!last && typeof nxt !== "object") return null; // số/chuỗi: đọc .x ra undefined nhưng KHÔNG văng
    cur = nxt;
  }
  return null;
}

// Reply "RỖNG HỢP LỆ" theo đúng code client: client tự kiểm trước khi đọc sâu nên null ở đây KHÔNG phải
// lỗi. Mỗi mục phải dẫn được dòng client làm bằng chứng.
const ABSENT_OK = {
  // UnionView.js:46 `if (this._data.playerGroup)` — màn quản lý bang chỉ mở khi đã có bang; tài khoản
  // mới chưa có bang ⇒ playerGroup/group = null là dạng rỗng HỢP LỆ (zz_guild.js:44).
  PlayerGroupInfo: (d) => d && d.playerGroup === null && d.group === null,
  // OpponentInfo (J237, zz_guild.js:345): bang CHƯA ghép đối thủ ⇒ data = null là hành vi ĐÚNG của game gốc.
  // UnionWarView.js:162-166 và :184-188 kiểm `!data.data` để hiện "Chưa ghép đối thủ" (LANSTR.UnionWarView_meiyoupipeidao)
  // rồi return, không đọc sâu. JoinWarView (đọc _opponentData.group...) chỉ mở qua toJoinWar (UnionWarView.js:590)
  // sau nhánh đó, hoặc từ FightEndView/PkVideoEnd/ExitBattlePanel khi vừa đánh với đối thủ ⇒ luôn đã ghép.
  OpponentInfo: (d) => d === null,
};

async function runWs() {
  const WSC = require("./ws_client");
  const user = "deep_" + Date.now();
  const up = await fetch("http://127.0.0.1:" + WS_PORT + "/auth?api=signup", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify([user, "pw_x"]),
  }).then((r) => r.json());
  if (!Array.isArray(up)) throw new Error("signup lỗi: " + JSON.stringify(up));
  const c = await WSC.connect(WS_PORT, { defaultTimeoutMs: 6000 });
  const login = await c.ask("Login", [up[0], up[1], 0], 8000);
  if (!login || login.error) throw new Error("Login lỗi: " + JSON.stringify(login && login.error));
  const bad = [];
  let paths = 0, called = 0, skipped = 0, absent = 0;
  for (const cmd of [...new Set(LIST.map((x) => x.cmd))]) {
    const reply = await c.ask(cmd, [], 6000);
    // timeout / lỗi rõ ràng: không phải lớp lỗi này (lỗi text là việc của error_audit)
    if (!reply || reply.timeout || reply.error) { skipped++; continue; }
    if (ABSENT_OK[cmd] && ABSENT_OK[cmd](reply.data)) { absent++; continue; }
    called++;
    for (const cand of LIST) {
      if (cand.cmd !== cmd) continue;
      paths++;
      const r = checkPath(reply.data, cand.path);
      if (!r) continue;
      bad.push({ cand, prefix: r.bad });
    }
  }
  c.close();
  for (const b of bad) {
    console.log("FAIL " + b.cand.cmd + " " + shown(b.cand.path) + " — khúc " + shown(b.prefix)
      + "=undefined, client đọc " + b.cand.file + ":" + b.cand.line);
  }
  console.log("listener_shape_deep --ws: " + paths + " đường dẫn / " + called + " lệnh gọi, " + bad.length + " ĐỎ"
    + (skipped ? " (" + skipped + " lệnh bỏ qua: timeout/lỗi)" : "")
    + (absent ? " (" + absent + " lệnh trả rỗng HỢP LỆ theo client, bỏ qua)" : ""));
  if (bad.length) {
    console.log("  danh sách ĐỎ: " + [...new Set(bad.map((b) => b.cand.cmd))].join(", "));
  }
  process.exit(bad.length ? 1 : 0);
}

if (WS_MODE) runWs().catch((e) => {
  console.log("FAIL --ws " + ((e && e.message) || e));
  process.exit(1);
});
else process.exit(hit.length ? 0 : 1);
