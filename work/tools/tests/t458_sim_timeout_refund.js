#!/usr/bin/env node
'use strict';
// J458 (1/12, #19 S1 Boss liên server "DMG:0, không tính điểm"): trận quá trần 10 s khi máy bận ⇒ (1) engine tự chạy lại
// 1 lần trần dài hơn; (2) vẫn lỗi ⇒ Boss liên server HOÀN lượt + ninja, báo lỗi thay vì ghi 0 sát thương.
// Chạy: MOCK_TEST=1 BATTLE_TEST_SIM_MS=1500 BATTLE_TIMEOUT_MS=1000 node work/tools/tests/t458_sim_timeout_refund.js
process.env.MOCK_TEST = '1'; process.env.BATTLE_TEST_SIM_MS = process.env.BATTLE_TEST_SIM_MS || '1500'; process.env.BATTLE_TIMEOUT_MS = process.env.BATTLE_TIMEOUT_MS || '1000';
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const S = require(path.join(ROOT, 'server/state'));
const CB = require(path.join(ROOT, 'server/cs_boss'));
const SIM = require(path.join(ROOT, 'server/battle/pool'));
let pass = 0, fail = 0;
const check = (ok, name, info) => { if (ok) pass += 1; else fail += 1; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (info === undefined ? '' : ' — ' + info)); };
(async () => {
  const mon = CB.bossTeam(190, 0, 1);
  const atk = [10830, 10810, 10840, 10860, 10880].map((id) => S.npcHeroQ(id, 190, 16));
  const o = await SIM.simulate({ atk, def: mon, seed: 7 }, {}).catch((e) => ({ err: e.message }));
  check(!o.err && o.fightData, '1) trận "chạy" 1.5 s > trần 1 s ⇒ engine tự chạy lại, có kết quả', o.err || ('retries=' + SIM.stats.retries));
  const b = await SIM.simulate({ atk, def: mon, seed: 7 }, { kind: 'bot_train' }).catch((e) => ({ err: e.code }));
  check(b.err === 'BATTLE_TIMEOUT', '2) job bot_* KHÔNG chạy lại (không chiếm engine của người chơi)', b.err);
  // 3) applyFight lỗi ⇒ hoàn lượt + ninja
  const st = S.getState();
  const bag = CB.bagOf ? CB.bagOf(st) : null;
  if (!bag) { check(false, '3) cần CB.bagOf để kiểm'); }
  else {
    bag.fights = 1; bag.joinHeroIds = [1, 2, 3, 4, 5, 9]; bag.damage = 500;
    const r = CB.applyFight({ ids: [1, 2, 3, 4, 5], tier: 70, atk, seed: 1, pid: 19, lv: 80, name: 'x', icon: 1 }, null, new Error('BATTLE_TIMEOUT: trận quá 10000 ms'));
    check(r && r.error !== undefined || (r && r.code), '3a) trả lỗi cho client', JSON.stringify(r).slice(0, 120));
    check(bag.fights === 0 && bag.joinHeroIds.join() === '9' && bag.damage === 500, '3b) hoàn lượt + 5 ninja, sát thương giữ nguyên', JSON.stringify({ f: bag.fights, j: bag.joinHeroIds, d: bag.damage }));
  }
  // 4) J458b: tắt engine giữa lúc có trận chạy + chờ ⇒ cả hai nhận lỗi (trước: treo mãi)
  const a1 = SIM.simulate({ atk, def: mon, seed: 3 }, { kind: 'bot_x', timeoutMs: 20000 }).then(() => 'ok', (e) => e.code);
  const a2 = SIM.simulate({ atk, def: mon, seed: 4 }, { kind: 'bot_x', timeoutMs: 20000 }).then(() => 'ok', (e) => e.code);
  await new Promise((r) => setTimeout(r, 300));
  await SIM.shutdown();
  const got = await Promise.race([Promise.all([a1, a2]), new Promise((r) => setTimeout(() => r('TREO'), 5000))]);
  check(Array.isArray(got) && got.every((x) => x === 'BATTLE_ERROR'), '4) shutdown giữa trận ⇒ trận chạy + chờ đều báo lỗi, không treo', JSON.stringify(got));
  const a3 = await SIM.simulate({ atk, def: mon, seed: 5 }, { timeoutMs: 20000 }).then(() => 'ok', (e) => e.code);
  check(a3 === 'ok', '5) sau shutdown engine dựng lại và chạy tiếp', a3);
  await SIM.shutdown();
  console.log('TỔNG: ' + pass + ' PASS / ' + fail + ' FAIL');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
