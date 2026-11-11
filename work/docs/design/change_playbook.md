# Playbook: thêm tính năng / đổi chỉ số (rút từ đợt 11/11)
Mỗi dòng = một lỗi đã xảy ra. Đọc TRƯỚC khi lên kế hoạch; chỗ có [code] là đã chặn bằng test/hook.

## A. Trước khi kết luận
1. Số lạ từ ảnh/máy người dùng ⇒ HỎI nguồn gốc trước (5904/224 là ramen mua, không phải lỗi kho — suýt sửa sai phạt người nạp).
2. Không kết luận từ 1 trường dữ liệu (atk_inc ⇒ "Kakashi yếu" sai). Tính bằng HÀM server, đo bằng sim.
3. Sim bất thường ở 1 tướng ⇒ đối chiếu máy thật trước khi mở job dò engine (Lee "0%" sai: sim kẹt di chuyển cận chiến).
4. Tra nguồn/chỗ tiêu vật phẩm: ConfigData + sự kiện admin (events.json, events_schema type 15 Đổi thưởng) + handler. Thiếu ⇒ đề xuất thừa (shop mới).

## B. Thiết kế cơ chế
5. Mọi cơ chế "bù / thưởng thêm" phải chạy qua cả 4 kiểu người: cày nhiều, ít online, người NẠP (vật phẩm mua vượt trần), tài khoản phụ. Không phạt người nạp, không cộng dồn vô hạn — test 2 chu kỳ liên tiếp.
6. Phần theo chủ (duyên, hệ số…) cộng vào BẢN SAO ở MỌI đầu ra, không ghi DB, NPC không có (stat_pipeline.md). [code: t_stat_paths]
7. Đầu ra = MỌI lệnh client gọi trả dữ liệu đó (push, reply GetHeros/Hero, đăng nhập, PvP, lính thuê), không chỉ chỗ gọi hàm — #163 lọt vì GetHeros/Hero.
8. Đo cân bằng: sim.js theo hồ sơ người chơi THẬT (--profile top/mid, số từ prod), N ≥ 200 (±3,5 điểm), có ô đối chứng, không thay đúng tướng mạnh nhất.
9. Ít người (10–20/ngày) nhưng phải chạy đúng tới 1000+: NPC lấp chỗ, ngưỡng theo phân vị khi đông, không vòng O(N²).
10. Hỏi người dùng các quyết định giá trị (giữ Baryon, bỏ máy cũ) TRƯỚC khi phân tích sâu phương án họ không muốn.

## C. Làm & kiểm
11. Phát hành = regress sạch + CLICK kiểm từng mục trên client như điện thoại + chỉ khi đó mới đưa lệnh deploy. [code: deploy gate]
12. Click kiểm đọc số trên ĐÚNG màn người chơi xem (màn thông tin ninja), không đọc biến JS.
13. Mỗi agent làm trên worktree/clone riêng; không đổi nhánh trong worktree master khi agent khác đang dùng.
14. Đề giao agent: lệnh/tham số đầy đủ (vd `id:17` — thiếu bậc ⇒ cả lượt đo vô dụng), dòng `TÁI HIỆN: …` đúng định dạng. [code: rerun_on_api_error]
15. Dừng job = giết theo cwd + kiểm lại; script gọi script khác dùng đường dẫn tuyệt đối. [code: stop_job, watch.sh]
16. Tra code master bằng index `home-minhnq03-Downloads-ninja-worktrees-master` (repo chính có thể cũ).

## D. Phân vai (tiết kiệm token)
17. Opus: quyết định, viết đề, duyệt diff, trả lời. Haiku: tra dữ kiện, chạy thí nghiệm, sửa ≤10 dòng có file:dòng. Sonnet: khi haiku hỏng 1 lần (vd kịch bản click mới). DeepSeek: dò gốc / logic nhiều file, trần token cứng.
18. Agent chạy quá ~100 lượt cho việc đơn giản ⇒ dừng, lấy kết quả đã ghi file.

## E. Thêm sau regress 11/11
19. Gói push bổ sung chỉ chứa ĐÚNG trường cần sửa (T141 gửi cả attr ⇒ vàng client bị ghi đè số cũ, t1c đỏ).
20. Dữ liệu có khoá chống trùng (thư hệ thống unique theo kind) thì ẨN (expires_at) chứ không DELETE — xoá cứng làm mất khoá, server gửi lại bản mới (J142, t11c đỏ).
21. Test chạy riêng phải dùng đúng môi trường regress (MOCK_TEST=1 BATTLE_SYNC_REPLY=1 MOCK_RESET=1 + tự bật mock), không thì đỏ giả.
22. Báo người dùng bằng điều NGƯỜI CHƠI THẤY, không bằng tên kỹ thuật ("chặn kế thừa cấp skill" bị hiểu thành ninja nhận skill của ninja khác — thật ra là ô skill mới giữ cấp ô cũ khi thức tỉnh). Tính năng mới phải có mục "người chơi thấy / kiểm tra ở đâu".
