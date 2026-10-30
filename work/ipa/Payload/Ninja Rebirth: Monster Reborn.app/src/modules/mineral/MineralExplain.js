/**
 * Created by Administrator on 2014/10/17.
 */

var MineralExplain = BaseLayer.extend({

    ctor : function() {
        this._super();

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 800, 500, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);

        var title_floor = NumUnit.initImage(bg.width/2, bg.height - 30, UiRes.text_di_red, bg);
        var zs_left = NumUnit.initImage(title_floor.x - 170, title_floor.y, UiRes.explain_zs, bg, 1);
        var zs_right = NumUnit.initImage(title_floor.x + 170, title_floor.y, UiRes.explain_zs, bg, 1);
        zs_right.scaleX = -1;
        NumUnit.initLabel(title_floor.width/2, title_floor.height/2, title_floor, 30, LANSTR.MineralExplain_title, cc.color.YELLOW);

        var txt_1 = NumUnit.initLabel(40, bg.height - 80, bg, 26, LANSTR.MineralExplain_1, null, null, bg.width - 80,0,0,1);
        var txt_2 = NumUnit.initLabel(txt_1.x, txt_1.y - txt_1.getContentSize().height - 5, bg, 26, LANSTR.MineralExplain_2, null, null, bg.width - 80, 0,0,1);
        var txt_3 = NumUnit.initLabel(txt_1.x, txt_2.y - txt_2.getContentSize().height - 5, bg, 26, LANSTR.MineralExplain_3, null, null, bg.width - 80, 0,0,1);
        var txt_4 = NumUnit.initLabel(txt_1.x, txt_3.y - txt_3.getContentSize().height - 5, bg, 26, LANSTR.MineralExplain_4, null, null, bg.width - 80, 0,0,1);
        var txt_5 = NumUnit.initLabel(txt_1.x, txt_4.y - txt_4.getContentSize().height - 5, bg, 26, LANSTR.MineralExplain_5, null, null, bg.width - 80, 0,0,1);
        var txt_6 = NumUnit.initLabel(txt_1.x, txt_5.y - txt_5.getContentSize().height - 5, bg, 26, LANSTR.MineralExplain_6, null, null, bg.width - 80, 0,0,1);

    }
});