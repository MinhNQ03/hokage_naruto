// Chạy tutorial người chơi mới (guide 0 → hết) bằng CLICK THẬT qua player.js (Chrome ở cổng riêng).
// Dùng cho #105: mỗi bước phải bấm được đúng chỗ hướng dẫn chỉ; nếu một lớp mask bỏ rơi còn trên màn
// thì mọi click đều bị nuốt và script dừng ở bước đó (exit 1).
//
//   node work/tools/journey/tutorial_click.js --player=9336 --shots=work/tools/reports/T4b/run1
//   (tuỳ chọn --acc=<tài khoản> --pass=123456 --max=400)
//
// Nguyên tắc: KHÔNG gọi JS của game để hành động (chỉ /ui, /eval đọc toạ độ mask, /click, /type).
const fs = require("fs");
const path = require("path");

const arg = (name, def) => {
  const hit = process.argv.find((a) => a.startsWith("--" + name + "="));
  return hit ? hit.split("=").slice(1).join("=") : def;
};
const PLAYER = `http://127.0.0.1:${arg("player", "9336")}`;
const ACC = arg("acc", "");
const PASS = arg("pass", "123456");
const MAX = Number(arg("max", "400"));
// --signup: tạo tài khoản MỚI qua form đăng ký (mỗi lần chạy một tài khoản, để tái hiện #105 nhiều lần).
const SIGNUP = process.argv.indexOf("--signup") >= 0;
// --stop-guide=N: dừng (PASS) khi guide đã tới bước N — dùng cho phần đã sửa xong (vd 8 sau #105).
const STOP_GUIDE = Number(arg("stop-guide", "12"));
const SHOTS = path.resolve(arg("shots", path.join(__dirname, "..", "reports", "T4b", "tutorial")));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(p) {
  const r = await fetch(PLAYER + p);
  const t = await r.text();
  try {
    return JSON.parse(t);
  } catch (e) {
    return { error: t };
  }
}
const ui = async () => (await get("/ui")).nodes || [];
const log = async () => await get("/log");
const click = async (x, y) => {
  await get(`/click?x=${Math.round(x)}&y=${Math.round(y)}`);
};
const shot = async (name) => {
  fs.mkdirSync(SHOTS, { recursive: true });
  await get(`/shot?path=${encodeURIComponent(path.join(SHOTS, name + ".png"))}`);
};

// Toạ độ CSS của tâm cửa sổ mask trên cùng + bước guide hiện tại (chỉ ĐỌC).
const MASK_JS = `(function(){var s=cc.director.getRunningScene();if(!s)return "{}";
var ms=[];function walk(n){if(!n)return;
if(n._window&&n._window.width>0&&n.isVisible&&n.isVisible()){var w=n._window;
var cv=document.getElementById("gameCanvas"),vp=cc.view.getViewPortRect(),sx=cc.view.getScaleX(),sy=cc.view.getScaleY();
var cx=w.x+w.width/2,cy=w.y+w.height/2;var px=cx*sx+vp.x,py=cv.height-(cy*sy+vp.y);
var r=cv.getBoundingClientRect();
ms.push({x:Math.round(r.left+px*r.width/cv.width),y:Math.round(r.top+py*r.height/cv.height),text:n._text||"",w:w.width,h:w.height});}
var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)walk(ch[i]);}
walk(s);return JSON.stringify({masks:ms,step:(typeof GameGuideStep!=="undefined"?GameGuideStep:-1),fight:(typeof FightScene!=="undefined"&&s instanceof FightScene),scene:(s.className||"")});})()`;
async function state() {
  const r = await get("/eval?js=" + encodeURIComponent(MASK_JS));
  try {
    return JSON.parse(r.value);
  } catch (e) {
    return { masks: [], step: -1, scene: "", fight: false };
  }
}

// Nút Auto của màn trận là ảnh (không có label) — toạ độ CSS 1136x661.
const FIGHT_AUTO = [1038, 566];
// Nút thoát (mũi tên phải) của màn kết quả: FightEndView đặt ở (WINSIZE.width-150, 150).
const FIGHT_EXIT = [981, 506];
// Intro truyện tranh: nút "Bỏ qua" (góc trên phải) và nút "..." sang trang — cả hai là ẢNH, /ui
// không có chữ. Tài khoản mới luôn đi qua đoạn này trước khi vào làng.
const INTRO_SKIP = [1053, 41];
const INTRO_NEXT = [877, 533];

const byText = (nodes, t) => nodes.find((n) => n.text && n.text.indexOf(t) >= 0 && n.type !== "editbox");
// Thứ tự ưu tiên: cái nào người chơi thật cũng bấm để đi tiếp.
const PRIORITY = [
  "Lập tức đăng nhập",
  "Vào game",
  "Bỏ qua",
  "Nhảy qua",
  "Tự động",
  "Nhận",
  "Chiến đấu",
  "Đánh",
  "OK",
  "Tiếp",
  "Xác nhận"
];

