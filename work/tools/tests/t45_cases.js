'use strict';
// T45: bộ ca thử cố định (xác định, không ngẫu nhiên) cho kiểm tương đương engine Node ↔ client.
function rec(id, lv, q, k) {
  return { hero_id: id, lv, quality: q, hp: Math.round(3000 * k * (1 + lv / 20)), atk: Math.round(200 * k + lv * 8), def: 60 + lv * 3,
    mp: Math.round(200 * k + lv * 8), mp_def: 60 + lv * 3, cri: 5 + (id % 7), mp_cri: 5, has_awake: 0,
    skill_1_lv: 1 + (lv >> 3), skill_2_lv: 1 + (lv >> 3), skill_3_lv: 1 + (lv >> 4), skill_4_lv: lv >= 20 ? 1 : 0, skill_5_lv: lv >= 30 ? 1 : 0 };
}
const IDS = [10010, 10020, 10030, 10040, 10250, 10350, 10380, 10640, 10810, 10100, 10120, 10140, 10160, 10180, 10200];
function team(n, off, lv, q, k) { const a = []; for (let i = 0; i < n; i++) a.push(rec(IDS[(off + i * 2) % IDS.length], lv + (i % 3), q, k)); return a; }
const CASES = [
  { name: '1v1 hòa lực A', atk: team(1, 0, 30, 1, 1), def: team(1, 1, 30, 1, 1), seed: 123 },
  { name: '1v1 yếu vs mạnh (thua)', atk: team(1, 2, 20, 1, 0.5), def: team(1, 4, 40, 2, 2), seed: 4242 },
  { name: '1v1 mạnh vs yếu (thắng)', atk: team(1, 5, 40, 2, 2), def: team(1, 3, 20, 1, 0.5), seed: 7 },
  { name: '1v1 Pain/Karin', atk: team(1, 6, 35, 1, 1.2), def: team(1, 5, 35, 1, 1.2), seed: 99991 },
  { name: '3v3 hòa lực', atk: team(3, 0, 30, 1, 1), def: team(3, 1, 30, 1, 1), seed: 2024 },
  { name: '3v3 thua', atk: team(3, 2, 25, 1, 0.7), def: team(3, 7, 35, 2, 1.5), seed: 31337 },
  { name: '5v5 hòa lực', atk: team(5, 0, 30, 1, 1), def: team(5, 2, 30, 1, 1), seed: 555 },
  { name: '5v5 thắng', atk: team(5, 4, 40, 2, 1.6), def: team(5, 1, 25, 1, 0.8), seed: 8675309 },
  { name: '5v5 hòa lực B', atk: team(5, 6, 31, 1, 1), def: team(5, 9, 31, 1, 1), seed: 70707 },
  { name: '2v2 thua', atk: team(2, 3, 28, 1, 0.9), def: team(2, 6, 36, 2, 1.4), seed: 123456789 },
];

// ---- GĐ2: ninja dựng từ hero_snapshot THẬT của server (trang bị + bí kíp + ngọc + nhẫn cụ + Bát Môn) ----
function gearTeam(n, off, lv, q, k, opt) {
  const S = require('../../server/state');
  const SNAP = require('../../server/hero_snapshot');
  const recs = [], secrets = [];
  let sid = 1;
  for (let i = 0; i < n; i++) {
    const id = IDS[(off + i * 2) % IDS.length];
    const h = S.newHero(id, lv + (i % 3), q);
    for (let e = 1; e <= 6; e++) h['equip_' + e] = 20000 + e;
    for (let t = 1; t <= 3; t++) h['ninja_tool_' + t] = [100001, 100002, 100101][(t + i) % 3];
    h.bagate_level = (opt && opt.bagate) ? (i % 5) + 1 : 0;
    for (let s2 = 1; s2 <= 5; s2++) if (h['skill_' + s2 + '_lv'] > 0) h['skill_' + s2 + '_lv'] = Math.min(10, 3 + (lv >> 3));
    S.refreshStats(h);
    recs.push(h);
    for (let p = 1; p <= 4; p++) secrets.push({ id: sid++, equip_id: 30100 + ((p + i) % 7) + 1, lv: 1 + ((p + lv) % 5), exp: 0, pos: p, status: 1, hero_id: id });
    for (let p = 101; p <= 103; p++) secrets.push({ id: sid++, equip_id: 40100 + ((p + i) % 8) + 1, lv: 1 + ((p + i) % 4), exp: 0, pos: p, status: 1, hero_id: id });
  }
  return SNAP.snapshotTeam(recs, secrets);
}
let _gear = null;
function gearCases() {
  if (_gear) return _gear;
  _gear = [
    { name: 'GEAR 1v1 trang bị+bí kíp+ngọc+nhẫn cụ', atk: gearTeam(1, 0, 45, 3, 1, {}), def: gearTeam(1, 3, 45, 3, 1, {}), seed: 3141 },
    { name: 'GEAR 3v3 + Bát Môn', atk: gearTeam(3, 1, 50, 4, 1, { bagate: 1 }), def: gearTeam(3, 6, 48, 4, 1, { bagate: 1 }), seed: 271828 },
    { name: 'GEAR 5v5 + Bát Môn (khác cấp)', atk: gearTeam(5, 2, 55, 5, 1, { bagate: 1 }), def: gearTeam(5, 5, 40, 3, 1, {}), seed: 1618033 },
    { name: 'GEAR 5v5 đảo bên', atk: gearTeam(5, 5, 40, 3, 1, {}), def: gearTeam(5, 2, 55, 5, 1, { bagate: 1 }), seed: 1618033 },
  ];
  return _gear;
}
module.exports = { CASES, gearTeam, gearCases, allCases: () => CASES.concat(gearCases()), rec, team };
