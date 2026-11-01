#!/usr/bin/env node
// Canh LOẠI LỖI "test/tool tự dựng tiến trình ở cổng/schema CỐ ĐỊNH" (review T4b điểm 1):
// nhiều job chạy song song trên cùng máy; một test hard-code cổng 88xx/89xx/93xx là job khác (hoặc
// cổng người dùng 8899/8890/8080) bị đụng. Cổng/schema phải suy ra từ MOCK_PORT qua work/tools/ports.js.
//
// Quét MỌI file trong work/tools (trừ node_modules, reports) + work/admin (trừ node_modules, migrations):
//   - số 4 chữ số thuộc 8800–9399 nằm trong MÃ (không phải comment) = ứng viên cổng cứng
//   - hợp lệ: mặc định của MOCK_PORT/ADMIN_PORT/CLIENT_PORT trong biểu thức `process.env.X || NNNN`
//     hoặc `MOCK_PORT:-NNNN`, và danh sách ngoại lệ có lý do dưới đây
//   - tên schema cố định kiểu `"j<N>"`, `"j9b_*"` = FAIL (phải là PORTS.schema(...))
//
//   node work/tools/port_audit.js            # PASS/FAIL, exit 1 khi có cổng/schema cứng
const fs = require("fs");
const path = require("path");

const TOOLS = path.join(__dirname);
const ROOT = path.join(__dirname, "..");
const ADMIN = path.join(ROOT, "admin");
const SELF = path.join(TOOLS, "port_audit.js");

// Ngoại lệ có lý do: file:dòng-regex -> lý do. Giữ ngắn, mỗi dòng phải thật sự không phải cổng dịch vụ.
const ALLOW = [
  { file: "tools/serve_client.js", match: /"127\.0\.0\.1:8899"/, why: "chuỗi địa chỉ 8899 đóng cứng trong client, được THAY bằng MOCK_PORT" },
  { file: "tools/tunnel_gateway.js", match: /\b(8899|8085)\b/, why: "cổng gộp cho tunnel: CỐ Ý trỏ mock người dùng 8899 (người chơi ở mạng khác thử bản web), mặc định 8085" },
  { file: "tools/tests/t9_deploy.sh", match: /-L 8890:127\.0\.0\.1:8890/, why: "kiểm README có đúng lệnh mở admin VPS qua ssh -L (8890 là cổng admin thật trên VPS, không phải cổng test)" },
  { file: "tools/regress_par.sh", match: /REGRESS_BASE_PORT:-\d+/, why: "cổng gốc mặc định của regress song song (mỗi phần +300; xem regress_par.sh)" },
  { file: "tools/playtest_web.sh", match: /"\$MOCK_PORT" = 8899 \]|không dùng 8899/, why: "guard: bản chơi thử không được chạy trên mock người dùng 8899" },
  { file: "tools/regress.sh", match: /MOCK_PORT:-\d+/, why: "mặc định MOCK_PORT của regress" },
  { file: "tools/regress.sh", match: /"\$PORT" = 8899 \]|khác 8899/, why: "guard: CHẶN regress chạy trên mock người dùng 8899 / DB thật" },
  { file: "tools/player.js", match: /\b9333\b/, why: "cổng HTTP mặc định của player.js (argv[2])" },
  { file: "tools/static_client.js", match: /\b(8088|8908)\b/, why: "mặc định cổng client/mock của static_client.js (argv)" },
  { file: "tools/journey/click_mask.sh", match: /\b9333\b/, why: "cổng player.js mặc định (tham số $1)" },
  { file: "tools/journey/click_text.sh", match: /\b9333\b/, why: "cổng player.js mặc định (tham số $1)" },
  { file: "tools/journey/click_map_stage.sh", match: /\b9333\b/, why: "cổng player.js mặc định (tham số $1)" },
  { file: "tools/journey/t4b_tutorial_runs.sh", match: /\b(9336|8908)\b/, why: "tham số mặc định của script chạy tay (MOCK_PORT/player port)" },
  { file: "tools/static_client.js", match: /const FROM = "127\.0\.0\.1:\d+"/, why: "chuỗi CẦN THAY trong client (cổng gốc trong main.js), không phải cổng dịch vụ" },
  { file: "tools/tests/t4b_guide_vars.js", match: /MOCK_PORT=8908/, why: "ví dụ trong comment (đã bị lọc comment)" },
  { file: "tools/tests/t4b_reconnect.js", match: /MOCK_PORT=8908/, why: "ví dụ trong comment" },
  { file: "tools/tests/t4b_signin.js", match: /MOCK_PORT=8908/, why: "ví dụ trong comment" },
];

