/**
 * Created by Administrator on 2014/10/16.
 *
 * "积分规则"界面
 */
var CrossIntegralRuleView = BaseLayer.extend({

    ctor : function() {
        this._super();

        var fightPowerArr = ConfigGlobalVar.CS_GROUP_FIGHT_FIGHT_POWER_LIST.split(",");
        var fightAtkArr = ConfigGlobalVar.CS_GROUP_FIGHT_ATK_COUNT.split(",");

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 750, 540, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);

        NumUnit.initLabel(bg.width/2, bg.height - 40, bg, 30, LANSTR.CS_IntegralRuleView_jifenguize);

        var txt_1 = NumUnit.initLabelWithStrParser(40,bg.height-75,bg,LANSTR.CS_IntegralRuleView_01,null,null,null,bg.width-80,0,0,1);
        var txt_2 = NumUnit.initLabelWithStrParser(txt_1.x, txt_1.y - txt_1.getContentSize().height-5,bg,LANSTR.CS_IntegralRuleView_02,null,null,null,bg.width-80,0,0,1);
        var paras3 = [5*fightPowerArr[3], 5*fightPowerArr[2], 5*fightPowerArr[1], 5*fightPowerArr[0]];
        var txt_3 = NumUnit.initLabelWithStrParser(txt_1.x, txt_2.y - txt_2.getContentSize().height-5,bg,LANSTR.CS_IntegralRuleView_03,paras3,null,null,bg.width-80,0,0,1);
        var txt_4 = NumUnit.initLabelWithStrParser(txt_1.x, txt_3.y - txt_3.getContentSize().height-5,bg,LANSTR.CS_IntegralRuleView_04,null,null,null,bg.width-80,0,0,1);
        var paras5 = [fightAtkArr[2], fightAtkArr[3]];
        var txt_5 = NumUnit.initLabelWithStrParser(txt_1.x, txt_4.y - txt_4.getContentSize().height-5,bg,LANSTR.CS_IntegralRuleView_05,paras5,null,null,bg.width-80,0,0,1);
        var paras6 = [ConfigGlobalVar.CS_GROUP_FIGHT_WIN_MILIT];
        var txt_6 = NumUnit.initLabelWithStrParser(txt_1.x, txt_5.y - txt_5.getContentSize().height-5,bg,LANSTR.CS_IntegralRuleView_06,paras6,null,null,bg.width-80,0,0,1);
        //var txt_7 = NumUnit.initLabelWithStrParser(txt_1.x, txt_6.y - txt_6.getContentSize().height-5,bg,LANSTR.IntegralRuleView_07,null,null,null,bg.width-80,0,0,1);
    }
});