# T181a — Kiểm kê chữ luật vs server đang chạy (chỉ đọc, 13/11)

Nguồn chữ: `client/res/language/vn.json` (JSON thường, đọc bằng python `json.load`; key `LANSTR.*`) + chuỗi viết thẳng trong JS.
Client nạp ở `mainCtrl/Game.js:55-70` (`cc.loader.loadJson("res/language/<pack>.json")` → `LANSTR`). Số {$0} do `NumUnit.initLabelWithStrParser` thay từ `ConfigGlobalVar.*` (= ConfigData global_var, server đọc cùng nguồn `S.GV`).
Ký hiệu: KHỚP = đúng với mặc định đang chạy. KHỚP* = đúng mặc định nhưng sẽ LỆCH khi admin chỉnh (tunable/rank_rewards/events). LỆCH = sai ngay hôm nay. KNS = không có nguồn trong server (chưa xác định). CK = chưa kiểm hết.
Đường dẫn server tính từ `work/server/`, client từ `work/client/src/`.

| Màn (file:dòng) | key / chuỗi | số trong chữ | nguồn chạy thật | KQ |
|---|---|---|---|---|
| Đấu trường — PkExplain.js:66-67 | LANSTR.PkExplain_pkintro3 điều 4 | 5 lượt miễn phí/ngày | tunable `arena.daily_fights`=5 (handlers_ext.js:39, zz_arena.js:198); tunables.js ghi "client hiển thị số cũ" | KHỚP* |
| nt, điều 4 | "làm mới 5h sáng" | 5h | side_effects.js:37 RESET_HOUR=ACTIVITY.RESET_HOUR (5) | KHỚP |
| nt, điều 5 | "đợi 10 phút" | 600s | tunable `arena.cd_seconds`=600 (live_state.js:232); PkView.TIME_COLD cứng 600 | KHỚP* |
| nt, điều 7 | "Mỗi tối 8h tổng kết, gửi thưởng thư" | 20:00 | tunable `arena.mail_hour`=20 (side_effects.js:354) | KHỚP* |
| nt, thưởng theo hạng | PkExplain.js:21-30 đọc `Config.pkReward`/`box_drop` (ConfigData) | số quà theo hạng | thật: `rank_rewards.rewardFor("arena")` (admin server_state rankRewards) trước, rồi bảng config | KHỚP* (LỆCH ngay khi admin đặt quà hạng) |
| Đấu trường Giới Hạn — ArenaLimitedView.js:732-762 (ArenaLimitedExplain) | JS thẳng, điều 3 | 5 lượt, 10 phút | limited_arena.js:36-37 DAILY_FIGHTS=5, CD_SEC=600 (hằng cứng, KHÔNG nối tunable `arena.*`) | KHỚP |
| nt, điều 2 | "tối đa 5 tướng" | 5 | limited_arena.js:38 TEAM_SIZE=5 | KHỚP |
| nt, điều 4, 5 | reset/chốt thưởng "00:00 UTC+7" | 0h | limited_arena.js:102 dayKey theo ngày lịch + dailyMail:743-770 (side_effects.js:473 gọi mỗi tick). Hằng `ARENA_LIMITED_MAIL_HOUR=20` (side_effects.js:51) KHÔNG dùng | KHỚP (hằng 20 là mồ côi, dễ gây hiểu nhầm) |
| nt, điều 5 | "≥3 trận" | 3 | limited_arena.js:41 MIN_FIGHTS_FOR_MAIL=3 | KHỚP |
| nt, điều 6 + ArenaLimitedView.js:725, 921, 923 | "100 Táo Đỏ = 1 Key Vàng (#10150→#10430)" | 100 | data/events.json id 400101 conditions "1,10150,100" (admin sửa được) | KHỚP* |
| nt, thưởng "Hạng càng cao nhận càng nhiều" (không số) | — | — | limited_arena.js:709 hạng1=1000 Táo, k theo kim cương; admin `rank_rewards` key limited_arena ghi đè | n/a |
| Đấu trường GH — ArenaLimitedView.js:79 | "Tối thiểu 3 trận nhận Táo" | 3 | như trên | KHỚP |
| Lôi Đài — LANSTR.ShadowExplain_rule (Shadow/ShadowExplain.js) | đ1 "9 giờ tối" | 21h | tunable `dark_arena.mail_hour`=21 | KHỚP* |
| nt | đ3 "3 đội, ≥1 anh hùng" | 3 | dark_arena.js:48 TEAMS=3 | KHỚP |
| nt | đ4 "3 ván thắng 2" | 3/2 | dark_arena.js:608,698 | KHỚP |
| nt | đ9 "5 lần/ngày, 5h" | 5 | tunable `dark_arena.daily_fights`=5 | KHỚP* |
| nt | đ10 "CD 10 phút" | 600 | tunable `dark_arena.cd_seconds`=600 | KHỚP* |
| nt | đ11 "top500 ẩn đội 3, top50 ẩn đội 2, hạng1 ẩn hết" | 500/50/1 | client tự ẩn theo rank (dark_arena.js:28 chú thích); server không ép | KHỚP (client-only) |
| nt | đ12 "0h~8h không khiêu chiến" | 8 | dark_arena.js:55,470 ALLOW_FROM=8 | KHỚP |
| nt | đ13 "12h–23h top 200 tích Xu Kage" | 12/23/200 | dark_arena.js:52-53; bảng `arenateam_rank_box` 17 dải đến 200 | KHỚP |
| LSV 1v1 — LANSTR.CS_PkExplain_rule | đ4 "chất lượng Lục đạo (11)" | 11 | cross_arena.js (cấm ninja) — chưa dò dòng cụ thể | CK |
| nt | đ5 "20:00 gửi thưởng" | 20 | cross_arena.js:45 MAIL_HOUR=20 | KHỚP |
| LSV 7v7 — CS_ShadowExplain_rule (crossShadow/CrossShadowExplain.js) | đ1 "22:00 tổng kết/thưởng" | 22 | cross_arena.js:45,867 `MAIL_HOUR=20` dùng chung 1v1 và 7v7 | **LỆCH** (22 vs 20) |
| nt | đ3-4 "7 đội, ai đủ 4 thắng" | 7/4 | cross_arena.js:605-607 (T45) 7 ván, dừng khi đủ 4 | KHỚP |
| nt | đ6 "5 lần, 5h, CD 10 phút" | 5/600 | cross_arena.js: bộ đếm ngày mốc 5h (dòng 555); số lượt/CD chưa dò hằng | CK |
| nt | đ7 "chỉ thấy đội 1,2" | 2 | client | n/a |
| nt | đ8 "00:00–08:00 không dùng" | 8 | cross_arena.js: không thấy chặn giờ (dark_arena ALLOW_FROM chỉ Lôi Đài thường) | KNS |
| nt | đ9-10 "top 200, 12–23h, trần 1.000.000" | 200/1e6 | GV `CS_DARK_ARENA_MAX_POINT`=1000000 (dark_arena.js:58); dải 200 đúng | KHỚP |
| nt | đ11 "tỷ lệ mua lại 40%,50%,60%…" | 40/50/60% | không thấy trong cross_arena.js; bonus_rate=2 trong config | KNS |
| nt | đ13 bảng điểm cơ bản: hạng1 300, 2: 250, 3: 200, 4: 180 … 101-200: 20 | 300…20 | `cs_arenateam_rank_box.point` (cross_arena.js:388-398 hourRate): 500, 450, 400, 375, … 101-200 = 50; admin `rankRewards cross_7v7` ghi đè | **LỆCH** cả bảng |
| LSV Boss — CS_BossExplain_rule (crossBoss/CrossBossExplain.js) | đ1 "thách đấu 1 lần mỗi ngày" | 1 | GV `CS_BOSS_MAX_FIGHT_COUNT`=5 (cs_boss.js:61 maxFight) | **LỆCH** (1 vs 5) |
| nt | đ2-3 xếp hạng theo sát thương, thư hằng ngày | — | cs_boss.js dailyMail, 00:00 UTC+7 (side_effects.js:477) | KHỚP |
| Tháp Thất Lạc — LostTowerRuleView.js (LANSTR.LostTowerRuleView_guizeshuomingneirong) | đ1 "5h CN reset, 35 người giữ ải, top10 giữ 10 ải cuối" | 5h/35/10 | reset CN 05:00: zz_modes.js:380-398 KHỚP. 35 tầng: MAX_TOWER=35 (:360). "35 người từ BXH Lôi Đài, top10 giữ 10 ải cuối": không có (thủ tháp = NPC `Thủ Tháp N`, zz_modes.js:464-469) | reset KHỚP; giữ ải KNS |
| nt | đ3 "mỗi ngày 5h mở 5 tầng mới, CN mở đủ 35" | 5/35 | không thấy giới hạn mở tầng theo ngày trong zz_modes.js | KNS |
| nt | đ8 "4 rương chọn 1" | 4 | zz_modes.js:713-724: mở lần lượt 1..4, giá 0/100/150/200 KC (GV TOWER_BOX_*). Chữ "chọn 1 trong 4" LỆCH nghĩa với "mở tuần tự trả KC" | LỆCH (nghĩa) |
| nt | đ9 "5h-6h không khiêu chiến" | 5-6h | không thấy chặn | KNS |
| Tháp Vô Cực — NoEndRuleView.js (NoEndRuleText) | đ2 "mỗi 5 cấp một giai đoạn khó hơn", đ3 "chu kỳ 20 giai đoạn", đ5 "20 màn: gói quà bang" | 5/20/20 | GV `NOEND_TOWER_EXTRA_BONUS`=100000 "mỗi 20 tầng"; luật 5/20 chưa dò trong zz_modes.js | CK |
| Tháp mở rộng — LANSTR.NoEndTowerEX_Rule1-4 | "không làm mới miễn phí, chỉ dùng kim cương" | — | NOEndTowerView.js:497 viết thẳng "Mỗi tháp chỉ được làm mới 1 lần mỗi tháng!" + :205 `left = 1 - count` — HAI chữ mâu thuẫn nhau trong cùng màn | LỆCH (nội bộ) |
| nt (không in số) | thưởng tháp EX | — | tunables `tower_ex.pumpkin`=5, `silver_key`=10, `gold_mul`, `stone_mul`, `fight_sec`=100 — màn KHÔNG in các số này | n/a (chỗ nên in) |
| Tranh Bá — expedition/RuleView.js (RuleView_01..07) | đ1 "cấp 20 trở lên" + ExpeditionEmbattleView_tixing "Cấp 20 trở lên mới có thể tham gia" | 20 | GV `NINJA_FIGHT_OPEN_LV`=30 (zzz_shop.js:52 dùng cùng khoá) | **LỆCH** (20 vs 30) |
| nt | đ5 "mỗi ngày 1 lượt, VIP10 thêm lượt" | 1 (+VIP10) | tunable `ninja_hard.vip10_extra`=1 (tổng = 1+nó, zz_modes.js ninjaResetTotal); chữ không nói thêm bao nhiêu | KHỚP* |
| nt | đ7 "làm mới lần đầu mỗi ngày được quyển Ninja" | — | tunables.js ninja_hard.* (d4/d5 lv, mul, apple) KHÔNG có trong chữ | n/a (chữ thiếu độ khó 4/5) |
| Khoáng sản — LANSTR.MineralExplain_1..6 (mineral/MineralExplain.js) | đ2 "khai thác 4 giờ, 2 giờ đầu không bị cướp" | 4/2 | tunable `mineral.dig_seconds`=14400 (mineral_state.js:23); GV TREASURE_PORTECT_HOUR=2 (:25) | KHỚP* |
| nt | đ6 "cướp được 60% tài nguyên đã khai thác" | 60% | yieldOf(..., half=true) = NỬA = 50% (mineral_state.js:40-45; zz_modes.js:933); kẹo thêm `mine.candy_plunder_pct`=100 | **LỆCH** (60 vs 50) |
| nt | Mineral_vipplunder "+1 lần cướp/VIP" | 1/VIP | mineral_state.js:30 plunderCap = base 2 + vip | KHỚP |
| Bang chiến — LANSTR.DeclareWarRuleView_01..06 | đ1 "trước 18h, chuẩn bị 18-19h, đánh 19-21h" | 18/19/21 | guild_store.js:446 → WarConst (18-19 chuẩn bị, 19-21 đánh) | KHỚP |
| nt | đ3 "{$0} tài nguyên" | 5000 | GV GROUP_FIGHT_RESOURCE=5000; zz_guild.js:360 đọc cùng GV | KHỚP |
| nt | đ4 "ít nhất {$0} thành viên" | 10 | GV GROUP_FIGHT_MIN_NIUM=10; zz_guild.js:358 | KHỚP |
| nt | đ6 "6h hệ thống chọn đối thủ" | 6h | chưa dò | CK |
| Bang chiến điểm — IntegralRuleView.js:22-27 | đ3 {$0..3} điểm lực chiến thường/ANBU/TL/Chủ = 5×(1,2,5,10) → 5/10/25/50 | 5/10/25/50 | GV GROUP_FIGHT_FIGHT_POWER_LIST="10,5,2,1"; server không đọc khoá này (grep không có) — chỉ client | KHỚP (client-only; server chưa ép) |
| nt | đ5 "{$0}/{$1} lần tấn công" = 4 và 2 | 4/2 | GV GROUP_FIGHT_ATK_COUNT="4,4,4,2"; server không đọc | KHỚP (client-only) |
| nt | đ6 "thưởng ×{$0}" | 3 | GV GROUP_FIGHT_WIN_MILIT=3; server không đọc | KHỚP (client-only) |
| Bang chiến LSV — CS_DeclareWarRuleView_01..06, CS_IntegralRuleView_01..06 | giờ 18/19-23 (GMT+8), {$0}=15000, ≥10 người, điểm 3/5/5/10→15/25/25/50, 5 lần, ×3 | — | GV CS_GROUP_FIGHT_* (giá trị đúng với chữ vì cùng GV); server chưa dò | CK |
| Mùa giải — SeasonRuleView.js (season_rule) | "theo quý dương lịch" | — | chưa dò server | CK |
| Học viện — SchoolRuleView.js (SchoolView_guizeshuomingneirong) | đ6 "VIP 3 trở lên bỏ qua chiến đấu" | 3 | GV SCHOOL_NOT_FIGHT_VIP_LV=3 | KHỚP |
| Lính đánh thuê — MercenaryExplainView_01..05 | không có số (thu nhập tối đa, CD không in) | — | GV GROUP_HIRE_CD_MINUTE=30 không in | n/a |
| Nhiệm vụ Ninja — ExplainView_01..05 | đ2 "5 bậc S,A,B,C,D" | 5 | ConfigData | KHỚP |
| Nhận thể lực — LANSTR.MissionMain_intro01..03 | 12:00–14:00, 18:00–20:00, 21:00–24:00 | 12/14/18/20/21 | side_effects.js:243-249 staminaWindow đúng 3 khung; số thể lực 120/60/60 (:246-248) chữ lấy `% s` từ client | KHỚP (số thể lực CK) |
| Battle Pass — MainScene.js:3273 | "+580 EXP mỗi ngày" | 580 | handlers/z_seed_battlepass.js:35-45 tổng xp 11 nhiệm vụ = 580 (đã cộng) | KHỚP |
| nt MainScene.js:3158 | "FULL CẤP 30: 8.700 EXP" | 8700 | battlepass_state.js:11-13 290×30=8700 | KHỚP (hằng cứng, không tunable) |
| nt MainScene.js:3042-3047 | "+500 EXP / 300 KC / 3 lượt" lấy từ server `entitlements.xp_cost/xp_daily` (fallback 300/3) | 500/300/3 | battlepass_state.js:15-17 XP_DAILY=3,XP_COST=300,XP_GAIN=500; "+500" viết thẳng ở client | KHỚP* (+500 cứng) |
| nt MainScene.js:3139, 3324 | "30 cấp", "reset 05:00" | 30/5 | MAX_LEVEL=30; reset ngày 05:00 | KHỚP |
| Battle Pass quà từng cấp | client vẽ từ server | — | admin `bp_rewards` → client đọc từ server | KHỚP (động) |
| Chat thế giới — ChatShoutView.js:87 | "Cần VIP 12 để hét loa" | 12 | chưa dò server enforce | CK |
| Rương/Mua — ShopGold_VIPbuy "+5 lần/VIP", BuySkillPoint "+1/VIP", ShopSp "+1/VIP" | 5/1/1 | goods2 trong ConfigData (server dùng hàng thứ N: zzz_shop.js BuyGoods2) | KHỚP (cùng ConfigData) |
| Thẻ tháng/tuần — LANSTR.ShopStoneItemRender_get120zuan…get_week_bo | 120/150/180 KC/ngày, 30 ngày, 8000, 25000… | 20+ số | cards.js (TYPES) + ConfigData task reward; chưa đối chiếu từng số | CK |
| Đá/ngọc — Config.js:185-930 `equip[].intro` (30 dòng "Bạo kích +1%…+15%, ô 4") | 1…15%, né 1…12%, hút máu 1…12% | — | tunables `gems.cap_crit`=0.4, `cap_dodge`=0.4, `cap_vampire`=0.3 (hero_snapshot.js:155); trần KHÔNG in; từng bậc chưa dò với secrets_store.js | CK |
| nt BaMen_Open_Tips / gem ô 4-6 | "lv85 Bát môn" | 85 | tunable `gems.slot456_open_lv`=90 (cấp ĐỘI mở ô 4/5/6); chữ không in 90 | n/a (chỗ nên in) |
| Vòng quay — LotteryView.js:190,924 | "Quy tắc" = `basic.descble` từ server | — | zz_events.js:121 (LUCKY_RULE) — ĐÃ động | KHỚP |
| PkSharePopup.js:72 | "Replay giữ 3 ngày" | 3 | không tìm thấy hằng giữ replay trong server | KNS |

