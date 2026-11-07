// listener_store_audit.js — bug class #182, LỖ HỔNG CÒN LẠI của hai bản trước:
// reply được LƯU vào kho (biến thành viên / thuộc tính của object khác) rồi MÀN KHÁC — hàm khác, cùng
// file hoặc file khác — mới đọc sâu. Hai bản kia chỉ đi theo chuỗi lời gọi/hàm cùng file nên không thấy.
//
//   work/tools/listener_shape_audit.js  — nông: listener → alias → hàm cùng file (1 bước) → new Class → method
//   work/tools/listener_shape_deep.js   — sâu: đệ quy hàm thành viên, container `this.X.push(e)`, tên chuỗi
//   work/tools/listener_store_audit.js  — (file này) KHO: gán reply vào `X.f` / `self.f` / `_this.f` /
//                                         `self._parentView._info`, rồi bất kỳ hàm nào đọc `X.f.a.b`.
//
// Ca thật đã làm lọt (đối chứng bắt buộc):
//   pk/ArenaLimitedView.js:553 `self._parentView._info = data.data` (và :580) → hàm khác đọc
//     `this._info.day` (:560), `this._info.revision`, `_info.roster…`; handler trả `{}` ⇒ undefined.
//   war/JoinWarView.js:58 `this._myData = data.data` → :161 `this._myData.group.icon` (bản nông đã bắt, giữ
//     làm đối chứng để biết bộ dò không bị hụt so với bản cũ).
//
// Cách làm (thuần TĨNH, không gọi mock, không mạng — đúng yêu cầu J118):
//   1. Tìm mọi "kho": phép gán có vế phải bắt nguồn từ reply —
//        `X.f = data.data…`, `self.f = data.data…`, `_this.f = …`, `a.b = …` (kho không cùng object với
//        `this`, đúng ca `self._parentView._info`),
//        `var g = data.data…` rồi `this.f = g` (biến cục bộ trung gian, đi được nhiều bậc),
//        callback của wrapper `this.request("Lệnh", args, function (data) {…})` — ở đây `data` ĐÃ là
//        payload nên không có `.data` (đúng ca LimitedArenaInfo của Arena Limited).
//      Mỗi kho nhớ: file + dòng + hàm gán + đường dẫn gốc (các khúc sau `data.data`) + lệnh đã gán nó.
//   2. Tìm mọi chỗ ĐỌC SÂU qua đúng tên kho, ở HÀM KHÁC hàm gán: `X.f.a.b`, `X.f[i].a`, kể cả đọc qua
//      object khác cùng tên kho (`self._parentView._info` gán ⇒ `this._info.day` đọc). Ngưỡng "sâu":
//      toàn chuỗi đọc có ≥2 khúc (tên kho + ≥1 khúc sau) — ca Arena chỉ có `this._info.day`, nếu đòi
//      ≥2 khúc SAU tên kho thì chính ca đối chứng bắt buộc sẽ bị bỏ sót.
//   3. Bỏ chỗ đã guard: `&&`/`||` trước nó trên cùng dòng; ternary `?` chỉ tính khi điều kiện test tới
//      prefix NGAY TRƯỚC khúc cuối; khối if/for/while có điều kiện nhắc tới gốc/tên kho; bỏ comment,
//      bỏ vế TRÁI của phép gán (`x.a.b = …` là ghi, không phải đọc).
//   4. In `Lệnh | Kho | đường dẫn đọc | file:dòng`; mặc định 15 dòng, `--dump` in đủ.
//      Cuối: `listener_store_audit: N kho / M chỗ đọc sau / K lệnh`, exit 0 (không cần mock).
//
// Chỉ ĐỌC file JS trong work/client/src (không quét frameworks/decoded/ipa/res), không ghi gì.
// usage: node work/tools/listener_store_audit.js [--dump]
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const SRC = path.join(ROOT, "client/src");
const SHOW_DEFAULT = 15; // số dòng in khi không có --dump

