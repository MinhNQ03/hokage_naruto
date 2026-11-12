// T161 — trang "Nạp qua ảnh CK": tách nội dung + số tiền từ text OCR ảnh chuyển khoản.
// Chạy: node work/tools/tests/t161_ck_parse.js            (thuần Node, không cần DB/server)
// OCR thật (tuỳ chọn): TESSERACT_JS=/tmp/j161node/node_modules/tesseract.js node work/tools/tests/t161_ck_parse.js
const path = require("path");
const fs = require("fs");
const os = require("os");
const { execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "../..");
const PUB = path.join(ROOT, "admin/public");
const { parseCk } = require(path.join(PUB, "ck_parse.js"));

let fail = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fail += 1; };
const same = (got, want) => JSON.stringify(got) === JSON.stringify(want);
const S = (s) => JSON.stringify(s).replace(/\\n/g, "\\n");

// ---- 1. parseCk với chuỗi mẫu (≥ 8) ----
const EXIM = "Eximbank — SAO KÊ\n200,000 VND\nNội dung   NR25 Linh1902 s1\n" +
  "Mã giao dịch AB920818\n12/11/2026 19:44\nSố TK 03581502901 | TPB";
const CASES = [
  [EXIM, { content: "NR25 Linh1902 S1", amount: 200000 }, "Eximbank: 200,000 VND + 'Nội dung NR25 Linh1902 s1'"],
  ["+100.000 VND", { content: null, amount: 100000 }, "'+100.000 VND'"],
  ["Số tiền: 50 000 đ", { content: null, amount: 50000 }, "'Số tiền: 50 000 đ'"],
  ["NR 7 abc_12 5 2", { content: "NR7 abc_12 S2", amount: null }, "S đọc thành 5: 'NR 7 abc_12 5 2' ⇒ S2"],
  ["N R 25  Linh1902 5 1", { content: "NR25 Linh1902 S1", amount: null }, "OCR tách chữ: 'N R 25 ... 5 1'"],
  ["NR25 Linh1902 $1\nSố tiền 200.000 VND", { content: "NR25 Linh1902 S1", amount: 200000 }, "S đọc thành $: 'NR25 Linh1902 $1'"],
  ["không có mẫu nào trong ảnh này", { content: null, amount: null }, "không có mẫu ⇒ content null"],
  ["Số tài khoản 03581502901 chuyển 300.000 lúc 12/11/2026 19:44", { content: null, amount: 300000 }, "số TK 11 chữ số không bị lấy làm tiền; ngày giờ bị bỏ"],
  ["TK nhận 012345678901234\nSố tiền: 1.250.000 VND\nMã GD AB920818 12/11/2026 19:44", { content: null, amount: 1250000 }, "TK + mã GD + ngày giờ bị bỏ ⇒ 1.250.000"],
  ["Số tiền 45.000.000 VND   Phí 5.000 VND", { content: null, amount: 45000000 }, "nhiều số trên dòng VND ⇒ lấy số đứng trước VND"],
];
for (const [src, want, label] of CASES) {
  const got = parseCk(src);
  check(same(got, want), label + " ⇒ " + JSON.stringify(got) + (same(got, want) ? "" : " (mong " + JSON.stringify(want) + " từ " + S(src) + ")"));
}
check(parseCk("").content === null && parseCk("").amount === null, "chuỗi rỗng ⇒ {content:null, amount:null}");

// ---- 2. Kiểm tĩnh: index.html + CSP + vendor ----
const html = fs.readFileSync(path.join(PUB, "index.html"), "utf8");
check(/<script src="ck_parse\.js"><\/script>/.test(html), "index.html nạp ck_parse.js");
check(/<script src="vendor\/tesseract\/tesseract\.min\.js"><\/script>/.test(html), "index.html nạp vendor/tesseract/tesseract.min.js (local, không CDN)");
check(html.indexOf("vendor/tesseract/tesseract.min.js") < html.indexOf('src="rechargephoto.js"'), "script OCR + ck_parse đứng trước rechargephoto.js");

