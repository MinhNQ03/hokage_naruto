/**
 * Created by Administrator on 2014/7/21.
 */

var ShopSellView = BaseLayer.extend({

    _items:null,
    _targe:null,

    ctor:function(items, targe) {
        this._super();

        this._items = items;
        this._targe = targe;

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 700, 400, this, 2);

        NumUnit.initLabel(bg.width/2, bg.height - 40, bg, 30, LANSTR.ShopSellView_issell);

        var length = items.length;
        var money = 0;
        for(var i = 0; i < length; i++) {
            var img = NumUnit.initImageTwo(bg.width/2 - 60*(length - 1) + 120*i, bg.height - 150, "#item_" + items[i].config.icon_id + ".jpg", "#item_frame_" + items[i].config.quality + ".png", bg);
            NumUnit.initLabel(img.width - 10, 15, img, 26, items[i].amount, cc.color.WHITE, null, 0, 0, 1);
            money += items[i].amount * items[i].config.sell_price;
        }

        var txt_money = NumUnit.initLabel(100, 130, bg, 24, LANSTR.ShopSellView_get + money, gameColor.orange, null, 0,0,0);
        var icon_gold = NumUnit.initImage(txt_money.x + txt_money.getContentSize().width + 25, txt_money.y, UiRes.icon_gold, bg);
        icon_gold.scaleX = icon_gold.scaleY = 0.6;

        var btn_sell = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onSell, this);
        btn_sell.setPosition(bg.width/2, 50);
        NumUnit.initLabelYellow(btn_sell.width/2, btn_sell.height/2, btn_sell, 30, LANSTR.ShopSellView_sure);

        var menu = cc.Menu.create(btn_sell);
        menu.setPosition(0, 0);
        bg.addChild(menu, 1);

        NumUnit.initBtnClose(bg.width - 10, bg.height - 10, bg, this.onClose, 1, this);
    },

    onSell:function() {
        EventDispatcher.shared().addListener(SVRCMD.SellManyItems, function(cmd, data){
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.SellManyItems);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }

            this._targe.initScroll();
            this.onClose();
        }, this);

        var str = this._items[0].id.toString();
        for(var i = 1; i < this._items.length; i++) {
            str += "," + this._items[i].id;
        }

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.SellManyItems, [str]);
    }
});