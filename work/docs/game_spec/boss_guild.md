# Boss Guild (T183) — đặc tả (Claude thiết kế, người dùng giao toàn quyền 13/11)

Mục tiêu: guild là đơn vị chơi chính — boss chỉ hạ được khi CẢ guild cùng đánh; người yếu vẫn góp được;
người mạnh/guild tích cực được lợi hơn nhưng không lạm phát. Mọi con số = tunable (`guild_boss.*`,
admin "Thông số server"), quà = bảng admin sửa được (server_state `guildBossRewards`, mẫu bp_rewards.js).
Chữ thể lệ trong màn ĐỌC từ RuleVars (T181) ⇒ admin đổi số là thể lệ đổi theo.

## 1. Phạm vi + vòng đời
- Mỗi guild một boss riêng, thanh máu CHUNG lưu ở guild_store (`g.boss`), không theo nhân vật.
- Chuỗi 5 Vĩ thú CÓ THẬT theo bậc (T193): Shukaku(16101) → Matatabi(16201) → Isobu(16301) → Son Goku(16401) → Kokuo(16501);
  bậc 6+ lặp "tên +N" (Shukaku +1…; máu ×1.5/bậc từ bậc 6, không trần). Lục..Cửu Vĩ không có trong ConfigData ⇒ không dùng.
  Đội boss = đúng Vĩ thú của bậc (1 đơn vị, chapter_npc 5505x..5509x, hero_level 35/60/85/140/240, bậc 6+ = 270 trần engine).
- Máu bậc k: `hp_base × hp_mul^(k-1)` với bậc ≤ 5, từ bậc 6 nhân thêm `hp_mul_after9` mỗi bậc
  (mặc định J195: hp_base **50.000.000**, hp_mul **1,75**, hp_mul_after9 **1,35**).
- Phòng thủ boss (J195): `boss_def × (1 + boss_def_step)^(k-1)`, mặc định boss_def **1100**, step **0,35**
  ⇒ bậc 1 def 1100 … bậc 10 def 16383. Def VẬT LÝ = def PHÉP (hai hệ mạnh ngang nhau); def này THAY def gốc
  của Vĩ thú (~1e5, làm 1 hệ gần như vô sát thương).

### Bảng cân bằng J195 (đo bằng `work/tools/sim/gboss_calib.js`, engine thật, 2 seed/ô)
Đội tham chiếu = 5 ninja CÙNG hệ dựng theo nấc tiến trình (nhẫn cụ Kage+N, Vĩ thú, trang bị/bí kíp đỏ…);
sát thương/trận = trung bình engine; "trận" = máu bậc ÷ (sát thương × 1,2 phá giáp 15 người); "ngày" = trận ÷ 45
(15 người × 3 lượt). Số đo thô đầy đủ: `work/tools/sim/gboss_calib.json`.

| bậc | Vĩ thú | máu | def | nấc tương ứng (lực chiến) | sát thương/trận (vật lý / phép) | trận (vật lý / phép) | ngày (vật lý / phép) |
|---|---|---|---|---|---|---|---|
| 1 | Shukaku | 50,0e6 | 1100 | 1 · Kage (63k) | 570.228 / 405.854 | 73 / 103 | 1,6 / 2,3 |
| 2 | Matatabi | 87,5e6 | 1485 | 2 · Kage+1 (452k) | 1.818.537 / 1.334.211 | 40 / 55 | 0,9 / 1,2 |
| 3 | Isobu | 153,1e6 | 2005 | 3 · Kage+2 (574k) | 2.633.706 / 1.990.070 | 48 / 64 | 1,1 / 1,4 |
| 4 | Son Goku | 268,0e6 | 2706 | 4 · Cửu Vĩ (625k) | 3.528.042 / 2.778.355 | 63 / 80 | 1,4 / 1,8 |
| 5 | Kokuo | 468,9e6 | 3654 | 5 · Kage+3 (784k) | 5.315.367 / 3.534.234 | 74 / 111 | 1,6 / 2,5 |
| 6 | Shukaku +1 | 633,1e6 | 4932 | 6 · LĐ1 (996k) | 7.406.893 / 4.777.187 | 71 / 110 | 1,6 / 2,4 |
| 7 | Matatabi +1 | 854,7e6 | 6659 | 7 · TT1 (1189k) | 8.314.758 / 5.507.155 | 86 / 129 | 1,9 / 2,9 |
| 8 | Isobu +1 | 1153,8e6 | 8989 | 8 · VQ1 (1268k) | 8.106.763 / 5.085.477 | 119 / 189 | 2,6 / 4,2 |
| 9 | Son Goku +1 | 1557,6e6 | 12136 | 9 · VQ2 (1202k) | 9.328.249 / 5.712.952 | 139 / 227 | 3,1 / 5,0 |
| 10 | Kokuo +1 | 2102,8e6 | 16383 | 10 · VQ3 (1308k) | 11.309.089 / 5.110.390 | 155 / 343 | 3,4 / 7,6 |

