-- 023_j462_ranked.sql — J462 Đấu Hạng Nhẫn Giả (liên server): MỖI NGƯỜI MỘT DÒNG.
-- Trước đây cả bảng (đội thủ 7 ninja của mọi người, ~4,5 KB/người) nằm trong MỘT ô server_state và bị ghi lại
-- nguyên khối sau mỗi trận ⇒ 2.000 người ≈ 9 MB/lần ghi trên tiến trình game từng OOM (J465).
-- Nay: ranked_entries giữ thẻ từng người, chỉ ghi dòng vừa đổi; server_state(0,'ranked') chỉ còn
-- {season, payout, focus} (nhỏ). Bảng cũ trong server_state tự chuyển sang lúc nạp (server/ranked.js).
-- Idempotent như 001–022.
CREATE TABLE IF NOT EXISTS ranked_entries (
  pid        bigint PRIMARY KEY,
  sid        integer,
  data       jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ranked_entries_sid ON ranked_entries (sid);
COMMENT ON TABLE ranked_entries IS 'J462: thẻ Đấu Hạng từng người (RP, bậc, đội thủ) — server/ranked.js';

-- J462: nhật ký Đấu Hạng (truy vết khiếu nại; ranked_log.js tự dọn > 45 ngày)
CREATE TABLE IF NOT EXISTS ranked_log (id bigserial PRIMARY KEY, t timestamptz NOT NULL DEFAULT now(), pid bigint NOT NULL, ev text NOT NULL, d jsonb NOT NULL);
CREATE INDEX IF NOT EXISTS ranked_log_pid_t ON ranked_log (pid, t);
