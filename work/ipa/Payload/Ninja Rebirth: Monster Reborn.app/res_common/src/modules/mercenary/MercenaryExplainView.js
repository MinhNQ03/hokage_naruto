/**
 * Created by Administrator on 2014/9/28.
 *
 * "佣兵营地-说明"界面
 */
var MercenaryExplainView = BaseLayer.extend({

    ctor : function() {
        this._super();

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 730, 500, this, 2);
        var di = NumUnit.initScale9Sprite(bg.x, bg.y + bg.height/2 - 40, 600, 44, this, 6);
        var zs_left = NumUnit.initImage(di.x - 200, di.y, UiRes.explain_zs, this);
        var zs_right = NumUnit.initImage(di.x + 200, di.y, UiRes.explain_zs, this);
        zs_right.scaleX = -1;
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);

        NumUnit.initLabel(bg.x, bg.y + bg.height/2 - 40, this, 30, LANSTR.MercenaryExplainView_title);
        var txt_1 = NumUnit.initLabel(40, bg.height - 80, bg, 26, LANSTR.MercenaryExplainView_01, null, null, bg.width - 80,0,0,1);
        var txt_2 = NumUnit.initLabel(txt_1.x, txt_1.y - txt_1.getContentSize().height - 5, bg, 26, LANSTR.MercenaryExplainView_02, null, null, bg.width - 80, 0,0,1);
        var txt_3 = NumUnit.initLabel(txt_1.x, txt_2.y - txt_2.getContentSize().height - 5, bg, 26, LANSTR.MercenaryExplainView_03, null, null, bg.width - 80, 0,0,1);
        var txt_4 = NumUnit.initLabel(txt_1.x, txt_3.y - txt_3.getContentSize().height - 5, bg, 26, LANSTR.MercenaryExplainView_04, null, null, bg.width - 80, 0,0,1);
        var txt_5 = NumUnit.initLabel(txt_1.x, txt_4.y - txt_4.getContentSize().height - 5, bg, 26, LANSTR.MercenaryExplainView_05, null, null, bg.width - 80, 0,0,1);
//        var txt_6 = NumUnit.initLabel(txt_1.x, txt_5.y - txt_5.getContentSize().height - 5, bg, 26, LANSTR.MercenaryExplainView_06, null, null, bg.width - 80, 0,0,1);
//        var txt_7 = NumUnit.initLabel(txt_1.x, txt_6.y - txt_6.getContentSize().height - 5, bg, 26, LANSTR.MercenaryExplainView_07, null, null, bg.width - 80, 0,0,1);

    }
});