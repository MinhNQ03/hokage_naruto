/**
 * Created by Administrator on 2014/10/16.
 *
 * "宣战规则"界面
 */
var CrossDeclareWarRuleView = BaseLayer.extend({

    ctor : function() {
        this._super();

        var ruletext = LANSTR.CS_DeclareWarRuleView_title;
        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 730, 500, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);
        NumUnit.initLabelWithStrParser(bg.width/2, bg.height - 40, bg, ruletext);

        var txt_1 = NumUnit.initLabelWithStrParser(40, bg.height - 80, bg, LANSTR.CS_DeclareWarRuleView_01,null,null,null,bg.width-80,0,0,1);
        var txt_2 = NumUnit.initLabelWithStrParser(txt_1.x, txt_1.y - txt_1.getContentSize().height - 5, bg,LANSTR.CS_DeclareWarRuleView_02,null,null,null,bg.width-80,0,0,1);
        var txt_3 = NumUnit.initLabelWithStrParser(txt_1.x, txt_2.y - txt_2.getContentSize().height - 5, bg,LANSTR.CS_DeclareWarRuleView_03,[ConfigGlobalVar.CS_GROUP_FIGHT_RESOURCE],null,null,bg.width-80,0,0,1);
        var txt_4 = NumUnit.initLabelWithStrParser(txt_1.x, txt_3.y - txt_3.getContentSize().height - 5, bg,LANSTR.CS_DeclareWarRuleView_04,[ConfigGlobalVar.CS_GROUP_FIGHT_MIN_NIUM],null,null,bg.width-80,0,0,1);
        var txt_5 = NumUnit.initLabelWithStrParser(txt_1.x, txt_4.y - txt_4.getContentSize().height - 5, bg,LANSTR.CS_DeclareWarRuleView_05,null,null,null,bg.width-80,0,0,1);
        var txt_6 = NumUnit.initLabelWithStrParser(txt_1.x, txt_5.y - txt_5.getContentSize().height - 5, bg,LANSTR.CS_DeclareWarRuleView_06,null,null,null,bg.width-80,0,0,1);
    }
});