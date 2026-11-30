/**
 * T181 — CHỮ LUẬT TỰ KHỚP HỆ THỐNG ĐANG CHẠY.
 * Server (server/rule_vars.js, lệnh `RuleVars`) trả map phẳng {key: value} dựng từ tunable/global_var/
 * hằng module/cấu hình admin. Chữ Quy tắc viết {key} và được thay bằng số thật; admin chỉnh số ⇒ server
 * tự đẩy lại `RuleVars` ⇒ lần mở màn luật kế tiếp (hoặc ngay) thấy số mới.
 *
 * Gói ngôn ngữ (res/language/vn.json) KHÔNG đi qua cập nhật nóng ⇒ OVERRIDE[lanKey] là chuỗi VN mới có
 * {key}; install() (gọi sau khi nạp LANSTR) đặt getter trên LANSTR[lanKey] nên mọi màn cũ đọc
 * LANSTR.xxx tự nhận chữ mới, không sửa từng màn. Khoá không có trong OVERRIDE: không đụng gì.
 * Thiếu vars (server cũ/chưa đăng nhập) hoặc thiếu khoá {key} ⇒ trả đúng chuỗi gốc của gói ngôn ngữ.
 * ES5 thuần (engine native).
 */
var RuleText = (function () {
    var CMD = "RuleVars";
    var vars = null;
    var lastAsk = 0;
    var ORIG = {};          // lanKey -> chuỗi gốc của gói ngôn ngữ
    var installed = false;
    var listening = false;
    var STALE_MS = 5000;    // hỏi lại tối đa 5 s một lần khi có màn luật đọc chữ

    // Số mặc định ĐANG CHẠY, chỉ dùng cho chuỗi viết thẳng trong JS (fmt) khi chưa có vars.
    var DEFAULTS = {
        limited_daily: 5, limited_cd_min: 10, limited_team: 5, limited_min_fights: 3,
        limited_cycle: "tuần", lb_cycle_text: "thứ Hai 00:00 (UTC+7) hằng tuần", apples_per_key: 100, keys_per_exchange: 1,
        hire_income_per_power: 0.04, hire_cap_per_power: 10, hire_cost_per_power: 1, hire_min_ratio_pct: 60,
        hire_point_per_hire: 30, hire_point_day_cap: 300, hire_slot_base: 2, hire_slot_vip_step: 5, hire_min_camp: 30,
        ninja_depth_n: 12,
        ninja_tier_mode: 1, ninja_lv_over: 10, ninja_lv_step_d4: 5, ninja_lv_step_d5: 10,
        ninja_vq2_waves_d4: 10, ninja_vq2_waves_d5: 5, ninja_vq2_from_d4: 11, ninja_vq2_from_d5: 6, ninja_stage2_name: "VQ1",
        ninja_apple_d3: 1, ninja_apple_d4: 11, ninja_apple_d5: 14,
        tower_n_milestone_pumpkin: 2, tower_n_milestone_pumpkin_last: 5,
        tower_n_milestone_key_last: 1, tower_n_boss_quality_bonus: 1,
        // J338b: giá 1 lần làm mới Tháp mở rộng (11-14) — gương của tunables tower_ex.refresh_kc
        // (server/rule_vars.js tower_ex_refresh_kc); dùng khi chưa nhận được RuleVars.
        tower_ex_refresh_kc: 5000,
        tower_vc_refresh_kc: 800, // J452: gương tunables tower_vc.refresh_kc
        tower_vc_pumpkin_base: 1, tower_vc_pumpkin_step: 5, tower_vc_pumpkin_cap: 15, tower_vc_cap_layer: 71,
        tower_vc_pumpkin_mul_from: 30, tower_vc_pumpkin_mul: 2, tower_vc_reward_step: 10, tower_vc_reward_pct: 25, tower_vc_reward_cap: 3, tower_vc_key_from: 30, tower_vc_key_base: 1, tower_vc_key_step: 20, tower_vc_key_cap: 5,
        // J274 — Liên server 3v3 (server/rule_vars.js: cs3_*)
        cs3_teams: 3, cs3_team_size: 5, cs3_awake_need: 15, cs3_daily: 5,
        cs3_cd_min: 10, cs3_mail_hour: 22, cs7_mail_hour: 22, cs3_open_lv: 70, cs3_clear_cd_stone: 100,
        cs_night_from: "00:00", cs_night_to: "08:00"
    };

    var OVERRIDE = {
        // Trại lính (T182) — MercenaryCampView.js, MercenaryCampViewItem.js, MercenaryExplainView.js
        MercenaryCampView_intro: "Vàng tích lũy nhiều hay ít tùy lực chiến của ninja",
        MercenaryCampViewItem_str: "Lính tự thu vàng cho bạn.\nĐồng đội cùng guild thuê lính của bạn sẽ trả vàng, bạn nhận +{hire_point_per_hire} cống hiến.",
        MercenaryCampViewItem_isSure: "Ninja cần bảo vệ trại {hire_min_camp} phút mới về đội được, xác nhận?",
        MercenaryExplainView_01: "1. Phái tối đa {hire_slot_base} + VIP/{hire_slot_vip_step} ninja. Không phái ninja có lực chiến dưới {hire_min_ratio_pct}% trung bình 5 ninja mạnh nhất.",
        MercenaryExplainView_02: "2. Hàng giờ lính tự thu vàng, tương đương {hire_income_pct}% lực chiến (lực chiến {hire_example_power} = {hire_example_income} vàng/giờ). Vàng tích tối đa gấp {hire_cap_per_power} lần lực chiến. Giá thuê là {hire_cost_pct}% lực chiến lúc phái.",
        MercenaryExplainView_03: "3. Chỉ thành viên cùng guild mới thuê được lính. Mỗi lần đồng đội thuê: bạn nhận +{hire_point_per_hire} cống hiến/lượt, mỗi người thuê 1 lần/ngày/ninja, tối đa {hire_point_day_cap}/ngày, làm mới 00:00.",
        MercenaryExplainView_04: "4. Ở trại ít nhất {hire_min_camp} phút mới gọi về. Chỉ số lính giữ như lúc phái.",
        MercenaryExplainView_05: "5. Có thể thuê ninja guild chiến đấu, trừ Đấu Trường. Ninja giống nhau không ra trận cùng lúc.",
        PkExplain_pkintro3:
            "1. Đội sẽ tự động chiến đấu, người chơi không thể can thiệp.\n" +
            "2. Khiêu chiến thắng, nếu hạng bên công thấp hơn sẽ đổi hạng với bên thủ.\n" +
            "3. Quá thời gian quy định coi như thua.\n" +
            "4. Người chơi có {arena_daily} lần khiêu chiến miễn phí, làm mới lúc {reset_hour}h sáng mỗi ngày.\n" +
            "5. Sau khi chiến đấu xong sẽ đợi {arena_cd_min} phút để khiêu chiến tiếp.\n" +
            "6. Kẻ địch đang chiến đấu không thể chọn làm đối thủ.\n" +
            "7. Hàng tối {arena_mail_hour}h sẽ tổng kết Bảng Xếp Hạng và gửi thưởng qua thư.",
        // Lôi Đài (ShadowExplain.js:28 còn thay "(MT + 8)" ⇒ giữ nguyên token đó)
        ShadowExplain_rule:
            "1. Bảng xếp hạng Shadow Arena được lập bảng hàng ngày lúc {dark_mail_hour}:00 (MT + 8). Phần thưởng hàng ngày sẽ được gửi qua hộp thư.\n" +
            "2. Tự động chiến đấu, người chơi không thể thi triển kỹ năng.\n" +
            "3. Có thể tùy ý điều chỉnh trận hình phòng thủ, nhiều nhất là {dark_teams} đội, mỗi đội ít nhất 1 anh hùng.\n" +
            "4. Chiến đấu quyết định theo hình thức 3 ván thắng 2.\n" +
            "5. Tiêu diệt toàn bộ anh hùng của đối phương là thắng.\n" +
            "6. Trong thời gian quy định không đánh thắng đối thủ sẽ thua.\n" +
            "7. Khi bên công chiến thắng, nếu bên thủ có hạng cao hơn, hai bên sẽ đổi hạng cho nhau.\n" +
            "8. Người chơi có thể tùy ý tra xem hạng và trận hình phòng thủ của mình.\n" +
            "9. Hàng ngày miễn phí bắt cặp {dark_daily} lần, {reset_hour}h sáng sẽ làm mới.\n" +
            "10. Sau mỗi lần khiêu chiến sẽ CD {dark_cd_min} phút.\n" +
            "11. Người chơi trong top 500 được ẩn trận hình phòng thủ đội thứ 3, người chơi trong top 50 được ẩn thêm trận hình phòng thủ đội thứ 2, người chơi hạng 1 được ẩn tất cả trận hình.\n" +
            "12. 0h~{dark_allow_from}h không thể khiêu chiến.\n" +
            "13. {dark_accrue_from}h đến {dark_accrue_to}h, người chơi trong top 200 có xếp hạng càng cao thì tốc độ tích lũy Xu Kage càng nhanh.",
        // LSV 1v1 (CrossPkExplain.js:26)
        CS_PkExplain_rule:
            "1. Quy tắc chiến đấu cơ bản giống như quy tắc trong đấu trường thông thường.\n" +
            "2. Trong Đấu trường 1v1 liên server, bạn có thể cấm một số ninja nhất định và đối thủ của bạn không thể thực hiện các cuộc tấn công bằng cách sử dụng những ninja này để chống lại bạn.\n" +
            "3. Tương tự, bạn không thể sử dụng ninja bị cấm để phòng thủ.\n" +
            // J304b: ngưỡng là "đã thức tỉnh" (chất lượng TRÊN Lục đạo 11 = từ {cs_arena_ban_q} trở lên),
            // đúng như client chặn ở CrossPKSetView.js:496 và vn.json CS_PK_forbidden_tips.
            "4. Các ninja mà bạn cấm phải thuộc quyền sở hữu của bạn và phải là ninja đã thức tỉnh (chất lượng từ {cs_arena_ban_q} trở lên) thì bạn mới có thể cấm họ.\n" +
            "5. Xếp hạng được giải quyết hàng ngày vào lúc {cs_mail_hour}:00 và phần thưởng được gửi qua hộp thư trong game.\n" +
            // J340 (người dùng 19/11): thư 1v1 20:00 CHỈ Hoa Hồng theo hạng/level (KHÔNG còn Chìa bạc/xu).
            "6. Thư thưởng hạng gồm Hoa Hồng ({cs1_flower_table}).\n" +
            "7. X-Server tạm đóng từ {cs_night_from} đến {cs_night_to} mỗi ngày.\n",
        // LSV 7v7 (CrossShadowExplain.js:26). Bỏ các câu server không có luật: giờ khoá 0h-8h, "tỷ lệ mua lại" 40/50/60%.
        CS_ShadowExplain_rule:
            "1. Hàng ngày vào {cs7_mail_hour}:00, cuộc đấu tay đôi giữa các máy chủ sẽ là giải quyết xếp hạng duy nhất. Người chơi đầu tiên trên mỗi chiến trường và tất cả các thành viên của bang hội sẽ nhận được phần thưởng đấu tay đôi bổ sung, sẽ được gửi qua hộp thư.\n" +
            "2. Trong X-Server Duel, chức năng tự động chiến đấu được bật. Người chơi không thể thực hiện trận chiến thủ công để phát hành kỹ năng tối thượng.\n" +
            "3. Người chơi có thể điều chỉnh đội phòng thủ của mình bất cứ lúc nào, với tối đa {cs7_teams} đội và tối thiểu 1 ninja trên mỗi đội.\n" +
            "4. Trận chiến dựa trên {cs7_teams} đội tốt nhất. Người thách thức đánh bại Defender trong thời gian giới hạn sẽ thắng. Nếu kẻ thách thức không đánh bại hậu vệ trong thời gian giới hạn thì người phòng thủ sẽ là người chiến thắng. Đầu tiên để đạt được 4 chiến thắng là Chiến thắng.\n" +
            "5. Nếu Challenger thắng trận và người được xếp hạng cao hơn thì thứ hạng của họ sẽ bị tráo đổi.\n" +
            "6. Một người chơi được {cs7_daily} lần thử miễn phí hàng ngày và được đặt lại hàng ngày lúc {reset_hour}:00 AM. Có {cs7_cd_min} phút CD (Làm mát) sau mỗi trận chiến.\n" +
            "7. Người chơi chỉ có thể thấy đội phòng thủ thứ 1 và thứ 2 của đối thủ.\n" +
            "8. {dark_accrue_from}:00 - {dark_accrue_to}:00 hàng ngày, 200 người chơi hàng đầu Duel Coin sẽ được tích lũy. Tốc độ tích lũy được xác định bởi thứ hạng của họ.\n" +
            "9. Duel Coin được giới hạn ở mức {cs_max_point}. Tích lũy dừng lại khi đạt đến cấp.\n" +
            "10. Số Duel Coin cơ bản nhận được mỗi giờ theo bảng xếp hạng như sau:\n{cs7_point_table}\n" +
            "11. X-Server tạm đóng từ {cs_night_from} đến {cs_night_to} mỗi ngày.\n" +
            // J340 (người dùng 19/11): thư hạng 22:00 của 7v7 = Chìa bạc + Duel Coin (bảng REWARD_7V7, top 200).
            "12. Thư thưởng hạng {cs7_mail_hour}:00 gồm Chìa bạc ({cs7_key_table}) và Duel Coin ({cs7_coin_table}).",
        // LSV 3v3 (J274) — Cross3v3Explain.js; dịch nguyên văn 8 điều từ lang_en CS_3v3Explain_rule
        // (work/tools/reports/T274/play_3v3.json), số lấy từ RuleVars cs3_* (server/rule_vars.js).
        // Gói ngôn ngữ vn.json KHÔNG có 3 khoá này nên install() tự cài bản tiếng Việt.
        CS_3v3Explain_title: "Luật Đấu Trường 3v3 liên server",
        CS_3v3Explain_rule:
            "1. Bảng xếp hạng Đấu Trường 3v3 liên server tổng kết mỗi ngày lúc {cs3_mail_hour}:00, thưởng theo hạng gửi qua thư trong game.\n" +
            "2. Trận đấu diễn ra tự động, người chơi không thể tự tay dùng kỹ năng.\n" +
            "3. Người chơi có thể chỉnh trận hình phòng thủ bất cứ lúc nào, cố định {cs3_teams} đội, mỗi đội tối đa {cs3_team_size} ninja, chỉ được chọn ninja đã thức tỉnh.\n" +
            "4. Tiêu diệt toàn bộ ninja của đối phương trong thời gian quy định là thắng, quá thời gian thì bên thủ thắng.\n" +
            "5. Bên công thắng mà bên thủ có hạng cao hơn thì hai bên đổi hạng cho nhau.\n" +
            "6. Mỗi người chơi có {cs3_daily} lượt khiêu chiến miễn phí mỗi ngày, làm mới lúc 05:00, sau mỗi trận phải chờ {cs3_cd_min} phút.\n" +
            "7. Người chơi chỉ thấy được đội phòng thủ thứ 1 của đối thủ.\n" +
            "8. Từ 00:00 đến 08:00 mỗi ngày không thể khiêu chiến Đấu Trường 3v3 liên server.",
        CS_3v3Arena_notenoughawaken: "Không đủ ninja đã thức tỉnh (cần {cs3_awake_need} ninja).",
        // LSV Boss (CrossBossExplain.js:26)
        CS_BossExplain_rule:
            "1 Hàng ngày bạn có thể thách đấu {cs_boss_daily} lần.  \n" +
            "2 Xếp hạng dựa trên sát thương gây ra và phần thưởng được trao hàng ngày. \n" +
            "3 Sẽ không có phần thưởng nếu bạn không thách đấu vào ngày đó.  \n" +
            "4 Thư quà ngày gồm Hoa Hồng theo hạng ({cs_boss_flowers}) và Chìa sắt theo hạng ({cs_boss_iron_keys}).",
        // Tháp Thất Lạc (LostTowerRuleView.js:20): chỉ giữ luật server có (reset CN 5h, rương mở tuần tự tốn KC).
        LostTowerRuleView_guizeshuomingneirong:
            "1. 5h sáng chủ nhật hàng tuần tháp được làm mới, bắt đầu lại từ tầng 1. Tháp có {tower_layers} tầng.\n" +
            "2. Sau khi chiến đấu sẽ không hồi HP và năng lượng.\n" +
            "3. Khiêu chiến thất bại sẽ hồi phục trạng thái ban đầu trước khi chiến đấu.\n" +
            "4. Tất cả anh hùng bên khiêu chiến sẽ hồi phục lúc {reset_hour}h, và năng lượng là 0.\n" +
            "5. Trong thời gian nhất định không đánh thắng đối thủ sẽ thua.\n" +
            "6. Người khiêu chiến thắng sẽ có 4 rương, mở lần lượt từ rương 1 đến rương 4. Giá mở rương 1/2/3/4 lần lượt là {tower_box1}/{tower_box2}/{tower_box3}/{tower_box4} Kim Cương (0 = miễn phí).\n" +
            "7. Mỗi tuần, lần đầu vượt các tầng 5/10/15/20/25/30 tự động nhận {tower_n_milestone_pumpkin} Bí đỏ mỗi mốc; tầng 35 nhận {tower_n_milestone_pumpkin_last} Bí đỏ và {tower_n_milestone_key_last} Chìa khóa vàng.\n" +
            "8. Tầng 5/10/15/20/25/30/35 có Thủ Lĩnh: đội gồm 5 ninja cùng loại, tăng {tower_n_boss_quality_bonus} phẩm (tối đa phẩm 7). Xem đội thủ trước trận để sắp đội hình.",
        // Tranh Bá (expedition/RuleView.js, ExpeditionEmbattleView.js:289)
        RuleView_01: "1. Đội đạt cấp {ninja_open_lv} trở lên mới được tham gia.",
        RuleView_05: "5. Mỗi ngày được Bắt đầu lại 1 lượt. Riêng ngày lên VIP10 được thêm {ninja_vip10_extra} lượt (chỉ trong ngày đó, làm mới lúc 5h sáng).",
        ExpeditionEmbattleView_tixing: "Cấp {ninja_open_lv} trở lên mới có thể tham gia Tranh Bá",
        // Khoáng sản (MineralExplain.js)
        MineralExplain_2: "2. Thời gian khai thác là {mineral_dig_h} giờ, {mineral_protect_h} giờ đầu sẽ không bị cướp.",
        MineralExplain_6: "6. Lượng cướp được sẽ bằng {mineral_plunder_pct}% số tài nguyên đã khai thác.",
        // J359: Tháp Vô Cực (NoEndRuleView.js:42) thêm dòng Bí đỏ mỗi tầng (tunables tower_vc.*).
        NoEndRuleText:
            "1. Tháp Vô Cực sẽ không được thiết lập lại, người chơi có thể tiếp tục thử thách.\n2. Đội hình phòng thủ cố định. Sẽ có một giai đoạn khó hơn sau mỗi 5 cấp độ.\n3. Sẽ có một số hạn chế đối với các anh hùng sẽ được luân phiên mỗi 1 giai đoạn: ninja chỉ Konoha, Ninja không phải Konoha, ninja chỉ Akatsuki và các tổ chức khác. Chu kỳ sẽ thiết lập lại sau mỗi 20 giai đoạn.\n4. Sẽ không có tổn thất hoặc tiêu hao trong trận chiến Tháp Vô cực, những anh hùng bị đánh bại sẽ được hồi sinh sau trận chiến và bạn có thể thách đấu lại bằng cách sử dụng những anh hùng tương tự.\n5. Sẽ có phần thưởng lớn cho các thử thách thành công. Tất cả các thành viên của guild sẽ nhận được một gói quà mỗi khi người chơi hoàn thành 20 màn.\n6. Mỗi tầng nhận Bí đỏ: tầng 1–{tower_vc_pumpkin_step} ×{tower_vc_pumpkin_base}, cứ mỗi {tower_vc_pumpkin_step} tầng +1, tối đa ×{tower_vc_pumpkin_cap} (từ tầng {tower_vc_cap_layer}); từ tầng {tower_vc_pumpkin_mul_from} số Bí đỏ ×{tower_vc_pumpkin_mul}\n7. Quà rương (vàng, vật phẩm; không gồm kim cương) tăng +{tower_vc_reward_pct}% mỗi {tower_vc_reward_step} tầng, tối đa ×{tower_vc_reward_cap}.\n8. Từ tầng {tower_vc_key_from} mỗi tầng nhận thêm Chìa bạc ×{tower_vc_key_base}, cứ mỗi {tower_vc_key_step} tầng +1, tối đa ×{tower_vc_key_cap}.",
        // Tháp mở rộng (NoEndRuleView.js:45-57): bỏ mâu thuẫn "không làm mới miễn phí/chỉ kim cương" vs "1 lần mỗi tháng".
        NoEndTowerEX_Rule1:
            "Chỉ những ninja bình thường mới có thể thách thức Tháp thường, nhưng đừng đánh giá thấp họ!\n" +
            "Tháp mở rộng chỉ làm mới bằng kim cương ({tower_ex_refresh_kc} Kim cương mỗi lần), mỗi tháp tối đa 1 lần mỗi tháng (không có lượt làm mới miễn phí).\n" +
            "Tháp mở rộng có độ khó cao hơn và phần thưởng tốt hơn: mỗi ải thưởng {tower_ex_pumpkin} Bí đỏ; mỗi trận tối đa {tower_ex_fight_sec} giây.",
        NoEndTowerEX_Rule2:
            "Các ninja ưu tú có thể thách thức tòa tháp này với độ khó cao hơn.\n" +
            "Tháp mở rộng chỉ làm mới bằng kim cương ({tower_ex_refresh_kc} Kim cương mỗi lần), mỗi tháp tối đa 1 lần mỗi tháng (không có lượt làm mới miễn phí).\n" +
            "Tháp mở rộng có độ khó cao hơn và phần thưởng tốt hơn: mỗi ải thưởng {tower_ex_pumpkin} Bí đỏ; mỗi trận tối đa {tower_ex_fight_sec} giây.",
        NoEndTowerEX_Rule3:
            "Chỉ những ninja ở dạng cao cấp mới có thể thách thức tòa tháp này.\n" +
            "Tháp mở rộng chỉ làm mới bằng kim cương ({tower_ex_refresh_kc} Kim cương mỗi lần), mỗi tháp tối đa 1 lần mỗi tháng (không có lượt làm mới miễn phí).\n" +
            "Tháp mở rộng có độ khó cao hơn và phần thưởng tốt hơn: mỗi ải thưởng {tower_ex_pumpkin} Bí đỏ; mỗi trận tối đa {tower_ex_fight_sec} giây.",
        NoEndTowerEX_Rule4:
            "Chỉ các ninja nữ mới có thể thách thức tòa tháp này, nhưng kẻ thù không chỉ giới hạn ở các ninja nữ.\n" +
            "Tháp mở rộng chỉ làm mới bằng kim cương ({tower_ex_refresh_kc} Kim cương mỗi lần), mỗi tháp tối đa 1 lần mỗi tháng (không có lượt làm mới miễn phí).\n" +
            "Tháp mở rộng có độ khó cao hơn và phần thưởng tốt hơn: mỗi ải thưởng {tower_ex_pumpkin} Bí đỏ; mỗi trận tối đa {tower_ex_fight_sec} giây."
    };

    var RE = /\{([a-z0-9_]+)\}/g;

    function has(o, k) { return o && Object.prototype.hasOwnProperty.call(o, k); }

    // Thay {key} bằng giá trị trong vars; thiếu ⇒ null (strict) hoặc DEFAULTS rồi null.
    function resolve(str, useDefaults) {
        var miss = false;
        var out = String(str).replace(RE, function (m, k) {
            if (has(vars, k)) return String(vars[k]);
            if (useDefaults && has(DEFAULTS, k)) return String(DEFAULTS[k]);
            miss = true;
            return m;
        });
        return miss ? null : out;
    }

    // Chuỗi viết thẳng trong JS: luôn trả chuỗi dùng được (thiếu khoá ⇒ bỏ dấu ngoặc, không để "{x}" lọt ra màn).
    function fmt(str) {
        var r = resolve(str, true);
        if (r !== null) return r;
        return String(str).replace(RE, function (m, k) { return has(vars, k) ? String(vars[k]) : (has(DEFAULTS, k) ? String(DEFAULTS[k]) : "?"); });
    }

    function origOf(key) {
        return has(ORIG, key) ? ORIG[key] : (typeof LANSTR !== "undefined" ? LANSTR[key] : undefined);
    }

    // Chữ của một khoá ngôn ngữ: OVERRIDE (đã thay số) nếu có vars đủ, ngược lại chuỗi gốc.
    function get(key) {
        if (has(OVERRIDE, key) && vars) {
            var r = resolve(OVERRIDE[key], false);
            if (r !== null) return r;
        }
        return origOf(key);
    }

    function refresh(force) {
        var now = new Date().getTime();
        if (!force && now - lastAsk < STALE_MS) return;
        lastAsk = now;
        try {
            if (typeof Netty === "undefined" || !Netty.shared) return;
            Netty.shared().sendPackage(CMD, []);
        } catch (e) { cc.log("RuleText.refresh: " + e); }
    }

    function listen() {
        if (listening) return;
        listening = true;
        EventDispatcher.shared().addListener(CMD, function (cmd, data) {
            var err = (typeof pkgReader !== "undefined" && pkgReader.getPkgError) ? pkgReader.getPkgError(data) : null;
            if (err || !data || !data.data || typeof data.data !== "object") return; // server cũ/lỗi: giữ chuỗi gốc
            vars = data.data;
            try { if (typeof SeasonFx !== "undefined") SeasonFx.preloadAtlas(); } catch (e) { /* J341: nạp sẵn atlas tuyết */ }
            if (typeof ConfigGlobalVar !== "undefined" && Number(vars.gems_slot456_lv) > 0) {
                ConfigGlobalVar.GEM_SLOT456_OPEN_LV = Number(vars.gems_slot456_lv);
            }
        }, RuleText);
        EventDispatcher.shared().addListener("PlayerInfo", function () { try { refresh(true); } catch (e) { } }, RuleText);
    }

    // Gọi một lần sau khi LANSTR nạp xong (Game.js). Chỉ gói tiếng Việt.
    function install() {
        try { if (typeof SeasonFx !== "undefined") SeasonFx.preloadAtlas(); } catch (eS) { /* J341: nạp sớm atlas tuyết theo cờ lần trước (chỉ tăng tốc lần vào đầu) */ }
        if (typeof LANSTR === "undefined" || !LANSTR || LANSTR.language !== "vn") return;
        if (installed && LANSTR.__ruleText) return;
        installed = true;
        ORIG = {};
        for (var k in OVERRIDE) {
            if (!has(OVERRIDE, k)) continue;
            // Khoá CHƯA có trong gói ngôn ngữ (CS_3v3Explain_*, CS_3v3Arena_notenoughawaken — bản Play
            // chỉ có trong lang_en) thì cài luôn bản tiếng Việt + số mặc định, nếu không nhãn sẽ trống.
            if (LANSTR[k] === undefined) {
                try { LANSTR[k] = fmt(OVERRIDE[k]); } catch (e0) { continue; }
            }
            ORIG[k] = LANSTR[k];
            (function (key) {
                try {
                    Object.defineProperty(LANSTR, key, {
                        configurable: true, enumerable: true,
                        get: function () { refresh(false); return get(key); },
                        set: function (v) { ORIG[key] = v; }
                    });
                } catch (e) { cc.log("RuleText.install " + key + ": " + e); }
            })(k);
        }
        try { Object.defineProperty(LANSTR, "__ruleText", {value: true, enumerable: false, configurable: true}); } catch (e2) { /* bỏ qua */ }
        listen();
    }

    return {
        CMD: CMD,
        OVERRIDE: OVERRIDE,
        DEFAULTS: DEFAULTS,
        get vars() { return vars; },
        set vars(v) { vars = v; },
        fmt: fmt,
        get: get,
        refresh: refresh,
        install: install,
        listen: listen
    };
})();
