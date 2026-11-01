// T12k — chơi thật bằng click: mở Shop (từ toà nhà trên màn làng) → bấm "Làm mới" → chụp ảnh trước/sau
// và đọc danh sách hàng đang hiện trên màn (nhãn trong /ui) để so với shop khác.
//   node work/tools/t12k_click.js <port player> <tên shop trên màn làng> <thư mục ảnh> [tiền tố ảnh]
// Chỉ dùng /ui, /click, /shot, /log của player.js — không gọi JS của game để hành động.
const path = require("path");
const { makeNav, wait } = require("./screen_nav");
const PORTS = require("./ports");

// Cổng Chrome/player.js: cổng riêng của job, suy ra từ MOCK_PORT (work/tools/ports.js) — không hard-code
// cổng nào (port_audit). Truyền tay: node t12k_click.js <port> ...
const PORT = process.argv[2] || String(PORTS.mockPort(61, "T12K_PLAYER_PORT"));
const SHOP_LABEL = process.argv[3] || "Shop Lục Đạo";
const DIR = path.resolve(process.argv[4] || path.join(__dirname, "reports", "T12k"));
const PREFIX = process.argv[5] || "shot";
const nav = makeNav(PORT, DIR);

const CLOSE_X = [951, 66];

async function closeWhatever() {
  for (let i = 0; i < 6; i++) {
    const ui = await nav.ui();
    // Tiêu đề popup là nhãn bitmap (font ảnh) nên /ui không đọc được chữ; nhận theo câu bên trong.
    const hasPopup = ui.some((n) => n.type === "label" && /Tháng này đã điểm danh|Hướng dẫn/.test(n.text || ""));
    if (!hasPopup) return;
    await nav.click(CLOSE_X[0], CLOSE_X[1]);
    await wait(1500);
  }
}

// Nhãn các món đang bán trên màn shop (mỗi ô một nhãn tên + giá).
async function rowLabels() {
  const ui = await nav.ui();
  const out = [];
  for (const n of ui) {
    if (n.type !== "label") continue;
    if (/^(Làm mới|Ninja|Thần bí|Lục Đạo|Đấu trường|Chiến trường|Bang hội|Bóng tối|Liên server)/.test(n.text || "")) continue;
    out.push(n.text + "@" + Math.round(n.x) + "," + Math.round(n.y));
  }
  return out;
}

(async () => {
  await closeWhatever();
  const atHome = await nav.atHome();
  console.log("ở màn làng:", atHome);
  // Cuộn màn làng tới khi thấy toà nhà cần mở.
  let hit = (await nav.ui(SHOP_LABEL)).find((n) => n.type === "label" && (n.text || "").indexOf(SHOP_LABEL) >= 0);
  const find = async () => (await nav.ui(SHOP_LABEL)).find((n) => n.type === "label" && (n.text || "").indexOf(SHOP_LABEL) >= 0);
  for (let i = 0; i < 8 && !hit; i++) {   // quét sang phải (kéo nội dung sang trái)
    await nav.get("/drag?x1=900&y1=450&x2=300&y2=450");
    await wait(900);
    hit = await find();
  }
  for (let i = 0; i < 16 && !hit; i++) {  // rồi quét ngược lại sang trái
    await nav.get("/drag?x1=300&y1=450&x2=950&y2=450");
    await wait(900);
    hit = await find();
  }
  if (!hit) { console.log("KHÔNG thấy toà nhà", SHOP_LABEL); process.exit(2); }
  // Nhãn toà nhà nằm CÁCH tâm toà nhà một khoảng khác nhau (Lục Đạo: 110 px, toà thường: 38 px), nên
  // bấm thử vài độ lệch cho tới khi màn đổi (mở được shop).
  const opened = async () => (await nav.ui()).some((n) => n.type === "label" && /Làm mới/.test(n.text || ""));
  const sig0 = await nav.sig();
  for (const dy of [38, 110, 150, 70]) {
    await nav.click(hit.x, hit.y - dy);
    await wait(2200);
    if (await opened()) { console.log("mở shop bằng độ lệch", dy); break; }
    if ((await nav.sig()) !== sig0) { console.log("màn đổi (không thấy nút Làm mới) với độ lệch", dy); break; }
  }
  await nav.shot(PREFIX + "_1_mo-shop.png");
  const labels1 = (await nav.ui()).filter((n) => n.type === "label" && n.text.trim()).map((n) => n.text);
  console.log("nhãn màn shop:", JSON.stringify(labels1));
  const rows1 = await rowLabels();
  console.log("hàng trước khi làm mới:", JSON.stringify(rows1));
  const refresh = (await nav.ui()).find((n) => n.type === "label" && /Làm mới|làm mới/.test(n.text || ""));
  if (!refresh) { console.log("KHÔNG thấy nút Làm mới"); process.exit(3); }
  console.log("bấm Làm mới tại", refresh.x, refresh.y);
  await nav.click(refresh.x, refresh.y);
  await wait(1200);
  await nav.shot(PREFIX + "_2_hop-thoai.png");
  const confirm = (await nav.ui()).find((n) => n.type === "label" && /^(Đồng ý|Xác nhận|OK|Có)$/.test((n.text || "").trim()));
  console.log("nút xác nhận:", confirm ? confirm.text + "@" + confirm.x + "," + confirm.y : "không có");
  if (confirm) { await nav.click(confirm.x, confirm.y); await wait(2500); }
  await nav.shot(PREFIX + "_3_sau-khi-lam-moi.png");
  const rows2 = await rowLabels();
  console.log("hàng sau khi làm mới:", JSON.stringify(rows2));
  const taken = await nav.take();
  console.log("toasts:", JSON.stringify(taken.toasts), "lỗi listener:", taken.listener.count);
  console.log("KẾT LUẬN đổi hàng:", JSON.stringify(rows1) !== JSON.stringify(rows2));
  process.exit(0);
})().catch((e) => { console.error("LỖI", e); process.exit(1); });
