# Sổ cân bằng tướng

## Cách làm một lần cân bằng (không bắt người chơi tải lại)
1. Đo hiện trạng: `python3 work/tools/balance/round_robin.py - 40` (12 tướng key, q17, ~1–2 phút).
2. Thử thay đổi mà không sửa gì: viết `thử.json` rồi `python3 work/tools/balance/round_robin.py thử.json 40`
   (định dạng xem `try_patch.js`; trường đã có trong `balance_patch.json` thì sửa thẳng tệp đó, vì vá chính áp sau).
   Xem từng trận: `node work/tools/balance/sim.js --a <id>:17 --b <id>:17 --n 1 --profile top --trace`.
3. Chốt: sửa `work/server/balance_patch.json` (NGUỒN DUY NHẤT) → `node work/tools/balance/sync_patch.js`
   (chép vào client `src/mainCtrl/Config.js` + bản vendor engine) → `sync_patch.js --check` → test t158.
4. Phát hành: deploy server (`update.sh`) + cập nhật nóng (Config.js nằm trong src/ nên đi được hotfix).
5. Ghi một mục mới dưới đây + soạn thông báo đăng nhập (admin → Thông báo, loại `notice`, ≤ 500 ký tự).

Mục tiêu "cân bằng": tướng key nằm 40–60 % vòng tròn, mỗi tướng có ít nhất 1 trận khắc chế; sửa theo NÉT RIÊNG
của tướng (đọc intro kỹ năng), dùng hiệu ứng có sẵn, mốc lấy theo tướng cùng hạng — không chế hiệu ứng mới.

## Kiến thức engine (đã kiểm 12/11)
- Kỹ năng theo phẩm chất (`hero_quality_up`): q11 mở ô 5; q12–q16 thay ô 1→5 bằng bản 30xxx. Ô 11/12 (40xxx) =
  thiên phú, chọn 1 làm chiêu thứ 6 (`Hero.initTFSkill`). Kỹ năng ẩn gắn theo id trong `BattleUnit.js` ~226-320
  (Minato 20826 cả đội hút máu + né 35 %; Rinnegan Sasuke 20836/20837; Ashura 20846…).
- `var_N_type` 1 = hệ số nhân công, 0 = số cố định + inc×cấp. `start_rnd` = lượt ra đầu, `cd_rnd` = hồi chiêu.
- 5 STUN bị bị động giải (50 JIEYIN cả đội / 63 JIEYIN1 bản thân) xoá; 65 STUN_EXT KHÔNG giải được — đây là
  chênh lệch chính giữa nhóm đầu và nhóm dưới. 58 né đòn áp cho cả vật lý lẫn chakra.
- Bị động (type 1): hiệu ứng phòng thủ đặt ở var_1 mới có tác dụng (đặt var_2 thì không).

## Lịch sử
### Bản vá 1 — 12/11/2026 (J158, hotfix 1.0.7.6) — Sage Minato + Rinnegan Sasuke
Trước: vòng tròn Minato 31 %, Rinnegan Sasuke 16 %, cả 2 thua 0 % trước 6 tướng đầu.
Gốc: khống chế là STUN thường (bị giải), đòn rất nhỏ, ra chiêu chậm ⇒ trận ~40 s, nhóm đầu hạ địch 11–25 s;
Sasuke là tướng chakra nhưng đòn thường thay thế (Indra's Arrow) tính vật lý theo công thấp nhất bảng.
- Minato: 30822 Shisekiyojin+ choáng→STUN_EXT, ra lượt 0 (cũ 2), hồi 4 (cũ 5); 30823 Hiraishin Rasengan+
  choáng→STUN_EXT; máu/thủ/thủ chakra ×1.1.
- Rinnegan Sasuke: 30832 Amenotejikara+ ra lượt 0, hồi 3 (cũ 4); 30833 Takemikazuchi choáng→STUN_EXT; 30834
  Susanoo Kagutsuchi+ thêm hấp thụ chakra 11,5 %+1,5 %/cấp (mốc giáp Susanoo của Indra 30864), giữ giải 41 %;
  30835 Indra's Arrow+ đòn chính vật lý→chakra; máu ×1.2, thủ/thủ chakra ×1.4.
Sau (n=40): Kashin 94, Hokage Naruto 91, Ashura 73, Hagoromo 72, Sage Hashirama 64, Lone Wolf Sasuke 57,
**Minato 48**, **Rinnegan Sasuke 40**, Momoshiki 26, Indra 19, 6P Naruto 12.5, Kaguya 2.7.
Khắc chế mới: Minato thắng Sage Hashirama 40 %; Sasuke thắng Lone Wolf Sasuke 68 %.

### Bản vá 2 — 12/11/2026 (T163) — Naruto thường (mốc nạp hồn) leo tháp + Shikamaru
Yêu cầu: Naruto 10020 ở ld1 (q12) / tt1 (q13) đi Tháp thường ngang dàn tháp (Kisame, Oro, Iruka, Sui, Zabuza, Itachi).
Cách đo (PvE chưa có sim ⇒ thế chỗ): đội gốc Kisame+Oro+Iruka+Sui+Itachi; thay 1 người bằng Naruto (đối chứng: Zabuza)
rồi đấu đội gốc, n=60, --swap, profile top. Gốc: q13 TB 29 %, q12 34 % (Zabuza ~55 %).
Gốc yếu: bị động Cửu Vĩ chỉ +0,6 tốc độ (Zabuza +10) ⇒ ra đòn chậm; máu 29,6k vs dàn tanker 38k.
- 20024 Cửu Vĩ: tốc độ 0,6→4,0, công vật lý/chakra 200+5→300+7/cấp; 30024 Cửu Vĩ+ (q16) tốc độ 2,6→5,5 (giữ bậc tăng).
- 20023 Ảnh Phân Thân: 0,755→0,855 (= mốc bản + 30023), ra lượt 1 (cũ 2); 30027 Phong Rasengan+ 380+14→480+18/cấp.
- Naruto máu ×1,2, thủ/thủ chakra ×1,1.
- Shikamaru 20202/30202 Bình Tĩnh Suy Nghĩ: ra lượt 1 (= hành động thứ 2; cũ 3) theo người dùng.
Sau: q13 TB 41 % (thay Kisame 60, Oro 63, Sui 60 ≈ Zabuza-Sui 63), q12 40 %; q17 26→28 % (không vọt ở PvP cuối).
Ô Iruka/Itachi (hồi máu / khống chế) không ai thay được, kể cả Zabuza (20 %).
Công cụ đo: scratchpad nar.py (đội thế chỗ) — nên đưa vào tools/balance nếu dùng lại.

## CẦN LÀM (người dùng 12/11: "note lại tinh chỉnh cân bằng sau")
- Buff **Momoshiki (26 %), Indra (19 %), 6P Naruto (12.5 %), Kaguya (2.7 %)** — tụt thêm sau bản vá 1 vì
  Minato/Sasuke giờ thắng họ gần 100 %. Cùng cách: kiểm STUN thường vs STUN_EXT, start_rnd, đòn lệch chỉ số.
- Cân nhắc hạ nhẹ **Kashin (94 %)** và **Hokage Naruto (91 %)** — vượt hẳn mọi tướng (hỏi người dùng trước khi nerf).
