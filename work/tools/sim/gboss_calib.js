#!/usr/bin/env node
'use strict';
// J195 — ĐO CÂN BẰNG Boss Guild bằng hệ thống thật của game.
//
// Mục đích: dựng ĐỘI THAM CHIẾU cho từng nấc của thang tiến trình (Kage → Kage+1 … → VQ3) rồi đo
// sát thương THẬT trong engine cho từng bậc boss (1..10). Số đo dùng để chọn `guild_boss.boss_def`,
// `boss_def_step` và bộ hp (hp_base/hp_mul/hp_mul_after9). Kết quả in ra bảng + ghi
// `work/tools/sim/gboss_calib.json` (test t183 đọc file này, KHÔNG chạy lại engine trong test).
//
// Đội tham chiếu = 5 ninja CÙNG LOẠI SÁT THƯƠNG (vật lý / phép) dựng bằng `state.newHero` +
// `refreshStats` (đúng đường server dùng cho ninja thật):
//   · cấp + phẩm ninja theo nấc thang (bảng LADDER bên dưới, cấp lấy từ yêu cầu của NHẪN CỤ Kage+N:
//     `ninja_tool` 100201..100206 = Băng đô huyền thoại, 120201.. = Áo choàng Kage, level 40..90);
//   · nhẫn cụ Kage+N gắn đủ 6 ô (`ninja_tool_1..6`, cùng bậc +N);
//   · Vĩ thú Cửu Vĩ (ConfigData `beast` 30009) từ nấc "Cửu Vĩ" trở lên (`owner.misc.beasts`);
//   · trang bị + bí kíp đỏ (equip type 2 quality 6) + đá (equip type 3 quality 5) từ nấc VQ1 trở lên
//     (misc.secrets: pos 1..6 = bí kíp, pos 101..103 = ngọc).
// Nấc LĐ1/TT1/VQ1..VQ3 KHÔNG có nguồn trong ConfigData/docs (xem report): cấp/phẩm của chúng là
// NỘI SUY giữa nấc Kage+3 và nấc "đá+trang bị+bí kíp đỏ" — ghi rõ "chưa xác định" ở docs.
//
// Chạy:  node work/tools/sim/gboss_calib.js [--rungs 1,3,5] [--tiers 1,3] [--seeds 3]
//        [--def 4000] [--write]         (--def = ghi đè `guild_boss.boss_def` khi đo)
// Kết quả: 1 dòng/ (nấc, bậc, loại) + bảng tổng kết cuối.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');            // work/
const S = require(path.join(ROOT, 'server/state'));
const SNAP = require(path.join(ROOT, 'server/hero_snapshot'));
const CSB = require(path.join(ROOT, 'server/cs_boss'));
const SIM = require(path.join(ROOT, 'server/battle/pool'));
const SB = require(path.join(ROOT, 'server/shared_boss'));
const TUNE = require(path.join(ROOT, 'server/tunables'));

const CFG = S.CONFIG;
const TIERS_NAMED = 5;
const OUT_JSON = path.join(__dirname, 'gboss_calib.json');

// ---- Đội tham chiếu -------------------------------------------------------------------------
// 5 ninja mỗi loại: chọn theo LOẠI SÁT THƯƠNG của bộ kỹ năng (skill var_*_effect 1 = physicDmg,
// 2 = magicDmg, xem engine_node.js danh sách effect) rồi lấy ninja mạnh nhất của loại đó.
const PHYS_HEROES = [10760, 11010, 10920, 11020, 10800];
const MAGIC_HEROES = [10510, 10960, 10450, 10360, 10660];

