'use strict';
// J200 — Mô phỏng cân bằng Tranh Bá d4/d5 bằng ĐỘI HÌNH NGƯỜI CHƠI THẬT (schema `realcopy`).
// Mỗi nhân vật (power_top5 > 0): đội 5 ninja mạnh nhất THẬT (hero_snapshot như server dùng),
// P = playerNinjaPower (= tổng heroPower 5 con mạnh nhất). Với d4/d5 × đợt 1/5/10/15: đội địch = ĐÚNG
// `npcLineup` hiện tại (J199 — gọi handler thật NinjaFightInfo, tunable mặc định trong tunables.js),
// đánh bằng engine thật `server/battle/engine_node.js` (cùng engine cs_boss/guild_boss startFight).
// ≥ 8 seed ⇒ tỉ lệ thắng. Cột "cũ" = TẮT hệ số ratio (chỉ còn SÀN cấp/phẩm như trước J199).
// Nhãn ẩn danh P1..Pn theo thứ hạng lực chiến; không in tên, không in dữ liệu thô.
//
// Chạy: MOCK_PORT=62800 PGDATABASE=ninja_test node work/tools/sim/real_tb.js --top 8 --seeds 8
//   --top N  = tối đa N nhân vật MỖI NHÓM (top/giữa/mới); 0 = tất cả.  --seeds N = số hạt giống/ô.
//   --waves 1,5,10,15 (mặc định).  --only 1,2,3 = chỉ các rank này (đo nhanh).
//   --ratio "d4s,d4e,d5s,d5e" = thử hệ số khác mặc định (dùng để DÒ, không cần sửa tunables.js).
//   --noold = bỏ cột CŨ (đo nhanh).  --quiet = không in từng nhân vật.
const path = require('path');
const ROOT = path.join(__dirname, '../..');                       // work/
const P = require(path.join(__dirname, 'real_players'));
const S = P.S;
const TUNE = require(path.join(ROOT, 'server/tunables'));
const ENGINE = require(path.join(ROOT, 'server/battle/engine_node'));
const SNAP = require(path.join(ROOT, 'server/hero_snapshot'));

const arg = (name, def) => {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : def;
};
const TOP = Math.max(0, Number(arg('top', 8)) || 0);
const SEEDS = Math.max(1, Number(arg('seeds', 8)) || 8);
const WAVES = String(arg('waves', '1,5,10,15')).split(',').map(Number).filter((x) => x > 0);
const ONLY = String(arg('only', '')).split(',').map(Number).filter((x) => x > 0);
const QUIET = process.argv.includes('--quiet');
const NOOLD = process.argv.includes('--noold');
// --ratio: ghi đè 4 hệ số (để dò), thứ tự d4_start,d4_end,d5_start,d5_end.
const RATIO = String(arg('ratio', '')).split(',').map(Number).filter((x) => Number.isFinite(x));
if (RATIO.length && RATIO.length !== 4) { console.error('--ratio phải đủ 4 số: d4_start,d4_end,d5_start,d5_end'); process.exit(2); }
const DIFFS = String(arg('diff', '4,5')).split(',').map(Number).filter((x) => x === 4 || x === 5);

// Nhóm theo P = playerNinjaPower đo được (server): TOP ≥ 75k; GIỮA 12k–75k; MỚI < 12k.
const groupOf = (p) => (p >= 75000 ? 'TOP' : p >= 12000 ? 'GIUA' : 'MOI');
const ORDER = ['TOP', 'GIUA', 'MOI'];

const RATIO_KEYS = ['ninja_hard.d4_ratio_start', 'ninja_hard.d4_ratio_end',
  'ninja_hard.d5_ratio_start', 'ninja_hard.d5_ratio_end'];
// "Cách cũ" = ratio tắt: tunable chặn min 0,1 nên đặt 0,1 (target 0,1 P < sàn ⇒ pickNpcLevel trả sàn).
const reloadRows = (rows) => TUNE.reload({ query: async () => ({ rows }) });
const applyBase = () => reloadRows(RATIO.length === 4
  ? RATIO_KEYS.map((key, i) => ({ key, value: RATIO[i] })) : []);

