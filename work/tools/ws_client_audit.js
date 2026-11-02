// ws_client_audit — canh LOẠI LỖI "test/tool tự khớp reply theo THỨ TỰ" (T3q5, T13a).
//
// Vì sao có bước này: mỗi test cũ tự viết
//     let pending = null;
//     ws.on("message", (m) => { …; if (pending) { const f = pending; pending = null; f(pkg); } });
//     ask: (fn) => new Promise((res) => { pending = (pkg) => res(pkg); ws.send(…); })
// tức là MỘT slot cho lệnh gửi sau cùng và nhận gói KẾ TIẾP, bất kể gói đó của lệnh nào. Khi máy
// tải, reply của lệnh trước tới muộn ⇒ lệnh sau nhận nhầm (t3q5_error_text: CrossArenaFight nhận
// "Không đủ kim cương (cần 200)" của BuyBox; AfterFight "thành công" bằng reply của BuyBox), và khi
// server đẩy push (PlayerAttr/Item/Goods2Crit…) thì push đó chiếm luôn slot. Loại lỗi này KHÔNG thể
// thấy khi máy rảnh ⇒ phải canh bằng kiểm TĨNH, không đợi lúc đỏ.
//
// Luật kiểm (quét mọi file test/tool của work/tools, trừ reports/ = bằng chứng đã chạy):
//   A. Không được có biến/slot `pending` khớp reply theo thứ tự: `pending = null`, `this.pending`,
//      `api.pending`, `pending = (pkg) => …`.
//   B. File mở WebSocket tới mock phải ĐỊNH TUYẾN GÓI THEO DANH TÍNH (`func_name`): dùng client dùng
//      chung work/tools/ws_client.js, hoặc tự tra theo `func_name` (`waiting[pkg.func_name]`,
//      `pending.get(pkg.func_name)`, `p.func_name === …`). File chỉ "lấy gói kế tiếp" ⇒ FAIL.
//      EXEMPT: xem bảng EXEMPT (mỗi dòng kèm lý do thật).
// Hợp đồng của client dùng chung được kiểm ĐỘNG ở work/tools/tests/t13a_ws_client.js (khớp theo
// func_name, bỏ push, timeout rõ, reply muộn bị loại) — bước này canh "không ai viết lại mẫu cũ".
//
// ĐỐI CHỨNG ÂM (--self-test): tự dựng 1 file chứa đúng mẫu `pending` cũ + 1 file sạch, bắt buộc
// phải bắt được file bẩn và KHÔNG báo oan file sạch; nếu không ⇒ công cụ hỏng (PASS giả).
const fs = require("fs");
const os = require("os");
const path = require("path");

const HERE = __dirname;
const SCOPE = ["tests", "journey", ""]; // "" = work/tools/*.js (công cụ ở gốc)
// File không quét: chính bước canh này (chứa mẫu sai làm dữ liệu cho đối chứng âm), và test kiểm ĐỘNG
// hợp đồng của client dùng chung — nó cố ý dựng lại đúng client kiểu cũ (một slot `pending`) để chứng
// minh client đó nhận nhầm reply muộn (mark=31 thay vì 32); file không dùng kiểu cũ cho việc thật.
const SKIP = {
  "ws_client_audit.js": "chính bước canh này — chứa mẫu sai làm dữ liệu đối chứng âm",
  "t13a_ws_client.js": "đối chứng âm của phép kiểm động — cố ý chứa client pending-theo-thứ tự",
};
// File được phép tự mở WebSocket mà không cần client dùng chung — mỗi dòng phải có LÝ DO thật.
const EXEMPT = {
  "ws_client.js": "chính là client dùng chung (nơi duy nhất được `new WebSocket`)",
  "t7b_harness.js": "harness tự dựng mock riêng; reply khớp theo func_name qua waitFor(p => p.func_name === …), không có slot pending",
};

// Mẫu "một slot pending, khớp theo thứ tự" (đúng cái đã gây lỗi).
const BAD = [
  { re: /(?:^|[^\w$])pending\s*=\s*null\b/, why: "slot `pending` đơn (khớp reply theo thứ tự)" },
  { re: /(?:^|[^\w$])pending\s*=\s*\(\s*(?:pkg|p|m|msg|p2|pkg2|packet)\s*\)\s*=>/, why: "gán callback vào `pending` — reply kế tiếp sẽ rơi vào lệnh đang chờ" },
  { re: /(?:^|[^\w$])pending\s*=\s*\{\s*(?:resolve|fn|cb|done)\b/, why: "slot `pending` dạng object (khớp reply theo thứ tự)" },
];
// Định tuyến theo danh tính gói: tra theo `func_name` hoặc dùng client dùng chung.
const NAME_AWARE = /func_name\s*\]|\.func_name\s*[!=]==?|ws_client/;

