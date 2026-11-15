# deploy/ops — xử lý nhân bản đồ (T262), nhân vật id 29 (AmThamBenEm)
Chạy trên VPS, NHÂN VẬT PHẢI OFFLINE. Không script nào xoá nhân vật.
1. Đọc (chỉ SELECT):  `psql "$DATABASE_URL" -v cid=29 -f check_account_29.sql > /tmp/acc29.txt`
   Mục 3 = số giữ nhiều hơn tổng ledger; mục 4/5 = lệnh nhận lặp bất thường (vd `FiveStar`).
2. Lập kế hoạch (mặc định dry-run, không ghi):
   `node revoke_dupes.js --char 29 --cmd FiveStar tool:150007:10 item:10020:5`
   `--cmd` = lệnh (ledger.cmd) bạn xác định là lỗi: tổng delta>0 của chúng + phần giữ-vượt-ledger là mức "chứng minh được".
   Số trừ > mức chứng minh hoặc > số đang giữ ⇒ TỪ CHỐI cả lô. Nhân vật online/mới online < 10 phút ⇒ từ chối.
3. Áp dụng: thêm `--apply` (tự sao lưu `backup_char29_<ts>.json` ở `--backup-dir`, trừ trong 1 transaction, ghi ledger `revoke_dupes`).
Quay lại: dùng JSON sao lưu (characters/character_items/character_equips/character_heroes) để khôi phục tay.
Kết nối: biến PG* hoặc ~/.config/ninja-game/db.env; thử trên DB khác bằng `--schema`.
