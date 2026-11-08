'use strict';
// T45c: ca trận THẬT cỡ lớn — 5 ninja cấp 270, sao tối đa theo hero_quality, Bát Môn 200, 6 trang bị cấp cao,
// 6 bí kíp + 6 ngọc cấp 20, 6 nhẫn cụ, kỹ năng cấp 99; hero_snapshot như server thật. Vĩ thú KHÔNG nằm trong snapshot
// (client chỉ đọc beast_star của ninja) nên không dựng riêng.
const S = require('../../server/state');
const SNAP = require('../../server/hero_snapshot');
const C = S.CONFIG;
const maxQ = {};
for (const r of C.hero_quality) maxQ[r.hero_id] = Math.max(maxQ[r.hero_id] || 0, Number(r.quality));
const POOL = [10010, 10020, 10030, 10040, 10250, 10350, 10380, 10640, 10810, 10100, 10120, 10140, 10160, 10180, 10200].filter((i) => maxQ[i]);
const EQ = C.equip.filter((e) => Number(e.type) === 1).sort((a, b) => b.level - a.level || b.id - a.id).slice(0, 6).map((e) => e.id);
const SEC = C.equip.filter((e) => Number(e.type) === 2).map((e) => e.id).slice(-8);
const GEM = C.equip.filter((e) => Number(e.type) === 3).map((e) => e.id).slice(-8);
const SK = new Set(C.skill.map((s) => s.id));
const TOOL = C.ninja_tool.filter((t) => t.skill && SK.has(t.skill)).sort((a, b) => b.fight_value - a.fight_value).slice(0, 6).map((t) => t.id);
function heavyTeam(n, off, opt) {
  opt = opt || {};
  const lv = opt.lv || 270, sk = opt.skill || 99, recs = [], secrets = [];
  let sid = 1;
  for (let i = 0; i < n; i++) {
    const id = POOL[(off + i * 2) % POOL.length];
    const h = S.newHero(id, lv, maxQ[id]);
    for (let e = 1; e <= 6; e++) h['equip_' + e] = EQ[e - 1];
    for (let t = 1; t <= 6; t++) h['ninja_tool_' + t] = TOOL[(t + i) % TOOL.length];
    h.bagate_level = 200;
    for (let s = 1; s <= 12; s++) if (h['skill_' + s + '_lv'] > 0) h['skill_' + s + '_lv'] = Math.min(sk, s > 10 ? 6 : sk);
    S.refreshStats(h); recs.push(h);
    for (let p = 1; p <= 6; p++) secrets.push({ id: sid++, equip_id: SEC[(p + i) % SEC.length], lv: 20, exp: 0, pos: p, status: 1, hero_id: id });
    for (let p = 101; p <= 106; p++) secrets.push({ id: sid++, equip_id: GEM[(p + i) % GEM.length], lv: 20, exp: 0, pos: p, status: 1, hero_id: id });
  }
  return SNAP.snapshotTeam(recs, secrets);
}
module.exports = { heavyTeam };
