'use strict';
// J309 — SINH bộ ca đo cố định cho bench/golden engine trận.
// Đội hình THẬT lấy từ schema `realcopy` (bản sao ẩn danh, chỉ số game) bằng ĐÚNG đường nạp của
// real_players.load (hero_snapshot.snapshotTeam) + đội boss dựng bằng ĐÚNG hàm server dùng
// (guild_boss.teamFor / cs_boss.bossTeam). Kết quả ghi ra j309_cases.json để bench + test golden
// đọc lại mà KHÔNG cần DB (cùng một bộ đội/seed cho mọi lần chạy, trước và sau tối ưu).
//   node work/tools/sim/j309_cases.js            # sinh lại (chỉ khi đổi bộ ca)
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const OUT = path.join(__dirname, 'j309_cases.json');
const RUNS = Number(process.env.J309_RUNS) || 24;   // ≥ 20 ván mỗi loại (đề bài)

if (!process.env.PGDATABASE) process.env.PGDATABASE = 'ninja_test';
if (!process.env.PGOPTIONS) process.env.PGOPTIONS = '-c search_path=realcopy,public';
// J309_SCHEMA: đổi schema dữ liệu thật (mặc định realcopy như real_players).
process.env.J200_SCHEMA = process.env.J309_SCHEMA || 'realcopy';

const RP = require('./real_players');
const GB = require(path.join(ROOT, 'server/guild_boss'));
const CO = require(path.join(ROOT, 'server/coboss'));       // boss LIÊN SERVER = coboss (CrossBossFight)
const SB = require(path.join(ROOT, 'server/shared_boss'));
const TUNE = require(path.join(ROOT, 'server/tunables'));

// Cùng công thức real_gboss.js (máu thanh chung của Vĩ thú bậc).
const hpParams = () => ({ base: TUNE.get('guild_boss.hp_base'), mul: TUNE.get('guild_boss.hp_mul'),
  mulAfter: TUNE.get('guild_boss.hp_mul_after9'), capTier: GB.TIERS_NAMED, adj: GB.HP_TIER_ADJ });
const hpOf = (tier) => SB.hpMaxOf(tier, hpParams());

const SEED = { arena: 910000, dark: 920000, limited: 930000, gboss: 940000, csboss: 950000 };

(async () => {
  const all = await RP.list();
  const top = all.slice(0, 2);
  // Nhóm "giữa" (cấp ≥ 40, lực chiến 10k..50k) — đúng nhóm real_gboss dùng cho Đấu trường giới hạn.
  const mid = all.filter((p) => p.rank > 2 && p.level >= 40 && p.power_top5 >= 10000 && p.power_top5 <= 50000).slice(0, 2);
  if (top.length < 2 || mid.length < 2) throw new Error('j309_cases: thiếu nhóm top/giữa trong realcopy');
  const teams = {};
  for (const p of top.concat(mid)) {
    const r = await RP.load(p.rank);
    teams[p.label] = r.team;
  }
  // Boss guild bậc 3 (bậc hay bị đánh nhất theo STATUS_LOG J202) + boss liên server.
  const gbTier = 3;
  const gb = GB.teamFor(gbTier, hpOf(gbTier));
  if (!gb.length) throw new Error('j309_cases: guild_boss.teamFor rỗng');
  teams['BOSS_G' + gbTier] = gb;
  // Boss liên server (CrossBossFight) = coboss.bossTeam(diff, t): 1 đơn vị Vĩ thú, máu thanh chung theo diff.
  // diff 4 = mức khó nhất trong DIFFS (khớp ca 3649 ms của journalctl).
  const t = Date.UTC(2026, 10, 18) / 1000;
  const coDiff = 4;
  const csb = CO.bossTeam(coDiff, t);
  if (!csb.length) throw new Error('j309_cases: coboss.bossTeam rỗng');
  teams['BOSS_C' + coDiff] = csb;

  const [A, B] = [top[0].label, top[1].label];
  const [M1, M2] = [mid[0].label, mid[1].label];
  const runs = (n, nBat, fn) => {
    const out = [];
    for (let i = 0; i < n; i += 1) out.push(fn(i, nBat));
    return out;
  };
  const cats = {
    // Đấu trường (arena) 1 ván; Lôi Đài (dark) 3 ván/ lượt request; Đấu trường giới hạn 1 ván;
    // boss guild 1 ván; boss liên server 1 ván.
    arena: { label: 'Đấu trường 1 ván', runs: runs(RUNS, 1, (i) => ({ atk: A, def: B, seeds: [SEED.arena + i] })) },
    dark: { label: 'Lôi Đài 3 ván', runs: runs(RUNS, 3, (i) => ({ atk: A, def: B, seeds: [SEED.dark + 10 * i, SEED.dark + 10 * i + 1, SEED.dark + 10 * i + 2] })) },
    limited: { label: 'Đấu trường giới hạn 1 ván', runs: runs(RUNS, 1, (i) => ({ atk: M1, def: M2, seeds: [SEED.limited + i] })) },
    gboss: { label: 'Boss guild 1 ván', runs: runs(RUNS, 1, (i) => ({ atk: A, def: 'BOSS_G' + gbTier, seeds: [SEED.gboss + i] })) },
    csboss: { label: 'Boss liên server 1 ván', runs: runs(RUNS, 1, (i) => ({ atk: A, def: 'BOSS_C' + coDiff, seeds: [SEED.csboss + i] })) },
  };
  const out = {
    meta: { madeAt: new Date().toISOString().slice(0, 10), source: RP.SCHEMA, runs: RUNS,
      players: { A, B, M1, M2 }, gbTier, coDiff },
    teams, cats,
  };
  fs.writeFileSync(OUT, JSON.stringify(out));
  const sz = (k) => teams[k].length;
  console.log('OK ' + OUT + ' ' + Math.round(fs.statSync(OUT).size / 1024) + 'KB teams=' +
    Object.keys(teams).map((k) => k + ':' + sz(k)).join(' ') + ' runs/loại=' + RUNS);
  await RP.close();
})().catch((e) => { console.error(e); process.exit(1); });