function listFiles(dir) {
  const abs = dir ? path.join(HERE, dir) : HERE;
  if (!fs.existsSync(abs)) return [];
  const out = [];
  for (const name of fs.readdirSync(abs)) {
    const p = path.join(abs, name);
    if (!fs.statSync(p).isFile() || !/\.js$/.test(name)) continue;
    out.push({ rel: dir ? dir + "/" + name : name, abs: p, base: name });
  }
  return out;
}

function scanFile(file) {
  const text = fs.readFileSync(file.abs, "utf8");
  const lines = text.split("\n");
  const problems = [];
  // A. mẫu pending-theo-thứ tự
  lines.forEach((line, i) => {
    for (const b of BAD) if (b.re.test(line)) problems.push({ line: i + 1, why: b.why, text: line.trim() });
  });
  // B. mở WebSocket mà không định tuyến theo func_name (lấy "gói kế tiếp")
  if (/new\s+WebSocket\s*\(/.test(text) && !NAME_AWARE.test(text)) {
    if (!EXEMPT[file.base]) {
      const ln = lines.findIndex((l) => /new\s+WebSocket\s*\(/.test(l)) + 1;
      problems.push({ line: ln, why: "tự mở WebSocket mà không khớp reply theo func_name (dùng work/tools/ws_client.js)", text: lines[ln - 1].trim() });
    }
  }
  return problems;
}

function run(files) {
  const bad = [];
  for (const f of files) {
    const p = scanFile(f);
    if (p.length) bad.push({ file: f.rel, problems: p });
  }
  return bad;
}

function selfTest() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ws_audit_"));
  const dirty = path.join(dir, "dirty.js");
  const clean = path.join(dir, "clean.js");
  fs.writeFileSync(dirty, [
    'const WebSocket = require("ws");',
    "function connect() {",
    "  const ws = new WebSocket(URL);",
    "  let pending = null;",
    '  ws.on("message", (m) => { const pkg = JSON.parse(m.toString()); if (pending) { const f = pending; pending = null; f(pkg); } });',
    "  return ws;",
    "}",
  ].join("\n"));
  fs.writeFileSync(clean, [
    'const { connect } = require("../ws_client");',
    "async function main() { const c = await connect(); const r = await c.ask(\"Login\", [1, \"pw\", 1]); c.close(); return r; }",
  ].join("\n"));
  const dirtyHits = run([{ rel: "dirty.js", abs: dirty, base: "dirty.js" }]);
  const cleanHits = run([{ rel: "clean.js", abs: clean, base: "clean.js" }]);
  fs.unlinkSync(dirty);
  fs.unlinkSync(clean);
  fs.rmdirSync(dir);
  const caughtRules = dirtyHits.length && dirtyHits[0].problems.length >= 2 ? 2 : dirtyHits.length ? 1 : 0;
  const ok = caughtRules === 2 && cleanHits.length === 0;
  console.log("đối chứng âm: bắt " + caughtRules + "/2 luật, báo oan file sạch: " + (cleanHits.length ? "CÓ" : "không"));
  if (!ok) console.log("FAIL đối chứng âm hỏng — công cụ có thể PASS giả");
  return ok;
}

const files = [];
for (const s of SCOPE) files.push(...listFiles(s).filter((f) => !SKIP[f.base]));

if (process.argv.includes("--self-test")) {
  const ok = selfTest();
  if (!ok) process.exit(1);
}

const bad = run(files);
for (const b of bad) {
  for (const p of b.problems) console.log("FAIL " + b.file + ":" + p.line + " — " + p.why + " | " + p.text);
}
const withWs = files.filter((f) => /new\s+WebSocket\s*\(/.test(fs.readFileSync(f.abs, "utf8")));
const usingShared = withWs.filter((f) => /ws_client/.test(fs.readFileSync(f.abs, "utf8")));
const summary =
  files.length + " file test/tool: " + usingShared.length + "/" + withWs.length +
  " file mở WebSocket dùng chung ws_client, " + bad.length + " file còn mẫu pending-theo-thứ tự";
console.log((bad.length ? "" : "PASS — ") + summary);
process.exit(bad.length ? 1 : 0);
