/**
 * Created by chen36 on 2015/4/29.
 *
 * "失落之塔规则界面"
 */
var NoEndRuleView = BaseLayer.extend({
    _difficult : 11,  // 无尽之塔类型

    ctor : function (difficult) {
        this._super();
        this._difficult = difficult;

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 800, 500, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);

        var title_floor = NumUnit.initImage(bg.width/2, bg.height - 30, UiRes.text_di_red, bg);
        var zs_left = NumUnit.initImage(title_floor.x - 220, title_floor.y, UiRes.explain_zs, bg, 1);
        var zs_right = NumUnit.initImage(title_floor.x + 220, title_floor.y, UiRes.explain_zs, bg, 1);
        zs_right.scaleX = -1;
        NumUnit.initLabel(title_floor.width/2, title_floor.height/2, title_floor, 30, LANSTR.NoEndRuleName, cc.color.YELLOW);

        var intro = NumUnit.initLabel(10, 0, null, 22, this.getRuleText(), gameColor.orange, null, 720,0,0,1);

        var hei = intro.getContentSize().height + 50;
        if(hei < 420)
            hei = 420;

        // 创建滚动条
        var scrollView = ccui.ScrollView.create();
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scrollView.setSize(cc.size(750, 420));
        scrollView.setInnerContainerSize(cc.size(720, hei));
        scrollView.setPosition(bg.x - bg.width / 2 + 40, bg.y - bg.height / 2 + 10);
        this.addChild(scrollView, 2);

        intro.y = hei;
        scrollView.addChild(intro);
    },

    getRuleText: function()
    {
        var str = LANSTR.NoEndRuleText;
        if(Chapter.DIFFICULT_NOENDTOWER_11 == this._difficult)
        {
            str = LANSTR.NoEndTowerEX_Rule1;
        }
        else if(Chapter.DIFFICULT_NOENDTOWER_12 == this._difficult)
        {
            str = LANSTR.NoEndTowerEX_Rule2;
        }
        else if(Chapter.DIFFICULT_NOENDTOWER_13 == this._difficult)
        {
            str = LANSTR.NoEndTowerEX_Rule3;
        }
        else if(Chapter.DIFFICULT_NOENDTOWER_14 == this._difficult)
        {
            str = LANSTR.NoEndTowerEX_Rule4;
        }

        return str;
    }
});
