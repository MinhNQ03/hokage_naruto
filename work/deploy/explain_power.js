#!/usr/bin/env node
'use strict';
// CHỈ ĐỌC — giải thích số BXH LỰC CHIẾN của một nhân vật: tính lại từ DB bằng ĐÚNG đường của leaderboard.js
// (refreshStats → withFriendship → hero_snapshot.snapshot, lấy 5 ninja mạnh nhất) và so với cột đệm power_top5.
// Chạy trên VPS (db.env tự nạp bởi server/db/config):
//   cd /opt/ninja && node work/deploy/explain_power.js --name "Duck"      # hoặc --id 123; --hero Naruto chỉ in ninja đó
// Không ghi gì vào DB.
const path = require('path');
const A = process.argv.slice(2);
const arg = (k) => { const i = A.indexOf('--' + k); return i >= 0 ? A[i + 1] : null; };
const SV = path.join(__dirname, '..', 'server');
const { pool } = require(path.join(SV, 'db', 'config'));
const S = require(path.join(SV, 'state'));
const SNAP = require(path.join(SV, 'hero_snapshot'));
const LB = require(path.join(SV, 'leaderboard'));
const CONF = require(path.join(SV, '..', 'decoded', 'res_vn', 'res', 'ConfigData.json'));
const heroName = (id) => ((CONF.hero || []).find((h) => Number(h.id) === Number(id)) || {}).name || ('#' + id);

(async () => {
  const id = Number(arg('id')) || 0, name = arg('name');
  if (!id && !name) { console.error('Cần --id <id nhân vật> hoặc --name "<tên>"'); process.exit(2); }
  const { rows } = await pool.query(
    'SELECT id, name, server_id, level, vip_lv, power_top5, data FROM characters WHERE ' + (id ? 'id = $1' : 'name = $1') + ' ORDER BY id',
    [id || name]);
  if (!rows.length) { console.log('Không thấy nhân vật'); process.exit(1); }
  for (const c of rows) {
    const heroes = (await pool.query('SELECT hero_id, data FROM character_heroes WHERE character_id = $1', [c.id])).rows;
    const items = (await pool.query('SELECT item_id, amount FROM character_items WHERE character_id = $1', [c.id])).rows;
    const st = { heroes: {}, items: {}, attr: { vip_lv: Number(c.vip_lv) || 0 }, misc: (c.data && c.data.misc) || {} };
    for (const h of heroes) st.heroes[Number(h.hero_id)] = h.data;
    for (const it of items) st.items[Number(it.item_id)] = Number(it.amount) || 0;
    const fv = (s) => Math.floor(Number((s || {}).fight_value) || 0);
    const noBeast = { heroes: st.heroes, items: st.items, attr: st.attr, misc: Object.assign({}, st.misc, { beasts: {} }) };
    const list = heroes.map((h) => {
      const rec = S.refreshStats(Object.assign({}, h.data));
      const snap = SNAP.snapshot(S.withFriendship(rec, st), st.misc.secrets || []) || {};
      // Tách phần cộng: gốc → +duyên → +vĩ thú → +bí kíp/ngọc (đúng thứ tự leaderboard.top5Power dùng).
      const pBase = fv(SNAP.snapshot(rec, []));
      const pFriend = fv(SNAP.snapshot(S.withFriendship(rec, noBeast), []));
      const pBeast = fv(SNAP.snapshot(S.withFriendship(rec, st), []));
      const beasts = ((st.misc.beasts || {})[h.hero_id] || []).map((b) => b.beast_id + '@lv' + b.lv).join(',');
      return { id: Number(h.hero_id), name: heroName(h.hero_id), lv: Number(h.data.lv) || 0, quality: Number(h.data.quality) || 0,
        star: Number(h.data.star) || 0, power: fv(snap), pBase, pFriend, pBeast, beasts,
        hp: Math.floor(snap.hp || 0), atk: Math.floor(snap.atk || 0), def: Math.floor(snap.def || 0),
        // Dữ liệu thô quyết định phần "gốc" ngoài chỉ số: cấp từng ô kỹ năng (×4/cấp) + dụng cụ ninja (fight_value).
        skills: Object.keys(h.data).filter((k) => /^skill_\d+_lv$/.test(k) && Number(h.data[k])).map((k) => k.replace('_lv', '') + '=' + h.data[k]).join(' '),
        tools: [1, 2, 3, 4, 5, 6].map((i) => h.data['ninja_tool_' + i]).filter((x) => Number(x)).join(','),
        sel_tf: h.data.sel_tf_skill || 0 };
    }).sort((a, b) => b.power - a.power);
    const fresh = LB.top5Power(st.heroes, st.misc.secrets, st);
    console.log('\n=== ' + c.name + ' (id ' + c.id + ', server ' + c.server_id + ', cấp đội ' + c.level + ', VIP ' + c.vip_lv + ')');
    console.log('BXH đang hiện (cột đệm power_top5): ' + c.power_top5 + ' | tính lại bây giờ: ' + fresh +
      (Number(c.power_top5) === fresh ? '  ⇒ KHỚP' : '  ⇒ LỆCH (đệm cũ — sẽ tự cập nhật ở lần lưu nhân vật tới)'));
    console.log('Số ninja: ' + list.length + ' | 5 mạnh nhất:');
    const show = arg('hero') ? list.filter((h) => String(h.id) === arg('hero') || h.name === arg('hero')) : list.slice(0, 5);
    show.forEach((h, i) => {
      console.log('  ' + (i + 1) + '. ' + h.name + ' (id ' + h.id + ') lv' + h.lv + ' bậc ' + h.quality + (h.star ? ' sao ' + h.star : '') + ' → ' + h.power +
        '  [gốc ' + h.pBase + ' | +duyên ' + (h.pFriend - h.pBase) + ' | +vĩ thú ' + (h.pBeast - h.pFriend) + ' | +bí kíp/ngọc ' + (h.power - h.pBeast) + ']' +
        '  hp ' + h.hp + ' atk ' + h.atk + ' def ' + h.def + (h.beasts ? '  vĩ thú: ' + h.beasts : ''));
      console.log('     kỹ năng: ' + (h.skills || '-') + ' | thiên phú chọn: ' + h.sel_tf + ' | dụng cụ: ' + (h.tools || '-'));
    });
    const over = list.filter((h) => h.lv > Number(c.level));
    if (over.length) console.log('CHÚ Ý: ' + over.length + ' ninja có cấp > cấp đội (' + over.map((h) => h.name + ' lv' + h.lv).join(', ') + ') — thường do admin cấp/sửa.');
  }
  await pool.end();
})().catch((e) => { console.error('LỖI', e.message); process.exit(1); });
