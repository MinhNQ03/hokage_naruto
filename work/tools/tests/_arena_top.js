// J449: BXH Lực chiến chỉ ghi danh nhân vật trong top 50 Đấu trường (server_state 'arena'.byRank).
// Test dựng sẵn hạng Đấu trường cho nhân vật cần có mặt trên BXH Lực chiến. `q(text, params)` trả rows.
// putArenaTop(q, [id...], from) ⇒ id[i] giữ hạng from+i trên server của chính nó.
async function putArenaTop(q, ids, from) {
  let rank = Number(from) || 1;
  for (const id of ids) {
    const sid = Number((await q("SELECT server_id FROM characters WHERE id=$1", [id]))[0].server_id);
    await q(`INSERT INTO server_state (server_id, name, data, updated_at)
             VALUES ($1, 'arena', jsonb_build_object('byRank', jsonb_build_object($2::text, $3::bigint)), now())
             ON CONFLICT (server_id, name) DO UPDATE SET updated_at = now(), data = jsonb_set(
               COALESCE(server_state.data, '{}'::jsonb), '{byRank}',
               COALESCE(server_state.data->'byRank', '{}'::jsonb) || jsonb_build_object($2::text, $3::bigint))`,
      [sid, String(rank), Number(id)]);
    rank += 1;
  }
}
module.exports = { putArenaTop };
