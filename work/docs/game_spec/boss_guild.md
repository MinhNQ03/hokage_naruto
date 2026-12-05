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
- Phòng thủ boss (J195): `boss_def × (1 + boss_def_step)^(k-1)`; J305 nhân thêm hệ số từng bậc `DEF_TIER_ADJ`
  (mảng cứng trong `guild_boss.js`, bậc >10 dùng hệ số bậc 10) — xem mục J305 cuối §1. Mặc định boss_def **1100**,
  step **0,35**. Def VẬT LÝ = def PHÉP (hai hệ mạnh ngang nhau, cùng một hệ số); def này THAY def gốc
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
J202b (bảng trên là số ĐO 14/11): hệ số máu từng bậc `HP_TIER_ADJ` (đã XOÁ ở J305) — ngày guild top sau chỉnh:
0,7 / 1,0 / 1,9 / 3,3 / 5,0 / 7,1 / 9,4 / 12,3 / 15,9 / 19,8 (bậc 1..10, sim real_gboss 3 seed).
Bảng 14/11 KHÔNG tái lập được trên roster hiện tại (người chơi đã lên cấp), nên từ J305 "trước" = code J202b cũ
chạy lại trên ĐÚNG roster + seed đang dùng; bảng 14/11 giữ làm mốc lịch sử.

### J305 (18/11) — máu/def/atk TĂNG NGẶT theo bậc, độ khó dồn sang phòng thủ
Người chơi báo "bậc 4 ~8tr máu, bậc 5 ~2tr": J202b bù độ khó bằng cách BÓP MÁU bậc 5/8 (hệ số 0,29 / 0,31),
bóp bậc 10 (0,57) và phình bậc 9 (1,13) ⇒ thanh máu TỤT khi lên bậc. J305 xoá hẳn hệ số máu
⇒ máu = `hp_base × hp_mul^(k-1)` (từ bậc 6 × hp_mul_after9) TĂNG NGẶT 1..30 (bậc 4 10.341.949 → bậc 5 11.893.242,
bậc 30 40.274.740); bù độ khó bằng def: `DEF_TIER_ADJ = [1, 1, 1, 1, 0,85, 0,85, 0,85, 0,7, 0,85, 0,7]`.
Nhờ vậy sát thương người chơi THẤY trong trận ĐÚNG BẰNG sát thương trừ vào thanh máu (engine đánh giá đúng def
đó, không có hệ số ẩn). `atk` và `mp` (công phép — bản ghi boss KHÔNG có trường `mp_atk`) cũng tăng ngặt nhờ
`ATK_MIN_STEP`/`STAT_MUL` trong `guild_boss.js` (bậc 6+ lặp lại Vĩ thú bậc thấp, level chạm trần 270 nên atk gốc
sẽ giảm nếu không có hệ số riêng).

Đo lại bằng `work/tools/sim/gboss_def_adj.js` (đội hình thật ẩn danh, cùng seed, "trước" = code J202b cũ trên
cùng roster) — 6/10 bậc giữ được ≤10%:

| bậc | def mới | ngày top trước→sau | ngày thường trước→sau | lệch |
|---|---|---|---|---|
| 1 | 1100 | 0,46→0,46 | 1,00→1,00 | 0% |
| 2 | 1485 | 0,64→0,64 | 1,42→1,42 | 0% |
| 3 | 2005 | 1,13→1,07 | 2,29→2,15 | 6,2% |
| 4 | 2706 | 1,56→1,49 | 3,96→3,77 | 4,9% |
| 5 | 3106 | 0,95→2,80 | 1,77→5,28 | **109,5% — ÉP** |
| 6 | 4193 | 2,82→2,92 | 7,38→7,18 | 3,5% |
| 7 | 5660 | 4,17→4,49 | 13,17→12,22 | 7,4% |
| 8 | 6293 | 5,85→15,07 | 10,80→25,34 | **94,7% — ÉP** |
| 9 | 10315 | 6,33→5,73 | 21,90→19,38 | 12,2% — ÉP |
| 10 | 11468 | 10,41→18,27 | 20,26→35,55 | **56,2% — ÉP** |

