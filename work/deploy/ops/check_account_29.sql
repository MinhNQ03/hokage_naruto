-- T262: CHỈ ĐỌC (SELECT). Chạy trên VPS:  psql "$DATABASE" -v cid=29 -f check_account_29.sql | less
-- (đổi nhân vật: -v cid=<id>). Không ghi gì vào DB.
\if :{?cid} \else \set cid 29 \endif
\echo '== 1. nhân vật (online_at khác NULL = đang online: KHÔNG chạy revoke_dupes.js --apply)'
SELECT id, account_id, server_id, name, level, vip_lv, gold, stone, online_at, last_seen_at FROM characters WHERE id = :cid;

\echo '== 2. ninja tool đang giữ trong túi (characters.data->tools) và đang mặc (character_heroes.data.ninja_tool_1..6)'
SELECT t.key AS tool_id, t.value AS bag_amount FROM characters c, jsonb_each_text(c.data->'tools') t WHERE c.id = :cid AND t.value::int > 0 ORDER BY t.key::int;
SELECT h.hero_id, h.data->>'ninja_tool_1' t1, h.data->>'ninja_tool_2' t2, h.data->>'ninja_tool_3' t3, h.data->>'ninja_tool_4' t4, h.data->>'ninja_tool_5' t5, h.data->>'ninja_tool_6' t6 FROM character_heroes h WHERE h.character_id = :cid ORDER BY h.hero_id;

\echo '== 3. đang giữ vs TỔNG ledger (lệch > 0 = số giữ nhiều hơn mọi nguồn đã ghi: nghi nhân bản/ghi tay ngoài game)'
WITH held AS (
  SELECT 'tool'::text kind, t.key::bigint ref_id, t.value::bigint amt FROM characters c, jsonb_each_text(c.data->'tools') t WHERE c.id = :cid
  UNION ALL SELECT 'item', item_id, amount FROM character_items WHERE character_id = :cid
  UNION ALL SELECT 'equip', equip_id, amount FROM character_equips WHERE character_id = :cid),
led AS (SELECT kind, ref_id, SUM(delta) net FROM ledger WHERE character_id = :cid AND kind IN ('tool','item','equip') GROUP BY kind, ref_id)
SELECT COALESCE(h.kind, l.kind) kind, COALESCE(h.ref_id, l.ref_id) ref_id, COALESCE(h.amt, 0) held, COALESCE(l.net, 0) ledger_net, COALESCE(h.amt, 0) - COALESCE(l.net, 0) AS excess
FROM held h FULL JOIN led l ON l.kind = h.kind AND l.ref_id = h.ref_id
WHERE COALESCE(h.amt, 0) <> COALESCE(l.net, 0) ORDER BY excess DESC LIMIT 100;

\echo '== 4. nguồn nhận (delta > 0) theo lệnh cho tool/item/equip, nhiều nhất trước (lệnh lạ/lặp bất thường = nguồn nhân bản)'
SELECT kind, ref_id, cmd, source, COUNT(*) lan, SUM(delta) tong_nhan, MIN(ts) tu, MAX(ts) den FROM ledger
WHERE character_id = :cid AND delta > 0 AND kind IN ('tool','item','equip') GROUP BY kind, ref_id, cmd, source ORDER BY SUM(delta) DESC LIMIT 80;

\echo '== 5. lệnh nhận đồ MIỄN PHÍ lặp (lần/ngày cao): FiveStar (lỗi T262), v.v.'
SELECT cmd, COUNT(*) lan, COUNT(DISTINCT date_trunc('day', ts)) ngay FROM ledger WHERE character_id = :cid AND delta > 0 AND kind IN ('tool','item','equip') GROUP BY cmd HAVING COUNT(*) >= 20 ORDER BY lan DESC;

\echo '== 6. thư / quà / mã quà đã nhận'
SELECT source, message_type, COUNT(*) FROM mail WHERE character_id = :cid GROUP BY source, message_type ORDER BY 3 DESC;
SELECT COUNT(*) gift_code_uses FROM gift_code_uses WHERE character_id = :cid;

\echo '== 7. 40 dòng ledger tool/item/equip gần nhất'
SELECT ts, cmd, kind, ref_id, delta, before, after, source FROM ledger WHERE character_id = :cid AND kind IN ('tool','item','equip') ORDER BY id DESC LIMIT 40;
