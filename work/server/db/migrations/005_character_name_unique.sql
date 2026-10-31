-- 005_character_name_unique.sql — tên hiển thị duy nhất trên mỗi server (review T4a điểm 1).
--
-- Danh bạ tên trong server/name_index.js là chốt chặn đồng bộ cho handler đổi tên, nhưng hai tiến trình
-- (hoặc hai lệnh sát nhau) vẫn có thể cùng lọt. Unique index MỘT PHẦN dưới đây chặn ở tầng DB mà không
-- cấm tên rỗng: mọi nhân vật mới đều bắt đầu với name = '' (chưa đặt tên) nên không được tính là trùng.
--
-- DB đã có dữ liệu (tạo bằng code trước T4a) có thể đã trùng tên, nên dọn trước rồi mới tạo index:
--  · "Nhẫn Giả" là tên mặc định cũ, không phải tên người chơi chọn → về '' (chưa đặt tên, được đổi tên
--    lần đầu miễn phí như tài khoản mới);
--  · tên trùng khác: nhân vật tạo sớm nhất giữ tên, các nhân vật sau thêm hậu tố " <id>".
UPDATE characters SET name = '' WHERE name = 'Nhẫn Giả';
UPDATE characters c SET name = c.name || ' ' || c.id
  FROM (SELECT id, row_number() OVER (PARTITION BY server_id, lower(name) ORDER BY id) AS rn
          FROM characters WHERE name <> '') d
 WHERE c.id = d.id AND d.rn > 1;
CREATE UNIQUE INDEX IF NOT EXISTS characters_server_lower_name_key
  ON characters (server_id, lower(name))
  WHERE name <> '';
