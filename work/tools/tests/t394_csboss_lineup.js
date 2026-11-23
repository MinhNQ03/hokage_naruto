#!/usr/bin/env node
'use strict';
// J394 — Boss liên server: đội boss = ĐỦ mọi dòng chapter_npc của ải (gốc: MonsterUnitGenerater.gen),
// đúng phẩm bậc `hero_quality` của dòng, chỉ số theo cấp thật. Lỗi cũ: ép phẩm 17 ⇒ Vĩ thú (không có
// dòng 17) bị bỏ ⇒ T2–T5 chỉ còn Kaguya ("không thấy Nhất Vĩ"), Kaguya mạnh hơn gốc.
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const S = require(path.join(ROOT, 'server/state'));
const CB = require(path.join(ROOT, 'server/cs_boss'));
const SIM = require(path.join(ROOT, 'server/battle/pool'));
let pass = 0, fail = 0;
const check = (ok, name, info) => { if (ok) pass += 1; else fail += 1; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (info === undefined ? '' : ' — ' + info)); };
const rows = (id) => S.CONFIG.chapter_npc.filter((r) => Number(r.chapter_id) === id && Number(r.difficult) === 15);
(async () => {
  let bad = [];
  for (const type of [0, 1]) for (let ww = 1; ww <= 7; ww += 1) for (const tier of CB.TIERS) {
    const id = (type === 1 ? 130000 : 120000) + ww * 1000 + tier;
    const want = rows(id);
    const got = CB.bossTeam(tier, type, ww);
    const ok = got.length === want.length && want.every((r, i) => Number(got[i].hero_id) === Number(r.hero_id)
      && Number(got[i].quality) === Number(r.hero_quality) && got[i].lv <= 270 && got[i].hp > 0);
    if (!ok) bad.push(id + ':' + got.length + '/' + want.length);
  }
  check(!bad.length, '1) mọi ngày × dải × loại: đủ quái chapter_npc, đúng phẩm bậc, lv ≤ 270', bad.slice(0, 5).join(' '));
  const mon = CB.bossTeam(190, 1, 1);
  check(mon.some((r) => Number(r.hero_id) === 16101), '2) Thứ Hai có Nhất Vĩ 16101', mon.map((r) => r.hero_id).join(','));
  const nv = mon.find((r) => Number(r.hero_id) === 16101);
  const q = S.CONFIG.hero_quality.find((r) => r.hero_id === 16101 && r.quality === 11);
  check(nv && nv.hp === q.hp + (390 - 1) * q.hp_inc, '3) Nhất Vĩ cấp 390: máu theo CẤP THẬT (engine lv 270)', nv && nv.hp + ' lv' + nv.lv);
  const atk = [10830, 10810, 10840, 10860, 10880].map((id) => S.npcHeroQ(id, 190, 16));
  const o = await SIM.simulate({ atk, def: mon, seed: 7 }, {});
  const d = (JSON.parse(o.fightData || '{}').d) || {};
  check(Object.keys(d).length > 0 && Number(d[1]) > 0, '4) engine đánh được đội Kaguya + Nhất Vĩ', JSON.stringify(d).slice(0, 80));
  console.log('TỔNG: ' + pass + ' PASS / ' + fail + ' FAIL');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