// Bảng nấc thang. `tool` = bậc nhẫn cụ Kage+N (0 = Kage, 1 = Kage+1, …); `beast` = cấp Cửu Vĩ
// (0 = chưa có); `gear` = gắn đủ trang bị; `book` = cấp bí kíp đỏ; `gem` = cấp đá.
// Nấc 1..5 lấy mốc từ nhẫn cụ Kage+N (level 40/50/60/70/90 trong ConfigData `ninja_tool`).
const LADDER = [
  { n: 1, name: 'Kage', lv: 60, q: 11, tool: 0, beast: 0, gear: 0, book: 1, gem: 1, src: 'ninja_tool 120201 (lv40)' },
  { n: 2, name: 'Kage+1', lv: 80, q: 12, tool: 1, beast: 0, gear: 0, book: 2, gem: 2, src: 'ninja_tool 120202 (lv50)' },
  { n: 3, name: 'Kage+2', lv: 100, q: 13, tool: 2, beast: 0, gear: 0, book: 4, gem: 4, src: 'ninja_tool 120203 (lv60)' },
  { n: 4, name: 'Cửu Vĩ', lv: 120, q: 13, tool: 2, beast: 10, gear: 0, book: 5, gem: 5, src: 'beast 30009 lv10' },
  { n: 5, name: 'Kage+3', lv: 140, q: 14, tool: 3, beast: 10, gear: 0, book: 7, gem: 7, src: 'ninja_tool 120204 (lv70)' },
  { n: 6, name: 'LĐ1', lv: 165, q: 15, tool: 4, beast: 10, gear: 0, book: 9, gem: 9, src: 'chưa xác định — nội suy' },
  { n: 7, name: 'TT1', lv: 190, q: 16, tool: 5, beast: 10, gear: 0, book: 11, gem: 11, src: 'chưa xác định — nội suy' },
  { n: 8, name: 'VQ1', lv: 215, q: 16, tool: 5, beast: 10, gear: 1, book: 13, gem: 13, src: 'trang bị q5 + bí kíp đỏ q6 + đá q5 (nội suy cấp)' },
  { n: 9, name: 'VQ2', lv: 245, q: 17, tool: 5, beast: 10, gear: 1, book: 16, gem: 16, src: 'nội suy' },
  { n: 10, name: 'VQ3', lv: 270, q: 17, tool: 5, beast: 10, gear: 1, book: 20, gem: 20, src: 'nội suy' },
];

// Bí kíp đỏ (equip type 2 quality 6) theo ô 1..6 — lấy `skill_pos` chứa ô đó (ConfigData).
const SECRETS = [[1, 30601], [2, 30604], [3, 30603], [4, 30605], [5, 30606], [6, 30609]];
// Đá (equip type 3 quality 5) theo ô 1..3 — ConfigData chỉ có 3 ô ngọc (skill_pos 1..3).
const GEMS = [[1, 40110], [2, 40210], [3, 40310]];
// Nhẫn cụ Kage+N theo ô (type 1..6 của `ninja_tool`, xem ConfigData): type 1 = Băng đô, 2 = Shuriken
// quỷ, 3 = Áo choàng Kage, 4 = Giày truyền thuyết, 5 = Cuộn giấy triệu hồi, 6 = Dây chuyền.
const TOOL_BASE = { 1: 100201, 2: 110201, 3: 120201, 4: 130201, 5: 140201, 6: 160201 };
const toolId = (slot, n) => {
  if (slot === 5) return 140201 + 4 * Math.min(n, 5);      // type 5 có 4 biến thể mỗi bậc
  return TOOL_BASE[slot] + Math.min(n, 5);
};
const heroQ = (id, q) => ((CFG.hero_quality || []).find((r) => Number(r.hero_id) === Number(id) && Number(r.quality) === q)) || null;

