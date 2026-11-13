#!/usr/bin/env node
'use strict';
// Tạo GIFTCODE qua API console admin (đúng đường của trang Giftcode: ghi gift_codes + audit + pg_notify
// ⇒ game nhận mã trong ~1 s, không restart). Chạy trên máy dev qua tunnel admin:
//   NINJA_VPS=<ip> bash work/deploy/admin_tunnel.sh        # → http://127.0.0.1:8891
//   ADMIN_PASS=... node work/deploy/giftcode_create.js --spec work/deploy/giftcodes/DEADGODS1.json
// Tuỳ chọn: --url http://127.0.0.1:8891  --user hokage_gm  (mật khẩu chỉ qua biến ADMIN_PASS)
// Spec JSON: {code, rewards:[{type,item_id,amount}], per_account, max_uses, server_id, starts_at, expires_at, note, reason}
//   type theo work/admin/lib/rewards.js: 1 vật phẩm (item_id ConfigData.item), 3 vàng, 4 kim cương, 5 thể lực.
const fs = require('fs');
const A = process.argv.slice(2), opt = {};
for (let i = 0; i < A.length; i++) if (A[i].startsWith('--')) opt[A[i].slice(2)] = A[i + 1] && !A[i + 1].startsWith('--') ? A[++i] : true;
const base = String(opt.url || 'http://127.0.0.1:8891').replace(/\/$/, '');
const user = opt.user || 'hokage_gm', pass = process.env.ADMIN_PASS;
if (!opt.spec || !pass) { console.error('Cần --spec <file.json> và biến ADMIN_PASS'); process.exit(2); }
const spec = JSON.parse(fs.readFileSync(opt.spec, 'utf8'));

(async () => {
  const lr = await fetch(base + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: user, password: pass }) });
  if (!lr.ok) { console.error('Đăng nhập admin thất bại:', lr.status, await lr.text()); process.exit(1); }
  const cookie = (lr.headers.getSetCookie ? lr.headers.getSetCookie() : [lr.headers.get('set-cookie')]).filter(Boolean).map((c) => c.split(';')[0]).join('; ');
  const body = {
    codes: spec.code, count: 1, rewards: spec.rewards,
    per_account: spec.per_account || 1, max_uses: spec.max_uses || 0,
    server_id: spec.server_id || 0, starts_at: spec.starts_at || '', expires_at: spec.expires_at || '',
    note: spec.note || '', reason: spec.reason || ('Tạo mã ' + spec.code),
  };
  const r = await fetch(base + '/api/giftcodes', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) });
  const out = await r.text();
  if (!r.ok) { console.error('TẠO MÃ THẤT BẠI:', r.status, out); process.exit(1); }
  const j = JSON.parse(out);
  console.log('ĐÃ TẠO:', (j.codes || j.created || [spec.code]).join ? (j.codes || j.created || [spec.code]).join(', ') : spec.code);
  console.log('Quà:', j.summary || JSON.stringify(spec.rewards));
})().catch((e) => { console.error('LỖI:', e.message); process.exit(1); });
