/**
 * Created by Administrator on 2014/10/22.
 */

var BuyPlunderTimes = BaseLayer.extend({

    _good:null,
    _txt_title:null,
    _txt_price:null,
    _txt_times:null,

    ctor: function () {
        this._super();

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 530, 320, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2, bg.y + bg.height/2, this, this.onClose);

        var btn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.toBuy, this);
        btn.setPosition(bg.x, bg.y - 80);
        this.addChild(btn);
        NumUnit.initLabelYellow(btn.x, btn.y, this, 30, LANSTR.ShopSp_buy);

        EventDispatcher.shared().addListener(SVRCMD.DailyGet, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.DailyGet);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            var count = data.data["value"];

            var good = this._good = Config.goods2[ConfigGoods2.ID_PLUNDER_BUY][count + 1];
            if(!good)
                good = Config.goods2[ConfigGoods2.ID_SP][count];

            if(!this._txt_times) {
                this._txt_title = NumUnit.initLabel(bg.x, bg.y + 100, this, 28, LANSTR.Mineral_buyplundertimes + good.value + LANSTR.FightGoView_ci);
                this._txt_price = NumUnit.initLabel(bg.x + 40, bg.y + 60, this, 28, LANSTR.ShopSp_price + good.price, gameColor.gold, null, 0,0,1);
                var img_stone = NumUnit.initImage(bg.x + 65, bg.y + 60, ConfigGoods2.getTexture(good.price_type), this);
                img_stone.scaleX = img_stone.scaleY = 0.6;
                this._txt_times = NumUnit.initLabel(bg.x, bg.y + 10, this, 26, LANSTR.ShopSp_buycount + count + "/" + (gamePlayer.vip_lv + 1));
                NumUnit.initLabel(bg.x, bg.y - 20, this, 22, "（" + LANSTR.ShopSp_VIPbuycount + "）", gameColor.orange);
            } else {
                this._txt_title.setString(LANSTR.Mineral_buyplundertimes + good.value + LANSTR.FightGoView_ci);
                this._txt_price.setString(LANSTR.ShopSp_price + good.price);
                this._txt_times.setString(LANSTR.ShopSp_buycount + count + "/" + (gamePlayer.vip_lv + 1));
            }
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.DailyGet, ["PLAYER_GOODS2_COUNT_ID_10001"]);
    },

    toBuy:function() {
        if(!this._good) {
            NumUnit.prompts(LANSTR.ShopSp_buyfull);
//            SoundManager.playEffect(res.selectNotBgm);
            return ;
        } else if(gamePlayer.getPrice(this._good.price_type) < this._good.price) {
            NumUnit.prompts(ConfigGoods2.getPriceName(this._good.price_type) + LANSTR.ShopSp_buzu);
//            SoundManager.playEffect(res.selectNotBgm);

            Netty.shared().sendPackage(SVRCMD.SpInfo, []); // sp满时停止计时
            Netty.shared().sendPackage(SVRCMD.DailyGet, ["PLUNDER_COUNT"]);
            return ;
        }
        EventDispatcher.shared().addListener(SVRCMD.BuyGoods2, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.BuyGoods2);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                Loading.remove();
                return;
            }
            Netty.shared().sendPackage(SVRCMD.DailyGet, ["PLUNDER_COUNT"]);
        }, this);

        // 掠夺次数更新
        EventDispatcher.shared().addListener(SVRCMD.DailyGet, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.DailyGet);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            var count = 2 + gamePlayer.vip_lv - data.data["value"];
            EventDispatcher.shared().dispatchEvent(EventConst.updatePlunderTimes, count);

            NumUnit.prompts(LANSTR.ShopSp_buysucceed);
            this.onClose();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.BuyGoods2, [ConfigGoods2.ID_PLUNDER_BUY]);
    },

    onExit:function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});