Đọc bảng:
- Guild 15 người đúng nấc: hạ bậc k trong **1–2,5 ngày** (nấc k hạ bậc k) — đạt mục tiêu 1–2 ngày, riêng đội
  phép nấc 1 và nấc 5 chạm ~2,3–2,5 ngày (nấc 1 = đội Kage chưa có đồ, nấc 5 = Kage+3 mạnh hơn nhiều so với boss).
- Nấc k−2 lên bậc k: bậc 3 ≈ 8,4 ngày; bậc 4–8 ≈ **3,6–4,4 ngày**; bậc 9 ≈ 5+ ngày; bậc 10 (nấc 8) ≈ 6 ngày.
  ⇒ KHÔNG đạt mục tiêu "≥ 5 ngày" ở bậc 4–8: tỉ lệ sát thương nấc k so với nấc k−2 trong engine chỉ ~2,2–2,7 lần
  (đo được), muốn 5 ngày thì nấc k phải mất ≥ 2,3 ngày — tức đã vượt mục tiêu 1–2 ngày. Đã chọn giữ mục tiêu
  "guild 15 người hạ bậc trong 1–2 ngày" và ghi số đo thật ở đây.
- Bậc cuối thang: guild top (VQ3) lên bậc 10 mất **3,4 ngày (vật lý) / 7,6 ngày (phép)** — nhiều ngày, đúng ý đồ.
- Lực chiến nấc không tỉ lệ với sát thương (Kage+1 452k gây 1,8e6/trận, VQ3 1308k chỉ gây 1,1e7/trận): bảng đo
  theo sát thương THẬT, không suy từ lực chiến.
- Chu kỳ TUẦN: thứ Hai 00:00 (VN) boss về bậc `max(1, bậc_cao_nhất_tuần_trước − 2)` (đỡ đánh lại bậc dễ, vẫn có
  đường lên). Hạ boss ⇒ bậc kế tiếp xuất hiện NGAY.
- Mở: guild cấp ≥ `guild_boss.open_guild_lv` (2); người chơi phải ở guild ≥ 24 h mới nhận quà hạ boss
  (chống nhảy guild ăn quà) — vẫn đánh được.

## 2. Lượt đánh + đội hình (đồng đội)
- 3 lượt/ngày/người (`daily_fights`), reset 00:00. Đội 5 ô. Mỗi ninja chỉ đánh 1 lần/ngày (như Boss LSV)
  ⇒ dùng cả roster.
- ĐỒNG ĐỘI: mỗi trận được mượn tối đa 1 (`max_hires`) LÍNH THUÊ của guild (Trại lính) — trả cost_gold cho
  chủ lính như thuê thường (G.payHire) ⇒ lính mạnh được thuê nhiều, nối với T182. Mỗi lính thuê 1 lần/ngày/người.
- Trận = engine thật (battle/pool, như cs_boss.startFight/applyFight), thời gian trận mặc định 90 s.
  Sát thương = `damageOf(biên bản)` × hệ số guild (mục 3). Trừ vào máu chung, ghi theo người (ngày/tuần).

