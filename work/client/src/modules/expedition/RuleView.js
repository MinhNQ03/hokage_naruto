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

        var txt_1 = NumUnit.initLabel(40, bg.height - 80, bg, 26, LANSTR.RuleView_01, null, null, bg.width - 80,0,0,1);
        var txt_2 = NumUnit.initLabel(txt_1.x, txt_1.y - txt_1.getContentSize().height - 5, bg, 26, LANSTR.RuleView_02, null, null, bg.width - 80, 0,0,1);
        var txt_3 = NumUnit.initLabel(txt_1.x, txt_2.y - txt_2.getContentSize().height - 5, bg, 26, LANSTR.RuleView_03, null, null, bg.width - 80, 0,0,1);
        var txt_4 = NumUnit.initLabel(txt_1.x, txt_3.y - txt_3.getContentSize().height - 5, bg, 26, LANSTR.RuleView_04, null, null, bg.width - 80, 0,0,1);
        var txt_5 = NumUnit.initLabel(txt_1.x, txt_4.y - txt_4.getContentSize().height - 5, bg, 26, LANSTR.RuleView_05, null, null, bg.width - 80, 0,0,1);
        //var txt_6 = NumUnit.initLabel(txt_1.x, txt_5.y - txt_5.getContentSize().height - 5, bg, 26, LANSTR.RuleView_06, null, null, bg.width - 80, 0,0,1);
        var txt_7 = NumUnit.initLabel(txt_1.x, txt_5.y - txt_5.getContentSize().height - 5, bg, 26, LANSTR.RuleView_07, null, null, bg.width - 80, 0,0,1);

        // 2.0: luật mới viết thẳng trong JS — file ngôn ngữ không đi qua cập nhật nóng.
        var txt_8 = NumUnit.initLabel(txt_1.x, txt_7.y - txt_7.getContentSize().height - 5, bg, 22, "Độ khó Địa Ngục và Ác Mộng mở theo thứ tự: phải vượt qua độ khó liền trước một lần.", null, null, bg.width - 80, 0,0,1);
        var txt_9 = NumUnit.initLabel(txt_1.x, txt_8.y - txt_8.getContentSize().height - 5, bg, 22, "Hòm quà ở ải 5/10/15 có Quyển Trục, dùng để đổi hồn Boruto / Isshiki / Baryon Naruto và rương Nhẫn truyền thuyết trong mục Scroll Exchange (Đổi Thưởng).", null, null, bg.width - 80, 0,0,1);
        var txt_10 = NumUnit.initLabel(txt_1.x, txt_9.y - txt_9.getContentSize().height - 5, bg, 22, "Mọi độ khó đều Càn quét được sau khi đã vượt qua một lần.", null, null, bg.width - 80, 0,0,1);

    }
});