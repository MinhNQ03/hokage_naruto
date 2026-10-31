-- 005_character_name_unique.sql — tên hiển thị duy nhất trên mỗi server (review T4a điểm 1).
--
-- Danh bạ tên trong server/name_index.js là chốt chặn đồng bộ cho handler đổi tên, nhưng hai tiến trình
-- (hoặc hai lệnh sát nhau) vẫn có thể cùng lọt. Unique index MỘT PHẦN dưới đây chặn ở tầng DB mà không
-- cấm tên rỗng: mọi nhân vật mới đều bắt đầu với name = '' (chưa đặt tên) nên không được tính là trùng.
CREATE UNIQUE INDEX IF NOT EXISTS characters_server_lower_name_key
  ON characters (server_id, lower(name))
  WHERE name <> '';
