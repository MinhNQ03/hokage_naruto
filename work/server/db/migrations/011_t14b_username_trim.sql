-- 011_t14b_username_trim.sql — J50/#130: tài khoản cũ lưu tên kèm khoảng trắng/xuống dòng thì KHÔNG
-- đăng nhập được khi người chơi gõ tên sạch.
--
-- Vì sao: work/server/db/accounts.js `normUsername` cắt khoảng trắng hai đầu mọi tên người chơi gõ, còn
-- `signin` khớp "tên đã cắt" HOẶC "nguyên văn" — nên bản ghi tạo TRƯỚC bước chuẩn hoá (ví dụ
-- username = "apk01test\n", độ dài 10, psql in `apk01test+`) không bao giờ khớp khi người chơi gõ
-- "apk01test" ⇒ /auth trả err_code 3 "sai tài khoản/mật khẩu" dù mật khẩu đúng (kể cả sau khi admin đặt
-- lại mật khẩu). Dọn dữ liệu cũ ở ĐÂY; mã nguồn KHÔNG tự cắt khoảng trắng của bản ghi khi đăng nhập
-- (đối chứng âm của test t14b: TRƯỚC migration phải đăng nhập thất bại, SAU mới được).
--
-- Tập ký tự PHẢI đúng tập `String.prototype.trim()` của JS (mục WhiteSpace + LineTerminator, cùng tập
-- accounts.js dùng qua `String.prototype.trim`): TAB \t, VT \v, FF \f, SPACE, NBSP U+00A0, OGHAM U+1680,
-- U+2000-U+200A, LS U+2028, PS U+2029, NNBSP U+202F, MMSP U+205F, IDEOGRAPHIC U+3000, BOM U+FEFF, LF \n,
-- CR \r. Không dùng `\s` của Postgres (`[[:space:]]` phụ thuộc locale, không chắc bằng tập của JS).
--
-- Luật (J50):
--  · bỏ khoảng trắng hai đầu của accounts.username;
--  · tên sạch ĐÃ thuộc tài khoản KHÁC (so bằng citext ⇒ trùng cả khi khác hoa/thường) ⇒ GIỮ NGUYÊN bản
--    ghi đó, KHÔNG gộp, KHÔNG xoá, chỉ RAISE NOTICE liệt kê id để quản trị viên xử lý tay;
--  · tên chỉ gồm khoảng trắng ⇒ giữ nguyên (không biến thành tên rỗng không ai đăng nhập được) + NOTICE;
--  · migration KHÔNG được lỗi: mọi lỗi trùng (unique_violation) bắt trong khối EXCEPTION rồi giữ nguyên;
--  · chạy lại lần hai KHÔNG đổi gì (sau lần đầu chỉ còn các bản ghi bị giữ nguyên vì trùng tên).
DO $mig$
DECLARE
  -- Tập ký tự của String.prototype.trim() — sửa tập này là phải sửa bên JS (accounts.js normUsername).
  ws        CONSTANT text := '[\u0009\u000a\u000b\u000c\u000d\u0020\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]';
  pattern   CONSTANT text := '^' || ws || '+|' || ws || '+$';
  r         record;
  v_clean   text;
  v_show    text;
  v_trimmed bigint[] := '{}';
  v_kept    bigint[] := '{}';
BEGIN
  -- COLLATE "default": schema test dựng `citext` bằng DOMAIN trên collation ICU KHÔNG tất định
  -- (db/migrate.js ensureCitext) nên regexp_replace trên giá trị đó bị từ chối; về collation mặc định
  -- của DB là so khớp từng ký tự như mong đợi (cùng cách admin/api/accounts.js xử lý cột citext).
  FOR r IN SELECT id, username::text COLLATE "default" AS raw FROM accounts ORDER BY id LOOP
    v_clean := regexp_replace(r.raw, pattern, '', 'g');
    -- In tên còn khoảng trắng trên MỘT dòng NOTICE: \n, \r, \t thành chữ đọc được (không xuống dòng thật).
    v_show := replace(replace(replace(r.raw, chr(10), '\n'), chr(13), '\r'), chr(9), '\t');
    CONTINUE WHEN v_clean = r.raw;

    IF v_clean = '' THEN
      v_kept := v_kept || r.id;
      RAISE NOTICE '011_t14b: accounts#% tên chỉ gồm khoảng trắng, giữ nguyên', r.id;
      CONTINUE;
    END IF;

    -- So bằng citext: "apk01test" và "APK01TEST" là CÙNG một tên ⇒ không được đổi rồi làm lỗi unique.
    IF EXISTS (SELECT 1 FROM accounts o WHERE o.id <> r.id AND o.username = v_clean::citext) THEN
      v_kept := v_kept || r.id;
      RAISE NOTICE '011_t14b: accounts#% (%) trùng tên sạch % với tài khoản khác — giữ nguyên',
        r.id, v_show, v_clean;
      CONTINUE;
    END IF;

    BEGIN
      UPDATE accounts SET username = v_clean WHERE id = r.id;
    EXCEPTION WHEN unique_violation THEN
      -- Hai bản ghi cùng dọn về một tên (hoặc một tiến trình khác vừa chiếm): giữ nguyên, không lỗi.
      v_kept := v_kept || r.id;
      RAISE NOTICE '011_t14b: accounts#% (%) trùng tên sạch % vừa bị chiếm — giữ nguyên',
        r.id, v_show, v_clean;
      CONTINUE;
    END;

    v_trimmed := v_trimmed || r.id;
    RAISE NOTICE '011_t14b: accounts#% (% -> %)', r.id, v_show, v_clean;
  END LOOP;

  RAISE NOTICE '011_t14b_username_trim: đổi % tài khoản, giữ nguyên % (id giữ nguyên: %)',
    coalesce(array_length(v_trimmed, 1), 0), coalesce(array_length(v_kept, 1), 0),
    coalesce(array_to_string(v_kept, ', '), '—');
END
$mig$;
