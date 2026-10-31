# Bằng chứng: mock KẸT khi ramp nhanh (trước khi sửa vòng chờ pool ở Login)

Quan sát ngày 2026-10-31, mock cổng 8905 (schema j8, `MOCK_TEST=1`), lệnh:

```
cd work/tools
MOCK_PORT=8905 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j8,public" \
  LOAD_BOTS=100 LOAD_SERVERS=3 LOAD_DURATION_MS=60000 LOAD_RAMP_MS=10000 \
  LOAD_KILL_PCT=0 LOAD_RESTART=0 LOAD_VERIFY=0 LOAD_TAG=log_on node load_test.js
```

Sau ~10 s (300 bot login dồn trong 10 s) bài test KHÔNG kết thúc; lệnh gọi bị kill ở 180 s.
Đo trực tiếp trên mock (cùng lúc):

```
$ curl -s http://127.0.0.1:8905/__metrics
{"pid":818965,"uptime_s":213,"online":0,"ws_open":0,"mem":{"rss_mb":147.6},
 "persist":{"enqueued":2712,"written":204,"failed":0,"queued":2508,...}}
```

- mock vẫn trả lời HTTP (`/__metrics` OK) nhưng **hàng đợi persist đứng ở 2508 lượt chờ, chỉ 204 lượt ghi**, 0 lỗi.
- Postgres lúc đó RẢNH (không có transaction/khoá nào):

```
$ psql ... -c "SELECT pid,state,wait_event_type,left(query,40) FROM pg_stat_activity WHERE datname='ninja_test'"
 pid   | state | wait_event_type |   q
 819001| idle  | Client          | COMMIT
 819002| idle  | Client          | COMMIT
 ...   (20 kết nối của pool đều idle)
```

⇒ kết nối pool bị GIỮ ở phía Node (không phải Postgres chậm/khoá). Đường giữ lâu duy nhất lúc đó là
`db/characters.getOrCreate()`: nó lấy một client rồi `await NAME_INDEX.ensureLoaded()` — mà
`ensureLoaded` cũng cần một client khác. Khi 20 lượt Login dồn cùng lúc, cả 20 client bị giữ và cùng
chờ bản nạp danh bạ; request lấy client của `ensureLoaded` xếp sau các Login đang chờ → không ai nhả
→ mock kẹt im lặng (không exception, nên không có dòng nào trong `error_log`).

Sửa: `db/characters.js` nạp danh bạ tên TRƯỚC khi giữ client (xem `getOrCreate`), cộng thêm
`GET /__metrics` trả `pg.{total,idle,waiting}` để nhìn thấy pool cạn, và `load_test.js` có bộ phát
hiện kẹt (hàng đợi > 50 mà `written` không tăng trong 6 s → FAIL thay vì treo).

Đo lại sau khi sửa: xem `T5c.md` mục "Trước/sau".
