// J393 — nút Sửa mật mã trong Cài đặt (web). Mở Cài đặt như người chơi (AboardView → SettingsView), tìm nút theo nhãn,
// bấm nút (callback thật), nhập mật khẩu vào ô EditBox, bấm Xác nhận; kiểm toast thành công, localStorage/Cache
// có mật khẩu mới + sessionKey mới, signin mật khẩu cũ bị từ chối, mật khẩu mới vào được; không lỗi JS.
// Chạy: bash work/tools/click/env.sh up <slot>; node work/tools/click/scenarios/t393_change_password.js --slot <slot>
const path = require("path");
const lib = require("../lib");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;

(async () => {
  const { c, acc, shots, result } = await common.prepare({ name: "t393_change_password" });
  const NEW = "pw_j393_" + (Date.now() % 1e5);
  const open = await ev(c, `(function(){ try {
      var v = new SettingsView(null); cc.director.getRunningScene().addChild(v, 30000); window.__sv = v; return 'ok';
    } catch (e) { return 'ERR ' + (e && e.stack || e); } })()`);
  result.check("mở Cài đặt", open === "ok", String(open).slice(0, 300));
  await lib.sleep(800);
  const btn = JSON.parse(await ev(c, `(function(){
      var b = window.__sv && window.__sv._pwdBtn; if (!b) return JSON.stringify({err:'no _pwdBtn'});
      var txt = []; b.getChildren().forEach(function(n){ if (n.getString) txt.push(n.getString()); });
      var p = b.convertToWorldSpace(cc.p(b.width/2, b.height/2));
      return JSON.stringify({ txt: txt, visible: b.isVisible(), inParent: !!b.getParent(), x: Math.round(p.x), y: Math.round(p.y) });
    })()`));
  result.check("có nút 'Sửa mật mã' cho tài khoản thường", btn.txt && btn.txt.indexOf("Sửa mật khẩu") >= 0 && btn.inParent, JSON.stringify(btn));
  result.image(await lib.shot(c, path.join(shots, "t393_settings.png")));
  const cp = await ev(c, `(function(){ try { window.__sv.toChangePassword(); 
      var ch = window.__sv.getChildren(), l = null; for (var i = 0; i < ch.length; i++) if (ch[i]._new_txt) l = ch[i];
      window.__cp = l; return l ? 'ok' : 'nolayer'; } catch (e) { return 'ERR ' + (e && e.stack || e); } })()`);
  result.check("bấm nút mở màn đổi mật khẩu", cp === "ok", String(cp).slice(0, 300));
  await lib.sleep(500);
  result.image(await lib.shot(c, path.join(shots, "t393_dialog.png")));
  const oldKey = await ev(c, "Cache.accountInfo.sessionKey");
  await ev(c, `(function(){ var l = window.__cp; l._old_txt.setString('${acc.pass}'); l._new_txt.setString('${NEW}'); l._new_txt_2.setString('${NEW}');
      window.__toasts = []; var o = NumUnit.prompts; NumUnit.prompts = function(s){ window.__toasts.push(String(s)); return o.apply(this, arguments); };
      l.toChange(); return 1; })()`);
  await lib.sleep(2500);
  const st = JSON.parse(await ev(c, `JSON.stringify({ toasts: window.__toasts, ls: cc.sys.localStorage.getItem('password'), pw: Cache.accountInfo.password,
      key: Cache.accountInfo.sessionKey, closed: !window.__cp.getParent() })`));
  result.check("toast 'Sửa mật khẩu thành công'", (st.toasts || []).indexOf("Sửa mật khẩu thành công") >= 0, JSON.stringify(st.toasts));
  result.check("máy lưu mật khẩu mới (tự đăng nhập lần sau)", st.ls === NEW && st.pw === NEW);
  result.check("lấy phiên mới sau khi đổi", st.key && st.key !== oldKey);
  result.check("màn đổi mật khẩu tự đóng", st.closed === true);
  const o = await lib.auth(c, "signin", [acc.user, acc.pass]);
  result.check("mật khẩu cũ bị từ chối", o && o.err_code === 3, JSON.stringify(o));
  const n = await lib.auth(c, "signin", [acc.user, NEW]);
  result.check("mật khẩu mới đăng nhập được", Array.isArray(n) && !!n[1], JSON.stringify(n).slice(0, 80));
  const pr = await common.problems(c);
  result.check("không lỗi JS/listener", !pr.some((s) => /Error|LISTENER/.test(s)), pr.join(" | ").slice(0, 300));
  result.summary();
  process.exitCode = result.fail ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 1; });
