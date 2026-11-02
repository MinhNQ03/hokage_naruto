// T13v V2 — chuỗi CLICK THẬT cho #126: vào trận Đấu trường → (ép lên cấp đội giữa trận) → ⏸ → "Thoát chiến đấu" ĐÚNG 1 LẦN.
// Trạng thái dựng bằng script (GM console), chỉ hành vi cần kiểm là click thật: "Thoát chiến đấu".
const fs = require("fs");
const path = require("path");
const { makeNav } = require("../../screen_nav");
const OUT = __dirname;
const nav = makeNav("9353", OUT);
const log = (...a) => console.log(...a);

async function labels() {
  return (await nav.ui()).filter((n) => n.type === "label" && (n.text || "").trim()).map((n) => String(n.text).trim());
}
async function pressText(t, i = 0, wait = 2000, tag) {
  const hits = (await nav.ui(t)).filter((n) => (n.text || "").trim() === t);
  if (!hits[i]) { log("KHÔNG thấy nút/nhãn", t, JSON.stringify(hits)); return null; }
  const r = await nav.press({ x: hits[i].x, y: hits[i].y }, { wait });
  if (tag) await nav.shot("V2_" + tag);
  log("press", JSON.stringify(t), "→", JSON.stringify({ reaction: r.reaction, cmds: r.cmds.slice(0, 6), toasts: r.toasts, uiChanged: r.uiChanged }));
  return r;
}
async function buttons() { return await nav.buttons(); }

async function gm(delta) {
  const login = await fetch("http://127.0.0.1:32790/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "gmowner", password: "adminpw123" }) });
  const ck = String(login.headers.get("set-cookie") || "").split(";")[0];
  const r = await fetch("http://127.0.0.1:32790/api/characters/2/adjust", { method: "POST", headers: { "Content-Type": "application/json", Cookie: ck }, body: JSON.stringify(delta) });
  return await r.json();
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  log("== bước 0: PkView ==", JSON.stringify((await labels()).slice(-24)));
  // 1. Xoá thời gian chờ 600 s bằng nút của game ("Chiến lần nữa", 50 KC)
  const clear = await pressText("Chiến lần nữa", 0, 2500, "20_clear_cd");
  log("labels sau xoá chờ:", JSON.stringify((await labels()).filter((t) => /Khiêu chiến|Sau|Chiến/.test(t))));
  // 2. Khiêu chiến → đội hình
  await pressText("Khiêu chiến", 0, 2500, "21_embattle");
  // 3. Bắt đầu trận (nút ảnh chéo kiếm ở góc phải dưới)
  const btns = await buttons();
  const swords = btns.find((b) => b.kind === "menuitem" && !b.label && b.x > 950 && b.y > 520);
  log("nút bắt đầu trận:", JSON.stringify(swords));
  if (swords) await nav.press(swords, { wait: 1500 });
  // 4. "Đội không đủ 5 người, tiếp tục?" → OK
  await pressText("OK", 0, 1200);
  await sleep(1200);
  const w0 = String(await nav.where());
  log("vào trận:", w0.slice(0, 40));
  await nav.shot("V2_22_fight_running");
  // 5. Ép lên cấp đội NGAY trong lúc trận đang chạy (đường GM có sẵn, đang online ⇒ queued + NOTIFY)
  const adj = await gm({ level: 5, reason: "T13v V2 #126: lên cấp đội trong lúc trận Đấu trường đang chạy" });
  log("GM adjust:", JSON.stringify({ mode: adj.mode, level: (adj.character || {}).level, error: adj.error }));
  await sleep(2500);
  const mask = await nav.mask();
  const w1 = String(await nav.where());
  log("sau khi đẩy cấp:", w1.slice(0, 40), "mask=", JSON.stringify(mask));
  log("labels trong trận:", JSON.stringify((await labels()).slice(0, 10)));
  await nav.shot("V2_23_fight_after_levelup");
  // 6. ⏸ rồi "Thoát chiến đấu" ĐÚNG MỘT LẦN
  const pauseBtn = (await buttons()).find((b) => !b.label && b.x < 110 && b.y < 110);
  log("nút tạm dừng:", JSON.stringify(pauseBtn));
  if (pauseBtn) await nav.press(pauseBtn, { wait: 1800 });
  await nav.shot("V2_24_pause_panel");
  log("labels panel tạm dừng:", JSON.stringify(await labels()));
  const exit = await pressText("Thoát chiến đấu", 0, 3500, "25_after_one_exit");
  log("SAU 1 LẦN BẤM: where=", String(await nav.where()).slice(0, 50));
  log("SAU 1 LẦN BẤM: labels=", JSON.stringify(await labels()));
  log("SAU 1 LẦN BẤM: mask=", JSON.stringify(await nav.mask()));
  await sleep(2500);
  await nav.shot("V2_26_after_wait");
  log("sau 2,5 s: where=", String(await nav.where()).slice(0, 50));
  log("sau 2,5 s: labels=", JSON.stringify(await labels()));
  process.exit(0);
})().catch((e) => { console.error("LỖI", e.message); process.exit(2); });
