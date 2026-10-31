# Shinobi Saga (Ninja Rebirth) — bản test chạy trên trình duyệt

Toàn bộ nằm trong `work/`. Không sửa `bản_test.ipa` hay `work/ipa/`.

## Chạy game

Cần Postgres (một lần: `sudo bash work/server/db/bootstrap.sh` → `~/.config/ninja-game/db.env`).

Terminal 1 — game server (đăng nhập HTTP + WebSocket, lưu Postgres sau mỗi lệnh):
```
cd work/server
node db/migrate.js     # áp migration mới (an toàn khi chạy lại)
node index.js          # cổng 8899 (đổi bằng MOCK_PORT)
```

Terminal 2 — server tĩnh cho client:
```
cd work/client
python3 -m http.server 8080 --bind 127.0.0.1
```

Terminal 3 (tuỳ chọn) — web admin GM:
```
cd work/admin
node create_admin.js <tên> owner   # lần đầu, tạo tài khoản owner
node server.js                     # http://127.0.0.1:8890
```

Mở http://127.0.0.1:8080/index.html bằng Chrome.
Luồng: "Lập tức đăng nhập" → "Bắt đầu ngay" → "Vào game" → "Bỏ qua" (intro) → "OK".

## Tài khoản test

Đăng ký tài khoản mới ở màn đăng nhập; mỗi tài khoản có nhân vật riêng trên từng server (S1/S2/S3),
lưu trong Postgres DB `ninja`, giữ nguyên qua restart. Tài khoản mới nào cũng bắt đầu như nhau
(`work/server/data/starter.json`: Naruto/Sasuke/Sakura Lv1, 2 sách EXP, 12 nhẫn thuật ×30, tiền theo
`global_var INIT_*`). Hồ sơ Admin cũ (VIP 15, cấp 50) chỉ còn khi chạy `MOCK_ADMIN=1`.
Kiểm nhanh hành trình người chơi mới: `MOCK_PORT=8899 node work/tools/journey/journey.js`.

## Thư mục

| Thư mục | Nội dung |
|---|---|
| `decoder/` | Bộ giải mã asset DDS (`dds.py`, `decode_all.py`) và chuyển texture CCZ sang PNG (`ccz2png*.py`) |
| `decoded/` | Asset đã giải mã (plist, json, png) |
| `client/` | Bản client web: engine cocos2d-html5 3.12 trong `frameworks/`, source game trong `src/` |
| `server/` | Mock backend. Handler cơ bản trong `index.js`, mở rộng trong `handlers_ext.js` và `handlers/*.js` (`z_seed_*` ghi đè sau cùng) |
| `tools/` | Công cụ test (bên dưới) |

Sau khi giải mã lại asset, chạy `python3 build_client_tree.py` để dựng lại `client/res` và `client/res_vn`.

## Công cụ test (`tools/`)

- `cdp_run.js` — chạy Chrome headless, bấm theo tọa độ, chụp màn hình, ghi log.
- `sweep.js` / `sweep_deep.js` — đăng nhập rồi tự gọi từng nút (và nút trong popup), ghi lệnh gửi, toast lỗi, lỗi JS.
- `scan_commands.py` — quét lệnh client gửi và trường dữ liệu listener đọc.
- `check_paths.js` — gọi mock, báo trường dữ liệu thiếu hoặc rỗng.
- `peek.js`, `err_test.js` — gọi thử một lệnh qua WebSocket.

Quy trình quét và sửa lỗi cho AI agent: `.claude/skills/ninja-bug-scan/SKILL.md`.

## Giới hạn đã biết

- Chế độ liên server đóng có chủ ý (3 server S1/S2/S3 chạy trong một tiến trình, chưa ghép trận liên server).
- RAID BOSS: tạo phòng, vào phòng bằng mã, chọn ninja được; bắt đầu trận và xem lại trận cần replay thật nên báo lỗi.
- 6 lệnh đấu cần replay trận thật (đấu nhóm, đấu trường liên server, boss liên server, đấu trường bóng tối) báo `ERROR_REPLAYDATA`. Đấu trường thường chạy được (bỏ qua replay, hiện màn kết quả).
- Nhãn "账号 / 密码" vẽ sẵn trong ảnh đăng nhập đã được vẽ lại thành "Tài khoản / Mật khẩu" trong `decoded/res_vn/res/landing.png` (bản gốc: `landing.orig.png`). Nếu chạy lại bộ giải mã, phải sửa lại ảnh này.
- Thiếu một số file ngay từ bản build gốc: `res/biantai.*`, `res/exp_top.png`, `res/exp_bottom.png`.
