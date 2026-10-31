-- 005_t7b.sql — T7b: hộp thư GM, giftcode, thông báo, đóng/mở server, nạp & các gói.
--
-- Bảng đã có từ 001_init.sql (mail, gift_codes, gift_code_uses, announcements, recharge_packages,
-- recharge_orders, servers) nên file này CHỈ thêm cột/index cần cho T7b và seed bảng gói nạp.
-- Idempotent (ADD COLUMN IF NOT EXISTS / ON CONFLICT DO NOTHING) như 001–004.
--
-- Dòng seed recharge_packages lấy nguyên từ config game, không gõ tay:
--   node work/admin/test/_gen_recharge_sql.js   (đọc goods + goods_drop của
--   work/decoded/res_vn/res/ConfigData.json: 19 gói, price tính bằng cent = cột goods.price)

-- ----- mail: thư do GM gửi ----------------------------------------------------
-- message_type = kiểu thư client hiểu (3 = hệ thống, xem baseModel/Mail.js); send_name = người gửi
-- hiển thị; admin_id = GM đã gửi (NULL với thư của game); batch_id = gom một lần gửi hàng loạt
-- (gửi cả server tạo 1 dòng/1 nhân vật, cùng batch_id).
ALTER TABLE mail ADD COLUMN IF NOT EXISTS message_type smallint NOT NULL DEFAULT 3;
ALTER TABLE mail ADD COLUMN IF NOT EXISTS send_name text NOT NULL DEFAULT 'Hệ thống';
ALTER TABLE mail ADD COLUMN IF NOT EXISTS admin_id bigint REFERENCES admin_users(id) ON DELETE SET NULL;
ALTER TABLE mail ADD COLUMN IF NOT EXISTS batch_id uuid;
CREATE INDEX IF NOT EXISTS mail_claimed_idx ON mail (character_id, claimed_at);
CREATE INDEX IF NOT EXISTS mail_batch_idx ON mail (batch_id);

-- ----- gift codes ------------------------------------------------------------
-- per_account > 1 cần đếm số lần một nhân vật đã dùng: gift_code_uses giữ 1 dòng/1 cặp
-- (code, character_id) với cột uses (xem 001_init.sql), không thêm dòng trùng khoá.
ALTER TABLE gift_codes ADD COLUMN IF NOT EXISTS note text;
ALTER TABLE gift_codes ADD COLUMN IF NOT EXISTS enabled boolean NOT NULL DEFAULT true;
ALTER TABLE gift_codes ADD COLUMN IF NOT EXISTS admin_id bigint REFERENCES admin_users(id) ON DELETE SET NULL;
ALTER TABLE gift_code_uses ADD COLUMN IF NOT EXISTS uses int NOT NULL DEFAULT 1;
ALTER TABLE gift_code_uses ADD COLUMN IF NOT EXISTS last_used_at timestamptz;
CREATE INDEX IF NOT EXISTS gift_code_uses_code_idx ON gift_code_uses (code);

-- ----- announcements --------------------------------------------------------
-- kind: 'marquee' = chữ chạy trong làng (Lantern/LanternInfo), 'notice' = bảng thông báo ở màn đăng
-- nhập (get_notifications). server_id NULL = mọi server.
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS title text NOT NULL DEFAULT '';
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'marquee';
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS interval_sec int NOT NULL DEFAULT 30;
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS enabled boolean NOT NULL DEFAULT true;
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS admin_id bigint REFERENCES admin_users(id) ON DELETE SET NULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'announcements_kind_chk') THEN
    ALTER TABLE announcements ADD CONSTRAINT announcements_kind_chk CHECK (kind IN ('marquee', 'notice'));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS announcements_active_idx ON announcements (kind, server_id, enabled);

-- ----- servers: thông báo bảo trì/đóng hiển thị cho người chơi ------------------
-- notice: câu gửi kèm mã lỗi Login khi server đóng/bảo trì (người chơi thấy đúng lý do);
-- status_at/status_by: lần đổi trạng thái gần nhất (ai đổi, khi nào) — nguồn phụ cho trang
-- Đóng/mở server, còn nhật ký đầy đủ vẫn ở admin_audit_log.
ALTER TABLE servers ADD COLUMN IF NOT EXISTS notice text;
ALTER TABLE servers ADD COLUMN IF NOT EXISTS status_at timestamptz;
ALTER TABLE servers ADD COLUMN IF NOT EXISTS status_by bigint REFERENCES admin_users(id) ON DELETE SET NULL;

