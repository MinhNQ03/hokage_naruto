#!/usr/bin/env node
'use strict';
// J408 — Cửu Vĩ/Lục–Cửu Vĩ làm boss Huyết Nguyệt: đội mức 6..9, beast_rule, tổng máu = pool,
// mức 9 có trong danh sách mức, balance_patch có đủ 4 hero và npcHeroQ trả bản ghi hợp lệ.
//   node work/tools/tests/t408_beast_lineup.js
// Thuần: không cần DB/mock server.
const path = require('path');
const fs = require('fs');
const ROOT = path.join(__dirname, '..', '..');
const S = require(path.join(ROOT, 'server/state'));
const GB = require(path.join(ROOT, 'server/guild_boss'));
const CB = require(path.join(ROOT, 'server/coboss'));
const TUNE = require(path.join(ROOT, 'server/tunables'));
const T = (k) => Number(TUNE.get('coboss.' + k));
let pass = 0, fail = 0;
const check = (ok, name, info) => { if (ok) pass += 1; else fail += 1; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (info === undefined ? '' : ' — ' + info)); };
const NEW = [16601, 16701, 16801, 16901];
const NOW = Math.floor(Date.now() / 1000);
const KAGUYA = 17001;

// (1) balance_patch có đủ 4 hero (rows_add.hero) + skill/skill_effect/hero_quality
const patch = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/balance_patch.json'), 'utf8'));
const ids = (patch.rows_add.hero || []).map((r) => r.id);
check(NEW.every((i) => ids.includes(i)), 'balance_patch rows_add.hero có đủ 4 Vĩ thú', NEW.filter((i) => !ids.includes(i)).join(',') || 'đủ');
check(NEW.every((i) => (patch.rows_add.skill || []).some((r) => r.id === i)), 'balance_patch rows_add.skill có đủ 4 dòng', '');
check(NEW.every((i) => (patch.rows_add.hero_quality || []).filter((r) => r.hero_id === i).length >= 1), 'balance_patch hero_quality có dòng cho 4 Vĩ thú', '');

// (2) npcHeroQ trả bản ghi hợp lệ cho 4 Vĩ thú (cấu hình đã nạp + patch)
for (const id of NEW) {
  const r = S.npcHeroQ(id, 240, 11);
  check(!!r && Number(r.hero_id) === id && Number(r.hp) > 0 && Number(r.atk) > 0, 'npcHeroQ(' + id + ') hợp lệ', r ? 'hp=' + r.hp : 'null');
}

// (3) teamFor cũ không gắn beast_rule (Nhất–Tứ Vĩ); teamForBeast trả đúng id + statTier
check(GB.teamFor(1, 1000)[0].beast_rule === undefined, 'teamFor(1) (Nhất Vĩ) KHÔNG gắn beast_rule');
for (const id of NEW) {
  const t = GB.teamForBeast(id, 5, 500000);
  check(t.length === 1 && Number(t[0].hero_id) === id && Number(t[0].maxhp) === 500000, 'teamForBeast(' + id + ', 5, pool) đúng id + máu = pool', t.length ? 'id=' + t[0].hero_id : 'rỗng');
}

// (4) mức 5..9: đội đúng id, beast_rule, tổng máu = pool
const EXPECT = { 5: [16501], 6: [16601, 16501], 7: [16701, 16601, 16501], 8: [16801, 16701, 16601, 16501], 9: [16901, 16801, 16701, 16601] };
for (const d of [6, 7, 8, 9]) {
  const team = CB.bossTeam(d, NOW);
  const beasts = team.filter((u) => Number(u.hero_id) !== KAGUYA);
  const got = beasts.map((u) => Number(u.hero_id));
  check(JSON.stringify(got) === JSON.stringify(EXPECT[d]), 'mức ' + d + ': đội Vĩ thú đúng thứ tự', got.join(',') + ' (cần ' + EXPECT[d].join(',') + ')');
  check(beasts.every((u) => u.beast_rule === Number(u.hero_id)), 'mức ' + d + ': mọi Vĩ thú gắn beast_rule = id', beasts.map((u) => u.beast_rule).join(','));
  check(team.filter((u) => Number(u.hero_id) === KAGUYA).every((u) => u.beast_rule === undefined), 'mức ' + d + ': Kaguya không gắn beast_rule');
  const pool = Math.max(1, Math.floor(T('boss_hp_base') * T('diff_hp_' + d)));
  const sum = team.reduce((a, u) => a + Number(u.hp), 0);
  check(sum === pool, 'mức ' + d + ': tổng máu đội = pool', sum + ' / ' + pool);
}
// Mức 5 giữ Ngũ Vĩ, không gắn sai
check(CB.bossTeam(5, NOW).filter((u) => Number(u.hero_id) === 16501).every((u) => u.beast_rule === 16501), 'mức 5: Ngũ Vĩ gắn beast_rule 16501');

// (5) mức 9 có trong danh sách mức + tunables đủ khoá mức 9
const list = CB.diffList();
check(list.includes(9) && list.length === 9, 'diffList() có mức 9 (diff_count = 9)', list.join(','));
check(JSON.stringify(CB.lineupOf(9, NOW)) === JSON.stringify(EXPECT[9]), 'lineupOf(9) = Cửu+Bát+Thất+Lục Vĩ', CB.lineupOf(9, NOW).join(','));
const keys = ['diff_hp_9', 'diff_atk_9', 'diff_def_9', 'min_members_9', 'reward_silver_key_9', 'reward_gold_key_9', 'diff_points_9'];
check(keys.every((k) => Number.isFinite(T(k)) && T(k) > 0), 'tunables mức 9 đủ (' + keys.join(',') + ')', keys.filter((k) => !Number.isFinite(T(k))).join(',') || 'ok');
check(T('min_members_9') === T('min_members_8') && T('diff_def_9') === T('diff_def_8'), 'mức 9: người tối thiểu và phòng bằng mức 8');
check(CB.BOSS_NAMES && CB.BOSS_NAMES.length === 9 && CB.BOSS_NAMES[8] === 'Kurama', 'BOSS_NAMES có 9 tên, Cửu Vĩ = Kurama');

console.log('\n' + pass + ' PASS, ' + fail + ' FAIL');
process.exit(fail ? 1 : 0);