// Dựng 5 bản ghi ninja + danh sách bí kíp/ngọc của nấc `rung` (1..10).
function buildTeam(kind, rung) {
  const spec = LADDER[rung - 1];
  const ids = kind === 'phys' ? PHYS_HEROES : MAGIC_HEROES;
  const recs = ids.map((id) => {
    const h = S.newHero(id, spec.lv, spec.q);
    if (spec.gear) {
      // Trang bị đầy: dùng đúng bộ trang bị mà ConfigData `hero_quality` gợi ý cho ninja này
      // (các ô equip_1..6 của dòng phẩm — nguồn thật, không tự chế id).
      const row = heroQ(id, 11) || heroQ(id, spec.q) || {};
      for (let s = 1; s <= 6; s += 1) h['equip_' + s] = Number(row['equip_' + s]) || 0;
      S.refreshStats(h);
    }
    if (spec.tool) for (let s = 1; s <= 6; s += 1) h['ninja_tool_' + s] = toolId(s, spec.tool);
    return h;
  });
  const secrets = [];
  if (spec.book) for (const [pos, id] of SECRETS) for (const h of recs) secrets.push({ status: 1, hero_id: h.hero_id, pos, equip_id: id, lv: spec.book });
  if (spec.gem) for (const [slot, id] of GEMS) for (const h of recs) secrets.push({ status: 1, hero_id: h.hero_id, pos: 100 + slot, equip_id: id, lv: spec.gem });
  const owner = { misc: { beasts: {} } };
  if (spec.beast) for (const h of recs) owner.misc.beasts[h.hero_id] = [{ beast_id: 30009, hero_id: h.hero_id, lv: spec.beast, exp: 0 }];
  const atk = SNAP.snapshotTeam(recs, secrets, owner);
  const power = Math.round(atk.reduce((a, h) => a + (Number(h.fight_value) || 0), 0));
  return { atk, power, spec };
}

// Đội boss của bậc — đúng đường `guild_boss.teamFor` (npcHeroQ Vĩ thú, cấp theo bậc), rồi ghi đè
// phòng thủ = `guild_boss.boss_def` × (1 + boss_def_step)^(bậc-1) như bản sửa J195.
const HERO_BASE = [16101, 16201, 16301, 16401, 16501];
const LV_STEP = [35, 60, 85, 140, 240, 270];
const beastIdx = (t) => ((t - 1) % 5) + 1;
function bossDef(tier, opt) {
  const base = Number(opt.def !== undefined ? opt.def : TUNE.get('guild_boss.boss_def')) || 0;
  const step = Number(opt.step !== undefined ? opt.step : TUNE.get('guild_boss.boss_def_step')) || 0;
  return Math.round(base * Math.pow(1 + step, Math.max(0, tier - 1)));
}
function bossTeam(tier, opt) {
  const lv = LV_STEP[Math.min(tier - 1, LV_STEP.length - 1)];
  const id = HERO_BASE[beastIdx(tier) - 1];
  const qs = (S.heroQualities && S.heroQualities[id]) || [];
  if (!qs.length) return [];
  const rec = S.npcHeroQ(id, lv, Math.max(...qs));
  const d = bossDef(tier, opt);
  rec.def = d;
  rec.mp_def = d;
  // Đo TIỀM NĂNG sát thương: cho đơn vị boss máu rất lớn để trận không kết thúc sớm (máu Vĩ thú
  // trong engine có bậc chỉ 290 ⇒ trận dừng sau 1 đòn, đo ra ~337 thay vì sức đánh thật).
  rec.hp = 1e9;
  rec.maxhp = 1e9;
  return [rec];
}

// ---- Đo -------------------------------------------------------------------------------------
let engineUp = null;
const ensure = () => (engineUp || (engineUp = Promise.resolve(SIM.simulate ? true : true)));
async function measure(rung, tier, opt) {
  const o = opt || {};
  const seeds = o.seeds || 3;
  const team = buildTeam(o.kind || 'phys', rung);
  const def = bossTeam(tier, o);
  if (!def.length) return { dmg: 0, team };
  const dmg = [];
  for (let s = 1; s <= seeds; s += 1) {
    const r = await SIM.simulate({ atk: team.atk, def, seed: 1000 * rung + 100 * tier + s }, {});
    dmg.push(CSB.damageOf(r.fightData, team.atk.length));
  }
  const avg = Math.round(dmg.reduce((a, b) => a + b, 0) / dmg.length);
  return { dmg: avg, each: dmg, power: team.power, hp_max: SB.hpMaxOf(tier, hpParams()), def: bossDef(tier, opt) };
}
const hpParams = () => ({ base: TUNE.get('guild_boss.hp_base'), mul: TUNE.get('guild_boss.hp_mul'),
  mulAfter: TUNE.get('guild_boss.hp_mul_after9'), capTier: TIERS_NAMED });

