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

  const bam = async (btn, nhan, file, before, file2) => {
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
    // J117: màn đích là BẢNG MỐC CẤP (CrossPKMainView/CrossShadowMainView) — dấu hiệu đúng là các thẻ
    // "Lv:a~b" + 3 nút Quy tắc/Bảng XH/Lịch sử. Trước J117 màn này TRỐNG (3 nhãn) vì reply thiếu `data`.
    const cards = lb.filter((t) => /^Lv:\d+~\d+$/.test(t));
    result.check(nhan + ": màn đích đã vẽ thẻ mốc cấp (Lv:a~b) + Quy tắc/Bảng XH/Lịch sử",
      cards.length >= 3 && lb.filter((t) => /^(Quy tắc|Bảng XH|Lịch sử)$/i.test(t)).length >= 3,
      cards.length + " thẻ mốc cấp");
    const log1 = await lib.log(c);
    result.check(nhan + ": 0 lỗi listener khi dựng bảng mốc cấp (EventDispatcher._listenerErrorCount)",
      !Number(log1.listenerErrorCount) && !(log1.listenerErrors || []).length,
      "count=" + log1.listenerErrorCount + " " + (log1.listenerErrors || []).join(" | "));
    result.check(nhan + ": KHÔNG có câu 'không có trong bản test local'",
      !toasts.some((t) => /không có trong bản test local/i.test(t)), toasts.join(" | "));
    result.image(await lib.shot(c, path.join(shots, file)));
    // Bấm THẬT nút "vào" của thẻ mốc cấp ĐÚNG cấp nhân vật ⇒ màn chiến (CrossPkView/CrossShadowView)
    // phải có khung đội hình + nút Khiêu chiến với TÀI KHOẢN MỚI (chưa từng đặt đội hình Liên server).
    const myLv = Number((S.acc && S.acc.lv) || 70);
    const inRange = (t) => {
      const m = /^Lv:(\d+)~(\d+)$/.exec(t);
      return m && myLv >= Number(m[1]) && myLv <= Number(m[2]);
    };
    const lvNode = (await lib.findNodes(c, "Lv:"))
      .filter((n) => n.type === "label" && inRange(String(n.text || ""))).sort((a, b) => b.y - a.y)[0];
    const joinBtn = lvNode ? (await nav.buttons()).filter((b) => b.w > 0 && b.h > 0 && b.enabled !== false &&
      Math.abs(b.x - lvNode.x) <= 6).sort((a, b) => b.y - a.y)[0] : null;
    result.check(nhan + ": tìm được nút vào của thẻ mốc cấp đang mở", !!joinBtn,
      lvNode ? "thẻ " + lvNode.text + " x=" + Math.round(lvNode.x) : "không thấy thẻ Lv:");
    if (joinBtn) {
      const r2 = await nav.press({ x: joinBtn.x, y: joinBtn.y }, { wait: 5000 });
      const lb2 = await common.labels(c);
      const show = lb2.filter((t) => /Khiêu chiến|Điều chỉnh|Đội hình|Đội \d/i.test(t)).join(",");
      result.check(nhan + ": màn chiến có nút 'Khiêu chiến' (tài khoản mới, chưa đặt đội)",
        lb2.some((t) => /^Khiêu chiến$/i.test(t)), show || lb2.slice(0, 24).join(","));
      result.check(nhan + ": có khung đội hình để chọn ninja (Điều chỉnh/Đội hình/Đội N)",
        lb2.some((t) => /Điều chỉnh|Đội hình|Đội \d/i.test(t)), show || lb2.slice(0, 24).join(","));
      const tt = txt(r2.toasts);
      result.check(nhan + ": KHÔNG có toast 'Có lỗi khi hiển thị dữ liệu' ở màn chiến",
        !tt.some((t) => /Có lỗi khi hiển thị dữ liệu/i.test(t)), tt.join(" | "));
      const log2 = await lib.log(c);
      result.check(nhan + ": 0 lỗi listener ở màn chiến (tài khoản mới)",
        !Number(log2.listenerErrorCount) && !(log2.listenerErrors || []).length,
        "count=" + log2.listenerErrorCount + " " + (log2.listenerErrors || []).join(" | "));
      result.image(await lib.shot(c, path.join(shots, file2 || file)));
    }
  };

  const before = await common.labels(c);
  await bam(btns[0], "1v1", "gate_1v1.png", before, "new_1v1.png");
  await openMod.closeAll(c, { max: 12 });
  const open2 = await moBangChon();
  if (!open2.ok) { result.check("mở lại bảng CHỌN chế độ cho 7v7", false, String(open2.why)); result.summary(); process.exit(1); }
  const btns2 = await modeButtons();
  if (btns2.length < 2) { result.check("bảng chọn còn đủ nút cho 7v7", false, btns2.map((b) => b.label).join(",")); result.summary(); process.exit(1); }
  const before2 = await common.labels(c);
  await bam(btns2[1], "7v7", "gate_7v7.png", before2, "new_7v7.png");

  await openMod.closeAll(c, { max: 12 });
  const sum = result.summary();
  process.exit(sum.fail ? 1 : 0);
})().catch(async (e) => {
  console.log("LỖI KỊCH BẢN: " + (e && (e.stack || e.message)));
  process.exit(1);
});