-- ----- recharge: gói nạp + đơn nạp cấp tay ------------------------------------
ALTER TABLE recharge_packages ADD COLUMN IF NOT EXISTS note text;
ALTER TABLE recharge_packages ADD COLUMN IF NOT EXISTS sort int NOT NULL DEFAULT 0;
ALTER TABLE recharge_orders ADD COLUMN IF NOT EXISTS admin_id bigint REFERENCES admin_users(id) ON DELETE SET NULL;
ALTER TABLE recharge_orders ADD COLUMN IF NOT EXISTS reason text;
CREATE INDEX IF NOT EXISTS recharge_orders_account_idx ON recharge_orders (account_id, created_at);

INSERT INTO recharge_packages (id, name, price_cents, rewards, enabled) VALUES
  (1001, '$4.95 Siêu giảm giá', 495, '{"category":1,"drops":[{"type":15,"target_id":101001,"amount":1,"first_buy_extra_stone":0}]}', true),
  (1002, '$24.95 Siêu giảm giá', 2495, '{"category":1,"drops":[{"type":15,"target_id":101002,"amount":1,"first_buy_extra_stone":0}]}', true),
  (1003, '$49.95 Siêu giảm giá', 4995, '{"category":1,"drops":[{"type":15,"target_id":101003,"amount":1,"first_buy_extra_stone":0}]}', true),
  (1004, '$99.95 Siêu giảm giá', 9995, '{"category":1,"drops":[{"type":15,"target_id":101004,"amount":1,"first_buy_extra_stone":0}]}', true),
  (1005, '$249.95 Siêu giảm giá', 24995, '{"category":1,"drops":[{"type":15,"target_id":101005,"amount":1,"first_buy_extra_stone":0}]}', true),
  (1006, '$499.95 Siêu giảm giá', 49995, '{"category":1,"drops":[{"type":15,"target_id":101006,"amount":1,"first_buy_extra_stone":0}]}', true),
  (1007, '$749.95 Siêu giảm giá', 74995, '{"category":1,"drops":[{"type":15,"target_id":101007,"amount":1,"first_buy_extra_stone":0}]}', true),
  (3001, '2.500 Kim cương', 2475, '{"category":114,"drops":[{"type":5,"target_id":0,"amount":2500,"first_buy_extra_stone":2500}]}', true),
  (3002, '12.500 Kim cương', 12475, '{"category":114,"drops":[{"type":5,"target_id":0,"amount":12500,"first_buy_extra_stone":12500}]}', true),
  (3003, '25.000 Kim cương', 24975, '{"category":114,"drops":[{"type":5,"target_id":0,"amount":25000,"first_buy_extra_stone":25000}]}', true),
  (3004, '50.000 Kim cương', 49975, '{"category":114,"drops":[{"type":5,"target_id":0,"amount":50000,"first_buy_extra_stone":50000}]}', true),
  (3005, '125.000 Kim cương', 124975, '{"category":114,"drops":[{"type":5,"target_id":0,"amount":125000,"first_buy_extra_stone":125000}]}', true),
  (3006, '250.000 Kim cương', 249975, '{"category":114,"drops":[{"type":5,"target_id":0,"amount":250000,"first_buy_extra_stone":250000}]}', true),
  (3007, '375.000 Kim cương', 374975, '{"category":114,"drops":[{"type":5,"target_id":0,"amount":375000,"first_buy_extra_stone":375000}]}', true),
  (3101, 'Thẻ tháng', 5990, '{"category":0,"drops":[{"type":11,"target_id":0,"amount":30,"first_buy_extra_stone":6000}]}', true),
  (3102, 'Thẻ trọn đời', 29990, '{"category":0,"drops":[{"type":14,"target_id":0,"amount":0,"first_buy_extra_stone":30000}]}', true),
  (3103, 'Thẻ tháng vàng', 14990, '{"category":0,"drops":[{"type":12,"target_id":0,"amount":30,"first_buy_extra_stone":15000}]}', true),
  (3104, 'Thẻ tuần vàng', 9990, '{"category":0,"drops":[{"type":16,"target_id":0,"amount":7,"first_buy_extra_stone":10000}]}', true),
  (3105, 'Thẻ tuần bạch kim', 29990, '{"category":0,"drops":[{"type":17,"target_id":0,"amount":7,"first_buy_extra_stone":30000}]}', true)
ON CONFLICT (id) DO NOTHING;
