// Tạo THÔNG BÁO qua API console admin (đúng đường trang Thông báo: ghi `announcements` + audit + NOTIFY
// ⇒ game nhận trong ~1 s, không restart). kind 'notice' = bảng thông báo màn ĐĂNG NHẬP; 'marquee' = chữ chạy.
//   NINJA_VPS=<ip> bash work/deploy/admin_tunnel.sh        # → http://127.0.0.1:8891
//   ADMIN_PASS=... node work/deploy/announce_create.js --spec work/deploy/announces/2026-11-21.json [--dry-run]
// Tuỳ chọn: --url http://127.0.0.1:8891  --user hokage_gm  (mật khẩu chỉ qua biến ADMIN_PASS)
// Spec JSON: {kind, title, text (≤2000), reason, server_id (0 = mọi server), starts_at, ends_at, interval_sec}
const fs = require('fs');
const args = process.argv.slice(2);
const opt = {};
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--dry-run') opt.dry = true;
  else if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
}
const base = opt.url || 'http://127.0.0.1:8891';
const user = opt.user || 'hokage_gm';
const pass = process.env.ADMIN_PASS || '';
if (!opt.spec) { console.error('Cần --spec <file.json>'); process.exit(2); }
const spec = JSON.parse(fs.readFileSync(opt.spec, 'utf8'));
const body = {
  kind: spec.kind || 'notice', title: spec.title || '', text: spec.text || '',
  reason: spec.reason || ('Thông báo ' + (spec.title || '')), server_id: spec.server_id || 0,
  interval_sec: spec.interval_sec || 30, starts_at: spec.starts_at || '', ends_at: spec.ends_at || '',
};
if (body.text.length > 2000) { console.error('Nội dung > 2000 ký tự:', body.text.length); process.exit(2); }
if (opt.dry) { console.log(JSON.stringify(body, null, 2)); console.log('độ dài:', body.text.length); process.exit(0); }
if (!pass) { console.error('Cần biến ADMIN_PASS'); process.exit(2); }

(async () => {
  const lr = await fetch(base + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: user, password: pass }) });
  if (!lr.ok) { console.error('Đăng nhập admin thất bại:', lr.status, await lr.text()); process.exit(1); }
  const cookie = (lr.headers.getSetCookie ? lr.headers.getSetCookie() : [lr.headers.get('set-cookie')]).filter(Boolean).map((c) => c.split(';')[0]).join('; ');
  const r = await fetch(base + '/api/announcements', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) });
  const out = await r.text();
  if (!r.ok) { console.error('TẠO THÔNG BÁO THẤT BẠI:', r.status, out); process.exit(1); }
  const j = JSON.parse(out);
  console.log('ĐÃ TẠO thông báo id', (j.announcement || {}).id, '—', body.kind, '—', body.title);
})().catch((e) => { console.error('LỖI:', e.message); process.exit(1); });
