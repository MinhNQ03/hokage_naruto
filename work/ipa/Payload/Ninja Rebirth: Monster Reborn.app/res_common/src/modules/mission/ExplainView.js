/**
 * Created by Administrator on 2015/1/19.
 *
 * "忍者任务-说明界面"
 */
var ExplainView = BaseLayer.extend({

    ctor : function () {
        this._super();

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 730, 500, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);
        var di = NumUnit.initScale9Sprite(bg.x, bg.y + bg.height/2 - 40, 600, 44, this, 6);
        var zs_left = NumUnit.initImage(di.x - Cache.languageConfig.ExplainView_infoDx, di.y, UiRes.explain_zs, this);
        var zs_right = NumUnit.initImage(di.x + Cache.languageConfig.ExplainView_infoDx, di.y, UiRes.explain_zs, this);
        zs_right.scaleX = -1;

        var title = NumUnit.initLabelWithStrParser(bg.x, bg.y + bg.height / 2 - 40, this, LANSTR.ExplainView_title);

        var txt_1 = NumUnit.initLabelWithStrParser(40, bg.height - 80, bg, LANSTR.ExplainView_01, null, null, null, bg.width - 80,0,0,1);
        var txt_2 = NumUnit.initLabelWithStrParser(txt_1.x, txt_1.y - txt_1.getContentSize().height - 5, bg, LANSTR.ExplainView_02, null, null, null, bg.width - 80, 0,0,1);
        var txt_3 = NumUnit.initLabelWithStrParser(txt_1.x, txt_2.y - txt_2.getContentSize().height - 5, bg, LANSTR.ExplainView_03, null, null, null, bg.width - 80, 0,0,1);
        var txt_4 = NumUnit.initLabelWithStrParser(txt_1.x, txt_3.y - txt_3.getContentSize().height - 5, bg, LANSTR.ExplainView_04, null, null, null, bg.width - 80, 0,0,1);
        var txt_5 = NumUnit.initLabelWithStrParser(txt_1.x, txt_4.y - txt_4.getContentSize().height - 5, bg, LANSTR.ExplainView_05, null, null, null, bg.width - 80, 0,0,1);
    }
});