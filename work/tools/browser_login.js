// Đăng nhập lại bằng CLICK THẬT trên player.js (Chrome đã chạy sẵn) và đưa về màn làng: dùng khi cần
// trạng thái sạch để quét UI (T3q8 nút chết, T3q9 chữ/phông) mà không phải làm tay từng bước.
//   node work/tools/browser_login.js --player=9338 --acc=<tài khoản> [--pass=123456] [--server=1] \
//        [--reload=1] [--shots=work/tools/reports/T3q8]
// Chỉ dùng /ui, /click, /type, /key, /shot. Không gọi JS của game để hành động.
const path = require("path");
const { makeNav, wait } = require("./screen_nav");

const arg = (n, d) => {
  const hit = process.argv.find((a) => a.startsWith("--" + n + "="));
  return hit ? hit.split("=").slice(1).join("=") : d;
};
const PLAYER = arg("player", "9338");
const ACC = arg("acc", "");
const PASS = arg("pass", "123456");
const SERVER = arg("server", "1");
const SHOTS = path.resolve(arg("shots", path.join(__dirname, "reports", "T3q8")));

(async () => {
  const nav = makeNav(PLAYER, SHOTS);
  if (arg("reload", "1") === "1") {
    await nav.get("/reload");
    await wait(3000);
    let ready = false;
    for (let i = 0; i < 90; i++) {
      const ui = await nav.ui().catch(() => []);
      if (ui.some((n) => n.type === "editbox")) { ready = true; break; }
      await wait(2000);
    }
    if (!ready) { console.error("client không tải xong"); process.exit(1); }
  }
  if (await nav.atHome()) { console.error("đã ở màn làng"); process.exit(0); }
  await nav.hook();
  const boxes = (await nav.ui()).filter((n) => n.type === "editbox");
  if (boxes.length >= 2 && ACC) {
    await nav.click(boxes[0].x, boxes[0].y);
    await nav.key("ctrl+a,Backspace");
    await nav.get("/type?text=" + encodeURIComponent(ACC));
    await nav.click(boxes[1].x, boxes[1].y);
    await nav.key("ctrl+a,Backspace");
    await nav.get("/type?text=" + encodeURIComponent(PASS));
    await wait(400);
    const btn = (await nav.ui("Lập tức đăng nhập"))[0];
    if (!btn) { console.error("không thấy nút Đăng nhập"); process.exit(1); }
    await nav.click(btn.x, btn.y);
    await wait(6000);
  }
  // chọn server: hàng "Đổi server" mở danh sách -> chọn đúng server -> "Vào game"
  for (let i = 0; i < 12; i++) {
    const all = await nav.ui();
    const go = all.find((n) => n.type === "label" && n.text === "Vào game");
    const inList = all.some((n) => n.type === "label" && /^Server \d+-\d+$/.test(n.text));
    if (inList) {
      const pick = all.find((n) => n.type === "label" && new RegExp("^S" + SERVER + " ").test(n.text));
      if (pick) await nav.click(pick.x, pick.y);
      await wait(1200);
      continue;
    }
    if (go) { await nav.click(go.x, go.y); await wait(9000); break; }
    const row = all.find((n) => n.type === "label" && n.text === "Đổi server");
    if (row) { await nav.click(row.x, row.y); await wait(1500); continue; }
    await wait(1500);
  }
  for (let i = 0; i < 24; i++) {
    if (await nav.atHome()) break;
    const skip = (await nav.ui("Bỏ qua"))[0] || (await nav.ui("OK"))[0] || (await nav.ui("Nhận"))[0];
    if (skip) await nav.click(skip.x, skip.y);
    else await nav.click(877, 533);
    await wait(2500);
  }
  for (const _ of [0, 1, 2]) { const ok = (await nav.ui("OK"))[0]; if (!ok) break; await nav.click(ok.x, ok.y); await wait(1200); }
  const home = await nav.atHome();
  console.error((home ? "PASS" : "FAIL") + " về màn làng — " + (await nav.where()));
  await nav.shot("after_login");
  process.exit(home ? 0 : 1);
})().catch((e) => { console.error("LỖI CHẠY:", (e && e.stack) || e); process.exit(2); });
