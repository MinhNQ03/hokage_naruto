-- 014_j135_wallet_photo.sql — J135: nạp tiền bằng ẢNH chuyển khoản (console) + đơn mua bằng ví.
--
-- Bảng chỉ ghi nhận việc GM đã xác nhận một ảnh CK: ai nạp, cho nhân vật nào, số tiền VND, số $ đã
-- cộng vào ví, ảnh (đường dẫn + sha256) và lý do. Ví của người chơi nằm trong characters.data
-- (misc.wallet) — cùng chủ ghi với game; file này KHÔNG thêm cột vào characters.
--
-- Idempotent như các migration trước.
CREATE TABLE IF NOT EXISTS recharge_photos (
  id           bigserial PRIMARY KEY,
  admin_id     bigint REFERENCES admin_users(id) ON DELETE SET NULL,
  account_id   bigint NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  character_id bigint NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  server_id    integer NOT NULL,
  content      text NOT NULL,              -- nội dung CK đã dán: "NR<id> <tên đăng nhập> S<server>"
  amount_vnd   bigint NOT NULL,            -- số tiền người chơi đã chuyển
  usd_cents    integer NOT NULL,           -- số $ cộng vào ví (cent), = amount_vnd × 4 / 1000
  sha256       text NOT NULL,              -- băm ẢNH: chống nạp lại cùng một ảnh
  image_path   text NOT NULL,
  image_bytes  integer NOT NULL DEFAULT 0,
  image_type   text NOT NULL DEFAULT '',
  reason       text NOT NULL DEFAULT '',
  mode         text NOT NULL DEFAULT 'direct', -- queued = online (delta), direct = ghi thẳng DB
  pending_id   bigint,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- Trùng ẢNH hoặc trùng (nội dung CK + số tiền) = nạp lại — chặn ở DB để hai request song song cũng
-- không lọt qua khe kiểm tra của ứng dụng.
CREATE UNIQUE INDEX IF NOT EXISTS recharge_photos_sha_idx ON recharge_photos (sha256);
CREATE UNIQUE INDEX IF NOT EXISTS recharge_photos_content_amount_idx ON recharge_photos (content, amount_vnd);
CREATE INDEX IF NOT EXISTS recharge_photos_created_idx ON recharge_photos (created_at DESC);
CREATE INDEX IF NOT EXISTS recharge_photos_character_idx ON recharge_photos (character_id, created_at DESC);