// ---------- 0. hạ tầng đọc file ----------
const FILES = [];
(function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (f.endsWith(".js")) FILES.push(p);
  }
})(SRC);
const rel = (f) => path.relative(ROOT, f);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const splitParams = (s) => s.split(",").map((x) => x.trim()).filter(Boolean);
const shown = (segs) => segs.map((x) => (x === null ? "[]" : x)).join(".");

// ---------- 1. comment + thân hàm + khối guard ----------
// Vị trí nằm trong comment không phải chỗ đọc thật (code cũ còn `// this._x.y` đã bỏ) — báo vào là rác.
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
function inSpans(spans, at) {
  let lo = 0, hi = spans.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (at < spans[mid][0]) hi = mid - 1;
    else if (at >= spans[mid][1]) lo = mid + 1;
    else return true;
  }
  return false;
}
// index của `}` đóng thân hàm, tôn trọng chuỗi/comment (giống listener_shape_deep.js:matchBodyEnd).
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
  return i - 1; // vị trí '}'
}
// Ngăn xếp điều kiện if/for/while bao quanh từng dòng (dùng đúng luật của 2 bản trước).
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
    if (ch === "{") { const m = /(?:if|for|while)\s*\(([^{}]*)\)\s*$/.exec(buf); stack.push(m ? m[1] : null); }
    else if (ch === "}") stack.pop();
    buf += ch;
    i++;
  }
  stacks[line] = stack.slice();
  return stacks;
}
// `?` (ternary) chỉ tính là guard khi điều kiện đã test tới PREFIX NGAY TRƯỚC khúc cuối (luật 2 bản trước).
function ternaryTestsPrefix(before, root, chain) {
  const q = before.indexOf("?");
  if (q === -1) return true;
  let cond = before.slice(0, q);
  const cut = Math.max(cond.lastIndexOf(";"), cond.lastIndexOf(","), cond.lastIndexOf("("),
    cond.lastIndexOf("{"), cond.lastIndexOf("&&"), cond.lastIndexOf("||"));
  if (cut >= 0) cond = cond.slice(cut + 1);
  const p = chain.slice(0, -1);
  const pref = p.length && p.every((x) => x !== null) ? root + "." + p.join(".") : root;
  return cond.indexOf(pref) !== -1;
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
    out.push(lit ? lit[2] : null);
  }
  return out;
}
// Tách đối số mức 0 của lời gọi tại vị trí '(' (tôn trọng chuỗi/comment/ngoặc lồng).
function callArgs(text, openIdx) {
  const args = [];
  let i = openIdx + 1, start = i, depth = 0;
  let inStr = null, inLine = false, inBlock = false;
  for (; i < text.length; i++) {
    const ch = text[i], nx = text[i + 1];
    if (inLine) { if (ch === "\n") inLine = false; continue; }
    if (inBlock) { if (ch === "*" && nx === "/") { inBlock = false; i++; } continue; }
    if (inStr) { if (ch === "\\") { i++; continue; } if (ch === inStr) inStr = null; continue; }
    if (ch === "/" && nx === "/") { inLine = true; i++; continue; }
    if (ch === "/" && nx === "*") { inBlock = true; i++; continue; }
    if (ch === '"' || ch === "'") { inStr = ch; continue; }
    if (ch === "(" || ch === "[" || ch === "{") { depth++; continue; }
    if (ch === ")" || ch === "]" || ch === "}") {
      if (depth === 0 && ch === ")") { args.push({ start, end: i, text: text.slice(start, i) }); return args; }
      depth--; continue;
    }
    if (ch === "," && depth === 0) { args.push({ start, end: i, text: text.slice(start, i) }); start = i + 1; }
  }
  return args.length ? args : null;
}
// Tên lệnh từ đối số đăng ký: `SVRCMD.LimitedArenaInfo` hoặc `"LimitedArenaInfo"`.
function parseCmdArg(s) {
  s = (s || "").trim();
  let m = /^SVRCMD\.([A-Za-z0-9_]+)$/.exec(s);
  if (m) return m[1];
  m = /^(["'])([A-Za-z0-9_]+)\1$/.exec(s);
  return m ? m[2] : null;
}

// ---------- 2. hàm + lệnh gán cho từng hàm ----------
// Mỗi scope: thân `function (...) {...}`; ghi `cmd` + tham số payload nếu hàm là callback đăng ký nghe
// (`addListener("Lệnh", function (cmd, data) …)` → payload `data.data`) hoặc wrapper request
// (`this.request("Lệnh", …, function (data) …)` → payload chính là `data`).
function buildScopes(text, comments) {
  const scopes = [];
  const r = /function\s*(?:[A-Za-z_$][A-Za-z0-9_$]*\s*)?\(([^)]*)\)\s*\{/g;
  let m;
  while ((m = r.exec(text))) {
    const brace = r.lastIndex - 1;
    if (inSpans(comments, brace)) continue;
    scopes.push({
      params: splitParams(m[1]), brace, start: brace + 1, end: matchBodyEnd(text, brace),
      cmd: null, payloadParam: null, payloadRaw: false, parent: -1,
    });
  }
  scopes.sort((a, b) => a.start - b.start || b.end - a.end);
  const stack = [];
  for (let i = 0; i < scopes.length; i++) {
    while (stack.length && scopes[stack[stack.length - 1]].end <= scopes[i].start) stack.pop();
    scopes[i].parent = stack.length ? stack[stack.length - 1] : -1;
    stack.push(i);
  }
  return scopes;
}
// scope trong khoảng [from,to) — dùng để gắn cmd cho đúng hàm callback của lời gọi.
function scopeInSpan(scopes, from, to) {
  for (let i = 0; i < scopes.length; i++) {
    if (scopes[i].brace >= from && scopes[i].brace < to) return i;
  }
  return -1;
}
// scope SÂU NHẤT chứa vị trí `at`; -1 = ngoài mọi hàm.
function scopeIndexAt(scopes, at) {
  let lo = 0, hi = scopes.length - 1, best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (scopes[mid].start <= at) { best = mid; lo = mid + 1; } else hi = mid - 1;
  }
  for (let i = best; i >= 0; i = scopes[i].parent) {
    if (scopes[i].start <= at && at < scopes[i].end) return i;
  }
  return -1;
}

// ---------- 3. thu hoạch KHO ----------
const STORES = []; // mọi phép gán reply vào kho
const KNOWN = new Map(); // abs -> {scopes, comments, stacks}
const LISTENED = new Set(); // lệnh có callback inline (kể cả request wrapper)

function analyseFile(abs) {
  if (KNOWN.has(abs)) return KNOWN.get(abs);
  const text = fs.readFileSync(abs, "utf8");
  const comments = commentSpans(text);
  const scopes = buildScopes(text, comments);
  const info = { abs, text, comments, scopes, stacks: null };
  KNOWN.set(abs, info);

  // (a) addListener(<cmd>, function (cmd, data) {...})
  const lr = /addListener\s*\(/g;
  let m;
  while ((m = lr.exec(text))) {
    const args = callArgs(text, m.index + m[0].length - 1);
    if (!args || args.length < 2) continue;
    const cmd = parseCmdArg(args[0].text);
    const si = scopeInSpan(scopes, args[1].start, args[1].end);
    if (si < 0) continue; // callback không inline (`this.onFoo`) — ngoài phạm vi, 2 bản trước cũng chịu
    const sc = scopes[si];
    if (cmd) { sc.cmd = cmd; LISTENED.add(cmd); } else sc.cmd = "?";
    if (sc.params.length >= 2) { sc.payloadParam = sc.params[sc.params.length - 1]; sc.payloadRaw = false; }
    else if (sc.params.length === 1) { sc.payloadParam = sc.params[0]; sc.payloadRaw = false; }
  }
  // (b) wrapper request("Lệnh", args, function (data) {...}): payload ĐÃ bóc sẵn (callback(packet.data))
  const rr = /\brequest\s*\(/g;
  while ((m = rr.exec(text))) {
    // bỏ qua định nghĩa hàm `request: function (...)`
    if (/:\s*$/.test(text.slice(Math.max(0, m.index - 20), m.index))) continue;
    const open = m.index + m[0].length - 1;
    const args = callArgs(text, open);
    if (!args || args.length < 2) continue;
    let si = -1;
    for (const a of args.slice(1)) {
      const cand = scopeInSpan(scopes, a.start, a.end);
      if (cand >= 0) si = cand;
    }
    if (si < 0) continue;
    const sc = scopes[si];
    if (sc.cmd) continue; // đã gắn bởi addListener
    const cmd = parseCmdArg(args[0].text);
    sc.cmd = cmd || "?";
    if (cmd) LISTENED.add(cmd);
    if (sc.params.length >= 1) { sc.payloadParam = sc.params[0]; sc.payloadRaw = true; }
  }
  return info;
}

// Các phép gán trong 1 file: `[var] <chuỗi.thành.viên> = <vế phải>` (bỏ `==`, `=>`, `<=`…).
const ASSIGN_RE = /(?<![\w$.])(?:(var|let|const)\s+)?([A-Za-z_$][\w$]*(?:\s*\.\s*[A-Za-z_$][\w$]*)*)\s*=(?![=>])\s*([^\n;]+)/g;

// Vế phải có phải biến thể của reply không? Trả về base (khúc sau `data.data`) hoặc null.
// Đi được: payload của listener/request → biến cục bộ trung gian (`var g = data.data; this.f = g`).
function resolveRhs(rhs, info, scopeIdx, locals) {
  rhs = (rhs || "").trim();
  if (!rhs) return null;
  const c = /^([A-Za-z_$][\w$]*)((?:\s*\.\s*[A-Za-z_$][\w$]*|\s*\[\s*[^\]]*\s*\])*)/.exec(rhs);
  if (!c) return null;
  // `foo(...)` / `arr.filter(...)`: giá trị là KẾT QUẢ hàm, không phải chính nhánh reply.
  if (rhs.slice(c[0].length).trimStart()[0] === "(") return null;
  const ident = c[1], rest = c[2] || "";
  for (let s = scopeIdx; s >= 0; s = info.scopes[s].parent) {
    const sc = info.scopes[s];
    if (sc.params.indexOf(ident) !== -1) {
      if (sc.payloadParam !== ident) return null; // tham số thường che biến ngoài
      if (sc.payloadRaw) return segments(rest); // request: `data` chính là payload
      const dm = /^\s*\.\s*data\b/.exec(rest);
      return dm ? segments(rest.slice(dm[0].length)) : null;
    }
    const lv = locals[s] && locals[s].get(ident);
    if (lv) return lv.concat(segments(rest));
  }
  // dự phòng: `data.data` / `pkg.data` nằm ngoài callback đã nhận diện
  if (/^(data|pkg|packet)$/.test(ident)) {
    const dm = /^\s*\.\s*data\b/.exec(rest);
    if (dm) return segments(rest.slice(dm[0].length));
  }
  return null;
}

// Kho của 1 file: gom biến cục bộ nhiều bậc rồi mới quy các phép gán thành viên.
function collectStores(abs) {
  const info = analyseFile(abs);
  const { text, comments } = info;
  const scopes = info.scopes;
  const asg = [];
  ASSIGN_RE.lastIndex = 0;
  let m;
  while ((m = ASSIGN_RE.exec(text))) {
    if (inSpans(comments, m.index)) continue;
    const si = scopeIndexAt(scopes, m.index);
    if (si < 0) continue; // gán ngoài mọi hàm: không quy được lệnh
    asg.push({ lv: m[2], rhs: m[3], si, at: m.index });
  }
  const locals = new Map(); // scopeIdx -> Map(tên -> base)
  for (let pass = 0; pass < 4; pass++) {
    let added = false;
    for (const a of asg) {
      if (a.lv.indexOf(".") !== -1) continue; // chỉ biến cục bộ / biến đơn
      if (!locals.has(a.si)) locals.set(a.si, new Map());
      const lvMap = locals.get(a.si);
      if (lvMap.has(a.lv)) continue;
      const base = resolveRhs(a.rhs, info, a.si, locals);
      if (!base) continue;
      lvMap.set(a.lv, base);
      added = true;
    }
    if (!added) break;
  }
  const out = [];
  for (const a of asg) {
    if (a.lv.indexOf(".") === -1) continue; // `var g = data.data` chỉ là biến trung gian
    const parts = a.lv.split(".").map((x) => x.trim()).filter(Boolean);
    if (parts.length < 2) continue;
    const base = resolveRhs(a.rhs, info, a.si, locals);
    if (!base) continue;
    // cmd: của chính hàm gán, không có thì kế thừa hàm cha (helper lồng trong listener)
    let cmd = null;
    for (let s = a.si; s >= 0; s = info.scopes[s].parent) {
      if (info.scopes[s].cmd) { cmd = info.scopes[s].cmd; break; }
    }
    out.push({
      abs, file: rel(abs), line: text.slice(0, a.at).split("\n").length,
      root: parts[0], memberPath: parts.slice(1), name: parts[parts.length - 1],
      chain: parts.join("."), base, cmd: cmd || "?", scope: a.si,
    });
  }
  // Bỏ phép gán VÀO MỘT TRƯỜNG của kho đã có (`_info.rank = result.newRank`) — đó là cập nhật trường,
  // không phải kho mới; giữ lại sẽ làm khớp nhầm mọi `_info.rank` ở hàm khác.
  const keep = [];
  for (const s of out) {
    const isField = out.some((o) => o !== s && o.memberPath.length < s.memberPath.length
      && o.memberPath.every((x, k) => s.memberPath[k] === x));
    if (!isField) keep.push(s);
  }
  return keep;
}

for (const f of FILES) {
  for (const s of collectStores(f)) STORES.push(s);
}

// Nhóm KHO theo (file, tên kho) với kho instance (`this./self./_this.`) hoặc theo (root + cả chuỗi) với
// kho trên object/model dùng chung. Một kho gán từ nhiều lệnh ⇒ gom mọi lệnh (yêu cầu #3).
function groupKey(s) {
  if (/^(this|self|_this)$/.test(s.root)) return s.file + "|" + s.name;
  return "G:" + s.root + "." + s.memberPath.join(".");
}
const GROUPS = new Map();
for (const s of STORES) {
  const k = groupKey(s);
  let g = GROUPS.get(k);
  if (!g) { g = { key: k, name: s.name, file: s.file, chain: s.chain, bases: [], cmds: new Set(), store: s, stores: [] }; GROUPS.set(k, g); }
  g.stores.push(s);
  g.cmds.add(s.cmd);
  const bs = s.base.map((x) => (x === null ? "[]" : x)).join(".");
  if (g.bases.indexOf(bs) === -1) g.bases.push(bs);
}
// Chỉ số tên kho -> các nhóm, để quét chỗ đọc không phải duyệt toàn bộ kho.
const GROUPS_BY_NAME = new Map();
for (const g of GROUPS.values()) {
  const arr = GROUPS_BY_NAME.get(g.name) || [];
  arr.push(g);
  GROUPS_BY_NAME.set(g.name, arr);
}

// ---------- 4. tìm chỗ ĐỌC SÂU ở HÀM KHÁC ----------
// `X.a.b` / `X.a[i].b` — gốc + ít nhất 2 khúc. Chỉ đọc, không phải vế trái phép gán.
const CHAIN_RE = /(?<![\w$.])([A-Za-z_$][\w$]*(?:\s*\.\s*[A-Za-z_$][\w$]*|\s*\[\s*[^\]]*\s*\])+)/g;

// Chuỗi đọc có đi qua kho này không? Trả về index khúc = tên kho, hoặc -1.
//  - kho instance cùng file: khớp theo TÊN kho (kho có thể nằm trên object khác: `self._parentView._info`
//    gán ⇒ `this._info.day` đọc — đúng ca Arena Limited);
//  - khác file: chỉ khớp khi chuỗi đọc chứa ĐÚNG cả container + tên kho (bớt đoán bừa theo tên);
//  - kho trên object dùng chung (`gamePlayer._x`): buộc trùng root + đúng chuỗi thành viên.
function matchStore(g, root, props, abs) {
  const s0 = g.store;
  const idx = props.indexOf(g.name);
  if (idx === -1) return -1;
  if (idx >= props.length - 1) return -1; // chỉ đọc đúng tên kho: chưa sâu
  if (/^(this|self|_this)$/.test(s0.root)) {
    if (abs === s0.abs) return idx;
    if (s0.memberPath.length >= 2) {
      const at = idx - s0.memberPath.length + 1;
      if (at >= 0 && s0.memberPath.every((x, k) => props[at + k] === x)) return idx;
    }
    return -1;
  }
  if (root !== s0.root) return -1;
  if (idx !== s0.memberPath.length - 1) return -1;
  for (let k = 0; k < s0.memberPath.length; k++) if (props[k] !== s0.memberPath[k]) return -1;
  return idx;
}

const FINDINGS = [];
const SEEN = new Set();
let scanned = 0;
for (const abs of FILES) {
  const info = analyseFile(abs);
  const { text, comments } = info;
  if (!info.stacks) info.stacks = guardStacks(text);
  CHAIN_RE.lastIndex = 0;
  let m;
  while ((m = CHAIN_RE.exec(text))) {
    const at = m.index;
    if (inSpans(comments, at)) continue; // comment không phải chỗ đọc thật
    const root = /^[A-Za-z_$][\w$]*/.exec(m[1])[0];
    const props = segments(m[1].slice(root.length));
    if (props.length < 2) continue; // cần tên kho + ít nhất 1 khúc sau
    // Vế trái phép gán / ++ / += : ghi, không phải "đọc sâu để hiển thị" (bản thân nó vẫn có thể văng,
    // nhưng đó là lớp lỗi ghi dữ liệu — để ngoài phạm vi file này).
    const after = text.slice(at + m[1].length).match(/^\s*(\+\+|--|[-+*/%&|^]?=(?!=|>))/);
    if (after) continue;
    // Bỏ chỗ đã guard: && / || trước nó; ternary chỉ khi điều kiện test tới prefix; khối if/for/while.
    const lineStart0 = text.lastIndexOf("\n", at) + 1;
    const lineEnd0 = text.indexOf("\n", at) === -1 ? text.length : text.indexOf("\n", at);
    const before = text.slice(lineStart0, at);
    if (/&&|\|\|/.test(before)) continue;
    if (/\?/.test(before) && ternaryTestsPrefix(before, root, props)) continue;
    const lineNo = text.slice(0, at).split("\n").length;
    const conds = info.stacks[lineNo - 1] || [];
    if (conds.some((c) => c && (c.indexOf(root + "." + props[0]) !== -1
      || new RegExp("(^|[^\\w$.])" + esc(root) + "\\b").test(c)))) continue;
    const readScope = scopeIndexAt(info.scopes, at);
    if (readScope < 0) continue;
    scanned++;
    const readPath = root + "." + shown(props);
    for (let i = 0; i < props.length - 1; i++) {
      const cands = GROUPS_BY_NAME.get(props[i]);
      if (!cands) continue;
      for (const g of cands) {
        const idx = matchStore(g, root, props, abs);
        if (idx === -1) continue;
        // CHỈ giữ chỗ đọc nằm ở HÀM KHÁC chỗ gán — đây mới là lỗ hổng 2 bản trước không thấy.
        // Kho có thể được gán ở nhiều hàm: chỉ bỏ khi MỌI chỗ gán của kho đều cùng hàm với chỗ đọc.
        const crossFn = g.stores.some((st) => !(st.abs === abs && st.scope === readScope));
        if (!crossFn) continue;
        const key = g.key + "|" + rel(abs) + ":" + lineNo + "|" + readPath;
        if (SEEN.has(key)) continue;
        SEEN.add(key);
        FINDINGS.push({
          group: g, file: rel(abs), line: lineNo, readPath,
          lineText: text.slice(lineStart0, lineEnd0).trim().slice(0, 120),
        });
      }
    }
  }
}

// ---------- 5. in kết quả ----------
const DUMP = process.argv.includes("--dump");
const USED = new Set(FINDINGS.map((f) => f.group.key));
const N_STORE = USED.size;
const M_READ = FINDINGS.length;
const CMDS = new Set();
for (const f of FINDINGS) for (const c of f.group.cmds) if (c !== "?") CMDS.add(c);
const K_CMD = CMDS.size;

const row = (f) => {
  const real = [...f.group.cmds].filter((c) => c !== "?").sort((a, b) => a.localeCompare(b));
  const cmds = real.length ? real.join(", ") : "?";
  const bs = f.group.bases.filter((b) => b);
  const base = bs.length ? " [data.data." + bs.join(", data.data.") + "]" : "";
  return cmds + " | " + f.group.chain + base + " | " + f.readPath + " | " + f.file + ":" + f.line;
};

// Sắp xếp cho dễ đọc: theo lệnh, rồi kho, rồi file/dòng.
FINDINGS.sort((a, b) => {
  const ca = [...a.group.cmds].sort()[0] || "", cb = [...b.group.cmds].sort()[0] || "";
  return ca.localeCompare(cb) || a.group.chain.localeCompare(b.group.chain)
    || a.file.localeCompare(b.file) || a.line - b.line;
});

console.log("listener_store_audit — kho reply bị MÀN KHÁC đọc sâu (lỗ hổng 2 bản trước không thấy)");
const CROSS = FINDINGS.filter((f) => f.file !== f.group.file).length;
console.log(N_STORE + " kho / " + M_READ + " chỗ đọc sau / " + K_CMD + " lệnh"
  + (DUMP ? " — in đủ" : " — in " + Math.min(SHOW_DEFAULT, M_READ) + ", dùng --dump để in đủ")
  + " (" + scanned + " chuỗi truy cập đã xét, " + STORES.length + " phép gán reply vào kho, "
  + FILES.length + " file đã quét" + (CROSS ? ", " + CROSS + " chỗ đọc ở FILE KHÁC" : "") + ")");
if (!M_READ) console.log("note  không thấy kho nào bị hàm khác đọc sâu — kiểm lại mẫu gán reply.");
const shownRows = DUMP ? FINDINGS : FINDINGS.slice(0, SHOW_DEFAULT);
for (const f of shownRows) console.log(row(f));
if (!DUMP && FINDINGS.length > shownRows.length) console.log("…  còn " + (FINDINGS.length - shownRows.length) + " chỗ đọc, dùng --dump để xem hết");

// ---------- 6. tự kiểm ca bắt buộc (chỉ in, luôn exit 0) ----------
// 2 ca đối chứng: Arena Limited (kho trên object khác + lệnh LimitedArenaInfo) và JoinWarView (bản nông bắt).
const arena = FINDINGS.filter((f) => /ArenaLimitedView\.js$/.test(f.file)
  && f.group.name === "_info" && f.group.cmds.has("LimitedArenaInfo")
  && /(^|\.)(day|revision)$/.test(f.readPath));
const joinwar = FINDINGS.filter((f) => /(^|\/)JoinWarView\.js$/.test(f.file)
  && f.group.name === "_myData" && /(^|\.)group\.icon$/.test(f.readPath));
console.log("note  ca Arena Limited `_info` + day/revision: "
  + (arena.length ? "BẮT ĐƯỢC — " + arena[0].file + ":" + arena[0].line + " (" + arena[0].readPath + ")" : "CHƯA thấy"));
console.log("note  ca JoinWarView `_myData` + group.icon: "
  + (joinwar.length ? "BẮT ĐƯỢC — " + joinwar[0].file + ":" + joinwar[0].line : "CHƯA thấy"));
console.log("listener_store_audit: " + N_STORE + " kho / " + M_READ + " chỗ đọc sau / " + K_CMD + " lệnh");
process.exit(0);
