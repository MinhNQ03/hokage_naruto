-- 013_t31_tunables.sql — T31 (#176): thông số server chỉnh từ console admin, áp ngay không restart.
--
-- Mỗi dòng là MỘT khoá trong bảng khoá của work/server/tunables.js (mặc định/min/max/mô tả nằm ở ĐÓ,
-- không chép sang đây để chỉ có một nguồn). `server_id = 0` = toàn cục: bản test chạy một tiến trình
-- game cho mọi server nên mọi server chơi chung một bộ giá trị; cột để sẵn nếu sau này tách tiến trình.
--
-- Không có dòng nào trong bảng ⇒ server dùng ĐÚNG mặc định trong code (hành vi y như trước T31). Đặt
-- lại mặc định = XOÁ dòng, không ghi lại giá trị mặc định (để sau này đổi mặc định trong code là có tác
-- dụng với mọi khoá chưa ai chỉnh).
CREATE TABLE IF NOT EXISTS server_tunables (
  server_id  integer NOT NULL DEFAULT 0,
  key        text    NOT NULL,
  value      numeric NOT NULL,
  admin_id   integer,
  reason     text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (server_id, key)
);
COMMENT ON TABLE server_tunables IS
  'T31 #176: giá trị thông số server do GM đặt (đè mặc định trong work/server/tunables.js); server_id=0 là toàn cục';
COMMENT ON COLUMN server_tunables.value IS
  'Giá trị hiện hành; ngoài [min,max] của tunables.js thì server kẹp lại khi nạp, không chết tiến trình';
