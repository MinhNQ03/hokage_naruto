// T13v V2 — #119 không bị vỡ: sau khi thoát 1 lần, Lịch sử Đấu trường phải có dòng trận và xem lại được.
const { makeNav } = require("../../screen_nav");
const nav = makeNav("9353", __dirname);
const log = (...a) => console.log(...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const labels = async () => (await nav.ui()).filter((n) => n.type === "label" && (n.text || "").trim()).map((n) => String(n.text).trim());
async function pressText(t, i = 0, wait = 2000, tag) {
  const hits = (await nav.ui(t)).filter((n) => (n.text || "").trim() === t);
  if (!hits[i]) { log("KHÔNG thấy:", t); return null; }
  const r = await nav.press({ x: hits[i].x, y: hits[i].y }, { wait });
  if (tag) await nav.shot("V2_" + tag);
  log("press", t, "→", JSON.stringify({ reaction: r.reaction, cmds: r.cmds.slice(0, 5), toasts: r.toasts, uiChanged: r.uiChanged }));
  return r;
}
(async () => {
  await nav.press({ x: 874, y: 102 }, { wait: 1200 });
  await pressText("VÀO ĐẤU TRƯỜNG", 0, 2500);
  log("PkView:", JSON.stringify((await labels()).slice(-16)));
  await pressText("Lịch sử", 0, 3000, "50_arena_history");
  log("Lịch sử:", JSON.stringify(await labels()));
  const btns = (await nav.buttons()).filter((b) => b.enabled && !b.label);
  log("nút ảnh trên màn Lịch sử:", JSON.stringify(btns.map((b) => [b.x, b.y, b.w, b.h])));
  process.exit(0);
})().catch((e) => { console.error("LỖI", e.message); process.exit(2); });
