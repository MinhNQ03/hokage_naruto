// T31/J107 — ảnh + kiểm click THẬT trang Chu kỳ của GM console (kit click, slot $CLICK_SLOT).
//
// Console là trang HTML (không phải canvas cocos), nên "bấm" = bấm nút THẬT trong DOM qua đúng
// cổng /eval của kit (work/tools/player.js) — cùng đường open.js dùng cho màn game, không có CDP riêng.
//   bash work/tools/click/env.sh up $CLICK_SLOT
//   node work/tools/click/scenarios/admin_cycle_shots.js
const path = require("path");
const fs = require("fs");
const lib = require("../lib");

const OUT = path.join(__dirname, "../../reports/T31");
const sleep = lib.sleep;
const ev = (c, code) => lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(code));
const val = async (c, code) => (await ev(c, code)).value;
const shot = (c, name) => lib.shot(c, path.join(OUT, name));

(async () => {
  const c = lib.cfg(process.env.CLICK_SLOT || 1);
  const st = lib.loadState(c.slot);
  const owner = st.owner || { user: "click_owner", pass: "click-owner-pass" };
  fs.mkdirSync(OUT, { recursive: true });
  let fails = 0;
  const check = (name, ok, detail) => {
    if (!ok) fails += 1;
    console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? " — " + detail : ""));
    return ok;
  };

  // 1. đưa tab Chrome sang console GM của slot rồi đăng nhập đúng form của trang
  await val(c, "location.href=" + JSON.stringify("http://127.0.0.1:" + c.admin + "/") + ";'go'");
  await sleep(1800);
  const form = await val(c, "(typeof document!=='undefined'&&!!document.getElementById('loginUser'))?'form':'no'");
  if (!check("mở được trang đăng nhập console", form === "form", String(form))) process.exit(1);
  await val(c, "(function(){var u=document.getElementById('loginUser'),p=document.getElementById('loginPass');" +
    "u.value=" + JSON.stringify(owner.user) + ";p.value=" + JSON.stringify(owner.pass) + ";" +
    "document.getElementById('loginForm').requestSubmit();return 'submit';})()");
  await sleep(2500);
  const logged = await val(c, "!!document.querySelector('#appView:not(.hidden)')");
  if (!check("đăng nhập console (vào được app)", !!logged)) process.exit(1);
  await lib.log(c);   // xoá log 401 của lần tải trang đăng nhập (trước khi đăng nhập)

  // 2. mở THẲNG trang Chu kỳ (hash router của console)
  await val(c, "location.hash='#/cycle';'cycle'");
  await sleep(3000);
  const page = await val(c, "(function(){var b=document.getElementById('cycBox');return b?b.textContent.length:0;})()");
  check("trang Chu kỳ tải xong (có nội dung)", page > 200, "độ dài chữ=" + page);
  check("có nút 'Tạo chuỗi mốc' + danh sách nhóm + lọc đang mở/sắp mở/đã hết",
    !!(await val(c, "!!document.getElementById('cycChainBtn')")) &&
    !!(await val(c, "!!document.getElementById('cycGroups')")) &&
    (await val(c, "[...document.querySelectorAll('#cycGroups [data-cycf]')].map(function(b){return b.textContent}).join('|')"))
      .indexOf("Đang mở") >= 0);
  await shot(c, "cycle_page.png");

  // 3. form chuỗi mốc (một lần nhập ra N sự kiện)
  const opened = await val(c, "(function(){var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return (x.textContent||'').trim().indexOf('Tạo chuỗi mốc')===0})[0];" +
    "if(!b) return 'no-button'; b.click(); return 'clicked';})()");
  check("bấm được nút 'Tạo chuỗi mốc'", opened === "clicked", String(opened));
  await sleep(1800);
  // Chọn loại quà "Vật phẩm" cho dòng đầu để lộ ô TÌM tên không dấu (mặc định là Vàng, không cần chọn).
  await val(c, "(function(){var s=document.querySelector('#chRows .rw-type');if(s){s.value='1';s.dispatchEvent(new Event('change'));}return 'ok';})()");
  await sleep(1200);
  check("form có đủ ô nhập chung + bảng dòng mốc + ô tìm quà không dấu",
    !!(await val(c, "!!document.getElementById('chTitle')")) &&
    !!(await val(c, "!!document.getElementById('chKind')")) &&
    !!(await val(c, "!!document.getElementById('chFrom')")) &&
    !!(await val(c, "!!document.getElementById('chRows')")) &&
    !!(await val(c, "!!document.querySelector('#chRows .rw-q')")));
  // Gõ tên KHÔNG DẤU vào ô tìm rồi chọn một vật phẩm thật (đúng luồng admin).
  await val(c, "(function(){var q=document.querySelector('#chRows .rw-q');if(!q) return 'no';q.value='keo';q.dispatchEvent(new Event('input'));return 'typed';})()");
  await sleep(1400);
  const picked = await val(c, "(function(){var s=document.querySelector('#chRows .rw-item');if(!s) return 'no';" +
    "var o=[].slice.call(s.options).filter(function(x){return Number(x.value)>0})[0];if(!o) return 'empty';" +
    "s.value=o.value;s.dispatchEvent(new Event('change'));return s.options[s.selectedIndex].text;})()");
  check("gõ 'keo' (không dấu) tìm ra vật phẩm thật trong catalog và chọn được", picked !== "no" && picked !== "empty", String(picked));
  await shot(c, "cycle_chain_form.png");

  // 4. xem trước danh sách mốc + quà (tên vật phẩm thật từ catalog admin)
  await val(c, "document.getElementById('chPreviewBtn').click();'preview'");
  await sleep(1800);
  const prevRows = await val(c, "document.querySelectorAll('#chPreview table tbody tr').length");
  const prevText = await val(c, "document.getElementById('chPreview').textContent");
  const pickedName = String(picked || "").split(" · ")[0];
  check("xem trước hiện danh sách mốc + quà (tên vật phẩm thật, không chỉ id)",
    prevRows >= 1 && /×/.test(prevText) && !!pickedName && prevText.indexOf(pickedName) >= 0,
    "số mốc=" + prevRows + " quà=" + pickedName);
  await shot(c, "cycle_preview.png");

  await sleep(400);
  const problems = await lib.log(c);
  check("không lỗi JS trên trang", (problems.events || []).length === 0, JSON.stringify((problems.events || []).slice(0, 3)));
  console.log("ẢNH: " + OUT + "/cycle_page.png · cycle_chain_form.png · cycle_preview.png");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
