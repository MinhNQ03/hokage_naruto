/**
 * Created by Administrator on 2014/6/20.
 */

var NOEndTowerRefreshDlg = BaseLayer.extend({

    _good:null,
    _txt_title:null,
    _txt_price:null,
    _txt_times:null,

    ctor: function (callBack, good) {
        this._super();
        this._callBack = callBack

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 530, 320, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2, bg.y + bg.height/2, this, this.onClose);

        var btn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.toBuy, this);
        btn.setPosition(bg.x, bg.y - 80);
        this.addChild(btn);
        NumUnit.initLabelYellow(btn.x, btn.y, this, 30, LANSTR.ShopSp_buy);


        this._txt_title = NumUnit.initLabel(bg.x, bg.y + 100, this, 28, LANSTR.LostTowerBuyText);
        this._txt_price = NumUnit.initLabel(bg.x + 40, bg.y + 60, this, 28, LANSTR.ShopSp_price + good.price, gameColor.gold, null, 0,0,1);
        var img_stone = NumUnit.initImage(bg.x + 65, bg.y + 60, ConfigGoods2.getTexture(good.price_type), this);
        img_stone.scaleX = img_stone.scaleY = 0.6;
        this._txt_times = NumUnit.initLabel(bg.x, bg.y + 10, this, 26, good.note || "Tối đa 1 lần/tháng cho tháp này");
    },

    toBuy:function() {
        this._callBack()
        this.onClose()
    }
});