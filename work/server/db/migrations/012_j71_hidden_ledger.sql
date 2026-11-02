-- 012_j71_hidden_ledger.sql — J71: #146 ẩn server khỏi màn chọn server + #147 dọn ledger phình.
--
-- #146: GM cần ẩn HÀNG LOẠT server khỏi danh sách chọn server (kể cả người đã có nhân vật ở đó) mà
-- vẫn giữ dữ liệu. `hidden` tách KHỎI `status`: status nói "server đóng/bảo trì" (vẫn hiện trong danh
-- sách, mã 5/7), hidden nói "không tồn tại với người chơi" (danh sách không trả về, Login từ chối bằng
-- đúng câu của server đóng). Mặc định false nên mọi server hiện có giữ nguyên hành vi.
ALTER TABLE servers ADD COLUMN IF NOT EXISTS hidden boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN servers.hidden IS
  'TRUE = ẩn khỏi danh sách chọn server và từ chối Login (J71 #146); dữ liệu giữ nguyên, bỏ ẩn để mở lại';

-- #147: bộ dọn ledger lọc theo (source, ts) và (source, kind, ts) theo lô — thiếu index thì mỗi lô quét
-- cả bảng. Tạo bằng IF NOT EXISTS để chạy lại migration không lỗi.
CREATE INDEX IF NOT EXISTS ledger_source_ts_idx ON ledger (source, ts);
CREATE INDEX IF NOT EXISTS ledger_source_kind_ts_idx ON ledger (source, kind, ts);
