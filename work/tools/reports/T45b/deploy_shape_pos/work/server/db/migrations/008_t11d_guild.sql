-- 008_t11d_guild.sql — T11d: state CHUNG của server (bang hội) phải bền qua restart mock.
--
-- Vì sao một bảng chung thay vì bảng riêng cho từng tính năng: bang hội là state của MỘT SERVER
-- (mọi thành viên cùng server thấy cùng danh sách bang, cùng quỹ, cùng tài nguyên bang), không phải
-- state của một nhân vật — nên nó không thuộc `characters` và cũng không được nằm trong biến module
-- của handler (isolation_audit chặn biến module: dữ liệu người này lẫn sang server khác).
-- Mỗi (server_id, name) là một "kho" JSONB; hiện dùng name = 'guild' (xem server/guild_store.js).
--
-- Dữ liệu cũ: trước T11d bang hội chỉ nằm trong RAM của handler (server_store), KHÔNG có dòng nào
-- trong DB — nên bản migration này không phải chuyển dữ liệu. Khi nạp, guild_store chấp nhận cả
-- trường hợp chưa có dòng (server mới bắt đầu với 0 bang, không dựng bang giả) và trường hợp dòng
-- thiếu khoá (một phần dữ liệu cũ) bằng cách điền khung rỗng cho đúng khoá đó.
-- Idempotent như 001–007.
CREATE TABLE IF NOT EXISTS server_state (
  server_id  integer     NOT NULL,
  name       text        NOT NULL,
  data       jsonb       NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (server_id, name)
);
COMMENT ON TABLE server_state IS 'Trạng thái CHUNG của server (không theo nhân vật). name = kho: ''guild'' = bang hội.';
COMMENT ON COLUMN server_state.data IS 'Nội dung kho (JSONB) — xem server/guild_store.js cho kho ''guild''';
