// T13v V2 — #126 lần 2: xoá thời gian chờ bằng nút "Làm mới" (50 KC) → Khiêu chiến → trận chạy →
// ép lên cấp đội GIỮA TRẬN → ⏸ → "Thoát chiến đấu" ĐÚNG 1 LẦN → phải ra màn kết quả (không về panel tạm dừng).
const { makeNav } = require("../../screen_nav");
const nav = makeNav("9353", __dirname);
const log = (...a) => console.log(...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const labels = async () => (await nav.ui()).filter((n) => n.type === "label" && (n.text || "").trim()).map((n) => String(n.text).trim());
async function pressText(t, i = 0, wait = 2000, tag) {
  const hits = (await nav.ui(t)).filter((n) => (n.text || "").trim() === t);
  if (!hits[i]) { log("KHÔNG thấy:", t, JSON.stringify(hits)); return null; }
  const r = await nav.press({ x: hits[i].x, y: hits[i].y }, { wait });
  if (tag) await nav.shot("V2_" + tag);
  log("press", t, "→", JSON.stringify({ reaction: r.reaction, cmds: r.cmds.slice(0, 5), toasts: r.toasts, uiChanged: r.uiChanged, at: [hits[i].x, hits[i].y] }));
  return r;
}
async function gm(delta) {
  const login = await fetch("http://127.0.0.1:32790/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "gmowner", password: "adminpw123" }) });
  const ck = String(login.headers.get("set-cookie") || "").split(";")[0];
  const r = await fetch("http://127.0.0.1:32790/api/characters/2/adjust", { method: "POST", headers: { "Content-Type": "application/json", Cookie: ck }, body: JSON.stringify(delta) });
  return await r.json();
}
(async () => {
  log("KC trước:", JSON.stringify((await labels()).filter((t) => /40,100|39,|Chiến lần|Sau/.test(t))));
  // 1. Xoá thời gian chờ 600 s: nút "Làm mới" (50 KC)
  await pressText("Làm mới", 0, 2500, "30_cd_cleared");
  log("sau Làm mới:", JSON.stringify((await labels()).filter((t) => /Chiến lần|Sau|\d,\d|Khiêu/.test(t))));
  // 2. Khiêu chiến
  await pressText("Khiêu chiến", 0, 2500, "31_embattle");
  // 3. nút bắt đầu trận (chéo kiếm góc phải dưới)
  const btns = await nav.buttons();
  const swords = btns.filter((b) => !b.label && b.x > 940 && b.y > 500).sort((a, b) => b.x - a.x)[0];
  log("nút bắt đầu:", JSON.stringify(swords && { x: swords.x, y: swords.y, w: swords.w, h: swords.h }));
  if (swords) await nav.press(swords, { wait: 1600 });
  await pressText("OK", 0, 1200);
  await sleep(2000);
  log("vào trận:", String(await nav.where()).slice(0, 40), JSON.stringify((await labels()).slice(0, 6)));
  await nav.shot("V2_32_fight_running");
  // 4. GM ép lên cấp đội GIỮA TRẬN
  const adj = await gm({ level: 5, reason: "T13v V2 #126: lên cấp đội trong lúc trận Đấu trường đang chạy" });
  log("GM:", JSON.stringify({ mode: adj.mode, level: (adj.character || {}).level }));
  await sleep(2200);
  log("giữa trận sau push: where=", String(await nav.where()).slice(0, 40), "mask=", JSON.stringify(await nav.mask()));
  log("giữa trận labels=", JSON.stringify((await labels()).slice(0, 10)));
  await nav.shot("V2_33_fight_no_popup");
  // 5. ⏸
  const pre = await nav.press({ x: 62, y: 51 }, { wait: 1800 });
  log("⏸ →", JSON.stringify({ reaction: pre.reaction, cmds: pre.cmds, uiChanged: pre.uiChanged }));
  await nav.shot("V2_34_pause");
  log("panel tạm dừng labels=", JSON.stringify(await labels()));
  // 6. "Thoát chiến đấu" ĐÚNG 1 LẦN
  await pressText("Thoát chiến đấu", 0, 4000, "35_after_one_exit");
  log("SAU 1 LẦN: where=", String(await nav.where()).slice(0, 45));
  log("SAU 1 LẦN: labels=", JSON.stringify(await labels()));
  log("SAU 1 LẦN: mask=", JSON.stringify(await nav.mask()));
  await sleep(2000);
  await nav.shot("V2_36_after_wait");
  log("sau 2s: where=", String(await nav.where()).slice(0, 45));
  log("sau 2s: labels=", JSON.stringify(await labels()));
  process.exit(0);
})().catch((e) => { console.error("LỖI", e.message); process.exit(2); });
