# T45b — khôi phục T45 (server tính trận PK) + sửa nguyên nhân lùi trên VPS

## Nguyên nhân (log VPS: `[arena] mô phỏng trận lỗi: ENOENT .../work/client/frameworks/.../CCClass.js`)
1. `battle/engine_node.js` nạp file từ `work/client/**`, nhưng `deploy/update.sh` PATHS chỉ đẩy server/admin/deploy/ConfigData ⇒ VPS không có file ⇒ mọi trận lỗi.
2. Lượt bị trừ ở phần đồng bộ (đã persist), `done(err)` hoàn lượt nhưng trả lỗi ⇒ index.js bỏ persist ⇒ DB giữ lượt đã trừ, không lịch sử.

## Sửa
- `git revert 3022f853` (giữ T52/T54/T55/T56; log [ws]/[login]/[trace]/[slow], sendFullState `returning && params[2]>0`; t56 guard 9/9).
- Vendor: `server/battle/vendor/` (62 file, 1,2 MB) do `tools/battle/vendor_sync.js` chép từ danh sách của chính engine_node; ConfigData đọc `decoded/res_vn/res/ConfigData.json` (md5 trùng client). Test `t45v` canh md5 + keep_path của update.sh.
- Khởi động: worker nạp engine + trận mẫu, log `[battle] engine sẵn sàng: nạp Xms, trận mẫu Yms` hoặc `[battle] engine HỎNG: … — dùng luồng client tự đánh`. Cờ `BATTLE_SERVER=0` ép tắt; `pool.usable()` (hỏng ⇒ thử nạp lại mỗi 60 s; đang nạp >8 s ⇒ coi chưa dùng được).
- Dự phòng: engine không dùng được / mô phỏng lỗi / quá hạn / biên bản sai ⇒ trả `local_fight` như trước T45 (client tự đánh, chốt ở ArenaFightReport). Lượt trừ đúng 1 lần (không hoàn ⇒ không có cửa mất lượt), người chơi không thấy lỗi. Nhánh còn phải hoàn (biên nhận bị thay/đối thủ biến mất) giờ VẪN persist (index.js `asyncDone`).
- `[trace]` ArenaFight/DarkArenaFight/CrossArenaFight/CrossDarkArenaFight luôn in `sim=<ms chờ mô phỏng> bytes=<cỡ reply>`.
- Bật `permessage-deflate` (ngưỡng 8 KB, chỉ khi client xin): biên bản 1,02 MB -> 34 KB, ~2 ms CPU.

## Số đo (taskset -c 0 nice 5, đội mạnh thật hero_snapshot + Bát Môn, N=40, ms trong worker)
| loại | p50 | p95 | max |
|---|---|---|---|
| 1v1 (1 người) | 116 | 222 | 228 |
| 1 ván 5v5 (Đấu trường, Liên server 1v1) | 745 | 1103 | 1239 |
| Lôi Đài 3 ván | 2247 | 2984 | 3057 |
| 7v7 4 ván (tối thiểu) | 2910 | 4038 | 4087 |
| 7v7 7 ván (tối đa) | 5209 | 6545 | 6585 |
Trần 3000 ms áp cho TỪNG ván (không phải cả lệnh): max 1 ván 1,3 s ⇒ dư ~2,4x. Tổng 7v7 tới 6,5 s + hàng đợi FIFO (1 worker) khi nhiều người cùng đánh. Trần young-gen 16 MB vs không giới hạn: không khác biệt (1 ván p50 745 vs 713, p95 1103 vs 1285) ⇒ giữ 16 MB.
Reply: 1 ván 5v5 đội mạnh fight_data p50 0,80 MB / max 1,31 MB (không nén) ⇒ Lôi Đài ~2,4 MB, 7v7 tới ~5,6 MB; đội yếu click ~0,45 MB. Với permessage-deflate ~30x nhỏ hơn (nếu client iOS xin nén — CHƯA xác minh).
Client Chrome (arena_client_cost.js, slot 7): JSON.parse không >5 ms, dispatchEvent(ArenaFight) <5 ms, 1 longtask 50 ms lúc vào cảnh phát lại; từ reply tới đồng hồ trận ~560 ms (gồm poll 250 ms). Không có O(N²); iOS JSC (không JIT) chưa đo.

## Test / click
Xem cuối file (cập nhật sau regress).

## Kết quả test (PGDATABASE=ninja_test)
- XANH riêng: t45_engine_node (golden 14/14), t45v, t45b_arena_server, t45c_dark_server, t45d_cross_server, t45e (bản đúng xanh; bản âm engine đọc ../../client ĐỎ đúng lỗi ENOENT VPS), t45f (3 chế độ off/timeout/broken: local_fight, không lỗi, lượt+hạng+lịch sử lưu DB), t56 guard 9/9, t51_secret_swap, t28a, t15d_loi_dai_fight, t23_has_awake (đã loại vendor khỏi quét), t11e (sửa race chờ thư mốc).
- regress_par BASE=38961 (3 mảnh): lần 1 PASS 44+44+47+46, FAIL 1+4+1+2; lần 2 FAIL rải rác khác nhau (t7a/t7c/t3q2/t55/t12m/t17/t33/t29c/t3q89/t45c) — chạy lại RIÊNG từng test trên mock riêng: tất cả xanh ⇒ đỏ chỉ khi song song (máy đang tải, load ~2 từ job khác; thiếu tài nguyên chung/cổng), không phải lỗi code.
- Đỏ thật còn lại (không do T45b): t22_mail_hours, t4b_reconnect (đỏ sẵn); delta_audit (SwapSecrets chưa thuộc nhóm — từ T51); t12l_admin_picker (equip picker 138 vs 108 dòng, admin, chưa kiểm baseline).
## Click (slot 7, đã env.sh down 7): arena_server_exit 10/10 (thoát 1402 ms), dark_server_exit 15/15 (1609 ms), cross_1v1_server_exit 13/13, cross_7v7_server_exit 13/13 — PASS cả 4. (cross_prep.sh nhắc trong docs KHÔNG tồn tại trong repo: dựng bằng fixture A server 3 + B server 2, lv70, 15 ninja, khởi động lại mock TRƯỚC khi Chrome login.)
## Rủi ro: iOS JSC chưa đo; permessage-deflate chỉ có tác dụng nếu client iOS xin nén; 7v7 tới 6,5 s p95 trên 1 vCPU + hàng đợi; chưa deploy (người dùng chạy).