async function main() {
  let lastText = "";
  let idle = 0;
  let step = -1;
  let blank = 0;
  for (let i = 0; i < MAX; i++) {
    const st = await state();
    step = st.step;
    if (st.masks.length) {
      await click(st.masks[0].x, st.masks[0].y);
      console.log(`[${i}] click mask "${st.masks[0].text}" (${st.masks[0].x},${st.masks[0].y}) step=${st.step}`);
      await sleep(2200);
      idle = 0;
      continue;
    }
    if (st.fight) {
      // Màn kết quả (trong FightScene) có nhãn "Dữ liệu" → thoát bằng nút mũi tên phải ở góc dưới.
      const fn = await ui();
      if (fn.some((n) => n.text === "Dữ liệu")) {
        await click(FIGHT_EXIT[0], FIGHT_EXIT[1]);
        console.log(`[${i}] màn kết quả: bấm thoát`);
        await sleep(4000);
      } else {
        // Trận đang chạy: bật Auto (ảnh, không có chữ trong /ui) rồi chờ trận kết thúc.
        await click(FIGHT_AUTO[0], FIGHT_AUTO[1]);
        console.log(`[${i}] trận: bấm Auto`);
        await sleep(5000);
      }
      idle = 0;
      continue;
    }
    const nodes = await ui();
    const texts = nodes.filter((n) => n.text).map((n) => n.text);
    const sig = texts.join("|").slice(0, 300);
    let done = false;
    // Đăng ký tài khoản MỚI (--signup): ưu tiên trước mọi nút khác, không bấm 'Lập tức đăng nhập'.
    if (SIGNUP && !done) {
      const boxes = nodes.filter((n) => n.type === "editbox");
      if (boxes.length >= 3) {
        // Form đăng ký: điền tài khoản + mật khẩu + xác nhận, rồi bấm OK.
        const vals = [ACC, PASS, PASS];
        for (let k = 0; k < 3; k++) {
          await click(boxes[k].x, boxes[k].y);
          await get("/key?seq=ctrl+a,Backspace");
          await get("/type?text=" + encodeURIComponent(vals[k]));
          await sleep(300);
        }
        const ok = byText(nodes, "OK");
        if (ok) await click(ok.x, ok.y);
        console.log(`[${i}] đăng ký tài khoản ${ACC}`);
        done = true;
      } else if (byText(nodes, "Đăng ký")) {
        const b = byText(nodes, "Đăng ký");
        await click(b.x, b.y);
        console.log(`[${i}] mở form đăng ký`);
        done = true;
      }
    }
    const prio = SIGNUP ? PRIORITY.filter((x) => x !== "Lập tức đăng nhập") : PRIORITY;
    for (const p of prio) {
      const n = byText(nodes, p);
      if (n) {
        await click(n.x, n.y);
        console.log(`[${i}] click "${p}" ở (${n.x},${n.y}) step=${st.step}`);
        done = true;
        break;
      }
    }
    if (!done) {
      // Hộp thoại truyện (FightDialog): bấm vào chính câu thoại để sang câu tiếp — không có nút chữ.
      const dlg = nodes.filter((n) => n.type === "label" && n.text && n.y >= 450 && n.x > 150 && n.x < 1000).pop();
      if (dlg && dlg.text.length > 12) {
        await click(dlg.x, dlg.y);
        console.log(`[${i}] hộp thoại: bấm "${dlg.text.slice(0, 24)}…"`);
        done = true;
      }
    }
    if (!done && nodes.filter((n) => n.text).length <= 2) {
      // Màn intro (0–2 label, không nút chữ): bấm "..." sang trang, cách quãng bấm "Bỏ qua".
      blank++;
      await click(blank % 4 === 1 ? INTRO_SKIP[0] : INTRO_NEXT[0], blank % 4 === 1 ? INTRO_SKIP[1] : INTRO_NEXT[1]);
      console.log(`[${i}] intro: bấm ${blank % 4 === 1 ? "Bỏ qua" : "..."} (lần ${blank})`);
      done = true;
    }
    if (!done) {
      // Không có mask, không có nút quen: đăng nhập (điền tài khoản nếu trống) hoặc bấm giữa màn hình.
      const box = nodes.find((n) => n.type === "editbox");
      if (box && ACC) {
        await click(box.x, box.y);
        await get("/key?seq=ctrl+a,Backspace");
        await get("/type?text=" + encodeURIComponent(ACC));
        console.log(`[${i}] điền tài khoản ${ACC}`);
        await sleep(600);
        const nick = (await ui()).filter((n) => n.type === "editbox");
        if (nick[1]) {
          await click(nick[1].x, nick[1].y);
          await get("/type?text=" + PASS);
        }
        done = true;
      }
    }
    await sleep(1800);
    if (sig === lastText) idle++;
    else idle = 0;
    lastText = sig;
    if (idle >= 20) {
      await shot("stuck");
      const lg = await log();
      console.log("DỪNG: 12 vòng không đổi màn hình. step=" + step + " log=" + JSON.stringify(lg).slice(0, 400));
      process.exit(1);
    }
    if (step >= STOP_GUIDE) {
      console.log("XONG: guide step = " + step + " (đích " + STOP_GUIDE + ")");
      await shot("done");
      process.exit(0);
    }
  }
  await shot("maxiter");
  console.log("DỪNG: hết " + MAX + " vòng, step=" + step);
  process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
