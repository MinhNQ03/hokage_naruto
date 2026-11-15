/**
 * Created by Administrator on 2014/7/9.
 *
 * "忍界争霸"查看规则界面
 */
var RuleView = BaseLayer.extend({

    ctor : function() {
        this._super();

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 800, 500, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);

        var title_floor = NumUnit.initImage(bg.width/2, bg.height - 30, UiRes.text_di_red, bg);
        var zs_left = NumUnit.initImage(title_floor.x - Cache.languageConfig.RuleView_titleDx, title_floor.y, UiRes.explain_zs, bg, 1);
        var zs_right = NumUnit.initImage(title_floor.x + Cache.languageConfig.RuleView_titleDx, title_floor.y, UiRes.explain_zs, bg, 1);
        zs_right.scaleX = -1;
        NumUnit.initLabel(title_floor.width/2, title_floor.height/2, title_floor, 30, LANSTR.RuleView_title, cc.color.YELLOW);

        // Mọi dòng luật nằm trong một ScrollView dọc; đánh số liên tục.
        var num = function(str, n) { return n + ". " + String(str).replace(/^\s*\d+\.\s*/, ""); };
        // tier_mode = 0 (admin tắt cách leo phẩm/cấp theo đợt) ⇒ chữ luật về cách cũ để không nói sai.
        var tierOn = !(RuleText.vars && Number(RuleText.vars.ninja_tier_mode) === 0);
        var TIER_LINES = tierOn ? [
            RuleText.fmt("6. Địa Ngục và Ác Mộng: địch mạnh dần theo từng đợt và tính riêng theo tài khoản của bạn. Phẩm địch = phẩm ninja cao nhất của bạn + 1 (đợt 1–5), + 2 (đợt 6–10), + 3 (đợt 11–15)."),
            RuleText.fmt("7. Khi bạn đã có ninja từ {ninja_stage2_name} trở lên, phẩm địch cố định: Địa Ngục đợt 1–{ninja_vq2_waves_d4} là VQ2, từ đợt {ninja_vq2_from_d4} là VQ3; Ác Mộng đợt 1–{ninja_vq2_waves_d5} là VQ2, từ đợt {ninja_vq2_from_d5} là VQ3 (VQ3 là phẩm cao nhất)."),
            RuleText.fmt("8. Cấp địch = cấp đội của bạn + {ninja_lv_over} + số đợt trước nó × bước: Địa Ngục +{ninja_lv_step_d4} cấp mỗi đợt, Ác Mộng +{ninja_lv_step_d5} cấp mỗi đợt (tối đa cấp 270). Lực chiến địch giữ như cũ.")
        ] : [
            RuleText.fmt("6. Địa Ngục và Ác Mộng: địch mạnh theo độ sâu đội hình của bạn ({ninja_depth_n} ninja mạnh nhất) và tự điều chỉnh theo kết quả các lượt trước."),
            RuleText.fmt("7. Ác Mộng: mục tiêu là thử thách — đợt 13–15 cần mạnh lên hoặc thuê lính."),
            "8. Phẩm và cấp địch bị giới hạn theo ninja mạnh nhất của bạn."
        ];
        var lines = [
            LANSTR.RuleView_01, LANSTR.RuleView_02, LANSTR.RuleView_03, LANSTR.RuleView_04, LANSTR.RuleView_05,
            TIER_LINES[0], TIER_LINES[1], TIER_LINES[2],
            num(LANSTR.RuleView_07, 9),
            "10. Độ khó Địa Ngục và Ác Mộng mở theo thứ tự: phải vượt qua độ khó liền trước một lần.",
            RuleText.fmt("11. Hòm quà ở ải 5/10/15 có Mật Quyển, dùng để đổi hồn Boruto / Isshiki / Baryon Naruto và rương Nhẫn truyền thuyết trong mục Scroll Exchange (Đổi Thưởng). Mật Quyển cố định mỗi hòm: Tra tấn {ninja_apple_d3}, Địa Ngục {ninja_apple_d4}, Ác Mộng {ninja_apple_d5} — không nhân VIP hay Giờ Vàng."),
            "12. Càn quét được từ Dễ tới Địa Ngục sau khi đã vượt qua một lần; Ác Mộng phải tự đánh.",
            "13. Giảm độ khó giữ nguyên đợt đang đánh; Địa Ngục và Ác Mộng chỉ giảm được khi chưa đánh đợt nào trong lượt."
        ];
        if (RuleText.vars && Number(RuleText.vars.gems_new_enabled)) {
            lines.push(RuleText.fmt("14. Đá mới: đợt 5/10/15 của d4/d5 có {gems_tb_d4}/{gems_tb_d5} Hổ Phách lv1, nhân theo bội số VIP. Hổ Phách / Nguyệt Thạch / Tử Tinh lv3 bán tại Shop Tranh Bá / Đấu trường / Bang hội. Ô đá 4–6 mở ở cấp đội {gems_slot456_lv}."));
        }
        var sw = bg.width - 80, top = bg.height - 62, bottom = 20, areaH = top - bottom;
        var sc = ccui.ScrollView.create();
        sc.setDirection(ccui.ScrollView.DIR_VERTICAL);
        sc.setTouchEnabled(true);
        sc.setSize(cc.size(sw, areaH));
        sc.setPosition(40, bottom);
        bg.addChild(sc, 3);
        var labels = [], total = 0, k;
        for (k = 0; k < lines.length; k++) {
            var lb = NumUnit.initLabel(0, 0, sc, 24, lines[k], null, null, sw, 0, 0, 1);
            labels.push(lb);
            total += lb.getContentSize().height + (k ? 5 : 0);
        }
        var ih = Math.max(areaH, total);
        sc.setInnerContainerSize(cc.size(sw, ih));
        var y = ih;
        for (k = 0; k < labels.length; k++) {
            labels[k].setPosition(0, y);
            y -= labels[k].getContentSize().height + 5;
        }
        sc.jumpToTop && sc.jumpToTop();
        this._scroll = sc;
    }
});