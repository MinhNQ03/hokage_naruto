/**
 * Created by Administrator on 2014/10/16.
 *
 * "宣战规则"界面
 */
var SeasonRuleView = BaseLayer.extend({

    ctor : function() {
        this._super();

        var ruletext = LANSTR.CS_DeclareWarRuleView_title;
        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 730, 500, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);
        //NumUnit.initLabelWithStrParser(bg.width/2, bg.height - 40, bg, ruletext);

        NumUnit.initLabel(20, bg.height - 50, bg, 28, LANSTR.season_rule, null, null, 680,0,0,1);

    }
});