// Mặc định của biến môi trường (MOCK_PORT/ADMIN_PORT/...) là hợp lệ.
const DEFAULTS = /process\.env\.[A-Z_a-z]*PORT[A-Z_a-z]*\s*\)?\s*\|\|\s*["']?\d{4}|MOCK_PORT:-\d+|\$\{[A-Z_a-z]*PORT:-\d+\}/;
// Chỉ coi là CỔNG khi con số nằm trong ngữ cảnh cổng: biến/tham số có chữ port, hoặc host:port.
const PORT_CONTEXT = /port|PORT|Port/;
const URL_PORT = /(?:127\.0\.0\.1|localhost|0\.0\.0\.0)\s*:\s*["']?\d{4}|:\s*\$\{?\w*[Pp][Oo][Rr][Tt]/;
// Tên schema cố định (j7, j9b_*, j7_migrate_*...) — phải là PORTS.schema(...)
const FIXED_SCHEMA = /(?:schema|SCHEMA|SHOT_SCHEMA|T7A_SCHEMA|T7B_SCHEMA)[A-Za-z_]*\s*[:=]?\s*(?:process\.env\.\w+\s*\|\|\s*)?["'](j\d+[a-z0-9_]*)["']/;

function walk(dir, out) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (["node_modules", "reports", "migrations", ".git"].indexOf(e.name) >= 0) continue;
      walk(p, out);
    } else if (/\.(js|sh|py)$/.test(e.name)) out.push(p);
  }
  return out;
}

function stripComments(line, inBlock) {
  let s = line;
  if (inBlock) {
    const end = s.indexOf("*/");
    if (end < 0) return { code: "", inBlock: true };
    s = s.slice(end + 2);
  }
  s = s.replace(/\/\*.*?\*\//g, " ");
  const block = s.indexOf("/*");
  if (block >= 0) {
    return { code: s.slice(0, block), inBlock: true };
  }
  if (/^\s*(\/\/|#)/.test(s)) return { code: "", inBlock: false };
  return { code: s.replace(/\s\/\/.*$/, " "), inBlock: false };
}

const bad = [];
for (const file of walk(TOOLS, []).concat(walk(ADMIN, []))) {
  if (file === SELF) continue;
  const rel = path.relative(ROOT, file);
  const lines = fs.readFileSync(file, "utf8").split("\n");
  let inBlock = false;
  lines.forEach((line, i) => {
    const r = stripComments(line, inBlock);
    inBlock = r.inBlock;
    const code = r.code;
    if (!code.trim()) return;
    const lens = code.match(/\b(8[89]\d{2}|9[0-3]\d{2})\b/g) || [];
    const isPort = lens.length && (PORT_CONTEXT.test(code) || URL_PORT.test(code));
    const schema = FIXED_SCHEMA.exec(code);
    if (!isPort && !schema) return;
    if (isPort && DEFAULTS.test(code)) return;                           // mặc định của biến môi trường
    const allowed = ALLOW.find((a) => a.file === rel && a.match.test(code));
    if (allowed && !schema) return;                                      // ngoại lệ có lý do
    bad.push(`${rel}:${i + 1}  ${code.trim().slice(0, 120)}` + (schema ? `   [schema cố định "${schema[1]}"]` : "   [cổng cố định]"));
  });
}

console.log(`quét ${walk(TOOLS, []).length + walk(ADMIN, []).length} file trong work/tools + work/admin`);
for (const b of bad) console.log("FAIL " + b);
console.log(bad.length ? `# ${bad.length} cổng/schema cố định — dùng work/tools/ports.js (MOCK_PORT + 100/200 + k, schema t<MOCK_PORT>_*)` : "# PASS (không có cổng/schema cố định)");
process.exit(bad.length ? 1 : 0);
