/**
 * Created by Administrator on 2014/8/13.
 */
var ExchangeView = BaseLayer.extend({

    _inputTxt : null,
    _target : null,

    ctor : function(target) {
        this._super();

        this._target = target;
        this.init_bg();
    },

    init_bg : function(){
        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2+50, 450, 250, this, 2);

        NumUnit.initImage(bg.x - bg.width/2 + 110, bg.y + bg.height/2 - 50, resPlist.number_txt, this);

        // 输入框
        var input_bg = NumUnit.initImage(bg.x, bg.y + 10, UiRes.kuang_change_text, this);
        this._inputTxt = cc.EditBox.create(cc.size(280, 50), cc.Scale9Sprite.create(res.Touming_png));
        this._inputTxt.x = input_bg.x;
        this._inputTxt.y = input_bg.y;
        this._inputTxt.setPlaceholderFont(font.font_name, 20);
        this._inputTxt.setPlaceHolder(LANSTR.ExchangeView_input_change);
        this._inputTxt.setDelegate(this);
        this._inputTxt.setMaxLength(19);
        this.addChild(this._inputTxt);
        this._inputTxt.setFont(font.font_name, 30);

        var cancel_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onClose, this);
        cancel_btn.setPosition(bg.x - 100, bg.y - 80);
        NumUnit.initLabelYellow(cancel_btn.width/2, cancel_btn.height/2, cancel_btn, 30, LANSTR.ExchangeView_cancel);

        var sure_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toExchange, this);
        sure_btn.setPosition(bg.x + 100, cancel_btn.y);
        NumUnit.initLabelYellow(sure_btn.width/2, sure_btn.height/2, sure_btn, 30, LANSTR.ExchangeView_sure);

        var menu = cc.Menu.create(cancel_btn, sure_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);
    },

    toExchange : function() {
        if(!this._inputTxt.getString()) {
            NumUnit.prompts(LANSTR.ExchangeView_input_change);
            return ;
        }
        EventDispatcher.shared().addListener(SVRCMD.UseGiftBagCode, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.UseGiftBagCode);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
                return;

//            NumUnit.prompts("兑换成功，可在信箱中领取奖励");
            var layer = new ExchangeRewardView(data.data.items, LANSTR.ExchangeRewardView_reward);
            this._target.addChild(layer, 20);

            this.onClose();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.UseGiftBagCode, [this._inputTxt.getString()]);
    }
});