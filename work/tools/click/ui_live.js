#!/usr/bin/env node
'use strict';
// UI LIVE — vòng sửa giao diện tính bằng GIÂY: nạp lại code JS vừa sửa VÀO TRANG ĐANG CHẠY (không reload,
// không đăng nhập lại, không fixture), mở màn, chụp JPG nhỏ. Dùng cho mọi việc UI/icon/ảnh mới.
// Yêu cầu: slot click đã `env.sh up <slot>` + đã vào làng một lần (open.js --screen home).
//
//   node work/tools/click/ui_live.js --slot 2 --file src/MainScene.js --from "var LeaderboardView" --to "(function(){" \
//        --open "new LeaderboardView()" --shot /tmp/x.jpg
//   node work/tools/click/ui_live.js --slot 2 --run "LB_TAB('power')" --shot /tmp/y.jpg     # chỉ bấm/chạy JS rồi chụp
//   node work/tools/click/ui_live.js --slot 2 --close --shot /tmp/v.jpg                     # đóng màn đã mở, chụp làng
//
// --file   đường dẫn TƯƠNG ĐỐI thư mục client (trang tự tải bản mới nhất, chống cache) rồi eval ở phạm vi toàn cục
//          ⇒ `var X = BaseLayer.extend(...)` được định nghĩa lại. --from/--to: chỉ eval ĐOẠN giữa 2 chuỗi mốc
//          (tránh chạy lại cả file lớn như MainScene.js). Ảnh mới trong res/: cc.textureCache.removeTextureForKey
//          tự làm cho mọi ảnh nêu ở --reimg (phẩy) để thấy ảnh vừa dựng lại.
// --open   biểu thức JS trả về node ⇒ gỡ bản cũ (tag 77001) rồi addChild vào scene đang chạy, z 9999.
// --run    JS tuỳ ý chạy sau khi mở (vd bấm tab). --wait ms (mặc định 800) trước khi chụp.
// --shot   .jpg ⇒ JPEG chất lượng 60, thu 0.6 (≈ 25–40 KB, rẻ token khi đọc ảnh); .png ⇒ ảnh gốc.
// In 1 dòng JSON: {ok, evalError, openError, runError, listenerErrors, shot}.
const http = require('http');
const A = process.argv.slice(2), opt = {};
for (let i = 0; i < A.length; i++) if (A[i].startsWith('--')) { const k = A[i].slice(2); opt[k] = (A[i + 1] && !A[i + 1].startsWith('--')) ? A[++i] : true; }
const slot = Number(opt.slot || process.env.CLICK_SLOT || 1), PLAYER = 30000 + 100 * slot + 2;
const get = (p) => new Promise((res, rej) => http.get({ host: '127.0.0.1', port: PLAYER, path: p }, (r) => {
  let b = ''; r.on('data', (c) => (b += c)); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { res({ raw: b }); } });
}).on('error', rej));
// Bọc try/catch trong trang ⇒ lỗi trả về ĐỦ thông điệp + dòng (player /eval chỉ báo "Uncaught").
const ev = async (js) => {
  const r = await get('/eval?js=' + encodeURIComponent('(function(){try{return {v:(' + js + ')};}catch(e){return {e:String(e&&e.message||e)+" @ "+String(e&&e.stack||"").split("\\n").slice(1,3).join(" | ")};}})()'));
  const v = r.value || {};
  return { value: v.v, error: v.e || r.error || null };
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const out = { ok: true };
  // Khoá cache texture có thể là URL đầy đủ ⇒ xoá mọi khoá KẾT THÚC bằng đường dẫn đã nêu (T165: xoá theo khoá
  // ngắn không ăn ⇒ màn vẫn vẽ ảnh cũ) — xoá CẢ cc.textureCache lẫn cc.loader.cache (còn 1 lớp là vẫn ảnh cũ). In số khoá đã xoá để biết chắc.
  if (opt.reimg) { const r = await ev('(function(){var L=' + JSON.stringify(String(opt.reimg).split(',')) + ',tc=cc.textureCache,n=0,hit=function(k){var q=k.split("?")[0];for(var i=0;i<L.length;i++)if(q.slice(-L[i].length)===L[i])return true;return false;};Object.keys(tc._textures||{}).forEach(function(k){if(hit(k)){tc.removeTextureForKey(k);n++;}});Object.keys(cc.loader.cache||{}).forEach(function(k){if(hit(k)){cc.loader.release(k);n++;}});return n;})()'); out.reimg = r.value; }
  if (opt.file) {
    const r = await ev(`(function(){var x=new XMLHttpRequest();x.open('GET',${JSON.stringify(opt.file)}+'?t='+Date.now(),false);x.send();
      var s=x.responseText,f=${JSON.stringify(opt.from || '')},t=${JSON.stringify(opt.to || '')};
      if(f){var a=s.indexOf(f);if(a<0)throw new Error('không thấy --from');s=s.slice(a);}
      if(t){var b=s.indexOf(t,1);if(b<0)throw new Error('không thấy --to');s=s.slice(0,b);}
      (0,eval)(s);return s.length;})()`);
    out.evalBytes = r.value; out.evalError = r.error;
  }
  if (opt.close || opt.open) await ev('(function(){var s=cc.director.getRunningScene(),o=s.getChildByTag(77001);if(o)o.removeFromParent();})()');
  if (opt.open) {
    const r = await ev(`(function(){var n=(${opt.open});n.setTag(77001);cc.director.getRunningScene().addChild(n,9999);return 1;})()`);
    out.openError = r.error;
  }
  await sleep(Number(opt.wait) || 800);
  if (opt.run) { const r = await ev(String(opt.run)); out.runError = r.error; out.run = r.value; await sleep(Number(opt.wait) || 800); }
  const lg = await get('/log'); out.listenerErrors = lg.listenerErrors || []; out.toasts = lg.toasts || [];
  if (opt.shot) {
    const jpg = /\.jpe?g$/i.test(opt.shot);
    await get('/shot?path=' + encodeURIComponent(opt.shot) + (jpg ? '&fmt=jpeg&quality=60&scale=0.6' : ''));
    out.shot = opt.shot;
  }
  out.ok = !out.evalError && !out.openError && !out.runError && !out.listenerErrors.length;
  console.log(JSON.stringify(out));
  process.exit(out.ok ? 0 : 1);
})().catch((e) => { console.log(JSON.stringify({ ok: false, error: e.message })); process.exit(2); });
