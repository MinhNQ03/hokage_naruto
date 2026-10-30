/**
 * Created by Administrator on 2014/6/20.
 */

var ShopGold = BaseLayer.extend({

    _good:null,
    _txt_title:null,
    _txt_price:null,
    _txt_times:null,
    _isCrit:false,      // 暴击

    ctor: function () {
        this._super();

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 530, 320, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2, bg.y + bg.height/2, this, this.onClose);

        var btn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.toBuy, this);
        btn.setPosition(bg.x, bg.y - 80);
        this.addChild(btn, 1);
        var btn_txt = NumUnit.initLabelYellow(btn.x, btn.y, null, 30, LANSTR.ShopGold_buy);
        this.addChild(btn_txt, 2);

        EventDispatcher.shared().addListener(SVRCMD.DailyGet, function(cmd, data) {
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            if (data && data.data && data.data["key"] && data.data["key"] !== "PLAYER_GOODS2_COUNT_ID_2001") {
                return;
            }

            var count = data.data["value"] || 0;

            //最大购买次数
            var maxTimes = 0;
            if(!gamePlayer.vip_lv){
                maxTimes = 5;
            }else{
                var goldGoods = Config.goods2[ConfigGoods2.ID_GOLD];
                for(var i in goldGoods){
                    if(goldGoods[i] && goldGoods[i].need_vip_lv <= gamePlayer.vip_lv){
                        if(goldGoods[i].buy_count >= maxTimes){
                            maxTimes = goldGoods[i].buy_count;
                        }
                    }
                }
            }
            if(!maxTimes) maxTimes = 5;

            this._curCount = count;
            this._maxTimes = maxTimes;

            var targetIndex = count >= maxTimes ? count : (count + 1);
            var good = this._good = Config.goods2[ConfigGoods2.ID_GOLD][targetIndex];
            if(!good)
                good = this._good = Config.goods2[ConfigGoods2.ID_GOLD][count];

            var goldAmount = (good.price || 10) * 1000;

            if(!this._txt_times) {
                this._txt_title = NumUnit.initLabel(bg.x, bg.y + 100, this, 28, LANSTR.ShopGold_buy + goldAmount + LANSTR.ShopGold_gold);
                this._txt_price = NumUnit.initLabel(bg.x + 40, bg.y + 60, this, 28, LANSTR.ShopGold_price + good.price, gameColor.gold, null, 0,0,1);
                var img_stone = NumUnit.initImage(bg.x + 65, bg.y + 60, ConfigGoods2.getTexture(good.price_type), this);
                img_stone.scaleX = img_stone.scaleY = 0.6;
                this._txt_times = NumUnit.initLabel(bg.x, bg.y + 10, this, 26, LANSTR.ShopGold_buytimes + count + "/" + maxTimes);
                NumUnit.initLabel(bg.x, bg.y - 20, this, 22, "（" + LANSTR.ShopGold_VIPbuy + "）", gameColor.orange);
            } else {
                this._txt_title.setString(LANSTR.ShopGold_buy + goldAmount + LANSTR.ShopGold_gold);
                this._txt_price.setString(LANSTR.ShopGold_price + good.price);
                this._txt_times.setString(LANSTR.ShopGold_buytimes + count + "/" + maxTimes);
            }
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.DailyGet, ["PLAYER_GOODS2_COUNT_ID_2001"]);

        EventDispatcher.shared().addListener(SVRCMD.Goods2Crit, function(cmd, data) {
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            this._isCrit = true;
        }, this);
    },

    toBuy:function() {
        if(!this._good || (this._maxTimes !== undefined && this._curCount >= this._maxTimes)) {
            NumUnit.prompts(LANSTR.ShopGold_buycountfull);
//            SoundManager.playEffect(res.selectNotBgm);
            return ;
        } else if(gamePlayer.getPrice(this._good.price_type) < this._good.price) {
            NumUnit.prompts(ConfigGoods2.getPriceName(this._good.price_type) + LANSTR.ShopGold_buzu);
//            SoundManager.playEffect(res.selectNotBgm);
            return ;
        }
        EventDispatcher.shared().addListener(SVRCMD.BuyGoods2, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.BuyGoods2);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            Loading.add();

            var flyGoldAmount = (this._good.price || 10) * 1000;
            if(this._isCrit)
            {
                this.flyTxt(flyGoldAmount);
            } else {
                this.flyGold(flyGoldAmount);
            }

            this._isCrit = false;
            Netty.shared().sendPackage(SVRCMD.DailyGet, ["PLAYER_GOODS2_COUNT_ID_2001"]);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.BuyGoods2, [ConfigGoods2.ID_GOLD]);
    },

    flyGold:function(str) {
        var txt = NumUnit.initLabelBMF(0, 0, null, 32, str, font.font_yellow_fnt);
        var node = new cc.Node();
        node.setPosition(WINSIZE.width/2, WINSIZE.height/2 - 100);
        node.addChild(txt);
        var icon_h = NumUnit.initImage(-10 - txt.width/2, 0, resPlist.num_yellow_h, node, 0, 1);
        var icon_g = NumUnit.initImage(10 + txt.width/2, 0, resPlist.num_yellow_g, node, 0, 0);
        icon_h.setScale(1.07);
        icon_g.setScale(1.07);

        var scene = cc.director.getRunningScene();
        scene.addChild(node, 100);

        var action = cc.MoveTo.create(0.3, cc.p(WINSIZE.width/2, WINSIZE.height / 2));
        var delay = cc.DelayTime.create(4.0);
        var fade1 = cc.FadeTo.create(1.0, 0);
        var fade2 = cc.FadeTo.create(1.0, 0);
        var fade3 = cc.FadeTo.create(1.0, 0);
        var delay1 = cc.delayTime(3.0);
        var delay2 = cc.delayTime(3.0);
        var delay3 = cc.delayTime(3.0);
        var remove = function() {
            node.removeFromParent();
        };
        txt.runAction(cc.sequence(delay1, fade1));
        icon_h.runAction(cc.sequence(delay2, fade2));
        icon_g.runAction(cc.sequence(delay3, fade3));

        node.runAction(cc.Sequence.create(action, delay, cc.CallFunc.create(remove)));
    },

    flyTxt:function(txt) {
        var targe = cc.director.getRunningScene();
        var icon_crit = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, UiRes.icon_crit, targe, 101);
        var label = NumUnit.initLabelBMF(icon_crit.width/2 - 50, -40, icon_crit, 36, txt, font.font_yellow_fnt);
        var icon_g = NumUnit.initImage(label.x + label.width/2 + 10, label.y+5, resPlist.num_yellow_g, icon_crit, 0, 0);
        icon_g.setScale(1.2);
        var label2 = NumUnit.initLabelBMF(icon_g.x + icon_g.width*1.2 + 10, label.y, icon_crit, 36, "x2", font.font_yellow_fnt, 0);

        icon_crit.scale = 0;
        var scale = cc.ScaleTo.create(0.5, 1, 1);
        var ease = cc.EaseBackInOut.create(scale);
        var moveto = cc.MoveTo.create(2.0, cc.p(WINSIZE.width/2, WINSIZE.height/2+100));
        var fade = cc.FadeTo.create(2.0, 0);
        var fade2 = cc.FadeTo.create(2.0, 0);
        var fade3 = cc.FadeTo.create(2.0, 0);
        var fade4 = cc.FadeTo.create(2.0, 0);
        var delay = cc.delayTime(0.5);
        var delay2 = cc.delayTime(0.5);
        var delay3 = cc.delayTime(0.5);
        var remove = function() {
            icon_crit.removeFromParent();
            if(effect_coin)
                juggler.remove(effect_coin);
            effect_coin.removeFromParent(true);
        };
        icon_crit.runAction(cc.Sequence.create(ease, cc.Spawn.create(moveto, fade), cc.CallFunc.create(remove)));
        label.runAction(cc.sequence(delay, fade2));
        label2.runAction(cc.sequence(delay2, fade3));
        icon_g.runAction(cc.sequence(delay3, fade4));

        var effect_coin = NumUnit.onEffectOnce(targe, WINSIZE.width/2, WINSIZE.height/2 - 120, "skeleton_reward_coin", "texture_reward_coin", "effect_reward_coin");
        effect_coin.setLocalZOrder(100);
    },

    onExit:function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        EventDispatcher.shared().dispatchEvent(EventConst.redMarkMission);
        this._super();
    }
});