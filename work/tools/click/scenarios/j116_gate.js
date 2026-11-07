// T28d (J116) — CLICK THẬT CỔNG vào Liên server: mở bảng CHỌN chế độ (`CrossBattleChoose` — đúng màn
// vùng chạm CROSS_SHADOW ở làng mở ra, MainScene.js:839 → `goCossShadow`), rồi bấm "Chuyển đến" của 1v1
// và 7v7. Cổng CrossServerStatus (client chặn ở Netty.js:390-404 khi enabled !== true) phải cho qua ⇒
// màn mở, KHÔNG có toast "không có trong bản test local".
//
//   bash work/tools/click/env.sh up 68
//   node work/tools/click/scenarios/j116_gate.js --slot 68 --shots work/tools/reports/T28d
const path = require("path");
const lib = require("../lib");
const openMod = require("../open");
const common = require("./common");

const HERO_15 = "10010,10020,10030,10040,10050,10060,10070,10080,10090,10100,10110,10120,10130,10140,10150";
const txt = (list) => (list || []).map((x) => String((x && (x.text || x.label)) || x || ""));

(async () => {
  const S = await common.prepare({ name: "j116_gate", fixture: { lv: 70, heroes: HERO_15 } });
  const { c, shots, result } = S;
  const nav = lib.nav(c);
  await openMod.closeAll(c, { max: 12 });

  // Bấm THẬT nút "Chuyển đến" của 1v1 (trái) / 7v7 (giữa) — client tự gửi CrossServerStatus trước khi mở màn.
  const modeButtons = async () => {
    const list = (await nav.buttons()).filter((b) => /chuyển đến/i.test(String(b.label || "")) &&
      b.enabled !== false && b.w > 0 && b.h > 0).sort((a, b) => a.x - b.x);
    return list;
  };
  const moBangChon = async () => openMod.open(c, "crossChoose", {});
  const open1 = await moBangChon();
  result.check("mở bảng CHỌN chế độ Liên server (CrossBattleChoose qua goCossShadow)",
    open1.ok, open1.how + (open1.why ? " — " + open1.why : ""));
  if (!open1.ok) { result.summary(); process.exit(1); }
  const btns = await modeButtons();
  result.check("bảng chọn có đủ nút 'Chuyển đến' cho 1v1 / 7v7 / boss", btns.length >= 3, btns.map((b) => Math.round(b.x)).join(","));
  if (btns.length < 3) { result.summary(); process.exit(1); }

  const bam = async (btn, nhan, file, before) => {
    const r = await nav.press({ x: btn.x, y: btn.y }, { wait: 4500 });
    const cmds = txt(r.cmds);
    const toasts = txt(r.toasts);
    result.check(nhan + ": client GỬI CrossServerStatus (đi qua cổng Netty.withCrossAccess)",
      cmds.some((t) => /CrossServerStatus/i.test(t)), cmds.join(","));
    // Bảng CHỌN chế độ tự đóng (onClose) CHỈ khi onOpen được gọi — tức cổng đã cho qua; màn đích thêm
    // bộ nhãn riêng ("Quy tắc"/"Bảng XH"/"Lịch sử") nên số nhãn tăng.
    const lb = await common.labels(c);
    result.check(nhan + ": bảng chọn đã đóng ⇒ cổng CHO QUA (không màn nào bị chặn)",
      !lb.some((t) => /chuyển đến/i.test(t)) && lb.length > before.length, "nhãn " + before.length + " → " + lb.length);
    result.check(nhan + ": màn đích đã vẽ (Quy tắc/Bảng XH/Lịch sử)",
      lb.filter((t) => /^(Quy tắc|Bảng XH|Lịch sử)$/i.test(t)).length >= 6, lb.filter((t) => /^(Quy tắc|Bảng XH|Lịch sử)$/i.test(t)).length + " nhãn màn");
    result.check(nhan + ": KHÔNG có câu 'không có trong bản test local'",
      !toasts.some((t) => /không có trong bản test local/i.test(t)), toasts.join(" | "));
    const img = await lib.shot(c, path.join(shots, file));
    result.image(img);
  };

  const before = await common.labels(c);
  await bam(btns[0], "1v1", "gate_1v1.png", before);
  await openMod.closeAll(c, { max: 12 });
  const open2 = await moBangChon();
  if (!open2.ok) { result.check("mở lại bảng CHỌN chế độ cho 7v7", false, String(open2.why)); result.summary(); process.exit(1); }
  const btns2 = await modeButtons();
  if (btns2.length < 2) { result.check("bảng chọn còn đủ nút cho 7v7", false, btns2.map((b) => b.label).join(",")); result.summary(); process.exit(1); }
  const before2 = await common.labels(c);
  await bam(btns2[1], "7v7", "gate_7v7.png", before2);

  await openMod.closeAll(c, { max: 12 });
  const sum = result.summary();
  process.exit(sum.fail ? 1 : 0);
})().catch(async (e) => {
  console.log("LỖI KỊCH BẢN: " + (e && (e.stack || e.message)));
  process.exit(1);
});
