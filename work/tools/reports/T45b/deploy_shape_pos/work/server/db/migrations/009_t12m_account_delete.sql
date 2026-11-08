-- 009_t12m_account_delete.sql — T12m: web admin XOÁ TÀI KHOẢN (xoá mềm / khôi phục / xoá vĩnh viễn).
--
-- Xoá MỀM (vai trò gm) = tài khoản không đăng nhập được nữa + mọi nhân vật của nó biến khỏi game
-- (bảng hạng Đấu trường, bang hội, chat, danh bạ tên). Dữ liệu vẫn còn nguyên để KHÔI PHỤC trong 30
-- ngày; xoá VĨNH VIỄN (vai trò owner, chỉ sau khi đã xoá mềm) mới DELETE thật.
--
--   accounts.deleted_at    NULL = bình thường; khác NULL = đã xoá mềm (Login từ chối, xem index.js +
--                          db/accounts.js signin). Đây là nguồn DUY NHẤT quyết định tài khoản bị xoá —
--                          không đọc banned_until (khoá và xoá là hai việc khác nhau, xoá không đặt
--                          banned_until nên mở khoá không vô tình khôi phục tài khoản).
--   accounts.deleted_by    quản trị viên đã xoá (audit đầy đủ vẫn ở admin_audit_log).
--   accounts.delete_reason lý do GM gõ (bắt buộc ở API) — GHI CHÚ NỘI BỘ, KHÔNG hiện cho người chơi
--                          (T12n: câu Login chỉ là câu chung ở server/errors.js E.accountDeleted).
--   characters.deleted_name  TÊN ĐÃ GIẢI PHÓNG: lúc xoá mềm character.name được đặt về '' (không đặt
--                          tên) để unique index một phần `characters_server_lower_name_key` (005) nhả
--                          tên ra cho người khác dùng, và danh bạ tên trong server/name_index.js cũng
--                          nhả. Khôi phục: nếu tên còn trống thì trả lại, nếu người khác đã lấy thì để
--                          '' (người chơi phải đặt tên mới — như tài khoản chưa đặt tên).
--                          Không thêm bảng phụ: tên cũ chỉ là một cột của chính nhân vật đó.
--
-- Dữ liệu cũ (tài khoản chưa từng bị xoá): mọi cột mới là NULL/'', không phải chuyển gì.
-- Idempotent như 001–008.
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS deleted_by bigint REFERENCES admin_users(id) ON DELETE SET NULL;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS delete_reason text;
ALTER TABLE characters ADD COLUMN IF NOT EXISTS deleted_name text;

-- Trang Tài khoản lọc "đã xoá" và đếm tài khoản chờ xoá vĩnh viễn: index một phần, chỉ gồm dòng đã xoá.
CREATE INDEX IF NOT EXISTS accounts_deleted_idx ON accounts (deleted_at DESC) WHERE deleted_at IS NOT NULL;

COMMENT ON COLUMN accounts.deleted_at IS 'Xoá mềm: khác NULL ⇒ Login từ chối, nhân vật bị gỡ khỏi state chung';
COMMENT ON COLUMN accounts.deleted_by IS 'Quản trị viên đã xoá (admin_users.id); lịch sử đầy đủ ở admin_audit_log';
COMMENT ON COLUMN accounts.delete_reason IS 'Lý do xoá do GM nhập (bắt buộc)';
COMMENT ON COLUMN characters.deleted_name IS 'Tên đã giải phóng lúc xoá mềm (characters.name = ''''); khôi phục nếu còn trống';
