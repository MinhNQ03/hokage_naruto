'use strict';
// J448 — phía server của bot chơi cùng: chỉ phiên bot nạp ví được, trần $/ngày, đơn bot ghi source riêng,
// bot LUÔN có trên BXH nạp + quà hạng (J448j 30/11: bỏ luật "người lạ"). CHỈ chạy trên schema test (PGOPTIONS search_path) — test GHI accounts.
//   PGOPTIONS="-c search_path=j448" MOCK_PORT=8948 node work/tools/tests/t448_bots.js
const path = require('path');
if (!/search_path=/.test(process.env.PGOPTIONS || '')) { console.log('FAIL cần PGOPTIONS="-c search_path=<schema test>" (test ghi DB)'); process.exit(2); }
const W = path.join(__dirname, '../..');
const WSC = require(path.join(W, 'tools/ws_client'));
const { pool } = require(path.join(W, 'server/db/config'));
const LB = require(path.join(W, 'server/leaderboard'));
const PORT = Number(process.env.MOCK_PORT) || 8948;
let fails = 0; const check = (ok, m) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + m); if (!ok) fails++; };
const auth = (api, b) => fetch(`http://127.0.0.1:${PORT}/auth?api=${api}`, { method: 'POST', body: JSON.stringify(b) }).then((r) => r.json());
const tag = Date.now() % 1e6;

async function player(name, bot) {
  const acc = await auth('signup', [name, 'pw_' + tag + '_x']);
  if (bot) await pool.query('UPDATE accounts SET is_bot = true WHERE username = $1', [name]);
  const c = await WSC.connect(PORT);
  const lg = await c.ask('Login', [acc[0], acc[1], 3]);
  return { c, ok: !!(lg.data && lg.data.player_id), id: lg.data && lg.data.player_id, uid: acc[0] };
}

(async () => {
  // Mọi tài khoản thường đang có ở S3 của schema test = "chủ" để bắt đầu từ trạng thái không có người lạ.
  await pool.query(`UPDATE accounts a SET bot_owner = true FROM characters c
    WHERE c.account_id = a.id AND c.server_id = 3 AND NOT a.is_bot`);
  const human = await player('t448h' + tag, false);
  check(human.ok, 'người chơi thường đăng nhập S3');
  const r0 = await human.c.ask('BotWalletTopUp', [10]);
  check(!!r0.error, 'người chơi thường gọi BotWalletTopUp ⇒ lỗi như lệnh lạ (' + JSON.stringify(r0.error) + ')');
  await pool.query('UPDATE accounts SET bot_owner = true WHERE id = $1', [human.uid]);   // coi như chủ
  human.c.close();

  const bot = await player('t448b' + tag, true);
  check(bot.ok, 'bot đăng nhập S3');
  const t1 = await bot.c.ask('BotWalletTopUp', [200]);
  check(t1.data && Number(t1.data.balance) === 200, 'bot nạp ví 200$ ⇒ số dư 200 (' + JSON.stringify(t1.data || t1.error) + ')');
  const cap = Number(t1.data && t1.data.cap) || 0;
  const t2 = await bot.c.ask('BotWalletTopUp', [cap]);
  check(!!t2.error, 'vượt trần ' + cap + '$/ngày ⇒ chặn (' + JSON.stringify(t2.error) + ')');
  const o = await bot.c.ask('CreateOrder', [3104]);
  check(o.data && Number(o.data.paid) === 1, 'bot mua thẻ tuần vàng bằng ví (paid=1, VIP ' + JSON.stringify(o.data && o.data.vip) + ')');
  await new Promise((r) => setTimeout(r, 800));
  const ord = await pool.query(`SELECT raw->>'source' AS src FROM recharge_orders WHERE account_id = $1 ORDER BY id DESC LIMIT 1`, [bot.uid]);
  check(ord.rows[0] && ord.rows[0].src === 'bot_wallet', 'đơn của bot ghi source=bot_wallet (' + (ord.rows[0] && ord.rows[0].src) + ')');
  // BotGrow: mẫu = nhân vật S1 có ninja cấp 60 (sửa thẳng DB test) ⇒ bot chép theo; mẫu yếu hơn ⇒ không đổi.
  const acc1 = await auth('signup', ['t448t' + tag, 'pw_' + tag + '_x']);
  const c1 = await WSC.connect(PORT);
  const l1 = await c1.ask('Login', [acc1[0], acc1[1], 1]);
  const tplId = l1.data && l1.data.player_id;
  c1.close();
  await new Promise((r) => setTimeout(r, 800));
  await pool.query(`UPDATE character_heroes SET data = jsonb_set(data, '{lv}', '60') WHERE character_id = $1`, [tplId]);
  const g1 = await bot.c.ask('BotGrow', [tplId]);
  check(g1.data && g1.data.grown === 1 && g1.data.power > g1.data.power_before, 'BotGrow theo mẫu mạnh hơn ⇒ chép, lực chiến tăng (' + JSON.stringify(g1.data || g1.error) + ')');
  const hs = Object.values(((await bot.c.ask('GetHeros', [])).data || {}).heros || {});
  check(hs.length && hs.every((h) => Number(h.lv) === 60), 'ninja của bot = cấp 60 như mẫu (' + hs.map((h) => h.lv).join(',') + ')');
  const g2 = await bot.c.ask('BotGrow', [tplId]);
  check(g2.data && g2.data.grown === 0, 'gọi lại (mẫu không mạnh hơn) ⇒ không đổi gì');
  const hg = await player('t448g' + tag, false);
  const g3 = await hg.c.ask('BotGrow', [tplId]);
  check(!!g3.error, 'người chơi thường gọi BotGrow ⇒ từ chối');
  hg.c.close();
  await pool.query('UPDATE accounts SET bot_owner = true WHERE id = $1', [hg.uid]);
  bot.c.close();
  await new Promise((r) => setTimeout(r, 1500));   // chờ persist ghi state (sổ nạp + ninja) xuống DB
  const saved = await pool.query(`SELECT min((data->>'lv')::int) AS lv FROM character_heroes WHERE character_id = $1`, [bot.id]);
  check(Number(saved.rows[0].lv) === 60, 'BotGrow đã ghi xuống DB (cấp ninja đã lưu = ' + saved.rows[0].lv + ')');

  let top = await LB.topRanked(3, 'recharge', 50);
  check(top.some((r) => r.id === bot.id), 'bot CÓ trong BXH nạp S3');
  const outsider = await player('t448o' + tag, false);
  await new Promise((r) => setTimeout(r, 500));
  top = await LB.topRanked(3, 'recharge', 50);
  check(top.some((r) => r.id === bot.id), 'có tài khoản khác ⇒ bot VẪN có trong BXH nạp / quà hạng nạp (J448j)');
  await require('./_arena_top').putArenaTop(async (t, p) => (await pool.query(t, p)).rows, [bot.id], 1);   // J449: top 50 Đấu trường
  const pw = await LB.topRanked(3, 'power', 50);
  check(pw.some((r) => r.id === bot.id), 'có tài khoản khác ⇒ bot VẪN nhận quà hạng lực chiến (J448j)');
  outsider.c.close();
  await pool.query('UPDATE accounts SET bot_owner = true WHERE id = $1', [outsider.uid]);   // dọn: không để người lạ treo
  console.log(fails ? 'FAIL ' + fails : 'ALL PASS');
  await pool.end();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL lỗi chạy', e.stack); process.exit(1); });
