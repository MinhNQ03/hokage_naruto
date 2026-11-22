#!/usr/bin/env node
'use strict';
// J374 — đo cân bằng Haku (10190) trước/sau làm lại: ô 8 (30196 Makyouhyoushou+) + 2 thiên phú 40191/40192.
// Chỉ ĐO, không ghi DB/config. Dùng runtime cách ly của j232_balance (patch nạp vào cả state.CONFIG lẫn
// vendor Config), đội dựng bằng tools/balance/sim.buildTeam (cùng đầu tư cho mọi tướng), cặp seed đổi bên.
//   node work/tools/sim/j374_haku.js [--n 200] [--patch work/server/balance_patch.json] [--lv 151 --q 17]
// Bảng 1: đội META thay ô 5 (10880) bằng ứng viên, đấu đội META gốc ⇒ % thắng (50% = ngang 10880).
// Bảng 2: 1v1 ứng viên vs các tướng mạnh.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '../../..');
const J = require('./j232_balance');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const N = Number(opt('n', 120)), LV = Number(opt('lv', 151)), Q = Number(opt('q', 17));
const patch = JSON.parse(fs.readFileSync(path.resolve(ROOT, opt('patch', 'work/server/balance_patch.json')), 'utf8'));
const META = [10970, 10960, 10840, 11020, 10880];
const DUEL = opt('duel', '1') === '0' ? [] : [10940, 10710, 11060, 10610, 10880];
const clone = (x) => JSON.parse(JSON.stringify(x));

const rt = J.runtime(patch);
const heroCfg = (id) => rt.real.S.CONFIG.hero.find((x) => Number(x.id) === id) || {};
// Ứng viên: id + thiên phú chọn (0 = không). Tướng có thiên phú: chọn ô 11 hoặc 12, cấp 6.
function cand(id, tf, tlv) {
  tlv = tlv || 6;
  const rec = rt.sim.buildTeam([{ id, quality: Q, level: LV }], 'top')[0];
  const c = heroCfg(id);
  if (tf && c['skill_id_' + tf]) { rec.skill_11_lv = tlv; rec.skill_12_lv = tlv; rec.sel_tf_skill = Number(c['skill_id_' + tf]); }
  else if (c.skill_id_11) { rec.skill_11_lv = 0; rec.skill_12_lv = 0; rec.sel_tf_skill = 0; }
  return rec;
}
// Đếm số lần hiệu ứng của thiên phú Haku thực sự chạy (mọi loại skill, không chỉ tuyệt kỹ).
rt.ctx.run(`(function(){var P=BattleActionGenerater.prototype;if(P.__j374)return;P.__j374=1;var o=P.countSkillEffectByAction;
  P.countSkillEffectByAction=function(a,i,b,t){var id=a.skill.config.id;if(id==40191||id==40192){var k=id+'/e'+i+(a.target&&a.target.id===-1?'v':'');
  (P.__cnt=P.__cnt||{})[k]=(P.__cnt[k]||0)+1;}return o.call(this,a,i,b,t);};})()`);
const meta = META.map((id) => cand(id, 11));
const list = [['haku', 10190, 0], ['haku+tf1', 10190, 11], ['haku+tf2', 10190, 12], ['haku+tf1@1', 10190, 11, 1], ['haku+tf2@1', 10190, 12, 1],
  ['toneri+tf1', 10710, 11], ['sasuke+tf1', 10940, 11], ['shisui+tf1', 10610, 11], ['baryon+tf1', 11060, 11], ['10880', 10880, 11]];
if (opt('ids', '')) for (const id of opt('ids').split(',').map(Number)) list.push(['h' + id, id, 11]);
const only = opt('only', '') ? opt('only', '').split(',') : null;
const rows = [];
for (const [label, id, tf, tlv] of list) {
  if (only && !only.includes(label)) continue;
  const a = clone(meta); a[4] = cand(id, tf, tlv);
  rt.ctx.run('BattleActionGenerater.prototype.__cnt={}');
  const r = J.pair(rt, a, clone(meta), { n: N, seed: 374 }, 'auto');
  const tfc = rt.ctx.run('JSON.stringify(BattleActionGenerater.prototype.__cnt)');
  const casts = Object.entries(r.ulti.realEffects).filter(([k]) => k.startsWith(id + '/')).map(([k, v]) => k + '×' + v).join(' ');
  const duel = {};
  for (const e of DUEL) duel[e] = J.pair(rt, [cand(id, tf)], [cand(e, 11)], { n: Math.max(20, N / 4), seed: 3741 }, 'auto').winPct;
  rows.push({ label, team: r.winPct, tf: tfc, wilson: r.wilson95Pct, duel, missing: Object.keys(r.ulti.missingInfo), casts: casts.slice(0, 300) });
  console.log(JSON.stringify(rows[rows.length - 1]));
}
rt.real.close && rt.real.close();
