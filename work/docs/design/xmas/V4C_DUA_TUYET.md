# Đua Tuyết v4c: tách "đua nạp" và "mốc cày" (Opus chốt 25/11/2026)

## Phương án đã loại
**Điểm = lượt quay + 5 × số trận Huyết Nguyệt thắng, áp cho cả bảng xếp hạng.** Có 3 lỗ:
1. **Đổi luật xếp hạng giữa mùa là bất công với người nạp.** Người nạp mua lượt để giữ top 10 / khung 904, rồi bị người đánh boss vượt mất.
2. **Chìa sắt mua được bằng gói.** Nếu không có trần, trận Huyết Nguyệt lại thành đua ví. Còn nếu có trần 3 trận/ngày, mọi người chăm đều chạm trần, cùng 105 điểm/tuần. Hoà điểm hàng loạt thì bảng xếp hạng vô nghĩa.
3. **Trộn hai thước đo vào một bảng** thì nhóm nào cũng thấy thiệt. Học Viện Ninja tách Top Nạp riêng và Top Đấu Trường riêng chính vì lý do này.

## Chốt
- **Top 10 và khung 904 giữ nguyên:** xếp theo lượt quay. Đây là phần kích nạp, rõ ràng, không đổi giữa mùa.
- **Mốc tuần đổi sang "Điểm Tuyết", từ tuần 07/12 trở đi.**
  - Điểm Tuyết = lượt quay + 5 × trận Huyết Nguyệt **nhận thưởng** (đã tiêu chìa) thắng ở mức ≥ 5.
  - Trận Huyết Nguyệt tính tối đa **3 trận/ngày**, dùng CHUNG bộ đếm với Băng Tinh (`bag(sid).ice`), nên chỉ có một nguồn sự thật.
  - Mốc là quà cá nhân, không tranh với ai. Người cày chăm tới được mốc mà không cướp hạng của người nạp.
- **Lực chiến** đã có bảng riêng là BXH Huyết Nguyệt (quà chìa 5-3-1). Không tạo thêm bảng, vì server chỉ ~26 người, chia nhiều bảng thì mỗi bảng vắng.

## Lỗ hổng đã chặn
- **Trợ giúp** (không tiêu chìa): 0 điểm. Chặn nick phụ kéo hộ.
- **Kết quả trận:** do engine server chốt (`engine_node`), không tin client. Điểm cộng ở cùng chỗ chốt quà với hook Băng Tinh (`coboss.js`, gọi một lần). Không cộng khi thua, khi thoát trận hay khi đánh mức < 5.
- **Mốc đổi ngày:** dùng `gameDay`/`reset_hour` như mọi bộ đếm xmas. Tuần dùng `lb_period` weekKey.
  - Trận trước 07/12 không tính hồi tố.
  - Tuần 23/11 và 30/11 giữ mốc cũ theo lượt quay.
- **Cấp tối thiểu** `xmas.min_lv` và sự kiện đóng: 0 điểm.
- **Nhận mốc:** theo tuần, mỗi mốc 1 lần, server kiểm. Đổi tuần thì mốc tuần cũ chưa nhận vẫn nhận được đến hết ngày đóng tiệm (05/01), giống mốc hiện tại. Agent phải kiểm hành vi đang có và giữ nguyên.
- **Cân mốc:** trong 1 tuần, người không nạp mà chăm được ≈ 8 lượt + 105 = ~113 điểm.
  - Chỉnh ngưỡng mốc tuần từ 07/12 sao cho người chăm chạm 2–3 mốc đầu, KHÔNG chạm mốc cuối.
  - Mốc cuối dành cho người quay nhiều.
  - Kiểm bằng `tools/xmas/sim_economy.py --v4`.
- **Client:**
  - Nhãn "lượt" ở mốc đổi thành "điểm" khi server gửi `unit: "pt"`. Thiếu trường này thì client hiện như cũ.
  - Dòng chú: "Điểm Tuyết = lượt quay + 5 × trận Huyết Nguyệt thắng (tối đa 3/ngày)".
  - Phần này đi qua cập nhật nóng, cùng đợt với J409/J410.

## Nhật ký thực hiện
- 25/11: Opus chốt thiết kế. Làm sau khi J411 xong, vì cùng sửa `xmas.js`.
- 25/11: J411 đã gộp vào master. Bắt đầu làm v4c.
- 25/11: J412 xong server+client. `xmas.js`: `noteRaceBoss`, `racePt`, mốc theo tuần (`milestones_pt` từ `pt_from_week` 20261207); `bossIceCells` thêm đếm `w` (≤3 trận/ngày, cùng bộ đếm Băng Tinh) và cờ `.race`; `coboss.js` 2 dòng (gán `row.racePt`, gọi `noteRaceBoss` ở saveProgress, một lần/trận). Mốc mới 40/80/140 điểm (người chăm ~113 chạm 2 mốc đầu, không chạm mốc cuối). `race_me.weeks[]` thêm `unit:"pt"` + `pts` cho tuần mới. BXH/khung/min_spins vẫn theo lượt. Test `tools/tests/t412_race_points.js` 20 PASS; t366_xmas_core có đóng băng `pt_from_week` quanh khối mốc cũ. Chưa phát.
