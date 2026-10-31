// T10 — canh loại lỗi "danh sách bug không đếm được / trạng thái nằm rải rác".
//
// Trước T10 trạng thái bug nằm ở 4 bảng khác định dạng trong playtest_log.md + 5 báo cáo, cùng một bug
// có 2 dòng mâu thuẫn, không ai biết còn bao nhiêu lỗi mở. Sau T10: work/tools/bugs.md là nguồn DUY NHẤT.
// Bước này kiểm TĨNH (không cần mock) để bảng đó không bị lệch về sau:
//   1. Mỗi bug đúng 1 dòng, số hiệu 1..N liên tục, không trùng.
//   2. Trạng thái / mức thuộc bộ từ vựng đã định nghĩa; `trùng #x` phải trỏ tới số có thật.
//   3. Bảng đếm ở đầu file khớp số dòng thật (tổng = số bug).
//   4. Mỗi bug `open` phải có khối kiểm `[#N]` trong t10_verify.js (không được ghi "open đã kiểm" mà
//      không có phép kiểm nào) — cùng tinh thần "đã sửa chỉ khi chạy lại bước tái hiện" (LESSONS).
//   5. Mỗi `fixed <hash>` phải là commit CÓ THẬT trong repo.
//   6. playtest_log.md + CLAUDE.md phải trỏ về bugs.md (không ai đọc trạng thái từ nhật ký nữa).
//   7. File bằng chứng được trích trong bảng phải tồn tại.
// Chạy: node work/tools/bugs_audit.js   (exit 1 nếu có FAIL)
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "../..");
const BUGS = path.join(__dirname, "bugs.md");
const STATUS = ["fixed", "open", "cần", "trùng", "chấp"];
const LEVELS = ["blocker", "major", "minor"];

let fails = 0;
const ok = (m) => console.log("PASS  " + m);
const bad = (m) => { fails++; console.log("FAIL  " + m); };

function read(p) { return fs.readFileSync(p, "utf8"); }
function git(...args) {
  try { return execFileSync("git", args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); }
  catch (e) { return null; }
}

if (!fs.existsSync(BUGS)) {
  bad("không có work/tools/bugs.md (nguồn trạng thái duy nhất)");
  process.exit(1);
}
const text = read(BUGS);

// ---- 1. bảng bug: mỗi bug một dòng ----
const section = text.split("## Bảng bug")[1] || "";
const tablePart = section.split("## Từ điển loại lỗi")[0];
const rows = [];
for (const line of tablePart.split("\n")) {
  if (!line.startsWith("| ")) continue;
  const cells = line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
  if (!/^\d+$/.test(cells[0])) continue;
  if (cells.length !== 7) { bad("dòng #" + cells[0] + " có " + cells.length + " cột (cần 7)"); continue; }
  rows.push({ id: Number(cells[0]), feature: cells[1], symptom: cells[2], level: cells[3], cls: cells[4], status: cells[5], evidence: cells[6] });
}
if (!rows.length) bad("không đọc được dòng bug nào trong mục '## Bảng bug'");
const ids = rows.map((r) => r.id);
const dups = ids.filter((id, i) => ids.indexOf(id) !== i);
if (dups.length) bad("số hiệu bug bị trùng: " + [...new Set(dups)].join(","));
else ok("mỗi bug một dòng, không trùng số hiệu (" + rows.length + " dòng)");
const missing = [];
for (let i = 1; i <= Math.max(...ids); i++) if (ids.indexOf(i) < 0) missing.push(i);
if (missing.length) bad("thiếu số hiệu bug: " + missing.join(","));
else ok("số hiệu liên tục 1.." + Math.max(...ids));

