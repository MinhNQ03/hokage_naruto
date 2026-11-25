# J414: Huyết Nguyệt, kinh tế chìa và độ khó theo log server thật (25/11/2026)

## Số liệu server thật (log `[coboss] tran` 22–24/11, chỉ đọc)
- **Thắng có thưởng mỗi người mỗi ngày: 20–32 trận.** Ví dụ pid 38: 32 trận ngày 23/11, 24 trận ngày 24/11.
- **Chìa vàng nhận mỗi ngày: 100–166.** pid 38 nhận 166 chìa ngày 24/11.
  - Gói nạp chỉ cho: Thẻ tuần vàng 5/ngày, Thẻ tuần bạch kim 15/ngày, Thẻ tháng bạch kim 20/ngày.
  - Chìa vàng là nguyên liệu rèn trang bị cấp cao nhất (100 chìa một món).
  - Cày free được gấp 5–8 lần thẻ nạp, nên **mua thẻ không còn ý nghĩa**.
- **Nguồn chìa sắt dư:**
  - Thư hạng Boss Liên server (`cs_boss.js` IRON_KEY_BY_RANK): hạng 1 nhận 10/ngày, hạng 11–20 nhận 3. Server ~26 người nên ai cũng có hạng.
  - 3 lượt free/ngày.
  - Thẻ tháng.
  - Túi đang giữ 16–33 chìa mỗi người.
- **Độ khó mức 6 (đội hình cũ, máu ×130):** thắng 24/24 trận, mỗi trận 15–20 giây. Đội 4 mạnh + 1 người 1% sát thương vẫn thắng tuyệt đối.
- **Độ khó mức 8 (máu ×330, công ×17):** thắng 17/19 trận, ~63 giây/trận.
  - Sim `--boost 1.35` với đội hình cũ cho 10/10. Tức là hệ số mô phỏng vẫn khớp server thật.

## Chốt (nguyên tắc: người cày giỏi vẫn có lợi, nhưng KHÔNG thay được thẻ nạp)
1. **Trần trận nhận thưởng: tối đa 5 trận/ngày/người** (`coboss.reward_daily_cap` = 5).
   - Đếm theo trận BẮT ĐẦU ở chế độ nhận thưởng, cả lượt free lẫn chìa trong túi.
   - Hết trần thì vẫn vào được chế độ Trợ giúp (không quà). Chìa trong túi giữ nguyên, ngày sau dùng tiếp.
   - Băng Tinh (3/ngày) và Điểm Tuyết (3 trận/ngày) vẫn nằm trong trần 5 này.
2. **Chìa vàng mỗi trận thắng theo mức:**

   | Mức | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
   |---|---|---|---|---|---|---|---|
   | Cũ | 2 | 3 | 4 | 5 | 6 | 8 | 10 |
   | **Mới** | 1 | 1 | 2 | 2 | 3 | 3 | 4 |

   - Tối đa: 5 trận × 3 chìa = 15/ngày ở mức 8, bằng Thẻ tuần bạch kim.
   - Mức 9 thắng ~30% nên kỳ vọng ~6 chìa/ngày.
   - Người nạp thẻ + cày = gấp đôi, nên thẻ có giá trị trở lại.
3. **Thư hạng Boss Liên server:** hạng 1 = 3 chìa sắt, hạng 2–3 = 2, hạng 4–10 = 1, hạng 11 trở đi = 0.
4. **Mức 7 trở lên: Vĩ thú MIỄN KHỐNG CHẾ.**
   - Bao gồm choáng / đóng băng / ngủ / hoá đá / câm / trói / đẩy lùi / kéo / hất tung.
   - Làm theo đúng mẫu cờ `cc_guard` (J384): thêm cờ bản ghi `cc_immune`, chỉ coboss gán khi mức ≥ 7.
   - Engine không có cờ thì hành vi giữ nguyên byte (t309 golden).
   - Chữ nổi "MIỄN KHỐNG CHẾ" hiện 1 lần mỗi trận.
   - Gyūki ở mức ≥ 7 thì khống chế không cắt được TỤ; chỉ giết hoặc phá khiên mới chặn được.
5. **Cân lại mức 7–9 sau khi bật miễn khống chế:** sim `j402_cob.js --boost 1.35 --rooms real`, ≥ 40 trận mỗi mức.
   - Mục tiêu đội top: mức 7 ~70%, mức 8 ~50%, mức 9 ~30%.
   - Mức 6 giữ ×230 (sim 87,5%, ~69 giây).
6. **Chữ luật** (rule_vars + CoBossHub):
   - "Mỗi ngày tối đa 5 trận nhận thưởng; hết lượt vẫn Trợ giúp được."
   - "Mức 7+: Vĩ thú miễn khống chế."
   - Bảng chìa vàng theo mức đọc từ tunables, không ghi cứng.

## Không đổi
- Thắng thì quà chia đều cho mọi người có sát thương > 0, theo người dùng chốt ([[ninja-coboss-equal-reward]]). Chống lạm phát bằng trần trận + độ khó.