(async () => {
  await applyBase();                          // mặc định tunables.js (hoặc --ratio đang dò)
  const handlers = require(path.join(ROOT, 'server/rpc_handlers')).loadHandlers();
  await ENGINE.load();

  const validQ = (ids, q) => ids.every((id) => (S.heroQualities[id] || []).some((x) => Number(x) === Number(q)));
  // Đội địch server trả cho client: ĐÚNG đường NinjaFightInfo.fightWaves.
  const lineup = (d, w) => {
    const keep = S.misc.ninja;
    S.misc.ninja = { difficult: d, cleared: {}, waves: [{ wave: w, is_win: 0, has_pick: 0, npc_info: '' }], hero_info: {}, hire_info: {} };
    const f = (handlers.NinjaFightInfo([]).fightWaves || [])[0] || {};
    S.misc.ninja = keep;
    const ids = String(f.npc || '').split(',').filter(Boolean).map(Number);
    const lv = Number(f.npc_lv) || 1;
    const q = Number(f.npc_quality) || 1;
    return { ids, lv, q, ok: ids.length > 0 && lv <= 270 && validQ(ids, q),
      def: ids.map((id) => S.npcHeroQ(id, lv, q)),   // y như cs_boss/guild_boss: def = bản ghi npc THÔ
      power: ids.reduce((s, id) => s + S.heroPower(S.npcHeroQ(id, lv, q)), 0) };
  };
  const winRate = async (atk, def) => {
    let wins = 0;
    for (let s = 0; s < SEEDS; s += 1) {
      let r = null;
      try { r = await ENGINE.simulate({ atk, def, seed: 1000 + s * 7919 }, {}); } catch (e) { r = null; }
      if (r && r.result) wins += 1;
    }
    return Math.round((wins / SEEDS) * 100);
  };

  const all = await P.list();
  const chars = [];
  for (const c of all) if (!ONLY.length || ONLY.includes(c.rank)) chars.push(c);
  console.log('J200 — Tranh Bá d4/d5 trên đội hình THẬT (' + chars.length + ' nhân vật, ' + SEEDS + ' seed/ô, engine server)');
  console.log('(nhãn P1..Pn theo thứ hạng lực chiến; P = playerNinjaPower của server)\n');

  const rows = [];
  const groupUse = {};
  for (const c of chars) {
    const me = await P.load(c.rank);
    const g = groupOf(me.power);
    groupUse[g] = (groupUse[g] || 0) + 1;
    if (TOP && groupUse[g] > TOP) continue;            // --top N: N người mỗi nhóm
    const atk = me.byPower.slice(0, 5);
    for (const d of DIFFS) {
      for (const w of WAVES) {
        await applyBase();
        const e = lineup(d, w);
        const win = await winRate(atk, e.def);
        let o = null, owin = win;
        if (!NOOLD) {
          await reloadRows(RATIO_KEYS.map((key) => ({ key, value: 0.1 })));
          o = lineup(d, w);
          owin = await winRate(atk, o.def);
        }
        const r = { label: me.label, g, P: me.power, d, w, eP: e.power, lv: e.lv, q: e.q, ok: e.ok,
          oP: o ? o.power : 0, olv: o ? o.lv : 0, oq: o ? o.q : 0, win, owin, noold: NOOLD };
        rows.push(r);
        if (!QUIET) console.log('  ' + me.label.padEnd(4) + ' [' + g.padEnd(4) + '] P ' + String(me.power).padStart(6)
          + ' | d' + d + ' đợt ' + String(w).padStart(2) + ' | MỚI địch ' + String(e.power).padStart(6)
          + ' (×' + (e.power / me.power).toFixed(2) + ', cấp ' + e.lv + ' phẩm ' + e.q + ') thắng ' + String(win).padStart(3) + '%'
          + (o ? ' | CŨ (sàn) địch ' + String(o.power).padStart(6) + ' (cấp ' + o.lv + ' phẩm ' + o.q + ') thắng ' + String(owin).padStart(3) + '%' : '')
          + (e.ok ? '' : '  ⚠ ngoài dải engine'));
      }
    }
  }

  // Tổng hợp nhóm: trung bình tỉ lệ thắng của các nhân vật trong nhóm.
  const cell = {};
  for (const r of rows) {
    const k = r.g + '|' + r.d + '|' + r.w;
    const c = cell[k] || (cell[k] = { g: r.g, d: r.d, w: r.w, n: 0, win: 0, owin: 0, eP: 0, P: 0, noold: r.noold });
    c.n += 1; c.win += r.win; c.owin += r.owin; c.eP += r.eP; c.P += r.P;
  }
  console.log('\nBẢNG NHÓM (thắng% = trung bình các nhân vật trong nhóm; MỚI / CŨ):');
  console.log('| Nhóm | n | d | đợt | địch/P | thắng MỚI | thắng CŨ |');
  console.log('|---|---|---|---|---|---|---|');
  for (const g of ORDER) {
    for (const d of DIFFS) {
      for (const w of WAVES) {
        const c = cell[g + '|' + d + '|' + w];
        if (!c) continue;
        console.log('| ' + g + ' | ' + c.n + ' | d' + d + ' | ' + w + ' | ×' + (c.eP / c.P).toFixed(2)
          + ' | ' + Math.round(c.win / c.n) + '% | ' + (c.noold ? '—' : Math.round(c.owin / c.n) + '%') + ' |');
      }
    }
  }
  const bad = rows.filter((r) => !r.ok);
  if (bad.length) console.log('\n⚠ ' + bad.length + ' ô ngoài dải engine dựng được (cấp>270 hoặc phẩm không hợp lệ).');
  await P.close();
  process.exit(0);
})().catch((e) => { console.error('real_tb lỗi: ' + ((e && e.stack) || e)); process.exit(1); });
