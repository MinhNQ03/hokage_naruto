-- 003_admin_pending.sql — hàng đợi thay đổi của GM cho nhân vật ĐANG ONLINE (T7a review, điểm 1).
--
-- Lý do: T5b giữ state nhân vật trong RAM và ghi lại DB sau MỖI lệnh của người chơi. Nếu admin
-- UPDATE thẳng bảng characters khi nhân vật còn phiên chơi thì lệnh kế tiếp của người chơi ghi đè
-- mất thay đổi của admin ("ghi đè mất dữ liệu"). Vì vậy:
--   * nhân vật KHÔNG online  -> admin UPDATE characters + ghi ledger ngay (như trước);
--   * nhân vật ĐANG online   -> admin KHÔNG đụng characters; ghi 1 dòng ở bảng này rồi phát delta
--     đầy đủ qua pg_notify('ninja_admin'); game server áp delta vào state RAM, tự ghi DB + ledger
--     (source='admin', admin_id, params.audit_id) rồi đánh dấu dòng này applied/rejected.
--
-- Cột characters.online_at là nơi game server đánh dấu phiên đang mở (set khi Login, NULL khi
-- disconnect). Trong nhánh T7a này game chưa set (việc đó làm ở bước hoà nhập sau T5b), nên admin
-- tạm dùng last_seen_at trong cửa sổ 5 phút làm dấu hiệu "có thể đang online" — xem lib/online.js.
ALTER TABLE characters ADD COLUMN IF NOT EXISTS online_at timestamptz;

CREATE TABLE IF NOT EXISTS admin_pending_changes (
  id           bigserial PRIMARY KEY,
  character_id bigint NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  kind         text NOT NULL,          -- gold | stone | sp | vip | level (item/hero cho T7b)
  ref_id       bigint,                 -- id vật phẩm/tướng khi kind = item/hero
  delta        bigint NOT NULL,
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'applied', 'rejected')),
  reason       text NOT NULL,
  audit_id     bigint REFERENCES admin_audit_log(id) ON DELETE SET NULL,
  admin_id     bigint REFERENCES admin_users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  applied_at   timestamptz,
  error        text
);
CREATE INDEX IF NOT EXISTS admin_pending_character_idx ON admin_pending_changes (character_id, status);
CREATE INDEX IF NOT EXISTS admin_pending_status_idx ON admin_pending_changes (status, created_at);
