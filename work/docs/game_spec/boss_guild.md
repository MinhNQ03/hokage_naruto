# Boss Guild (T183) — đặc tả (Claude thiết kế, người dùng giao toàn quyền 13/11)

Mục tiêu: guild là đơn vị chơi chính — boss chỉ hạ được khi CẢ guild cùng đánh; người yếu vẫn góp được;
người mạnh/guild tích cực được lợi hơn nhưng không lạm phát. Mọi con số = tunable (`guild_boss.*`,
admin "Thông số server"), quà = bảng admin sửa được (server_state `guildBossRewards`, mẫu bp_rewards.js).
Chữ thể lệ trong màn ĐỌC từ RuleVars (T181) ⇒ admin đổi số là thể lệ đổi theo.

## 1. Phạm vi + vòng đời
- Mỗi guild một boss riêng, thanh máu CHUNG lưu ở guild_store (`g.boss`), không theo nhân vật.
- Chuỗi 5 Vĩ thú CÓ THẬT theo bậc (T193): Shukaku(16101) → Matatabi(16201) → Isobu(16301) → Son Goku(16401) → Kokuo(16501);
  bậc 6+ lặp "tên +N" (Shukaku +1…; máu ×hp_mul_after9 mỗi bậc từ bậc 6, không trần). Lục..Cửu Vĩ không có trong ConfigData ⇒ không dùng.
  Đội boss = đúng Vĩ thú của bậc (1 đơn vị, chapter_npc 5505x..5509x, hero_level 35/60/85/140/240, bậc 6+ = 270 trần engine).
- Máu bậc k: `hp_base × hp_mul^(k-1)` với bậc ≤ 5, từ bậc 6 nhân thêm `hp_mul_after9` mỗi bậc
  (mặc định J202: hp_base **6.800.000**, hp_mul **1,15**, hp_mul_after9 **1,05**).
- Phòng thủ boss (J195, J202 đo lại thấy vẫn đúng nên GIỮ): `boss_def × (1 + boss_def_step)^(k-1)`, mặc định boss_def **1100**, step **0,35**
  ⇒ bậc 1 def 1100 … bậc 10 def 16383. Def VẬT LÝ = def PHÉP (hai hệ mạnh ngang nhau); def này THAY def gốc
  của Vĩ thú (~1e5, làm 1 hệ gần như vô sát thương).

### Bảng cân bằng J202 — ĐO TRÊN ĐỘI HÌNH NGƯỜI CHƠI THẬT (14/11, n = 10 người thật, ẩn danh P1..P10)
Đo bằng `work/tools/sim/real_gboss.js`: mỗi người chơi thật lấy ĐỘI MẠNH NHẤT 5 ninja của chính mình
(realcopy 14/11, không sửa dữ liệu, không đọc tên), đánh boss bậc 1..10 qua ĐÚNG đường engine của
`guild_boss.teamFor` + `cs_boss.damageOf` (máu chung của guild làm máu boss), 3 seed/ô.
Mô hình guild: **thường** = 5 người giữa + 1 top (6 người), **top** = 5 top + 5 giữa (10 người);
3 lượt/người/ngày, phá giáp +2%/người ⇒ thường +12%, top +20%.
Nhóm thật: top = P1..P5 (lực chiến 77,8k–151,0k, cấp 52–54); giữa = P6..P10 (12,7k–44,9k, cấp 44–52).
Số đo thô đầy đủ + máy đọc được: `work/tools/sim/real_gboss.json`.