Bốn bậc "ÉP" là do SỐ HỌC, không phải chọn ẩu: máu phải tăng ngặt ⇒ máu bậc 5/8/10 nay cao gấp 3,45 / 3,23 / 1,76 lần
bản J202b (và bậc 9 thấp hơn 0,89 lần vì J202b phình 1,13), trong khi sát thương mỗi trận chỉ tăng được tối đa
~2,5 lần vì đã chạm trần sát thương cố định của kỹ năng ⇒ các bậc đó DAI HƠN trước (không bậc nào dễ đi quá 12%).
Bản ghi guild cũ (máu lưu theo công thức J202b) KHÔNG bị hồi đầy, không reset tiến độ: `bossOf` giữ máu còn lại,
nâng/hạ trần cho khớp công thức mới. Kiểm: `work/tools/tests/t305_gboss_hp.js` (10/10).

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
- HIỆU TRIỆU: Chủ/Phó guild bấm 1 lần/ngày (J475: boss từ bậc `rally_hi_tier` 10 ⇒ `rally_hi_daily` 2 lần, lần sau cách lúc bắt đầu lần trước ≥ `rally_gap_h` 4 giờ), mở `rally_min` 60 phút +20% sát thương (`rally_bonus`),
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

## J384 — cân bằng lại theo người chơi 23/11 (realcopy_1123)

- Chỉ số boss bậc k tăng ĐỀU cho MỌI bậc (kể cả > 10), không còn mảng vá theo bậc: atk = mp = `atk_base`·g^(k-1); def = mp_def = `boss_def`·g^(k-1) (g = 1 + `boss_def_step`); máu = `hp_base`·`hp_mul`^(k-1). Giá trị: hp_base 6.800.000, hp_mul 1,76, boss_def 300, boss_def_step 0,5, atk_base 4.000.
- Một đường máu chung cho mọi guild. Đo (engine thật, P1..P10 theo lực chiến; sim 90s, máu boss 1e9): P10 một mình hạ bậc 1 = 2,2 ngày; guild top (P1..P10) bậc 10 = 4,5 ngày (×1,5 sát thương: 3,0), bậc 12 = 17,8 ngày; ngày top tăng ngặt bậc 1..15. Bảng đầy đủ: work/tools/sim/j384_result.json; công cụ: work/tools/sim/j384_fit.js (--measure / --fit), j384_diag.js (đếm lượt boss ra đòn, bị đẩy, bị hút năng lượng).
- Vĩ thú bậc > 10 xoay vòng [Matatabi, Son Goku, Kokuo, Shukaku] (bỏ Tam Vĩ): 11 Matatabi +2, 12 Son Goku +2, 13 Kokuo +2, 14 Shukaku +3…
- Engine (client/src và server/battle/vendor/src, giống hệt): hai cờ bản ghi `cc_guard` (miễn đẩy lùi/kéo/bay: Hero.js ccGuard, BattleUnit.hasCcGuard/hasPushImmune, BattleActionGenerater drag + hug) và `energy_guard` (miễn hút/giảm năng lượng: MPSTEAL, POWER âm, POWERPERTIME âm). Chỉ `guild_boss.teamFor` đặt cờ; không cờ ⇒ hành vi cũ (t309_engine_golden 168/168 khớp byte).
- Giới hạn đã biết: boss Vĩ thú chỉ ra đòn 1–4 lần/trận và nhắm vào phân thân/nhận khiên; đội top (P1..P3) không chết ở Kokuo dù atk rất lớn. P1 chỉ chết ở Shukaku (bậc 14: 2,5/trận).
- Bản ghi đang đánh dở (prod: bậc 11, còn 40,51tr): bossOf() nâng trần máu, giữ máu còn lại, không hồi, không reset tiến độ (t305 mục 7).
