// Ghép ảnh từng trang T7b cạnh ảnh mẫu của người dùng (work/tools/reference/admin_ui_ref.png) để so
// trực tiếp, và ghi các khác biệt còn lại (báo cáo T7b, mục "So ảnh mẫu").
//   node work/admin/test/compare_t7b.js
// Cách làm giống compare.js của T7a: HTTP server tạm trong bộ nhớ (127.0.0.1, cổng ngẫu nhiên) phục vụ
// trang ghép ảnh + các PNG trong repo, chụp bằng Chrome headless rồi tắt — không ghi file tạm ra /tmp.
const fs = require("fs");
const http = require("http");
const path = require("path");
const { launch } = require("./_chrome");

const REPORTS = path.join(__dirname, "../../tools/reports/T7b");
const REFERENCE = path.join(__dirname, "../../tools/reference/admin_ui_ref.png");

// ảnh chụp của ta | nhãn | tên file ảnh so sánh | khác biệt còn lại
const PAIRS = [
  ["10_tong-quan.png", "Tổng quan (menu đã bỏ nhãn T7b)", "so-sanh_tong-quan.png",
    "Menu trái đủ 4 nhóm và 12 mục, KHÔNG còn mục mờ/nhãn “T7b”; ô server ghi “Tất cả server” (ảnh mẫu: “Server 1”); " +
    "thêm tên quản trị viên cạnh nút Đăng xuất; nền art game của ảnh mẫu thay bằng gradient tối (không có asset art)."],
  ["11_hop-thu.png", "Hộp thư & Vật phẩm", "so-sanh_hop-thu.png",
    "Trang mới (ảnh mẫu không có): cùng thanh trên + menu trái + thẻ bo góc. Khác: 3 bước (người nhận → nội dung → vật phẩm) " +
    "và bảng “Thư đã gửi” — đặc thù nghiệp vụ."],
  ["12_giftcode.png", "Giftcode", "so-sanh_giftcode.png",
    "Trang mới: form tạo hàng loạt (số mã, tiền tố, giới hạn lượt, hạn, server) + danh sách mã có nút Khoá / Ai đã dùng."],
  ["13_thong-bao.png", "Thông báo", "so-sanh_thong-bao.png",
    "Trang mới: chọn loại (chữ chạy trong làng / bảng thông báo màn đăng nhập), server, thời gian, trạng thái đang hiện."],
  ["14_dong-mo-server.png", "Đóng / mở server", "so-sanh_dong-mo-server.png",
    "Trang mới: bảng 3 server kèm mã trạng thái client (1 mở / 7 bảo trì / 5 đóng) và số người đang online."],
  ["16_nap-va-cac-goi.png", "Nạp & các gói", "so-sanh_nap-va-cac-goi.png",
    "Trang mới: 3 thẻ số (đơn nạp, đã thanh toán, doanh thu ghi nhận) + 19 gói lấy từ config; gói chưa model thì nút Cấp tay bị khoá."],
  ["17_qua-battle-pass.png", "Quà Battle Pass", "so-sanh_qua-battle-pass.png",
    "Trang mới: bảng trạng thái Battle Pass theo nhân vật (cấp, XP, premium, số quà đã nhận, online/offline)."],
  ["18_thiet-lap-gm.png", "Thiết lập GM", "so-sanh_thiet-lap-gm.png",
    "Trang mới: đổi mật khẩu của mình + quản lý tài khoản quản trị (owner) + thông tin môi trường."],
];

function html(pair) {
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
  .legend{margin-top:10px;font-size:10.5px;color:#8ea2b6;line-height:1.5}
  .legend b{color:#c3d1df}
  </style></head><body><div class="wrap">
  <h1>So ảnh: màn ${pair[1]}</h1>
  <p class="sub">Trái: ảnh mẫu người dùng gửi (1024×513). Phải: bản T7b chụp bằng Chrome headless (1440×900).</p>
  <div class="row">
    <div class="col left"><h2>Ảnh mẫu</h2><small>work/tools/reference/admin_ui_ref.png</small>
      <img src="/img/reference" alt="ảnh mẫu"></div>
    <div class="col right"><h2>Bản T7b — ${pair[1]}</h2><small>work/tools/reports/T7b/${pair[0]}</small>
      <img src="/img/shot" alt="bản T7b"></div>
  </div>
  <div class="legend"><b>Khác biệt còn lại:</b> ${pair[3]}</div>
  </div></body></html>`;
}

(async () => {
  let current = PAIRS[0];
  const server = http.createServer((req, res) => {
    if (req.url === "/" || req.url.startsWith("/?")) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(html(current));
    }
    if (req.url === "/img/reference") {
      res.writeHead(200, { "Content-Type": "image/png" });
      return res.end(fs.readFileSync(REFERENCE));
    }
    if (req.url === "/img/shot") {
      res.writeHead(200, { "Content-Type": "image/png" });
      return res.end(fs.readFileSync(path.join(REPORTS, current[0])));
    }
    res.writeHead(404);
    res.end("không có");
  });

  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  const chrome = launch({ width: 1440, height: 780, profile: "/tmp/admin-compare-t7b-" + process.pid });
  try {
    await chrome.attach();
    for (const pair of PAIRS) {
      if (!fs.existsSync(path.join(REPORTS, pair[0]))) {
        console.log("bỏ qua (chưa có ảnh chụp): " + pair[0]);
        continue;
      }
      current = pair;
      await chrome.goto("http://127.0.0.1:" + port + "/");
      await chrome.waitFor("Array.from(document.images).every(i => i.complete && i.naturalWidth > 0)", "hai ảnh tải xong");
      await new Promise((r) => setTimeout(r, 250));
      await chrome.shot(path.join(REPORTS, pair[2]));
    }
  } catch (e) {
    console.error("LỖI ghép ảnh: " + e.message);
    process.exitCode = 1;
  } finally {
    chrome.close();
    server.close();
  }
})();