Tổng: 27 màn luật/giải thích quét (Đấu trường thường, Giới hạn, Lôi Đài, LSV 1v1, LSV 7v7, LSV Boss, Tháp Thất Lạc, Tháp Vô Cực, Tháp EX, Tranh Bá, Khoáng sản, Bang chiến ×2 + điểm ×2, Mùa giải, Học viện, Lính, Nhiệm vụ, Thể lực, Battle Pass, VIP/Shop, Thẻ, Đá, Vòng quay, Loa, Replay). Chưa kiểm: SignInExplain (điểm danh bù mới, tunable `signin.makeup_*`), sự kiện nạp (chữ do server `events.json` — đã động), VIP bảng quyền lợi.

## Lệch ngay hôm nay (7)
1. LSV Boss: chữ "1 lần/ngày" — server 5 lần/ngày (cs_boss.js:61, GV CS_BOSS_MAX_FIGHT_COUNT=5).
2. LSV 7v7: bảng Xu Kage 300/250/200… — thật 500/450/400… (cs_arenateam_rank_box, cross_arena.js:388).
3. Tranh Bá: "cấp 20" (2 chỗ) — mở ở cấp 30 (GV NINJA_FIGHT_OPEN_LV).
4. Khoáng sản: "cướp 60%" — thật 50% (nửa kỳ khai thác).
5. LSV 7v7: "22:00" tổng kết — thật 20:00 (MAIL_HOUR chung).
6. Tháp Thất Lạc: "mỗi ngày mở 5 tầng / 35 người giữ ải / 5h-6h khóa / chọn 1 trong 4 rương" — không có trong server; rương thật là mở tuần tự 0/100/150/200 KC.
7. Tháp EX: chữ "chỉ làm mới bằng kim cương" vs "1 lần/tháng" cùng màn tự mâu thuẫn.