const serverJs = fs.readFileSync(path.join(ROOT, "admin/server.js"), "utf8");
const csp = (/(["'])Content-Security-Policy\1\s*:\s*([\s\S]{0,500}?)\n\s*\};/.exec(serverJs) || [])[2] || "";
check(/script-src 'self' 'wasm-unsafe-eval'/.test(serverJs), "CSP có script-src 'self' 'wasm-unsafe-eval'");
check(/worker-src 'self' blob:/.test(serverJs), "CSP có worker-src 'self' blob:");
check(/connect-src 'self'/.test(serverJs), "CSP có connect-src 'self'");
check(!/(^|[^-])'unsafe-eval'/.test(serverJs), "CSP KHÔNG thêm 'unsafe-eval' (chỉ wasm-unsafe-eval)");
check(/object-src 'none'/.test(serverJs) && /frame-ancestors 'none'/.test(serverJs), "CSP giữ nguyên object-src/frame-ancestors");
check(csp.length > 0 && /default-src 'self'/.test(csp), "chuỗi CSP đọc được, vẫn có default-src 'self'");

const VENDOR = path.join(PUB, "vendor/tesseract");
const need = ["tesseract.min.js", "worker.min.js", "tesseract-core-lstm.wasm.js", "eng.traineddata.gz", "README.txt"];
for (const f of need) check(fs.existsSync(path.join(VENDOR, f)), "vendor có " + f);
let bytes = 0;
for (const f of fs.readdirSync(VENDOR)) bytes += fs.statSync(path.join(VENDOR, f)).size;
const mb = bytes / 1024 / 1024;
check(mb <= 15, "tổng vendor/tesseract " + mb.toFixed(1) + " MB ≤ 15 MB");
const readme = fs.readFileSync(path.join(VENDOR, "README.txt"), "utf8");
check(/5\.1\.1/.test(readme) && /Apache-2\.0/.test(readme) && /tessdata_fast/.test(readme), "README ghi nguồn + phiên bản + giấy phép Apache-2.0");
check(/corePath: RP_OCR_BASE/.test(fs.readFileSync(path.join(PUB, "rechargephoto.js"), "utf8")), "rechargephoto.js trỏ workerPath/corePath/langPath vào vendor/tesseract");

// ---- 3. OCR thật bằng Node (tuỳ chọn, SKIP nếu thiếu python3+PIL hoặc tesseract.js) ----
(async () => {
  let png = null;
  try {
    png = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "t161-")), "ck.png");
    execFileSync("python3", ["-c",
      "from PIL import Image, ImageDraw, ImageFont\n" +
      "img = Image.new('RGB', (1100, 320), 'white')\n" +
      "d = ImageDraw.Draw(img)\n" +
      "f = ImageFont.truetype('DejaVuSans.ttf', 46)\n" +
      "d.text((30, 40), '200,000 VND', fill='black', font=f)\n" +
      "d.text((30, 160), 'Noi dung NR25 Linh1902 s1', fill='black', font=f)\n" +
      "img.save('" + png + "')"], { stdio: "pipe" });
  } catch (e) {
    console.log("SKIP  OCR thật: không tạo được ảnh mẫu bằng python3+PIL (" + String(e.message).split("\n")[0] + ")");
    return done();
  }
  let T = null;
  for (const p of [process.env.TESSERACT_JS, "tesseract.js"].filter(Boolean)) {
    try { T = require(p); break; } catch (e) { /* thử tiếp */ }
  }
  if (!T) { console.log("SKIP  OCR thật: thiếu tesseract.js trong Node (đặt TESSERACT_JS=<đường dẫn module> để chạy)"); return done(); }
  let worker = null;
  try {
    worker = await T.createWorker("eng", 1, { langPath: VENDOR, cacheMethod: "none", gzip: true });
    const { data } = await worker.recognize(png);
    const got = parseCk(data.text || "");
    check(got.content === "NR25 Linh1902 S1", "OCR thật: content " + JSON.stringify(got.content) + " (text đọc: " + S(String(data.text || "").trim()).slice(0, 120) + ")");
    check(got.amount === 200000, "OCR thật: amount " + JSON.stringify(got.amount));
  } catch (e) {
    check(false, "OCR thật lỗi: " + String(e.message).split("\n")[0]);
  } finally {
    if (worker) try { await worker.terminate(); } catch (e) { /* bỏ qua */ }
  }
  done();
})();

function done() {
  console.log(fail ? "KẾT QUẢ: " + fail + " FAIL" : "KẾT QUẢ: tất cả PASS");
  process.exit(fail ? 1 : 0);
}
