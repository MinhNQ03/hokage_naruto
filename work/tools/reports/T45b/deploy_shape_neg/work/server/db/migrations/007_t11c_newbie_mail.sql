-- 007_t11c_newbie_mail.sql — bug #26: thư tân thủ gửi MỘT lần cho mỗi nhân vật.
--
-- Thư tân thủ là thư của GAME (message_type 3 = hệ thống, Mail.js:27-47), ghi vào bảng `mail` như thư
-- thưởng hạng Đấu trường (006) để: (a) tài khoản mới mở hòm thư là thấy, (b) nhân vật offline vẫn nhận
-- được ở lần đăng nhập sau, (c) KHÔNG gửi trùng khi đăng nhập lại.
--
-- Chống trùng ở tầng DB (một nguồn sự thật, không phụ thuộc trạng thái RAM): mỗi nhân vật chỉ có tối đa
-- một dòng cho mỗi `params->>'kind'`. PostgreSQL coi NULL là khác nhau trong unique index, nên thư GM và
-- thư thưởng hạng (không có `kind`) không bị ràng buộc này đụng tới.
-- Idempotent như 001–006.
CREATE UNIQUE INDEX IF NOT EXISTS mail_kind_uniq ON mail (character_id, (params->>'kind'));
COMMENT ON INDEX mail_kind_uniq IS 'Mỗi nhân vật tối đa 1 thư cho mỗi params.kind (vd kind=newbie: thư tân thủ, bug #26)';
