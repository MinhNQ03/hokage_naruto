// T3q8 "nút chết": liệt kê TỰ ĐỘNG mọi node bấm được của từng màn (ccui.Button, cc.MenuItem*, node có
// touch listener), bấm THẬT từng nút bằng chuột ở toạ độ của nó rồi phân loại phản ứng:
//   cmd            → gửi lệnh WS (server có trả lời hay không là việc của stuck_audit)
//   toast          → hiện thông báo lý do (chưa mở / thiếu tiền / ...)
//   ui             → màn hình đổi (mở màn, mở popup, đổi tab, đổi số)
//   listener-error → client bắt lỗi listener (loại "văng game" T3q1) => KHÔNG phải phản ứng tốt
//   dead           → không lệnh, không toast, không đổi gì => NÚT CHẾT
//
//   node work/tools/t3q8_button_sweep.js --player=9338 --out=reports/T3q89/sweep.json \
//        --shots=reports/T3q89/shots [--budget=200] [--depth=2] [--screens=all|main|"Thư,Cốt Truyện"]
//
// Nguyên tắc: chỉ bấm bằng /click thật; /eval chỉ để ĐỌC (liệt kê nút, chữ ký màn) + cài bộ đếm ghi lại.
const fs = require("fs");
const path = require("path");
const { makeNav, wait, HOME_SCREENS, openFromHome } = require("./screen_nav");

const arg = (n, d) => {
  const hit = process.argv.find((a) => a.startsWith("--" + n + "="));
  return hit ? hit.split("=").slice(1).join("=") : d;
};
const PLAYER = arg("player", "9338");
const OUT = path.resolve(arg("out", path.join(__dirname, "reports", "T3q89", "sweep.json")));
const SHOTS = path.resolve(arg("shots", path.join(__dirname, "reports", "T3q89", "shots")));
const BUDGET = Number(arg("budget", "220"));
const MAXDEPTH = Number(arg("depth", "2"));
const SCREENS = arg("screens", "main");
const WAIT = Number(arg("wait", "1200"));
// Mặc định KHÔNG quét tiếp màn vừa mở (mỗi nút đúng 1 lần, mở ra thì đóng lại) để bảng kết quả
// sạch, không bị cộng dồn nhiều màn. Muốn quét sâu: --recurse=1.
const RECURSE = arg("recurse", "0") === "1";
// Lệnh nền (nhịp tim 5 s một lần) không phải phản ứng của nút bấm.
const NOISE = new Set(["Time"]);
// Nút ảnh đóng màn (game chỉ có ảnh, /ui không đọc ra chữ): X góc phải trên, mũi tên góc trái trên...
const CLOSE_SPOTS = [[1023, 37], [1088, 37], [48, 40], [1064, 36], [1092, 331]];

const nav = makeNav(PLAYER, SHOTS);
// Số lớp con của scene: mở/đóng một màn (layer) là con số này đổi; đây là mốc "đã về màn cũ chưa".
const KIDS = `(function(){ var s = cc.director.getRunningScene(); if (!s) return -1;
  var n = 0, ch = s.getChildren(); for (var i = 0; i < ch.length; i++) if (ch[i].isVisible && ch[i].isVisible()) n++;
  return n; })()`;
const kids = async () => Number(await nav.ev(KIDS));