// ---- Bảng cân bằng --------------------------------------------------------------------------
// "Số trận cần" = máu bậc / sát thương 1 trận (KHÔNG tính phá giáp); "ngày" = số trận / 45
// (15 người × 3 lượt/ngày, đúng `guild_boss.daily_fights`), có phá giáp 20% (armor_now 15 người).
function fights(hp, dmg, armor) { return dmg > 0 ? Math.round(hp / (dmg * (1 + (armor || 0)))) : Infinity; }
function table(calib) {
  const lines = [];
  for (const tier of Object.keys(calib.dmg).map(Number)) {
    const row = { tier, hp_max: Math.round(SB.hpMaxOf(tier, hpParams())), def: calib.defOf[tier] };
    for (const kind of ['phys', 'magic']) {
      const byRung = (calib.dmg[tier] && calib.dmg[tier][kind]) || {};
      const c = byRung[tier] || byRung[calib.best_rung] || null;   // nấc k ↔ bậc k
      row[kind] = c ? c.dmg : 0;
      row[kind + '_power'] = c ? c.power : 0;
      row[kind + '_fights'] = c ? fights(row.hp_max, c.dmg, 0.2) : null;
      row[kind + '_days'] = c ? +(row[kind + '_fights'] / 45).toFixed(1) : null;
    }
    lines.push(row);
  }
  return lines;
}

// ---- CLI ------------------------------------------------------------------------------------
function parseArgs(argv) {
  const o = { rungs: LADDER.map((r) => r.n), tiers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], seeds: 3, def: undefined, step: undefined };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--write') o.write = true;
    else if (a === '--def') o.def = Number(argv[++i]);
    else if (a === '--seeds') o.seeds = Number(argv[++i]);
    else if (a === '--rungs') o.rungs = String(argv[++i]).split(',').map(Number);
    else if (a === '--tiers') o.tiers = String(argv[++i]).split(',').map(Number);
    else if (a === '--step') o.step = Number(argv[++i]);
  }
  return o;
}

async function main() {
  const opt = parseArgs(process.argv.slice(2));
  const out = { at: new Date().toISOString().slice(0, 10), def: opt.def,
    def_step: Number(opt.step !== undefined ? opt.step : TUNE.get('guild_boss.boss_def_step')) || 0,
    hp: { base: TUNE.get('guild_boss.hp_base'), mul: TUNE.get('guild_boss.hp_mul'), mul_after9: TUNE.get('guild_boss.hp_mul_after9') },
    ladder: LADDER, dmg: {}, defOf: {} };
  for (const tier of opt.tiers) out.defOf[tier] = bossDef(tier, opt);
  for (const tier of opt.tiers) {
    out.dmg[tier] = {};
    for (const kind of ['phys', 'magic']) {
      for (const rung of opt.rungs) {
        const m = await measure(rung, tier, Object.assign({}, opt, { kind }));
        out.dmg[tier][kind] = out.dmg[tier][kind] || {};
        out.dmg[tier][kind][rung] = m;
        console.log('tier ' + tier + ' def ' + m.def + ' | nấc ' + rung + ' ' + LADDER[rung - 1].name +
          ' (' + kind + ', lực chiến ' + m.power + ') → ' + m.dmg + ' sát thương' + (m.each ? ' [' + m.each.join(',') + ']' : ''));
      }
    }
  }
  const t = table(out);
  console.log('\nbậc | máu | def | sát thương/trận (vật lý/phép) | trận cần (vật lý/phép) | ngày (vật lý/phép)');
  for (const r of t) console.log(r.tier + ' | ' + r.hp_max + ' | ' + r.def + ' | ' + r.phys + ' / ' + r.magic + ' | ' + r.phys_fights + ' / ' + r.magic_fights + ' | ' + r.phys_days + ' / ' + r.magic_days);
  if (opt.write) { fs.writeFileSync(OUT_JSON, JSON.stringify(out, null, 1)); console.log('\nđã ghi ' + OUT_JSON); }
  return out;
}

module.exports = { LADDER, PHYS_HEROES, MAGIC_HEROES, SECRETS, GEMS, buildTeam, bossTeam, bossDef, measure, table, fights, hpParams, OUT_JSON };

if (require.main === module) {
  main().then(() => SIM.stop ? SIM.stop() : null).then(() => process.exit(0))
    .catch((e) => { console.error(e && e.stack || e); process.exit(1); });
}
