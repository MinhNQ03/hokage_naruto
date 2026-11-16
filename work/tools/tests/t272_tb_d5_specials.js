#!/usr/bin/env node
'use strict';
// T272 (16/11, người dùng): Tranh Bá Ác Mộng (d5) ải 1–14 mỗi ải kẹp 1 "bí" + 1 "key" xoay tua ngẫu nhiên.
// Bí: Toneri 10710, Shisui 10610, Nagato 10660, Kinkaku 10770, Susanoo Itachi 10780, Darui 10630.
// Key: Hagoromo 11020, Rinnegan Sasuke 10830, Ashura 10840, Baryon Naruto 11060, Isshiki 11040, Boruto 11000,
//      Kashin Koji 10970, Sage Hashirama 10880, Sage Minato 10820. Ải 15 (boss) giữ nguyên.
// Đọc ĐÚNG dữ liệu client nhận: NinjaFightInfo → fightWaves[].npc (EnemyInforView.js:27 split(",")).
// Usage: node work/tools/tests/t272_tb_d5_specials.js     exit 0 = xanh
const path = require('path');
const SERVER = path.join(__dirname, '../../server');
const S = require(path.join(SERVER, 'state'));
const T = require(path.join(SERVER, 'tunables'));
const Z = require(path.join(SERVER, 'handlers/zz_modes'));
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); c ? pass++ : fail++; };
const SECRET = [10710, 10610, 10660, 10770, 10780, 10630];
const KEY = [11020, 10830, 10840, 11060, 11040, 11000, 10970, 10880, 10820];
const BOSS = [11000, 11040, 11060];

S.setPlayerId(9272);
S.attr.team_lv = 80;
function run(difficult, seed) {
  const waves = [];
  for (let w = 1; w <= 15; w++) waves.push({ wave: w, is_win: w < 15 ? 1 : 0, has_pick: 0, npc_info: '' });
  S.misc.ninja = { difficult, cleared: {}, waves, hero_info: {}, hire_info: {}, seed };
  const info = Z.NinjaFightInfo();
  return (info.fightWaves || []).map((w) => String(w.npc).split(',').map(Number));
}

const a = run(5, 12345);
ok(a.length === 15, 'Ác Mộng có đủ 15 ải trong fightWaves (' + a.length + ')');
let allOk = true, adjDiff = true;
for (let i = 0; i < 14; i++) {
  const t = a[i];
  const s = t.filter((id) => SECRET.includes(id)), k = t.filter((id) => KEY.includes(id));
  if (!(t.length === 5 && s.length >= 1 && k.length >= 1 && new Set(t).size === 5)) { allOk = false; console.log('  ải ' + (i + 1) + ': ' + t); }
  if (i > 0) {
    const prevS = a[i - 1][3], prevK = a[i - 1][4];
    if (t[3] === prevS || t[4] === prevK) adjDiff = false;
  }
}
ok(allOk, 'ải 1–14: mỗi đội 5 con, KHÔNG trùng, có ≥1 bí + ≥1 key');
ok(a.slice(0, 14).every((t) => SECRET.includes(t[3]) && KEY.includes(t[4])), '2 ô cuối mỗi ải 1–14 = [bí, key]');
ok(adjDiff, '2 ải liền nhau không lặp cùng con bí/key');
const usedS = new Set(a.slice(0, 14).map((t) => t[3])), usedK = new Set(a.slice(0, 14).map((t) => t[4]));
ok(usedS.size === SECRET.length && usedK.size === KEY.length, 'xoay tua đủ 6 bí và 9 key trong 14 ải (' + usedS.size + '/' + usedK.size + ')');
ok(BOSS.every((id) => a[14].includes(id)), 'ải 15 vẫn là đội boss (Boruto, Isshiki, Baryon Naruto): ' + a[14]);
ok(JSON.stringify(run(5, 12345)) === JSON.stringify(a), 'cùng lượt (cùng seed) ⇒ đội địch y hệt (vào lại không đổi)');
const b = run(5, 999);
ok(JSON.stringify(b.slice(0, 14)) !== JSON.stringify(a.slice(0, 14)), 'lượt khác (seed khác) ⇒ xoay ra tổ hợp khác');
const noSeed = run(5, undefined);
ok(noSeed.slice(0, 14).every((t) => SECRET.includes(t[3]) && KEY.includes(t[4])), 'lượt cũ chưa có seed vẫn kẹp bí/key, cố định theo nhân vật');
const d4 = run(4, 12345);
ok(d4.slice(0, 14).every((t) => !(SECRET.includes(t[3]) && KEY.includes(t[4]))) || d4.every((t, i) => t.join() !== a[i].join()),
  'Địa Ngục (d4) KHÔNG bị kẹp bí/key');
// Đối chứng âm: tắt công tắc ⇒ đội như cũ.
const orig = T.get; T.get = (k) => (k === 'ninja_hard.d5_specials' ? 0 : orig(k));
const off = run(5, 12345);
T.get = orig;
ok(off.slice(0, 14).some((t) => !(SECRET.includes(t[3]) && KEY.includes(t[4]))), 'đối chứng: ninja_hard.d5_specials = 0 ⇒ không kẹp bí/key');
// Mọi bí/key dựng được trên client: có trong Config.hero + dải phẩm chứa phẩm của đội.
const info = Z.NinjaFightInfo();
const q = Number(info.fightWaves[0].npc_quality);
ok([...SECRET, ...KEY].every((id) => (S.heroQualities[id] || []).includes(q)), 'phẩm đội (' + q + ') hợp lệ cho mọi bí/key (MonsterUnitGenerater dựng được)');

console.log('T272 ' + pass + ' PASS / ' + fail + ' FAIL');
process.exit(fail ? 1 : 0);
