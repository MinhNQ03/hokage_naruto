// Ghép ảnh chụp từng trang cạnh ảnh mẫu của người dùng (work/tools/reference/admin_ui_ref.png) để
// Claude so trực tiếp, và ghi lại các khác biệt còn lại (báo cáo T7a, mục "So ảnh mẫu").
//   node work/admin/test/compare.js
// Cách làm: dựng một HTTP server tạm trong bộ nhớ (127.0.0.1, cổng ngẫu nhiên) phục vụ trang ghép
// ảnh + các file PNG trong repo, chụp bằng Chrome headless rồi tắt — không ghi file tạm nào ra /tmp.
const fs = require("fs");
const http = require("http");
const path = require("path");
const { launch } = require("./_chrome");

const REPORTS = path.join(__dirname, "../../tools/reports/T7a");
const REFERENCE = path.join(__dirname, "../../tools/reference/admin_ui_ref.png");

// ảnh chụp của ta | nhãn | tên file ảnh so sánh
const PAIRS = [
  ["02_tong-quan.png", "Tổng quan", "so-sanh_tong-quan.png"],
  ["03_tai-khoan.png", "Tài khoản", "so-sanh_tai-khoan.png"],
  ["04_tien-va-the-luc.png", "Tiền & Thể lực", "so-sanh_tien-va-the-luc.png"],
  ["05_lich-su-ledger.png", "Lịch sử — ledger", "so-sanh_lich-su-ledger.png"],
  ["06_lich-su-nhat-ky-gm.png", "Lịch sử — Nhật ký GM", "so-sanh_lich-su-nhat-ky-gm.png"],
];

function html(shot, label) {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><style>
  *{box-sizing:border-box}body{margin:0;background:#070c12;color:#e7eef6;
    font:13px/1.4 "Segoe UI",Roboto,Arial,sans-serif}
  .wrap{padding:14px 16px}
  h1{margin:0 0 3px;font-size:15px}
  p.sub{margin:0 0 12px;font-size:11px;color:#8ea2b6}
  .row{display:flex;gap:16px;align-items:flex-start}
  .col{background:#0f1a24;border:1px solid #22313f;border-radius:8px;padding:10px}
  .col h2{margin:0 0 3px;font-size:11.5px;font-weight:700;color:#f0a53c;text-transform:uppercase;letter-spacing:.06em}
  .col small{display:block;margin:0 0 8px;font-size:10px;color:#7d93a8}
  .col.left{width:552px}.col.right{width:836px}
  img{display:block;width:100%;border-radius:5px;border:1px solid #1b2836}
  .legend{margin-top:10px;font-size:10.5px;color:#8ea2b6}
  .legend b{color:#c3d1df}
  </style></head><body><div class="wrap">
  <h1>So ảnh: màn ${label}</h1>
  <p class="sub">Trái: ảnh mẫu người dùng gửi (1024×513). Phải: bản T7a chụp bằng Chrome headless (1440×900).</p>
  <div class="row">
    <div class="col left"><h2>Ảnh mẫu</h2><small>work/tools/reference/admin_ui_ref.png</small>
      <img src="/img/reference" alt="ảnh mẫu"></div>
    <div class="col right"><h2>Bản T7a — ${label}</h2><small>work/tools/reports/T7a/${shot}</small>
      <img src="/img/shot" alt="bản T7a"></div>
  </div>
  <div class="legend"><b>Khác biệt có chủ ý:</b> ô chọn server ghi "Tất cả server" (ảnh mẫu: "Server 1");
    thêm tên quản trị viên cạnh nút Đăng xuất; 4 mục menu T7b hiện mờ + nhãn "T7b"; nền art game mờ ở ảnh
    mẫu được thay bằng gradient tối vì bản này không có asset art.</div>
  </div></body></html>`;
}

(async () => {
  const shotPath = path.join(REPORTS, process.env.SHOT_FILE || PAIRS[0][0]);
  let current = { shot: PAIRS[0][0], label: PAIRS[0][1] };

  const server = http.createServer((req, res) => {
    if (req.url === "/" || req.url.startsWith("/?")) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(html(current.shot, current.label));
    }
    if (req.url === "/img/reference") {
      res.writeHead(200, { "Content-Type": "image/png" });
      return res.end(fs.readFileSync(REFERENCE));
    }
    if (req.url === "/img/shot") {
      res.writeHead(200, { "Content-Type": "image/png" });
      return res.end(fs.readFileSync(path.join(REPORTS, current.shot)));
    }
    res.writeHead(404);
    res.end("không có");
  });

  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  const chrome = launch({ width: 1440, height: 780, profile: "/tmp/admin-compare-chrome-" + process.pid });
  try {
    await chrome.attach();
    for (const [shot, label, out] of PAIRS) {
      const file = path.join(REPORTS, shot);
      if (!fs.existsSync(file)) {
        console.log("bỏ qua (chưa có ảnh chụp): " + shot);
        continue;
      }
      current = { shot, label };
      await chrome.goto("http://127.0.0.1:" + port + "/");
      await chrome.waitFor("Array.from(document.images).every(i => i.complete && i.naturalWidth > 0)", "hai ảnh tải xong");
      await new Promise((r) => setTimeout(r, 250));
      await chrome.shot(path.join(REPORTS, out));
    }
  } catch (e) {
    console.error("LỖI ghép ảnh: " + e.message);
    process.exitCode = 1;
  } finally {
    chrome.close();
    server.close();
  }
})();
