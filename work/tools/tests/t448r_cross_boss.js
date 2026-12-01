// J448r: bot đánh Boss liên server ĐÚNG số trận người theo (misc.csBoss.fights trong bản chụp đang chép), ninja chưa đánh,
// ngoài 08:00–21:30 không đánh. Stub pool + call, không cần DB. node work/tools/tests/t448r_cross_boss.js
const fs = require('fs'), os = require('os'), path = require('path');
const ST = fs.mkdtempSync(path.join(os.tmpdir(), 't448r-'));
process.env.BOTS_STATE_DIR = ST;
fs.mkdirSync(path.join(ST, 'snap/25'), { recursive: true });
fs.writeFileSync(path.join(ST, 'snap/25/2026-11-18.json'), JSON.stringify({ row: { data: { attr: {}, misc: { csBoss: { day: '2026-11-17', fights: 3 } } } }, heroes: [] }));
const { pool } = require('../../server/db/config');
pool.query = async () => ({ rows: [{ account_id: 1, created_at: '2026-11-12T05:00:00Z' }] });
const R = require('../../server/bots/runner.js');
let ok = true; const check = (c, m) => { ok = ok && c; console.log(c ? 'PASS' : 'FAIL', m); };
const heroes = {}; for (let i = 0; i < 20; i++) heroes[i] = { hero_id: 10010 + i * 10, lv: 50 + i, quality: 5 };
(async () => {
  const sent = [];
  const call = async (cmd, a) => {
    if (cmd === 'CrossBossInfo') return { data: { fightCount: 1, join_hero_ids: '10200,10190,10180,10170,10160' } };
    if (cmd === 'CrossBossFight') { sent.push(a[0]); return { data: {} }; }
    return { data: {} };
  };
  const st = {};
  const realNow = Date.now;
  const at = (h) => { const d = new Date(realNow()); const vnMid = Math.floor((realNow() + 7 * 3600e3) / 86400e3) * 86400e3 - 7 * 3600e3; Date.now = () => vnMid + h * 3600e3; };
  at(10);
  await R.crossBossDay(call, { key: 'b4', follow: 25 }, { created: Date.now() - 2 * 86400e3 }, st, heroes, () => true);
  check(sent.length === 2, 'người theo đánh 3, bot đã đánh 1 ⇒ đánh thêm 2, được ' + sent.length);
  const first = sent[0] ? sent[0].split(',').map(Number) : [];
  check(first.length === 5 && !first.some((x) => x >= 10160), 'đội 1 = 5 ninja mạnh nhất CHƯA đánh: ' + sent[0]);
  check(sent[1] && !sent[1].split(',').some((x) => first.includes(Number(x))), 'đội 2 không trùng đội 1: ' + sent[1]);
  sent.length = 0; at(22);
  await R.crossBossDay(call, { key: 'b4', follow: 25 }, { created: Date.now() - 2 * 86400e3 }, {}, heroes, () => true);
  check(sent.length === 0, '22:00 (đã chốt 21:30) ⇒ không đánh');
  Date.now = realNow;
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error('LỖI', e.stack); process.exit(1); });
