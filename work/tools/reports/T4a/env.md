# T4a — môi trường riêng của job

Job này chạy song song với các job khác trên cùng máy, nên mọi thứ nằm trong một cổng + một schema riêng:

```
MOCK_PORT=8902
PGDATABASE=ninja_test
PGOPTIONS="-c search_path=j5,public"   # schema j5 trước, public sau (extension citext nằm ở public)
```

## Vì sao phải sửa `db/config.js`
`node-postgres` **không** đọc biến môi trường `PGOPTIONS` (chỉ `psql`/libpq đọc). Trước T4a, `PGOPTIONS`
bị bỏ qua ⇒ mọi bảng vẫn nằm ở `public` của `ninja_test` (đụng job khác). Nay `db/config.js` truyền
`PGOPTIONS` vào tham số khởi tạo `options` của `pg.Pool` (đúng semantics libpq), nên mỗi worktree có
schema riêng. `db/migrate.js` in ra `schema: <tên> (search_path=...)` để kiểm ngay.

Kiểm trước khi chạy `MOCK_RESET`/`regress`:

```bash
cd work/server && PGDATABASE=ninja_test PGOPTIONS="-c search_path=j5,public" node db/migrate.js
# schema: j5 (search_path=j5, public)
# schema check: 18 bảng của migration đều nằm trong j5
# migrations up to date (5 file(s), 0 applied) on ninja_test.j5
```

## Migration ghim vào schema riêng
Với `search_path=j5,public`, `CREATE TABLE IF NOT EXISTS x` sẽ **bỏ qua** nếu `public.x` đã tồn tại (job
khác tạo) và server sẽ đọc dữ liệu của job khác. Vì vậy `db/migrate.js`:
1. lấy schema đầu tiên của search_path, `SET search_path TO <schema đó>` cho phần DDL;
2. chạy xong kiểm mọi bảng mà các file migration khai báo đều nằm trong schema đó (fail rõ nếu không).

## Kiểu `citext` trong schema riêng
`001_init.sql` dùng `citext` cho `username`. Phần extension `citext` đã được cài ở `public` (bootstrap.sh),
mỗi database chỉ cài được MỘT lần, nên `CREATE EXTENSION` trong j5 bị bỏ qua và kiểu không tìm thấy khi
`search_path=j5`. j5 có một shim tương đương (so sánh không phân biệt hoa/thường như citext):

```sql
CREATE COLLATION IF NOT EXISTS ci (provider = icu, locale = 'und-u-ks-level2', deterministic = false);
CREATE DOMAIN citext AS text COLLATE ci;
```

Chỉ tạo một lần trong schema j5 (`ninja_test`), không đụng `public`.

## Chạy
```bash
MOCK_PORT=8902 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j5,public" bash work/tools/regress.sh
```

## Khác biệt phải sửa trong tool cũ
`work/tools/tests/t3q2_account_id.js` kiểm `accA > 1` ⇒ FAIL trên DB test sạch (tài khoản đầu tiên có
id 1). Đã đổi thành `accA >= 1` (giữ nguyên ý kiểm: hai tài khoản có id khác nhau, không phải id cứng).