## Vỡ khi admin chỉnh (KHỚP*)
Tunable có chữ cứng: `arena.daily_fights/cd_seconds/mail_hour`, `dark_arena.daily_fights/cd_seconds/mail_hour`, `mineral.dig_seconds`, `ninja_hard.vip10_extra`. Bảng quà hạng (rank_rewards: arena, dark, limited_arena, cross_7v7) — PkExplain đọc `Config.pkReward` (ConfigData) không phải bảng admin. `events.json` 400101 (100 Táo = 1 Key) viết cứng ở 4 chỗ trong ArenaLimitedView.js.

## Đề xuất cơ chế để chữ luật tự khớp config
1. Server: thêm lệnh `RuleVars` (hoặc nhét `rule_vars` vào đáp `Login`/`ServerInfo`) trả map phẳng `{arena_daily:5, arena_cd_min:10, arena_mail_hour:20, dark_mail_hour:21, dark_daily:5, cs_boss_daily:5, cs_dark_mail_hour:20, ninja_open_lv:30, ninja_extra_vip10:1, mineral_dig_h:4, mineral_protect_h:2, mineral_plunder_pct:50, limited_daily:5, limited_cd_min:10, limited_min_fights:3, limited_apple_per_key:100, tower_ex_*…, signin_makeup_per_week:3}` dựng từ `TUNE.snapshot()` + `S.GV` + hằng module (export `RULE_VARS` từ từng module: limited_arena, dark_arena, cs_boss, mineral_state, cross_arena). Một file `server/rule_vars.js` gom, kèm test regress: mọi khoá = đúng hằng đang dùng để chặn (chống lệch lần sau).
2. Client: `Cache.ruleVars` lưu map; hàm `RuleText.fmt(str)` thay `{name}` và có bảng ghi đè `RuleText.OVERRIDE[LANSTR key] = "…{arena_daily}…"` cho các chuỗi LANSTR mã hoá không sửa được (PkExplain_pkintro3, ShadowExplain_rule, CS_ShadowExplain_rule, CS_BossExplain_rule, RuleView_01/05, MineralExplain_2/6, LostTowerRuleView_*, MissionMain_intro*). Chuỗi viết thẳng trong JS (ArenaLimitedExplain, Battle Pass, NOEndTowerView) đổi sang `RuleText.fmt("...{limited_daily}...")`. Thiếu khoá/chưa đăng nhập ⇒ rơi về chuỗi gốc.
3. Chữ luật KNS (Tháp Thất Lạc đ1/3/9, LSV 7v7 đ8/11, Replay 3 ngày): hoặc ghi vào OVERRIDE bản đúng với server, hoặc xoá câu; không bịa số.
4. Cập nhật nóng: toàn bộ thay đổi ở JS client ⇒ đi đường hotfix (không build gói).

File client cần chạm: `modules/pk/PkExplain.js`, `modules/pk/ArenaLimitedView.js` (dòng 79, 725, 747-750, 921-925), `modules/Shadow/ShadowExplain.js`, `modules/crossPK/CrossPkExplain.js`, `modules/crossShadow/CrossShadowExplain.js`, `modules/crossBoss/CrossBossExplain.js`, `modules/losttower/LostTowerRuleView.js`, `modules/losttower/NoEndRuleView.js`, `modules/losttower/NOEndTowerView.js` (:497), `modules/expedition/RuleView.js` + ExpeditionEmbattleView, `modules/mineral/MineralExplain.js`, `modules/mission/MissionMain*` (intro), `MainScene.js` (Battle Pass :3042-3158, :3273), cộng 1 file mới `mainCtrl/RuleText.js` + chỗ nhận `rule_vars` ở `mainCtrl/Cache.js`/Login. Server: `server/rule_vars.js` mới + đăng ký lệnh trong `handlers/zz_*.js`.
