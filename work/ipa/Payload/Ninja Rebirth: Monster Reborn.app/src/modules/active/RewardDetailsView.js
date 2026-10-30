/**
 * Created by chen36 on 2015/7/22.
 *
 * "奖励详情界面"
 */
var RewardDetailsView = BaseLayer.extend({

    _data : null,

    ctor : function (data) {
        this._super();

        this._data = data;

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2 - 30, 870, 420, this, 17);
        var closeBtn = new cc.MenuItemImage(resPlist.activity_reward_back, resPlist.activity_reward_back, function() {
            SoundManager.playEffect(res.sndBtnClose);
            this.onClose();
        }, this);

        var menu = cc.Menu.create(closeBtn);
        menu.setPosition(bg.x + bg.width/2 - 70, bg.y + bg.height/2 - 50);
        this.addChild(menu);

        var offx = bg.x - bg.width/2 + 30
        var id_txt = NumUnit.initLabelTwoColor(offx, bg.y + bg.height/2 - 40, this, 24, LANSTR.RewardDetailsView_id, gameColor.gold, this._data.id, gameColor.gold, 0, 1);
        var reward_txt = NumUnit.initLabel(offx, bg.y + bg.height/2 - 100, this, 24, LANSTR.RewardDetailsView_reward, gameColor.gold, 0, 0, 0, 0);

        var scroll_W = 870;
        var scroll_H = 260;
        var len = this._data.items.length;

        var heiAll = Math.ceil(len/5) * 130;
        if(heiAll < scroll_H)
            heiAll = scroll_H;

        var scroll = ccui.ScrollView.create();
        scroll.setClippingType(ccui.Layout.CLIPPING_SCISSOR);
        scroll.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scroll.setSize(cc.size(scroll_W, scroll_H));
        scroll.setInnerContainerSize(cc.size(scroll_W, heiAll));
        scroll.setPosition(0, 0);
        bg.addChild(scroll, 2);

        for(var i = 0; i < len; i++) {
            var item = new ActiveItem(data.items[i]);
            item.setPosition((i%5)*150 + 55, heiAll - 40 - Math.floor(i/5)*120);
            scroll.addChild(item);
        }
    }
});