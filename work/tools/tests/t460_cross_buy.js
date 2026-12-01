// J460: Liên server — chạy ĐỦ vòng crossArena (không chỉ pickRealFoe như t448s) với server giả có trần 5 trận/ngày,
// goods2 +3 lượt, thắng ⇒ lấy hạng đối thủ. Bot mua lượt (buy) hết 5 trận mà chưa top 10 ⇒ mua (≤3 lần/chế độ/ngày)
// và leo tới dải có người thật; bot không mua dừng ở 5 trận. Stub call, không cần DB/engine.
// node work/tools/tests/t460_cross_buy.js
const fs = require('fs'), os = require('os'), path = require('path');
const ST = fs.mkdtempSync(path.join(os.tmpdir(), 't460-'));
process.env.BOTS_STATE_DIR = ST;
fs.writeFileSync(path.join(ST, 'bots_accounts.json'), JSON.stringify({ b1: {}, b3: {} }));
const realST = global.setTimeout;
global.setTimeout = (fn, ms, ...a) => realST(fn, Math.min(ms || 0, 1), ...a);   // bỏ chờ 2–8 s giữa các trận
const baseNow = Date.UTC(2026, 11, 1, 3, 0, 0);                                    // 10:00 VN (Liên server mở từ 08:00)
Date.now = () => baseNow;
const R = require('../../server/bots/runner.js');
const LADDER = require('../../server/arena_ladder');
let ok = true; const check = (c, m) => { ok = ok && c; console.log(c ? 'PASS' : 'FAIL', m); };

function fakeServer() {
  const mode = { CrossArena: '1v1', CrossDarkArena: '7v7' };
  const s = { '1v1': { rank: 1400, used: 0, wins: 0 }, '7v7': { rank: 1400, used: 0, wins: 0 } };
  const log = { buys: [], fights: { '1v1': 0, '7v7': 0 } };
  let ctx = '7v7';
  const kindOf = (cmd) => /Dark|Matc/.test(cmd) ? '7v7' : '1v1';
  const call = async (cmd, params = []) => {
    if (/^Cross3v3/.test(cmd)) return { data: null };
    const k = kindOf(cmd), x = s[k];
    if (/ArenaInfo$/.test(cmd)) { if (k === '7v7') ctx = '7v7'; return { data: { rank: { rank: x.rank, fight_value: 1000, win_count: x.wins }, fightCount: x.used, team_num: k === '7v7' ? 7 : 1 } }; }
    if (/SetDarkArenaLineup|SetArenaLineup/.test(cmd)) return { data: {} };
    if (/Matc/.test(cmd)) {
      const band = []; for (let r = Math.max(1, Math.floor(x.rank / 2)); r < x.rank && band.length < 3; r += Math.max(1, Math.floor(x.rank / 6))) band.push(r);
      const out = {};
      for (const r of band) out[r] = r <= 8 ? { fighter_id: 1000 + r, rank: r, server_id: 1, fight_value: 900 } : { fighter_id: LADDER.npcId(r), rank: r, fight_value: 500 };
      return { data: out };
    }
    if (/ArenaFight$/.test(cmd)) {
      if (x.used >= 5) return { error: { msg: 'hết lượt' } };
      const fid = Number(params[0]); x.used++; log.fights[k]++;
      const r = fid >= 1000 && fid < 2000 ? fid - 1000 : LADDER.npcRank ? LADDER.npcRank(fid) : null;
      const foeRank = r || Math.floor(x.rank / 2);
      if (foeRank < x.rank) x.rank = foeRank;
      x.wins++;
      return { data: { ok: 1 } };
    }
    if (cmd === 'BuyGoods2') {
      const id = Number(params[0]), kd = id === 18001 ? '1v1' : ctx;
      log.buys.push(id + ':' + kd); s[kd].used = Math.max(0, s[kd].used - 3);
      return { data: {} };
    }
    return { data: {} };
  };
  return { call, s, log };
}
const heroes = {}; for (let i = 0; i < 40; i++) heroes[10010 + i * 10] = { hero_id: 10010 + i * 10, lv: 70, quality: 5, star: 3 };