(async () => {
  await nav.hook();
  if (!(await nav.atHome())) {
    console.error("KHÔNG ở màn làng (" + (await nav.where()) + ") — đăng nhập/vào game trước rồi chạy lại");
    process.exit(2);
  }
  const homeKids = await kids();
  let budget = BUDGET;
  const rows = [];
  const screens = [];

  // Đóng màn đang mở cho tới khi số lớp con trở lại `base`.
  async function closeTo(base, what) {
    for (let i = 0; i < 6; i++) {
      if ((await kids()) <= base) return true;
      const btns = await nav.buttons();
      const close = btns.find((b) => b.enabled && /^(Đóng|Quay lại|Trở về|Trở lại|Hủy|Huỷ|Xong|Đóng lại)$/.test((b.label || "").trim()));
      if (close) { await nav.click(close.x, close.y); await wait(900); continue; }
      const spot = CLOSE_SPOTS[i % CLOSE_SPOTS.length];
      await nav.click(spot[0], spot[1]);
      await wait(900);
    }
    const ok = (await kids()) <= base;
    if (!ok) console.error(`  ! không đóng được màn "${what}" (kids ${await kids()} > ${base})`);
    return ok;
  }

  async function sweep(name, base, depth) {
    if (depth > MAXDEPTH + 1 || budget <= 0) return;
    const mk = await nav.mask();
    if (mk && mk.mask) {
      // MaskLayer của hướng dẫn NUỐT mọi cú bấm: báo DEAD ở đây là báo oan.
      console.error(`\n[${name}] BỎ QUA: màn đang có mask hướng dẫn ("${mk.text}") — backend/bộ điều khiển phải bấm theo mask trước`);
      screens.push({ screen: name, depth, buttons: 0, skipped: "tutorial-mask", maskText: mk.text });
      return;
    }
    const btns = await nav.buttons();
    screens.push({ screen: name, depth, buttons: btns.length, where: await nav.where() });
    console.error(`\n[${name}] ${btns.length} nút (depth ${depth}, ngân sách ${budget})`);
    const done = new Set();
    for (const b of btns) {
      if (budget <= 0) { console.error("  hết ngân sách"); return; }
      if (done.has(b.uid)) continue;
      done.add(b.uid);
      // danh sách nút có thể cũ sau khi màn đổi: đọc lại, tìm nút cùng toạ độ
      const fresh = await nav.buttons();
      const cur = fresh.find((x) => Math.abs(x.x - b.x) <= 3 && Math.abs(x.y - b.y) <= 3) || b;
      budget--;
      const kBefore = await kids();
      const res = await nav.press(cur, { wait: WAIT });
      const cmds = res.cmds.filter((c) => !NOISE.has(c));
      const noise = res.cmds.filter((c) => NOISE.has(c));
      const reaction = res.listenerDelta > 0 ? "listener-error" : cmds.length ? "cmd" : res.toasts.length ? "toast" : res.uiChanged ? "ui" : "dead";
      const row = { screen: name, depth, label: cur.label || "(" + cur.kind + ")", kind: cur.kind, x: cur.x, y: cur.y,
        w: cur.w, h: cur.h, enabled: cur.enabled, reaction, cmds, noise, toasts: res.toasts,
        uiChanged: res.uiChanged, listenerDelta: res.listenerDelta, listenerItems: res.listenerItems, top: cur.top };
      if (reaction === "dead") {
        row.overlay = ((await nav.under(cur.x, cur.y)) || []).slice(-4);
        row.shot = await nav.shot("dead_" + screens.length + "_" + rows.length);
      }
      rows.push(row);
      console.error(`  ${reaction.toUpperCase().padEnd(14)} ${(cur.label || "(" + cur.kind + ")").slice(0, 26).padEnd(28)} @${cur.x},${cur.y}` +
        (cmds.length ? " cmd=" + cmds.join("|") : "") + (res.toasts.length ? " toast=" + res.toasts.join("|").slice(0, 50) : "") +
        (res.listenerDelta ? " LISTENER+" + res.listenerDelta + " " + (res.listenerItems[0] || "").slice(0, 60) : "") +
        (noise.length ? " (+" + noise.length + " nhịp tim)" : ""));
      const kAfter = await kids();
      if (RECURSE && depth <= MAXDEPTH && kAfter > kBefore) {
        // vừa mở màn/popup mới -> quét tiếp rồi đóng lại
        const sub = name + " > " + (cur.label || cur.kind).slice(0, 18);
        await sweep(sub, kAfter, depth + 1);
        await closeTo(kBefore, sub);
        if ((await kids()) <= base) continue;
      }
      if ((await kids()) !== kBefore) await closeTo(kBefore, cur.label || cur.kind);
    }
  }

  await sweep("main", homeKids, 1);

  const only = SCREENS;
  if (only === "main") { /* chỉ màn làng */ }
  else {
    const want = only === "all" ? HOME_SCREENS : only.split(",").map((x) => x.trim()).filter(Boolean);
    for (const name of want) {
      if (budget <= 0) break;
      await closeTo(homeKids, "về làng");
      const kBefore = await kids();
      const open = await openFromHome(nav, name);
      if (!open.ok) { console.error(`\n[${name}] ${open.why}`); continue; }
      const b = { label: name, kind: "building", x: open.at.x, y: open.at.y, w: 0, h: 0, enabled: true };
      const res = { cmds: [], toasts: [], uiChanged: true, listenerDelta: 0, listenerItems: [] };
      const cmds = res.cmds.filter((c) => !NOISE.has(c));
      const reaction = res.listenerDelta > 0 ? "listener-error" : cmds.length ? "cmd" : res.toasts.length ? "toast" : res.uiChanged ? "ui" : "dead";
      rows.push({ screen: "main", depth: 1, label: b.label, kind: b.kind, x: b.x, y: b.y, w: b.w, h: b.h,
        enabled: b.enabled, reaction, cmds, toasts: res.toasts, uiChanged: res.uiChanged,
        listenerDelta: res.listenerDelta, listenerItems: res.listenerItems, top: b.top, opens: name });
      console.error(`\n[MỞ ${name}] ${reaction} ${cmds.join("|")} ${res.toasts.join("|").slice(0, 60)} ${res.listenerItems.join("|").slice(0, 80)}`);
      const kAfter = await kids();
      if (kAfter > kBefore) {
        await wait(1500);
        await sweep(name, kAfter, 2);
        await closeTo(kBefore, name);
      }
    }
    await closeTo(homeKids, "về làng");
  }

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const dead = rows.filter((r) => r.reaction === "dead");
  fs.writeFileSync(OUT, JSON.stringify({ player: PLAYER, at: new Date().toISOString(), where: await nav.where(),
    screens, total: rows.length, dead: dead.length, listenerErrors: rows.filter((r) => r.listenerDelta).length, rows }, null, 1));
  console.error(`\nTỔNG: ${rows.length} lần bấm, ${dead.length} NÚT CHẾT, ${rows.filter((r) => r.listenerDelta).length} lỗi listener`);
  for (const d of dead) {
    console.error(`  DEAD ${d.screen} | ${d.label} | ${d.kind} @${d.x},${d.y}` +
      (d.top && !d.top.same ? " | nút khác trên cùng: " + d.top.kind : "") +
      (d.overlay && d.overlay.length ? " | chồng: " + d.overlay.map((o) => o.cls + "(op" + o.op + (o.touch ? ",touch" : "") + ")").join(",") : ""));
  }
  process.exit(dead.length || rows.some((r) => r.listenerDelta) ? 1 : 0);
})().catch((e) => { console.error("LỖI CHẠY:", (e && e.stack) || e); process.exit(2); });