// ---- 2. từ vựng trạng thái / mức ----
const cats = {};
for (const r of rows) {
  const token = r.status.split(/\s+/)[0];
  if (STATUS.indexOf(token) < 0) { bad("#" + r.id + " trạng thái lạ: '" + r.status + "'"); continue; }
  const cat = token === "cần" ? "cần click" : token === "trùng" ? "trùng #x" : token === "chấp" ? "chấp nhận" : token;
  cats[cat] = (cats[cat] || 0) + 1;
  const lvl = r.level.split(/[ (→]/)[0].trim();
  if (LEVELS.indexOf(lvl) < 0) bad("#" + r.id + " mức lạ: '" + r.level + "'");
  if (token === "trùng") {
    const m = /#(\d+)/.exec(r.status);
    if (!m) bad("#" + r.id + " 'trùng' nhưng không ghi #x");
    else if (ids.indexOf(Number(m[1])) < 0) bad("#" + r.id + " trùng #" + m[1] + " không có trong bảng");
  }
}
ok("mọi dòng dùng đúng bộ từ vựng trạng thái/mức (" + Object.keys(cats).map((k) => k + " " + cats[k]).join(", ") + ")");

// ---- 3. bảng đếm khớp số dòng ----
const countSec = (text.split("## Bảng đếm theo trạng thái × mức")[1] || "").split("##")[0];
const total = rows.length;
let totalClaimed = null;
const claimedByCat = {};
for (const line of countSec.split("\n")) {
  if (!line.startsWith("|")) continue;
  const cells = line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim().replace(/\\([*])/g, "$1"));
  const name = cells[0].replace(/`/g, "").split(" ")[0];
  const nums = cells.slice(1, 5).map((c) => Number(String(c).replace(/[^0-9]/g, "")));
  if (name === "Trạng" || name === "---" || !nums.length || nums.some((n) => Number.isNaN(n))) continue;
  if (name === "**Tổng**" || name === "Tổng") { totalClaimed = nums[3]; continue; }
  const key = name === "cần" ? "cần click" : name === "trùng" ? "trùng #x" : name === "chấp" ? "chấp nhận" : name;
  claimedByCat[key] = { blocker: nums[0], major: nums[1], minor: nums[2], tong: nums[3] };
}
if (totalClaimed === null) bad("không đọc được dòng 'Tổng' của bảng đếm");
else if (totalClaimed !== total) bad("bảng đếm ghi tổng " + totalClaimed + " nhưng bảng bug có " + total + " dòng");
else ok("bảng đếm khớp tổng " + total + " dòng");
for (const [cat, c] of Object.entries(claimedByCat)) {
  const real = rows.filter((r) => {
    const t = r.status.split(/\s+/)[0];
    const k = t === "cần" ? "cần click" : t === "trùng" ? "trùng #x" : t === "chấp" ? "chấp nhận" : t;
    return k === cat;
  });
  const realByLevel = { blocker: 0, major: 0, minor: 0 };
  for (const r of real) {
    const lvl = r.level.split(/[ (→]/)[0].trim();
    if (realByLevel[lvl] !== undefined) realByLevel[lvl]++;
  }
  const realTotal = real.length;
  if (c.tong !== realTotal || c.blocker !== realByLevel.blocker || c.major !== realByLevel.major || c.minor !== realByLevel.minor) {
    bad("bảng đếm sai cho '" + cat + "': ghi " + JSON.stringify(c) + " nhưng thật " +
      JSON.stringify({ blocker: realByLevel.blocker, major: realByLevel.major, minor: realByLevel.minor, tong: realTotal }));
  }
}

// ---- 4. bug `open` phải có khối kiểm trong t10_verify.js ----
const verifyFile = path.join(__dirname, "t10_verify.js");
if (!fs.existsSync(verifyFile)) bad("không có work/tools/t10_verify.js (phép kiểm của các bug open)");
else {
  const src = read(verifyFile);
  const covered = (id) => new RegExp("(run|skip)\\(" + id + "\\b").test(src);
  const openIds = rows.filter((r) => r.status.split(/\s+/)[0] === "open").map((r) => r.id);
  const noCheck = openIds.filter((id) => !covered(id));
  if (noCheck.length) bad("bug 'open' không có khối kiểm trong t10_verify.js: " + noCheck.join(",") + " — mỗi dòng open phải có run(#N) hoặc skip(#N, lý do), không chỉ ghi chữ");
  else ok("mọi bug 'open' (" + openIds.length + ") đều có khối kiểm (run/skip) trong t10_verify.js");
}

// ---- 5. mọi hash `fixed` phải là commit có thật ----
const hashRe = /\b([0-9a-f]{7,40})\b/g;
const badHash = [];
let hashCount = 0;
for (const r of rows) {
  if (r.status.split(/\s+/)[0] !== "fixed") continue;
  const hashes = r.status.match(hashRe) || [];
  // tên file/khoá config cũng là hex ngắn: chỉ nhận hash khi git xác nhận là commit.
  const real = hashes.filter((h) => git("cat-file", "-t", h) && git("cat-file", "-t", h).trim() === "commit");
  hashCount += real.length;
  if (!real.length) bad("#" + r.id + " 'fixed' nhưng không có hash commit thật trong repo: " + r.status);
}
ok("mọi dòng 'fixed' có hash là commit thật (" + hashCount + " hash)");

// ---- 6. playtest_log + CLAUDE.md trỏ về bugs.md ----
const logHead = read(path.join(__dirname, "playtest_log.md")).split("\n").slice(0, 8).join("\n");
if (!/bugs\.md/.test(logHead)) bad("playtest_log.md mục đầu không trỏ tới bugs.md");
else ok("playtest_log.md mục đầu trỏ bugs.md là nguồn trạng thái");
const claude = read(path.join(ROOT, "CLAUDE.md"));
if (!/bugs\.md/.test(claude)) bad("CLAUDE.md không trỏ tới bugs.md");
else ok("CLAUDE.md trỏ bugs.md");

// ---- 6b. mọi TÊN FILE bằng chứng được trích (kể cả tên trần như t2_74_levelup.png) phải tồn tại ----
const evIndex = new Set();
for (const base of ["playtest", "reports", "reference"]) {
  const dir = path.join(__dirname, base);
  if (!fs.existsSync(dir)) continue;
  const walk = (d) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      if (f.isDirectory()) walk(path.join(d, f.name));
      else evIndex.add(f.name);
    }
  };
  walk(dir);
}
const notFound = [];
for (const r of rows) {
  for (const m of r.evidence.match(/[A-Za-z0-9_][A-Za-z0-9_./\-]*\.(png|txt|json|log)/g) || []) {
    const base = m.split("/").pop();
    if (evIndex.has(base)) continue;
    // file dữ liệu server (starter.json …) hoặc file công cụ: chấp nhận nếu đường dẫn đầy đủ tồn tại
    const cands = [path.join(ROOT, m), path.join(__dirname, m), path.join(ROOT, "work/server/data", base)];
    if (cands.some((c) => fs.existsSync(c))) continue;
    notFound.push("#" + r.id + " " + m);
  }
}
if (notFound.length) bad("bằng chứng được trích nhưng KHÔNG có file (sai tên/sai hoa-thường?): " + notFound.slice(0, 6).join(", "));
else ok("mọi tên file bằng chứng trong bảng đều tìm thấy (" + evIndex.size + " file trong playtest/reports/reference)");

// ---- 6c. không có bug nào được nhắc trong NHẬT KÝ mà thiếu trong bảng ----
// playtest_log.md là nơi ghi bug mới; mọi `#N` ở đó phải có dòng trong bugs.md (nếu không, bug bị bỏ quên
// khi gộp bảng). Chỉ quét nhật ký: các file khác dùng `#N` cả cho "điểm review"/kết quả test nên dễ nhầm.
const journal = read(path.join(__dirname, "playtest_log.md"));
const orphan = new Set();
for (const m of journal.match(/#(\d{1,3})(?!\d)/g) || []) {
  const n = Number(m.slice(1));
  if (n >= 1 && n <= 999 && ids.indexOf(n) < 0) orphan.add(n);
}
if (orphan.size) bad("nhật ký nhắc bug không có trong bảng: " + [...orphan].sort((x, y) => x - y).map((n) => "#" + n).join(","));
else ok("mọi số bug trong playtest_log.md đều có dòng trong bảng (không bỏ quên khi gộp)");

// ---- 6d. không còn "nguồn trạng thái thứ hai": INDEX đặc tả phải trỏ về bugs.md ----
const index = path.join(ROOT, "work/docs/game_spec/INDEX.md");
if (fs.existsSync(index)) {
  if (!/bugs\.md/.test(read(index))) bad("work/docs/game_spec/INDEX.md không trỏ về bugs.md ⇒ cột 'Mock' bị đọc như trạng thái hiện tại");
  else ok("work/docs/game_spec/INDEX.md trỏ bugs.md (cột 'Mock' chỉ là ảnh chụp lúc viết đặc tả)");
} else ok("không có INDEX đặc tả để kiểm (bỏ qua)");

// ---- 6e. mỗi trích dẫn `file.js:dòng` trong cột bằng chứng phải trỏ tới file/dòng CÓ THẬT ----
// (số dòng cũ đi theo thời gian khi handler đổi; bảng mà trích dẫn sai thì người sửa bug sau đọc sai chỗ)
const srcIndex = {};
for (const base of ["work/server", "work/client/src", "work/tools", "work/admin"]) {
  const dir = path.join(ROOT, base);
  if (!fs.existsSync(dir)) continue;
  const walk = (d) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) { if (f.name !== "node_modules") walk(p); }
      else if (/\.(js|py|sql)$/.test(f.name)) srcIndex[f.name] = srcIndex[f.name] || p;
    }
  };
  walk(dir);
}
const lineCache = {};
const lineCount = (p) => {
  if (lineCache[p] === undefined) lineCache[p] = read(p).split("\n").length;
  return lineCache[p];
};
const badCite = [];
let citeCount = 0;
for (const r of rows) {
  for (const m of r.evidence.match(/([A-Za-z0-9_][A-Za-z0-9_./\-]*\.(?:js|py|sql)):(\d+)(?:-(\d+))?/g) || []) {
    const [, file, n1, n2] = /^([^:]+):(\d+)(?:-(\d+))?$/.exec(m) || [];
    if (!file) continue;
    citeCount++;
    const p = srcIndex[file.split("/").pop()];
    if (!p) { badCite.push("#" + r.id + " " + m + " (không có file)"); continue; }
    const max = lineCount(p);
    const end = n2 ? Number(n2) : Number(n1);
    if (Number(n1) < 1 || end > max) badCite.push("#" + r.id + " " + m + " (file chỉ có " + max + " dòng)");
  }
}
if (badCite.length) bad("trích dẫn file:dòng không hợp lệ: " + badCite.slice(0, 6).join(", "));
else ok("mọi trích dẫn file:dòng trong cột bằng chứng đều hợp lệ (" + citeCount + " trích dẫn)");

// ---- 7. file bằng chứng được trích phải tồn tại ----
const missingFiles = [];
for (const r of rows) {
  const refs = r.evidence.match(/`?(work\/tools\/)?reports\/T10\/[A-Za-z0-9_.\-]+/g) || [];
  for (const ref of refs) {
    const rel = ref.replace(/`/g, "");
    const p = path.join(__dirname, rel.startsWith("work/tools/") ? "" : "", rel);
    if (!fs.existsSync(p)) missingFiles.push("#" + r.id + " " + ref);
  }
}
if (missingFiles.length) bad("bằng chứng được trích nhưng file không có: " + missingFiles.slice(0, 5).join(", "));
else ok("mọi file bằng chứng reports/T10/* được trích đều tồn tại");

console.log("\n" + (fails ? "KẾT QUẢ: FAIL (" + fails + " kiểm tra hỏng)" : "KẾT QUẢ: PASS — bảng bug nhất quán, " + rows.length + " bug"));
process.exit(fails ? 1 : 0);
