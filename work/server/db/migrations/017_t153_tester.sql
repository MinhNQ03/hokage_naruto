-- 017_t153_tester.sql — T153/J153: tài khoản TESTER vào được server ĐÓNG / BẢO TRÌ / ẨN để kiểm thử
-- trước khi mở cho người chơi.
--
-- accounts.is_tester  false = người chơi thường (mọi hành vi giữ nguyên).
--                     true  = serverList trả MỌI server (kể cả hidden) với status 1 và tên kèm hậu tố
--                             " [Đóng]" / " [Bảo trì]" / " [Ẩn]"; Login bỏ qua chặn status/hidden (vẫn
--                             giữ chặn deleted_at/banned); bảo trì toàn bộ KHÔNG ngắt socket.
-- Bật/tắt qua web admin (POST /api/accounts/:id/tester, quyền gm, ghi admin_audit_log).
--
-- Dữ liệu cũ: mọi tài khoản đều là người chơi thường, không phải chuyển gì. Idempotent như 001–016.
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS is_tester boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN accounts.is_tester IS 'Tài khoản TESTER: vào được server đóng/bảo trì/ẩn; không bị ngắt khi bảo trì toàn bộ';
