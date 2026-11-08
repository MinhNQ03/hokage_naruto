-- 010_t12n_audit_actor.sql — T12n: bước TỰ XOÁ VĨNH VIỄN hằng ngày ghi admin_audit_log với
-- actor = 'system' (không có quản trị viên nào bấm tay), trong khi mọi thao tác của web admin giữ
-- actor = 'admin'.
--
-- Vì sao phải nới `admin_id`: cột này NOT NULL + FK tới admin_users (001_init.sql) — tiến trình systemd
-- không có tài khoản quản trị nào để trỏ tới. KHÔNG tạo một dòng admin_users giả: bảng đó là tài khoản
-- ĐĂNG NHẬP của console, thêm dòng "system" nghĩa là thêm một tài khoản có thể đăng nhập.
-- `actor` là cột mới, mọi dòng cũ (và mọi route admin hiện có) nhận mặc định 'admin'.
ALTER TABLE admin_audit_log ALTER COLUMN admin_id DROP NOT NULL;
ALTER TABLE admin_audit_log ADD COLUMN IF NOT EXISTS actor text NOT NULL DEFAULT 'admin';

COMMENT ON COLUMN admin_audit_log.admin_id IS
  'Quản trị viên bấm thao tác (admin_users.id); NULL khi actor = ''system'' (tiến trình tự động)';
COMMENT ON COLUMN admin_audit_log.actor IS
  '''admin'' = thao tác qua web quản trị; ''system'' = tiến trình tự động (T12n tự xoá sau 30 ngày)';

-- Trang Lịch sử lọc được cả hai loại; index nhỏ, chỉ thêm khi cần.
CREATE INDEX IF NOT EXISTS admin_audit_log_actor_idx ON admin_audit_log (actor, created_at DESC);
