-- 006_t3q4_mail_box.sql — T3q4: thư thưởng hạng Đấu trường hằng ngày (và mọi thư của GAME, không phải
-- GM) cần mang theo hai thứ mà client đọc để vẽ quà:
--   box_id : rương thưởng (MailReward.js:321-345 đọc `data.box_id` > 0 ⇒ liệt kê `Config.box_drop[box_id]`)
--   params : dữ liệu riêng của loại thư (thư loại 2 đọc `params.rank`: MailReward.js:44)
-- Thư GM (T7b) không dùng hai cột này: `attachments` vẫn là quà của GM, mặc định box_id = 0 như cũ.
-- Idempotent như 001–005.
ALTER TABLE mail ADD COLUMN IF NOT EXISTS box_id integer NOT NULL DEFAULT 0;
ALTER TABLE mail ADD COLUMN IF NOT EXISTS params jsonb;
COMMENT ON COLUMN mail.box_id IS 'Rương thưởng (box_drop.box_id) — thư loại 2 (thưởng hạng đấu trường) dùng';
COMMENT ON COLUMN mail.params IS 'Dữ liệu riêng của loại thư (vd {"rank":6} cho thư loại 2)';
