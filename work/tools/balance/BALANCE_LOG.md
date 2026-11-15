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

### Bản vá 3 — 14/11/2026 (J205) — Naruto thường + Hokage Kakashi + Killer Bee
Yêu cầu: Naruto 10020 ulti ở Thức Tỉnh 1 thành sát thương theo %; Ảnh Phân Thân kết liễu địch dưới 5 % máu ở VQ1;
Kakashi 10750 ulti ở Thức Tỉnh 1 theo %; Killer Bee 10170 buff nhẹ để không rơi khỏi meta.
Mốc phẩm: **Thức Tỉnh 1 = phẩm 12** (`docs/game_spec/tranh_ba.md:385` + `hero_quality_up` q12 `type 2` "觉醒+1", 300 hồn);
câu "ld1 (q12) / tt1 (q13)" ở bản vá 2 lệch 1 bậc. Ulti là ô `quality` 1 (`category` 1): 10020 dùng 30026 từ q12,
10750 dùng 30751 từ q12 ⇒ đổi chính hàng đó là đúng mốc, không đụng phẩm thấp.
Cơ chế %: dùng đúng Madara 6P 30701 (`var_1_type` 1 = hệ số nhân công 1,11 +1 %/cấp), không thêm hiệu ứng mới.
Kết liễu: SKILLEFFECT **49 KILL** (`ConfigSkill.js:107`), engine `BattleActionGenerater.countSkillEffectByAction`:
`per = target.hp / hp tối đa` (chia 2 với `TROOP_TAIL`) rồi `per <= effval ⇒ setHp(0)`.
- 30026 Ulti Naruto+: `var_1_type` 0→1 (400+19/cấp → 1,11+0,01/cấp), giữ `var_1_effect` 2.
- 30023 Ảnh Phân Thân+: thêm `var_2_effect` 49, ngưỡng `var_2_base` 0,05 (5 % máu).
- 30751 Kamui+ (Kakashi): `var_1_type` 0→1 (315+15/cấp → 1,11+0,01/cấp).
- 30171 Heddobatto+ (Bee): `var_2_effect` 65 (STUN_EXT, không bị bị động giải) + `time` 3000.
**VQ1 chưa xác định**: không có nguồn nào (ConfigData, `hero_quality_up`, `Hero.QUALITY_NAME` dừng ở q12 = "Lục Đạo+1",
docs, gboss_calib.js) ⇒ kết liễu bám vào Ảnh Phân Thân+ 30023 = mốc phẩm 14; cần người dùng chốt VQ1 là phẩm nào.
Đo (n=40, profile top): vòng 12 tướng mạnh — Naruto 7,5→7,7 %, Kakashi 13,9→14,1 %, Bee 0→0 %; 5v5 (thay 6P Naruto
trong đội 10820+10830+11020+10970) — Naruto 37,5 %, Kakashi 57,5 %, Bee 37,5 %, **không đổi** sau vá.
Giới hạn đo: sim **không kích hoạt ulti** (nhân 5 sát thương ulti 6P Naruto 30811 ⇒ kết quả y hệt: avgRounds 2600,45,
hp còn lại 1,3/46,48) nên 3 thay đổi trên không đo được bằng sim; 1v1 còn bỏ sót tướng cận chiến (Rock Lee 10070 = 0,4 %).
Bee: đòn 30173 Raidenken+ chỉ 40+2/cấp (bạn cùng bậc 315+15) — nghi lệch chỉ số, đã đo thử 320/16 trong 5v5: 27,5 %
(không tăng) nên CHƯA sửa, ghi lại để theo dõi.

### Bản vá 4 — 14/11/2026 (J206) — mốc phẩm cho số vá 3 (KHÔNG đổi con số)
Yêu cầu: số vá 3 chỉ có hiệu lực đúng mốc phẩm, phẩm thấp giữ nguyên gốc, và cơ chế phải bằng DỮ LIỆU.
Mốc lấy từ chính dữ liệu đổi ô kỹ năng (`Hero.initReplaceSkill`: `k < this.quality.quality`), không tự đặt:
hàng `hero_quality_up` q12 "觉醒+1" (Thức Tỉnh) ⇒ 30026/30751 vào ô 1 khi **phẩm ≥ 13**; hàng q14
"超觉醒+1" (VQ1) ⇒ 30023 vào ô 3 khi **phẩm ≥ 15** (`docs/game_spec/tranh_ba.md:385`: VQ1 = phẩm 15).
⇒ câu "30026 dùng từ q12" ở bản vá 3 lệch 1 bậc: đường dữ liệu TỰ NHIÊN đã đúng mốc 13/15, rủi ro thật là
bản ghi MANG SẴN kỹ năng dưới mốc (dữ liệu server/TF/replay, bản ghi cũ).
Cơ chế: `balance_patch.json` → `quality_gate` {id: {min_q, below}}; `Hero.applyQualityGate()` (client +
`battle/vendor/src/baseModel/Hero.js`) chạy cuối `initSkill`/`updateSkill`; dưới mốc thì tướng dùng MỘT bản
sao config riêng với các trường `below` (ghi qua `setValByKey` — cột trong `cfgEncryiptCols` lưu giá trị đã
mã hoá, ghi thẳng cho ra -1/null), lên mốc thì trả lại hàng gốc. Hàng `Config.skill` dùng chung KHÔNG bị sửa
và không có `if` theo id tướng. `sync_patch.js` chép khối vá (kèm quality_gate) sang client + vendor, `--check`
bắt lệch, `validatePatch` chặn gate trỏ id lạ / min_q sai.
Đo: `work/tools/tests/t206_quality_gate.js` 15/15 (bỏ gate ⇒ đỏ 3: q12 ra %, q14 kết liễu); t158 10/10; es5 OK.

### Bản vá 4 — 15/11/2026 (J247) — Hanzo, Killer Bee, Suigetsu, Rock Lee
Cập nhật skill patch và `intro2` qua `balance_patch.json`; giữ 30171 STUN_EXT 3s hiện có vì mạnh hơn ảnh 1s. Các effect đã có nguồn trong `ConfigSkill.js`: STUN_EXT, knock-fly, kill-on-threshold, defense/stat buffs và self/team damage mitigation. Engine chưa có slot/đường xử lý để chứng minh giảm thủ cộng dồn vĩnh viễn, HP vào trận 75%, không ngắt chiêu, hoặc đủ 5 mục tiêu Konoha; các phần này ghi rõ trong T247, không tự thêm cơ chế.

## CẦN LÀM (người dùng 12/11: "note lại tinh chỉnh cân bằng sau")
- Sim 1v1/5v5 KHÔNG kích hoạt ulti và bỏ sót tướng cận chiến ⇒ không dùng sim để nghiệm thu thay đổi ulti (J205).
- **VQ1** (mốc phẩm) chưa có nguồn — hỏi người dùng trước khi gắn hiệu ứng theo VQ.
- Buff **Momoshiki (26 %), Indra (19 %), 6P Naruto (12.5 %), Kaguya (2.7 %)** — tụt thêm sau bản vá 1 vì
  Minato/Sasuke giờ thắng họ gần 100 %. Cùng cách: kiểm STUN thường vs STUN_EXT, start_rnd, đòn lệch chỉ số.
- Cân nhắc hạ nhẹ **Kashin (94 %)** và **Hokage Naruto (91 %)** — vượt hẳn mọi tướng (hỏi người dùng trước khi nerf).
- 15/11 T247b: so số theo cấp (trần max_level 80/80/60/40/40, không phải 100): vá 30171/30482/30341/30485 sang công thức theo cấp (≥ max(gốc, ảnh)); xem reports/T247b.md