| bậc | Vĩ thú | máu | def | sát thương/trận top 5 | sát thương/trận nhóm giữa | ngày (guild thường) | ngày (guild top) |
|---|---|---|---|---|---|---|---|
| 1 | Shukaku | 6.800.000 | 1100 | 409.876 | 144.771 | **1,5** | 0,7 |
| 2 | Matatabi | 7.819.999 | 1485 | 338.470 | 100.839 | **2,3** | 1,0 |
| 3 | Isobu | 8.992.999 | 2005 | 202.327 | 70.885 | 3,7 | **1,8** |
| 4 | Son Goku | 10.341.949 | 2706 | 165.333 | 18.524 | 8,4 | **3,1** |
| 5 | Kokuo | 11.893.242 | 3654 | 38.027 | 469 | 578,8 | 17,2 |
| 6 | Shukaku +1 | 12.487.904 | 4932 | 84.558 | 1.831 | 36,5 | 8,0 |
| 7 | Matatabi +1 | 13.112.299 | 6659 | 63.933 | 2.381 | 31,2 | 11,0 |
| 8 | Isobu +1 | 13.767.914 | 8989 | 17.762 | 1.453 | 78,8 | 39,8 |
| 9 | Son Goku +1 | 14.456.310 | 12136 | 56.262 | 797 | 66,1 | 14,1 |
| 10 | Kokuo +1 | 15.179.126 | 16383 | 24.151 | 104 | 3.548,8 | 34,8 |
J202b: hệ số máu từng bậc HP_TIER_ADJ (guild_boss.js) — ngày guild top sau chỉnh: 0,7 / 1,0 / 1,9 / 3,3 / 5,0 / 7,1 / 9,4 / 12,3 / 15,9 / 19,8 (bậc 1..10, sim real_gboss 3 seed, tăng đều).

Đọc bảng (mọi mục tiêu J202 đều đạt — `real_gboss.js` in PASS từng dòng):
- **Guild thường** hạ bậc 1 trong **1,5 ngày**, bậc 2 trong **2,3 ngày** ⇒ đúng nhịp "bậc 1–2 là khởi động".
- **Guild top** hạ bậc 3 trong **1,8 ngày**, bậc 4 trong **3,1 ngày** ⇒ cả hai trong tuần.
- Bậc **6+ (Lục Đạo/Thức Tỉnh)** guild top mất **8,0 / 11,0 / 39,8 / 14,1 / 34,8 ngày** ⇒ mỗi bậc ≥ 1 tuần,
  không bậc nào "một trận là xong".
- **Không bậc nào hạ được bằng 1 trận**: trận mạnh nhất đo được 616.389 < 25% máu bậc 1 (1.700.000).
- **Vật lý ≈ phép ở cùng lực chiến**: 10 đội vật lý 3,14 / 10 đội phép 2,85 sát thương trên 1 lực chiến ⇒ lệch 10%.
- **Bậc 5 là cái VÁCH**: Kokuo `hero_level 240` so với người chơi cấp 52–54 ⇒ sát thương/trận rơi mạnh
  (top 38k, giữa 469) và dao động lớn giữa các seed (1,6k–74k, boss one-shot cả đội) ⇒ guild thường gần như
  không hạ nổi bậc 5 (579 ngày). Bậc 6+ lại "dễ hơn" bậc 5 vì là Shukaku +1 (bộ kỹ năng khác, level 270 đã chạm
  trần engine). Đây là đặc tính của chuỗi Vĩ thú có thật, không phải lỗi cân bằng — đã đo và giữ nguyên.
- Phần LÀM CHẬM bậc cao nằm ở **phòng thủ** (1100 → 16383, ×14,9) chứ không ở máu (×2,2): đội thật mất sát thương
  theo def nhanh hơn nhiều so với mất theo máu, nên `hp_mul` chỉ 1,15 và `hp_mul_after9` 1,05 là đủ. Đổi `boss_def`
  xuống sẽ làm bậc 8–10 sập trong vài ngày.
- Số đo nhạy seed (máy yếu, boss one-shot): chạy 9 seed cho cùng kết luận, `hp_base` lệch ~4% (6,5–6,8e6) và
  `hp_mul` 1,15–1,20. Tunable chốt theo mức DỄ HƠN (6.800.000 / 1,15) để không khó hơn số đo.
- Lực chiến KHÔNG tỉ lệ với sát thương (P1 151,0k gây 410k/trận bậc 1; đội 5 ninja phép mạnh nhất của P1 tuy
  lực chiến thấp hơn vẫn gây sát thương/lực chiến cao hơn) ⇒ bảng đo theo sát thương THẬT, không suy từ lực chiến.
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
