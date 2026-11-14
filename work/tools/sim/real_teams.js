'use strict';
// J201 — ĐỘI CHIẾU ("đội mạnh nhất thật" nâng bằng ĐÚNG hệ thống của game) dùng chung cho
// real_milestones.js (in bảng mốc) và real_tb.js (đo tỉ lệ thắng d5).
//
// Mốc: lấy 5 ninja mạnh nhất của nhân vật THẬT hạng 1 (schema realcopy, đã ẩn danh), dựng lại bằng
// S.newHero + S.refreshStats rồi nâng:
//   · phẩm 11 (Lục Đạo 1), cấp 270
//   · phẩm 12 (Thức Tỉnh 1), cấp 270
//   · phẩm 12 + trang bị quality 5 + bí kíp ĐỎ lv20 + ngọc lv10 (mốc "full")
// Không đọc/ghi gì vào realcopy: chỉ nhận state đã nạp từ real_players.load.
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const S = require(path.join(ROOT, 'server/state'));
const SNAP = require(path.join(ROOT, 'server/hero_snapshot'));

const LV_MAX = 270;                                        // trần cấp engine/client dựng được
const GEAR = [21701, 21702, 21703, 21704, 21705, 21701];   // trang bị quality 5 (equip type 1)
const BOOKS = [30601, 30602, 30603, 30604, 30605, 30606];  // bí kíp ĐỎ lv20 (equip type 2, quality 6)
const GEMS = [40110, 40210, 40310];                        // ngọc lv10 (ba hệ)

// Phẩm cao nhất mà hero id có trong ConfigData (hero_quality), ≤ q.
const validQ = (id, q) => {
  const qs = (S.heroQualities[id] || [1]).map(Number);
  const ok = qs.filter((x) => x <= q);
  return ok.length ? Math.max(...ok) : Math.min(...qs);
};

// Dựng một mốc từ đội thật `base` (kết quả real_players.load). Trả về state riêng (chưa set vào S),
// recs đã snapshot (dùng làm atk cho engine), P = playerNinjaPower, eff = tổng chỉ số thật (state.heroPower).
function build(base, opt) {
  const o = opt || {};
  const lv = Number(o.lv) || LV_MAX;
  const ids = base.byPower.slice(0, 5).map((r) => Number(r.hero_id));
  const st = S.makeState();
  st.player.user_id = (base.state.player || {}).user_id || 0;
  st.player.user_name = base.label;
  st.attr = Object.assign({}, base.state.attr);
  const ninja = (base.state.misc || {}).ninja;
  st.heroes = {};
  st.misc = { ninja, secrets: [] };
  let sid = 1;
  for (const id of ids) {
    const q = validQ(id, o.q);
    const h = S.newHero(id, lv, q);
    st.heroes[id] = h;
    if (o.full) {
      for (let e = 1; e <= 6; e += 1) h['equip_' + e] = GEAR[e - 1];
      S.refreshStats(h);
      for (let p = 1; p <= 6; p += 1) st.misc.secrets.push({ id: sid += 1, equip_id: BOOKS[p - 1], lv: 20, exp: 0, pos: p, status: 1, hero_id: id });
      for (let p = 101; p <= 103; p += 1) st.misc.secrets.push({ id: sid += 1, equip_id: GEMS[p - 101], lv: 10, exp: 0, pos: p, status: 1, hero_id: id });
    }
  }
  const recs = SNAP.snapshotTeam(Object.values(st.heroes), st.misc.secrets, st);
  const byPower = recs.slice().sort((a, b) => SNAP.heroPower(b) - SNAP.heroPower(a));
  const power = byPower.slice(0, 5).map(SNAP.heroPower).reduce((a, b) => a + b, 0);
  const eff = Object.values(st.heroes)
    .map((h) => S.heroPower(h)).sort((a, b) => b - a).slice(0, 5).reduce((a, b) => a + b, 0);
  return { key: o.key || '', label: o.label || (o.key || ''), lv, q: validQ(ids[0], o.q),
    state: st, recs, byPower, power, eff };
}

// Ba mốc chuẩn của J201.
function milestones(base) {
  return [
    build(base, { key: 'q11', label: 'Lục Đạo 1 (phẩm 11)', q: 11 }),
    build(base, { key: 'q12', label: 'Thức Tỉnh 1 (phẩm 12)', q: 12 }),
    build(base, { key: 'full', label: 'TT1 + đá + trang bị + bí kíp đỏ', q: 12, full: true }),
  ];
}

module.exports = { LV_MAX, GEAR, BOOKS, GEMS, validQ, build, milestones };