(async () => {
  // 1) bot mua lượt (b1): hết 5 trận, chưa top 10 ⇒ mua 18001 / 15001 tới tối đa 3 lần/chế độ
  let F = fakeServer(); let st = {};
  await R.crossArena(F.call, { key: 'b1', buy: true }, st, heroes, () => true, {}, 0);
  const b1v1 = F.log.buys.filter((x) => x.startsWith('18001:1v1')).length, b7 = F.log.buys.filter((x) => x === '15001:7v7').length;
  check(b1v1 >= 1 && b1v1 <= 3 && b7 >= 1 && b7 <= 3, 'b1 hết lượt chưa top 10 ⇒ mua 1v1 ' + b1v1 + ' lần, 7v7 ' + b7 + ' lần (≤3)');
  check(F.log.fights['1v1'] > 5 && F.log.fights['7v7'] > 5, 'b1 đánh quá 5 trận/ngày nhờ mua: 1v1 ' + F.log.fights['1v1'] + ', 7v7 ' + F.log.fights['7v7']);
  check(F.s['1v1'].rank <= 10 && F.s['7v7'].rank <= 10, 'b1 leo từ 1400 vào top 10 (dải có người thật): 1v1 #' + F.s['1v1'].rank + ', 7v7 #' + F.s['7v7'].rank);
  check(st.crossBuy === F.log.buys.length, 'tóm tắt phiên đếm lượt mua: ' + st.crossBuy);
  // 2) cùng ngày, phiên sau: đã dùng hết hạn mức ngày? (lượt mua còn lại không vượt 3/chế độ/ngày)
  const usedBuys = F.log.buys.length;
  F.s['1v1'].used = 5; F.s['7v7'].used = 5; F.s['1v1'].rank = 900; F.s['7v7'].rank = 900;
  await R.crossArena(F.call, { key: 'b1', buy: true }, {}, heroes, () => true, {}, 0);
  const tot1 = F.log.buys.filter((x) => x.startsWith('18001')).length, tot7 = F.log.buys.filter((x) => x.startsWith('15001')).length;
  check(tot1 <= 3 && tot7 <= 3, 'hạn mức theo NGÀY: tổng mua trong ngày 1v1 ' + tot1 + ', 7v7 ' + tot7 + ' (≤3; phiên 1 đã mua ' + usedBuys + ')');
  // 3) đã top 10 ⇒ không mua
  F = fakeServer(); F.s['1v1'] = { rank: 6, used: 5, wins: 0 }; F.s['7v7'] = { rank: 9, used: 5, wins: 0 };
  fs.writeFileSync(path.join(ST, 'bots_accounts.json'), JSON.stringify({ b1: {}, b3: {} }));
  await R.crossArena(F.call, { key: 'b1', buy: true }, {}, heroes, () => true, {}, 0);
  check(F.log.buys.length === 0, 'đã top 10 + hết lượt ⇒ không mua: ' + F.log.buys.length);
  // 4) bot không mua (b3): đúng 5 trận/chế độ, không gọi BuyGoods2
  F = fakeServer();
  await R.crossArena(F.call, { key: 'b3' }, {}, heroes, () => true, {}, 0);
  check(F.log.buys.length === 0 && F.log.fights['1v1'] === 5 && F.log.fights['7v7'] === 5, 'b3 không mua: 1v1 ' + F.log.fights['1v1'] + ', 7v7 ' + F.log.fights['7v7'] + ' trận, mua ' + F.log.buys.length);
  // 5) mua lỗi (thiếu VIP/KC) ⇒ dừng, không lặp
  F = fakeServer(); F.s['1v1'].used = 5; F.s['7v7'].used = 5;
  fs.writeFileSync(path.join(ST, 'bots_accounts.json'), JSON.stringify({ b1: {}, b3: {} }));
  let n = 0; const c2 = async (cmd, p) => cmd === 'BuyGoods2' ? (n++, { error: { msg: 'VIP không đủ' } }) : F.call(cmd, p);
  await R.crossArena(c2, { key: 'b1', buy: true }, {}, heroes, () => true, {}, 0);
  check(n === 2, 'mua lỗi ⇒ mỗi chế độ thử 1 lần rồi dừng: ' + n);
  await R.crossArena(c2, { key: 'b1', buy: true }, {}, heroes, () => true, {}, 0);
  check(n === 2, 'mua lỗi ⇒ khoá tới hết ngày, phiên sau KHÔNG thử lại (prod 1/12: b1 lỗi 16012 mỗi phiên): ' + n);
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error('LỖI', e.stack); process.exit(1); });