## 3. Cơ chế guild (lý do guild quan trọng)
- PHÁ GIÁP CỘNG DỒN: mỗi THÀNH VIÊN KHÁC NHAU đã đánh trong ngày +2% sát thương cho cả guild
  (`armor_step` 0.02, trần `armor_cap` 0.30 = 15 người) ⇒ guild đông + đều tay mạnh hơn hẳn, người vào sau gánh.
- HIỆU TRIỆU: Chủ/Phó guild bấm 1 lần/ngày, mở `rally_min` 60 phút +20% sát thương (`rally_bonus`),
  gửi tin chat guild "Hiệu triệu đánh Boss!" ⇒ hẹn giờ đánh chung.
- Hệ số trận = 1 + armor + (rally đang mở ? rally_bonus : 0). Hiện rõ trên màn ("Sát thương 1.2 tỷ ×1.26").
- KẾT LIỄU: người gây đòn làm máu về 0 = người kết liễu (hiện tên trên màn, quà riêng). Trận vượt máu còn lại
  ⇒ chỉ tính phần máu còn lại (không tràn sang bậc sau — công bằng, tránh 1 trận ăn 2 bậc).
- Khoá chốt: đánh song song nhiều người ⇒ trừ máu tuần tự trong guild_store (một chuỗi Promise/guild).

## 4. Quà (chống lạm phát: theo lượt có trần + theo hạ boss + theo tuần)
- Mỗi trận: Điểm cống hiến guild (group_point) = min(cap, base + sát_thương/đơn_vị) + vàng — tunable; trần/ngày.
- Hạ boss bậc k: thư cho MỌI thành viên đủ điều kiện ĐÃ gây sát thương cho bậc đó, rương theo bậc (bảng admin);
  top 3 sát thương bậc đó + người kết liễu thêm phần thưởng. Guild +exp/+quỹ theo bậc ⇒ nâng cấp guild.
- Tuần (thứ Hai 00:00): BXH guild toàn server theo (bậc cao nhất, máu đã trừ, thời điểm đạt) ⇒ thư theo hạng guild
  cho thành viên có ≥ 1 trận trong tuần.
- Mốc giá trị: tổng quà/ngày của 1 người tích cực ≈ quà Boss liên server hạng trung bình
  (`cs_world_boss_rank_box`) — job hiệu chỉnh, ghi số vào bảng mặc định + test.

## 5. Lệnh (server `server/guild_boss.js` + `handlers/zzz_guild_boss.js`)
- `GuildBossInfo []` → {tier, name, hero_id, hp, hp_max, killer, fights_left, join_hero_ids, used_hires, armor,
  rally_until, my_damage_day, my_damage_week, week_best_tier, can_rally, rules}
- `GuildBossFight [heroIds, hireKey?]` → {fightData, useZip:0, damage, mul, hp, killed, killer, reward}
- `GuildBossRally []`, `GuildBossRank [scope]` (scope 0 = trong guild theo sát thương tuần, 1 = guild toàn server)
- `GuildBossRewards []` (bảng quà để vẽ màn Quà). Admin: trang "Boss Guild" (bảng quà) theo mẫu bp_rewards.
- Lỗi rõ tiếng Việt: chưa vào guild / guild chưa đủ cấp / hết lượt / ninja đã đánh hôm nay / lính đã thuê hôm nay.

## 6. Client (`modules/union/GuildBoss*.js`, ES5, nút "Boss Guild" trong UnionView)
- Màn chính như ảnh quảng bá: tên + hình vĩ thú, thanh máu "HP còn x / y", "Kết liễu: tên / Chưa có người kết liễu",
  chip Phá giáp xx% + đồng hồ Hiệu triệu, lượt còn, nút Đánh / Hiệu triệu (chỉ Chủ/Phó) / Xếp hạng / Quà / Thể lệ.
- Chọn đội: tái dùng màn đội hình có tab Lính (FightEmbattleView/CrossBossEmbattleView), ninja đã đánh xám.
- Sau trận: xem trận (ReplayScene) rồi bảng kết quả sát thương × hệ số, quà, máu còn.