## Nhật ký thực hiện
- 25/11: Opus đọc log server thật và chốt. Phát hiện bản 1.0.7.116 thiếu `res/hero_head_beast.plist`, nên máy thật kẹt Loading 0% (cổng Waydroid chặn kịp). Đã thêm Vĩ thú vào danh sách đóng gói của make.js, kèm chặn bằng code: tệp nào resource.js nạp mà không có trong gói gốc lẫn gói nóng thì dừng build.
- 25/11 (sau phản hồi người dùng: "mức 6 chìa vàng bằng nhau thì đánh mức 6 làm gì"). Opus sửa:
  - Quà chia đều theo d (mức 9 chỉ hơn mức 8 12,5% dù tỉ lệ thắng tụt từ 50% xuống 30%) khiến mức cao LỖ khi tính trung bình. Người chơi sẽ chỉ cày mức dễ.
  - **Trần = 5 trận THẮNG nhận thưởng/ngày.** Thua thì mất chìa nhưng không tính vào trần.
  - Chìa vàng theo mức 1..9: 0,0,1,1,1,2,3,4,5.
  - Hệ số tiền/đá/hoa hồng theo mức 1..9: 1,2,3,4,5,6,5,8,10,12,5 (đọc là 6,5 và 12,5).
  - Mức càng cao thì quà mỗi ngày càng nhiều. Rủi ro nằm ở chìa sắt mất khi thua.
- 25/11: người dùng chốt chìa vàng mức 3..9 = 1,1,2,2,3,3,4 (giữ bảng cũ). Hoa hồng/đá/tiền vẫn tăng theo hệ số 5→6,5→8→10→12,5 nên mỗi mức cao hơn vẫn được nhiều hơn.
- 25/11 (Sonnet, thi công J414): (a) ĐỔI SO VỚI BẢN TRÊN theo Opus/người dùng: trần `coboss.reward_daily_cap`=5 đếm TRẬN THẮNG nhận thưởng (dayCounts.coboss_rwin, cộng khi thắng + chế độ thưởng + không low_share); thua vẫn tốn chìa/lượt nhưng không dùng trần; hết trần ⇒ "Hôm nay đã đủ 5 trận thắng nhận thưởng — vẫn có thể Trợ giúp"; info có turns.rewardLeft/reward_left/reward_cap. (b) Chìa vàng người dùng chốt đè lên: mức 1..9 = 0,0,1,1,2,2,3,3,4. (c) Quà vàng/KC/Hoa Hồng theo `coboss.reward_factor_1..9` = 1,2,3,4,5,6.5,8,10,12.5 (thay × độ khó); chìa bạc giữ nguyên. (d) Chìa sắt thư hạng Boss Liên 3/2/1/0. (e) Engine: cờ `cc_immune` (Hero.ccImmune, đuôi biên bản 414414, hasCcImmune trong 9 nhánh choáng/câm/hỗn loạn/định thân/ếch/thuỷ lao/ngủ/kéo/ôm kéo + đẩy/hất qua hasPushImmune; Gyūki TỤ không bị cắt; chữ nổi "MIỄN KHỐNG CHẾ" mã 21 một lần/trận). bossTeam gắn cờ khi mức ≥ 7. (f) Cân lại mức 7–9 (sim j402 --boost 1.35 --rooms real --n 40): hp/công 250/14→65/6 (27/40=68%, 42s), 280/14.5→66/6.5 (20/40=50%, 43s), 305/15→55/7 (12/40=30%, 38s); trước khi cân, giữ cũ + miễn khống chế ⇒ 0/40 (đội chết sau ~15s).
- 25/11 (Sonnet): CÂN LẠI LẦN 2 mức 7–9 theo yêu cầu Opus (trận dài hơn, công thấp/máu cao): hp/công 205/2, 194/2.1, 200/2.2 (def giữ). Sim j402 --boost 1.35 --rooms real --n 40: mức 7 29/40=73% 82.7s, mức 8 21/40=52% 85.9s, mức 9 11/40=28% 88s (trần trận 90s; thua = hết giờ nên tb ≥ ~80s khi thắng ~70%). Bảng 65/6, 66/6.5, 55/7 ở dòng trên đã THAY.
- 25/11 (người dùng: mức 7–9 vẫn thắng cao): cân lại cho phòng mạnh nhất server, mục tiêu 70/45/25/10%. Sim 40 trận đội thật 24/11 --boost 1.35: mức 6 ×250/×14 = 67,5%; mức 7 ×207/×2,6 ≈ 45% (nội suy giữa 52,5% và 32,5%); mức 8 ×206/×2,1 = 27,5%; mức 9 ×212/×2,5 ≈ 10% (giữa 15% và 5%).
- 25/11 (J417, người dùng): trả chìa sắt thư hạng Boss Liên Server về bảng cũ 10/8/6/5/4/3/2/1. Lý do: trần 5 trận THẮNG/ngày đã chặn spam, chìa dư người chơi để dành; sau này sẽ cho đổi tướng bằng Mật Quyển nên vàng/chìa vàng từ cày boss không gây lạm phát kéo dài.
- 25/11 (người dùng): trần trận thắng nhận thưởng 5 → **15**/ngày. Đã đặt trên prod bằng admin tunable (coboss.reward_daily_cap=15, 13:51) + đổi mặc định trong code.
