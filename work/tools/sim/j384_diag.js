// J384 chẩn đoán: 1 trận P<rank> vs boss bậc --tier (atk_base/def tuỳ chọn): đếm lượt boss ra đòn (b4 cast), boss bị khống chế
// (buff trạng thái 5 choáng/65/42 ngủ/14 câm/23 định thân/27 ếch/16 hỗn loạn/39 bay/6 đẩy), sát thương lên ninja.
const R = require('path').join(__dirname, '..', '..') + '/';
const RP = require('./real_players'); const SIM = require(R + 'server/battle/pool'); const GB = require(R + 'server/guild_boss');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
(async () => {
  const rank = Number(arg('--rank', 1)), t = Number(arg('--tier', 10)), seed = Number(arg('--seed', 5));
  const over = { atk_base: Number(arg('--A0', 4000)), boss_def: Number(arg('--D0', 100)), boss_def_step: Number(arg('--g', 1.9)) - 1 };
  const p = await RP.load(rank), def = GB.teamFor(t, Number(arg('--pool', 1e9)), over);
  const r = await SIM.simulate({ atk: p.team, def, seed }, {}); const rec = JSON.parse(r.fightData);
  const ks = Object.keys(rec).filter((k) => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b);
  const CTRL = { 5: 'stun', 65: 'stunExt', 42: 'sleep', 14: 'silent', 23: 'stop', 27: 'frog', 16: 'charm', 39: 'knockfly', 6: 'push', 29: 'drag', 57: 'hug', 35: 'shuilao' };
  let push = 0, drain = 0, imm = 0; const nu = p.team.length, boss = nu + 1, st = {}, casts = [], dmgOnNinja = { n: 0, sum: 0, max: 0 };
  for (const k of ks) for (const e of (rec[k].e || [])) {
    if (e[0] === '__b4' && e[1] === boss) casts.push(k + ':' + e[3]);
    if (e[0] === '__b12' && e[1] === boss) push++;
    if (e[0] === '__b3' && e[1] === boss && Number(e[2]) < 0) drain += Number(e[2]);
    if (e[0] === '__b17' && e[1] === boss) imm++;
    if (e[0] === '__b5' && e[1] === boss) st[e[3]] = (st[e[3]] || 0) + 1;
    if (e[0] === '__b1' && e[1] >= 1 && e[1] <= nu) { const v = (e[7] || 0) + (e[8] || 0); dmgOnNinja.n++; dmgOnNinja.sum += v; dmgOnNinja.max = Math.max(dmgOnNinja.max, v); }
  }
  const ctrl = Object.keys(st).filter((c) => CTRL[c]).map((c) => CTRL[c] + '=' + st[c]);
  console.log('tier', t, 'atk', def[0].atk, 'def', def[0].def, 'frames', ks.length, 'end', ks[ks.length - 1], 'result', r.result);
  console.log('boss casts', casts.length, casts.slice(0, 12).join(' '));
  console.log('boss buffStatus histogram', JSON.stringify(st), '| khống chế:', ctrl.join(',') || 'không có');
  console.log('boss bị ĐẨY LÙI (b12 onPush → pushstiff 800ms, BattleActionGenerater.js:14,2545)', push, '| năng lượng bị hút (b3<0)', drain, '| miễn nhiễm/vô địch (b17)', imm);
  console.log('hurt events on ninjas', JSON.stringify(dmgOnNinja), 'hp cuối', [1, 2, 3, 4, 5].map((i) => rec[ks[ks.length - 1]].p[i][2]).join('/'));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
