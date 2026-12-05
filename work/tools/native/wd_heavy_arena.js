'use strict';
// J479: dựng TRẬN ĐẤU TRƯỜNG NẶNG cho Waydroid (chỉ schema test n39): đội THẬT prod cấp 95–99 cho cả hai bên
// (tools/tests/fixtures/t479_real_teams.json) — preset arena thường đánh NPC yếu, trận xong <2 s, không đo được treo.
//   wdtest (nhân vật ở S3) ⇐ 5 tướng đội công + lineup '1' + cấp 99;  "WdTest" (nhân vật FOE_ID) ⇐ thẻ thủ = đội thủ.
// Sao lưu trước khi ghi: --restore để hoàn lại.  Chạy: PGDATABASE=ninja_test PGOPTIONS="-c search_path=n39,public" node ...
const fs = require('fs'), path = require('path');
const W = path.join(__dirname, '../..');
if (!/search_path=n39/.test(process.env.PGOPTIONS || '')) { console.error('chỉ chạy trên schema test n39 (PGOPTIONS)'); process.exit(2); }
const cfg = require(path.join(W, 'server/db/config.js'));
const T = require(path.join(W, 'tools/tests/fixtures/t479_real_teams.json'));
const BK = '/tmp/j209-native/wd_heavy_arena.backup.json';
const USER = process.env.WD_USER || 'wdtest', SV = 3, FOE_ID = Number(process.env.FOE_ID || 1);
const q = (s, a) => cfg.pool.query(s, a).then((r) => r.rows);
(async () => {
  const me = (await q('select c.id from characters c join accounts a on a.id=c.account_id where a.username=$1 and c.server_id=$2', [USER, SV]))[0];
  if (!me) throw new Error('không thấy ' + USER + ' ở S' + SV);
  const st = (await q("select data from server_state where name='arena' and server_id=$1", [SV]))[0];
  if (process.argv.includes('--restore')) {
    const b = JSON.parse(fs.readFileSync(BK, 'utf8'));
    for (const h of b.heroes) await q('insert into character_heroes(character_id,hero_id,data) values($1,$2,$3::jsonb) on conflict (character_id,hero_id) do update set data=excluded.data', [me.id, h.hero_id, JSON.stringify(h.data)]);
    for (const id of b.added) await q('delete from character_heroes where character_id=$1 and hero_id=$2', [me.id, id]);
    await q('update characters set level=$2, data=$3::jsonb where id=$1', [me.id, b.level, JSON.stringify(b.data)]);
    st.data.cards[FOE_ID] = b.foeCard; if (b.byRank) st.data.byRank = b.byRank; await q("update server_state set data=$2::jsonb where name='arena' and server_id=$1", [SV, JSON.stringify(st.data)]);
    console.log('đã hoàn lại'); process.exit(0);
  }
  const ids = T.atk.map((h) => h.hero_id);
  const old = await q('select hero_id,data from character_heroes where character_id=$1 and hero_id = any($2::int[])', [me.id, ids]);
  const ch = (await q('select level,data from characters where id=$1', [me.id]))[0];
  if (!fs.existsSync(BK)) fs.writeFileSync(BK, JSON.stringify({ heroes: old, added: ids.filter((i) => !old.some((o) => Number(o.hero_id) === i)), level: ch.level, data: ch.data, foeCard: st.data.cards[FOE_ID], byRank: st.data.byRank }));
  for (const h of T.atk) await q('insert into character_heroes(character_id,hero_id,data) values($1,$2,$3::jsonb) on conflict (character_id,hero_id) do update set data=excluded.data', [me.id, h.hero_id, JSON.stringify(h)]);
  const d = ch.data; d.arena = d.arena || {}; d.arena.lineups = d.arena.lineups || {}; d.arena.lineups['1'] = [ids];
  await q('update characters set level=99, data=$2::jsonb where id=$1', [me.id, JSON.stringify(d)]);
  const card = st.data.cards[FOE_ID]; if (!card) throw new Error('nhân vật ' + FOE_ID + ' không có thẻ thủ ở S' + SV);
  // MIRROR=1: đội thủ = chính đội công (cân sức ⇒ trận dài; đội thủ thật mạnh hơn đội công client tự dựng).
  card.def_recs = process.env.MIRROR === '1' ? T.atk : T.def; st.data.cards[FOE_ID] = card;
  // Đối thủ lên hạng 2 (ô Khiêu chiến đầu tiên của người hạng 1); hạng cũ của nó trả cho NPC.
  for (const r of Object.keys(st.data.byRank)) if (Number(st.data.byRank[r]) === FOE_ID) delete st.data.byRank[r];
  if (st.data.byRank['2'] && Number(st.data.byRank['2']) !== FOE_ID) throw new Error('hạng 2 đang có người thật ' + st.data.byRank['2']);
  st.data.byRank['2'] = FOE_ID; card.rank = 2;
  await q("update server_state set data=$2::jsonb where name='arena' and server_id=$1", [SV, JSON.stringify(st.data)]);
  console.log('trận nặng sẵn sàng: ' + USER + ' (char ' + me.id + ') đội công ' + ids.join(',') + ' · đối thủ char ' + FOE_ID + ' hạng ' + card.rank + ' thủ ' + card.def_recs.map((h) => h.hero_id).join(','));
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(9); });
