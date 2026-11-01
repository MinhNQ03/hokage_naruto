// T13v V2 — #126 lần 3: bám đúng cửa sổ 3 giây của trận (đội 1 ninja) — ép lên cấp NGAY khi trận vừa vào,
// bấm ⏸ rồi "Thoát chiến đấu" ĐÚNG 1 LẦN khi trận CÒN ĐANG CHẠY để xem có ra màn kết quả hay không.
const { makeNav } = require("../../screen_nav");
const nav = makeNav("9353", __dirname);
const log = (...a) => console.log(...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const labels = async () => (await nav.ui()).filter((n) => n.type === "label" && (n.text || "").trim()).map((n) => String(n.text).trim());
async function pressText(t, i = 0, wait = 1500, tag) {
  const hits = (await nav.ui(t)).filter((n) => (n.text || "").trim() === t);
  if (!hits[i]) { log("KHÔNG thấy:", t); return null; }
  const r = await nav.press({ x: hits[i].x, y: hits[i].y }, { wait });
  if (tag) await nav.shot("V2_" + tag);
  log("press", t, "→", JSON.stringify({ reaction: r.reaction, cmds: r.cmds.slice(0, 5), toasts: r.toasts, uiChanged: r.uiChanged }));
  return r;
}
async function gm(delta) {
  const login = await fetch("http://127.0.0.1:32790/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "gmowner", password: "adminpw123" }) });
  const ck = String(login.headers.get("set-cookie") || "").split(";")[0];
  const r = await fetch("http://127.0.0.1:32790/api/characters/2/adjust", { method: "POST", headers: { "Content-Type": "application/json", Cookie: ck }, body: JSON.stringify(delta) });
  return await r.json();
}
(async () => {
  await nav.press({ x: 874, y: 102 }, { wait: 1200 });        // đóng popup Thăng cấp của lần trước
  await pressText("VÀO ĐẤU TRƯỜNG", 0, 2500);
  await pressText("Làm mới", 0, 2200, "40_cd_cleared2");
  await pressText("Khiêu chiến", 0, 2200);
  await nav.press({ x: 1003, y: 575 }, { wait: 1400 });        // nút bắt đầu trận
  await pressText("OK", 0, 900);
  // NGAY khi vào cảnh trận: ép lên cấp (đường GM) rồi ⏸ + thoát 1 lần, tất cả trong ~2 s
  const adj = await gm({ level: 5, reason: "T13v V2 #126 lần 3: lên cấp đội giữa trận rồi thoát 1 lần" });
  log("GM:", JSON.stringify({ mode: adj.mode, level: (adj.character || {}).level }));
  await sleep(700);
  log("trong trận:", String(await nav.where()).slice(0, 35), "mask=", JSON.stringify(await nav.mask()), JSON.stringify((await labels()).slice(0, 6)));
  await nav.shot("V2_41_fight_running");
  await nav.press({ x: 62, y: 51 }, { wait: 1100 });          // ⏸
  log("panel tạm dừng:", JSON.stringify(await labels()));
  await nav.shot("V2_42_pause");
  await nav.press({ x: 342, y: 321 }, { wait: 1200 });        // "Thoát chiến đấu" — MỘT lần
  await nav.shot("V2_43_after_one_exit");
  log("SAU 1 LẦN (1,2 s):", String(await nav.where()).slice(0, 40), JSON.stringify(await labels()));
  await sleep(2500);
  await nav.shot("V2_44_after_wait");
  log("SAU 1 LẦN (3,7 s):", String(await nav.where()).slice(0, 40), JSON.stringify(await labels()));
  log("mask:", JSON.stringify(await nav.mask()));
  process.exit(0);
})().catch((e) => { console.error("LỖI", e.message); process.exit(2); });
