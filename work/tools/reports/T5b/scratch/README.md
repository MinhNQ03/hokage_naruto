# scratch — script dò dùng một lần (T5b)

Các script WS nhỏ dùng để dò nguyên nhân trong lúc làm T5b (trước khi có test chính thức). Giữ lại
để không còn bằng chứng nào nằm ngoài repo (review T5b điểm 4); KHÔNG phải test — test thật là
`work/tools/tests/t5b_persist.js`.

- `smoke.js` — signup + Login + PlayerInfo/GetLastGuide (kiểm nhanh sau khi merge).
- `p1.js` — Login + BuyBox 2 loại rương, in gold/stone (kiểm ghi DB lần đầu).
- `p2.js` — 3 tài khoản Login song song (dò lỗi `duplicate key ... characters_server_id_name_key`).
- `p3.js` — gửi BeforeSpecialFight không Login, xem reply (dò test cứng cổng 8899).
- `p4.js` — Chat với params dài (dò cột jsonb ledger/error_log).

Log bằng chứng nằm ở thư mục cha: `regress_after_merge_FAIL.log` (2 bước FAIL ngay sau merge),
`regress_before_review.log` (28/28 PASS trước review), `unique_name_error.log` (lỗi UNIQUE
(server_id,name)), `t5b_persist_run.log` (lần chạy test T5b gần nhất), `t5b_mock.log` (stdout của
mock do test tự khởi động lại, không commit).
