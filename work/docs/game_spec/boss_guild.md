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
- Máu bậc k: `hp_base × hp_mul^(k-1)` (mặc định hp_base 2e9, hp_mul 1.6) — hiệu chỉnh để guild 15 người
  tích cực hạ ~bậc 3–4/tuần, guild top ~bậc 7–9.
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
