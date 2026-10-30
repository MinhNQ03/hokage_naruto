/**
 * Created by Administrator on 2014/7/9.
 */

ccui.Layout.extend = cc.Class.extend;
var SignInItemRender = ccui.Layout.extend({

    _targe:null,
    _data:null,
    _count:0,

    ctor:function(datas, index, targe, count) {
        this._super();

        this._data = datas[index];
        this._targe = targe;
        this._count = count;

        var itemBg = null;
        var texture = resPlist.signin_panel_00;
        if(index == 0)
            texture = resPlist.signin_panel_01;
        else if(index == 4)
            texture = resPlist.signin_panel_02;
        else if(index == 30)
            texture = resPlist.signin_panel_03;
        else if(index == 34)
            texture = resPlist.signin_panel_04;

        if(this._data) {
            itemBg = NumUnit.initButtonUI(texture, texture, this.onTouch, this);
        } else {
            itemBg = cc.Sprite.create(texture);
            this.setSize(cc.size(itemBg.width, itemBg.height));
            itemBg.setPosition(itemBg.width / 2, itemBg.height / 2);
            this.addNode(itemBg);
            return ;
        }

        if(this._data.day <= count)
            NumUnit.initImage(itemBg.width-5, 5, resPlist.icon_signin_done, this, 2,1,0);

        this.setSize(cc.size(itemBg.width, itemBg.height));
        itemBg.setPosition(itemBg.width / 2, itemBg.height / 2);
        this.addChild(itemBg);

        // 创建图片
        TaskReward.addAndGetItem(this._data, itemBg.x, itemBg.y, this);

        var amount = NumUnit.initLabel(itemBg.width - 10, 5, null, 30, "×" + this._data.amount, null, null, 0,0,1,0);
        this.addNode(amount, 1);

        if(this._data.twice_drop_vip_lv > 0) {
            var img_well = NumUnit.initImage(0, itemBg.height, resPlist.double_red, this, 1,0,1);
            var vip_well = NumUnit.initLabelTwoColor(Cache.languageConfig.SignInItemRender_vipDx, 39, img_well, Cache.languageConfig.SignInItemRender_vipSize, "V" + this._data.twice_drop_vip_lv, gameColor.gold, LANSTR.SignInItemRender_double, cc.color.WHITE, 0.5, 0.5);
            vip_well[1].enableStroke(cc.color.BLACK, 3);
            vip_well[0].setRotation(-45);
            vip_well[1].setRotation(-45);
        }

        if(!this._targe.isSignIn && this._data.day == this._count + 1) {
            EventDispatcher.shared().addListener(SVRCMD.SignIn, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.SignIn);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode) {
                    return;
                }

                NumUnit.initImage(itemBg.width-5, 5, resPlist.icon_signin_done, this, 2,1,0);
                this._count += 1;
                EventDispatcher.shared().dispatchEvent(EventConst.updateSignIn);

                var reward = new SignInReward(this._data);
                this._targe.addChild(reward, 3);
            }, this);
        }
    },

    onTouch:function() {
        var intro = new SignInPopup(this._data);
        this._targe.addChild(intro, 3);
    }
});