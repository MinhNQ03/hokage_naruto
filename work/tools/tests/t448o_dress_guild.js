// J448o: bot mặc avatar/khung người theo ngày D (khung quà Top1 bị từ chối ⇒ khung VIP 20); b3/b4 rời bang bot sang bang #1
// lệch giờ nhau, chủ bang không rời. Không cần DB/mock: stub pool + call. node work/tools/tests/t448o_dress_guild.js
const fs = require('fs'), os = require('os'), path = require('path');
const ST = fs.mkdtempSync(path.join(os.tmpdir(), 't448o-'));
process.env.BOTS_STATE_DIR = ST;
fs.mkdirSync(path.join(ST, 'snap/25'), { recursive: true });
fs.writeFileSync(path.join(ST, 'snap/25/2026-11-18.json'), JSON.stringify({ row: { data: { attr: { icon: 904 * 100000 + 10901 } } }, heroes: [] }));
const { pool } = require('../../server/db/config');
pool.query = async () => ({ rows: [{ account_id: 1, created_at: '2026-11-12T05:00:00Z' }] });
const R = require('../../server/bots/runner.js');
let ok = true; const check = (c, m) => { ok = ok && c; console.log(c ? 'PASS' : 'FAIL', m); };
(async () => {
  // --- avatar/khung
  let icon = 10070; const sent = [];
  const call = async (cmd, a) => {
    sent.push(cmd + ':' + (a || []).join(','));
    if (cmd === 'GetPlayerInfo') return { data: { player: { icon } } };
    if (cmd === 'ChangeIcon') { if (a[0] === 10901) { icon = Math.floor(icon / 1e5) * 1e5 + a[0]; return { data: {} }; } return { error: { msg: 'chưa mở' } }; }
    if (cmd === 'ChangeFrame') { if (a[0] === 904) return { error: { msg: 'Top 1' } }; icon = a[0] * 1e5 + icon % 1e5; return { data: {} }; }
    return { data: {} };
  };
  const p = { key: 'b4', follow: 25 }, acc = { created: Date.now() - 2 * 86400e3 };
  await R.dressUp(call, p, acc, { a: { hero_id: 10900, quality: 12, lv: 90 } });
  check(icon % 1e5 === 10901, 'avatar = avatar người theo (10901), được ' + icon % 1e5);
  check(Math.floor(icon / 1e5) === 20, 'khung Top1 904 bị từ chối ⇒ khung VIP cao cấp 20, được ' + Math.floor(icon / 1e5));
  sent.length = 0; await R.dressUp(call, p, acc, {});
  check(!sent.some((x) => /^Change/.test(x)) || sent.filter((x) => /^Change/.test(x)).length <= 1, 'lần sau không đổi lại liên tục: ' + sent.join(' '));
  // --- khung quà Top 1 (808) bot "có" do chép túi đồ ⇒ KHÔNG đeo; VIP 18 ⇒ khung SVIP3 (23)
  fs.writeFileSync(path.join(ST, 'snap/25/2026-11-18.json'), JSON.stringify({ row: { data: { attr: { icon: 808 * 100000 + 10901 } } }, heroes: [] }));
  icon = 808 * 1e5 + 10901;
  const call2 = async (cmd, a) => {
    if (cmd === 'GetPlayerInfo') return { data: { player: { icon, vip_lv: 18 } } };
    if (cmd === 'ChangeFrame') { icon = a[0] * 1e5 + icon % 1e5; return { data: {} }; }
    return { data: {} };
  };
  await R.dressUp(call2, Object.assign({}, p, { plainFrame: true }), acc, {});
  check(Math.floor(icon / 1e5) === 23, 'đang đeo 808 (Top 1 Giới Hạn) ⇒ đổi sang SVIP3 23 theo VIP 18, được ' + Math.floor(icon / 1e5));
  // --- chuyển bang
  const accFile = path.join(ST, 'bots_accounts.json');
  const mkAcc = (x) => fs.writeFileSync(accFile, JSON.stringify(x));
  const gcall = (gid, role, log) => async (cmd, a) => {
    log.push(cmd + ':' + (a || []).join(','));
    if (cmd === 'PlayerGroupInfo') return { data: { playerGroup: gid ? { group_id: gid, role } : null } };
    if (cmd === 'ExitGroup') { gid = 0; return { data: {} }; }
    if (cmd === 'ApplyGroup') return { data: {} };
    return { data: {} };
  };
  // ghi đè sleep dài: guildDay dùng sleep(rnd(20e3,90e3)) — chạy thật sẽ chờ; test chỉ cần thứ tự lệnh ⇒ đo với timeout lớn
  mkAcc({ b3: { charId: 192, guildId: 2 }, b4: { charId: 193, guildId: 2 }, b1: { charId: 190, guildId: 2 } });
  const L1 = [];
  const t0 = Date.now();
  await R.guildDay(gcall(2, 3, L1), { key: 'b3', follow: 178, guildTo: 1 }, JSON.parse(fs.readFileSync(accFile)).b3, {}, {}, () => true, 192);
  check(L1.includes('ExitGroup:') && L1.includes('ApplyGroup:1'), 'b3 rời bang #2 rồi xin bang #1: ' + L1.filter((x) => /Exit|Apply/.test(x)).join(' '));
  const L2 = [];
  await R.guildDay(gcall(2, 3, L2), { key: 'b4', follow: 25, guildTo: 1 }, JSON.parse(fs.readFileSync(accFile)).b4, {}, {}, () => true, 193);
  check(!L2.includes('ExitGroup:'), 'b4 KHÔNG rời cùng lúc (b3 vừa chuyển < 2 giờ)');
  const a = JSON.parse(fs.readFileSync(accFile)); a.b3.guildMovedAt = Date.now() - 6 * 3600e3; mkAcc(a);
  const L3 = [];
  await R.guildDay(gcall(2, 3, L3), { key: 'b4', follow: 25, guildTo: 1 }, JSON.parse(fs.readFileSync(accFile)).b4, {}, {}, () => true, 193);
  check(L3.includes('ExitGroup:') && L3.includes('ApplyGroup:1'), 'b4 chuyển sau khi b3 đã chuyển 6 giờ trước');
  const L4 = [];
  await R.guildDay(gcall(2, 1, L4), { key: 'b1', follow: 152, guildTo: 1 }, { charId: 190 }, {}, {}, () => true, 190);
  check(!L4.includes('ExitGroup:'), 'chủ bang không rời (rời = giải tán bang)');
  console.log('(' + Math.round((Date.now() - t0) / 1000) + ' s)');
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error('LỖI', e.stack); process.exit(1); });
