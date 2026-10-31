// T3q9 "chữ/phông/màu": quét TỰ ĐỘNG mọi màn qua /ui + /eval (chỉ ĐỌC) để tìm
//   1. text chứa undefined / NaN / null / [object / Infinity  (field server thiếu hoặc ghép chuỗi sai)
//   2. label dùng phông BITMAP (.fnt chỉ có 14 ký tự số) mà lại hiện chữ có dấu -> mất chữ/phông sai
//   3. label TRÀN khung cha (bbox vượt khung thật của cha) và label vượt mép màn hình
//   4. label ĐÈ label (2 nhãn cùng hiện, chồng nhau quá 25% diện tích nhỏ hơn)
// Kèm ảnh từng màn để người review nhìn lại.
//
//   node work/tools/t3q9_text_scan.js --player=9338 --out=work/tools/reports/T3q89/text.json \
//        --shots=work/tools/reports/T3q89/text_shots [--screens=all|main|"Cốt Truyện,..."]
const fs = require("fs");
const path = require("path");
const { makeNav, wait, HOME_SCREENS, openFromHome } = require("./screen_nav");

const arg = (n, d) => {
  const hit = process.argv.find((a) => a.startsWith("--" + n + "="));
  return hit ? hit.split("=").slice(1).join("=") : d;
};
const PLAYER = arg("player", "9338");
const OUT = path.resolve(arg("out", path.join(__dirname, "reports", "T3q89", "text.json")));
const SHOTS = path.resolve(arg("shots", path.join(__dirname, "reports", "T3q89", "text_shots")));
const nav = makeNav(PLAYER, SHOTS);

const { AUDIT, OVERLAP_ALL } = require("./ui_text_audit");

(async () => {
  const where = String(await nav.where());
  if (!/MainScene/i.test(where)) { console.error("KHÔNG ở màn làng (thấy: " + where + ")"); process.exit(2); }
  const report = { at: new Date().toISOString(), screens: [] };
  const screens = [{ name: "main" }];
  const only = arg("screens", "all");
  const want = only === "all" ? HOME_SCREENS : only.split(",").map((s) => s.trim()).filter(Boolean);
  for (const name of want) screens.push({ name, from: "main" });

  for (const s of screens) {
    if (s.from) {
      const open = await openFromHome(nav, s.name);
      if (!open.ok) {
        console.error(`[${s.name}] ${open.why}`);
        report.screens.push({ name: s.name, opened: false, why: open.why });
        await nav.backHome();
        continue;
      }
    }
    const data = await nav.ev(AUDIT);
    const overlaps = ((await nav.ev(OVERLAP_ALL)) || []).filter((o) => !(o.a === o.b && o.at[0] === o.at[2] && o.at[1] === o.at[3]));
    const png = await nav.shot("screen_" + s.name.replace(/[^A-Za-z0-9]+/g, "_"));
    const rows = { name: s.name, where: await nav.where(), shot: png, overlaps, ...data };
    report.screens.push(rows);
    const bad = (data.bad || []).length, font = (data.font || []).length, ovf = (data.overflow || []).length,
      out2 = (data.outside || []).length;
    console.error(`[${s.name}] labels=${data.labels} undefined/NaN=${bad} phông-bitmap-sai=${font} tràn-khung=${ovf} ngoài-màn=${out2} đè=${overlaps.length}`);
    for (const x of (data.bad || [])) console.error("   TEXT XẤU  " + JSON.stringify(x));
    for (const x of (data.font || [])) console.error("   PHÔNG     " + JSON.stringify(x));
    for (const x of (data.overflow || [])) console.error("   TRÀN      " + JSON.stringify(x));
    for (const x of overlaps) console.error("   ĐÈ        " + JSON.stringify(x));
    if (s.from) await nav.backHome();
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
  const tot = report.screens.reduce((a, s) => a + ((s.bad || []).length + (s.font || []).length + (s.overflow || []).length + (s.overlaps || []).length), 0);
  console.error(`\nTỔNG vi phạm chữ/phông: ${tot} trên ${report.screens.length} màn`);
  process.exit(0);
})().catch((e) => { console.error("LỖI CHẠY:", (e && e.stack) || e); process.exit(2); });
