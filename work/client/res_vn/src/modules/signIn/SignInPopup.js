/**
 * Created by Administrator on 2014/7/10.
 */

var SignInPopup = BaseLayer.extend({
    
    _bg : null,

    ctor:function(data) {
        this._super();
        this.bgTouch = true;
        
        var sprite = NumUnit.initScale9Sprite(0,0, 300, 200, null, 2);
        var bg = this._bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, sprite, this);

        // 创建图片 并返回对应物品 属性与图片
        var arr = TaskReward.addAndGetItem(data, 50, 0, bg, 0.7);
        var item = arr[0];
        var img = arr[1];

        var intro = NumUnit.initLabel(25, 0, bg, Cache.languageConfig.SignInPopup_introSize, item.intro, gameColor.gold, null, bg.width - 50, 0, 0, 1);
        var hei2 = 0;
        if(item && item.intro2.length > 0) {
            var intro2 = NumUnit.initLabel(25, 0, bg, Cache.languageConfig.SignInPopup_introSize, item.intro2, gameColor.orange, null, bg.width - 50, 0, 0, 1);
            hei2 = intro2.getContentSize().height;
        }

        var yy = item.name ? 0 : 85;

        // bg高度设置
        bg.height = intro.getContentSize().height + hei2 + 155 - yy;

        // 刷新坐标
        intro.y = bg.height - 100 + yy;
        if(intro2)
            intro2.y = intro.y - intro.getContentSize().height;

        if(data.item_type != TaskReward.TYPE_GOLD && data.item_type != TaskReward.TYPE_STONE && data.item_type != TaskReward.TYPE_TEAM_EXP && data.item_type != TaskReward.TYPE_SP) {
            img.y = bg.height - 50;
            NumUnit.initLabel(100, bg.height - 30, bg, 20, item.name, null, null, 0,0,0);

            // 卖出价格
            var icon = NumUnit.initImage(bg.width - 100, bg.height - 70, UiRes.icon_gold, bg);
            icon.scaleX = icon.scaleY = 0.5;
            NumUnit.initLabel(icon.x + 20, icon.y, bg, 20, item.sell_price, null, null, 0,0,0);
        } else {
            img.setVisible(false);
        }
        NumUnit.initLabelWithStrParser(25, Cache.languageConfig.SignInPopup_signInDy, bg,LANSTR.SignInPopup_month,[data.day], gameColor.gold, null, bg.width - 50,0,0,1);


    },

    onExit : function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }
});