/**
 * Created by Administrator on 2014/9/22.
 */

var GiftView = BaseLayer.extend({

    _bg:null,
    btn_get:null,
    _title:null,
    _txt_recharge:null,     // 首次充值 || 充值至
    _txt_anyMoney:null,     // img 任何金额 || vip 5 10 15
    _txt_num:null,          // 钱数
    _txt_get:null,          // 领取礼包
    item_bg:null,           // 所有奖励

    ctor: function () {
        this._super();
    },

    addRes: function () {
        this._super(res_gift);
    },

    initLayer: function () {
        this._super();

        var bg = this._bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.libao_mainpanel, this);
        this._title = NumUnit.initImage(bg.width/2, bg.height - 20, resPlist.libao_panel_title, bg, 1);
        NumUnit.initImage(bg.width/2, bg.height/2 - 50, resPlist.libao_frame_gift, bg, 1);
        NumUnit.initBtnClose(bg.width - 10, bg.height - 10, bg, this.onClose, 2, this);

        var de_right = NumUnit.initImage(bg.width/2 + 240, bg.height - 105, resPlist.libao_frame_decorate, bg);
        var de_left = NumUnit.initImage(bg.width/2 - 240, de_right.y, resPlist.libao_frame_decorate, bg);
        de_left.scaleX = -1;

        this._txt_recharge = NumUnit.initLabel(de_left.x + 200, de_left.y, bg, Cache.languageConfig.GiftView_rechargeTxtSize, LANSTR.GiftView_first, gameColor.orange, null, 0,0,1);
        this._txt_anyMoney = NumUnit.initImage(de_right.x - 180, de_right.y+5, resPlist.libao_any_money, bg);

        var txt_like = NumUnit.initLabelWithStrParser(de_left.x + 200, de_left.y - 60, bg,LANSTR.GiftView_leke,null, gameColor.orange, null, 0,0,1);
        this._txt_num = NumUnit.initLabelBMF(txt_like.x + 90, txt_like.y+5, bg, Cache.languageConfig.GiftView_numSize, Cache.languageConfig.GiftView_vip1Num, font.font_gift_fnt);
        NumUnit.initImage(txt_like.x + 240, txt_like.y+5, resPlist.libao_dalibao, bg);

        this.btn_get = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toget, this);
        this.btn_get.setPosition(bg.width/2 - 170, 55);
        var dis = cc.Sprite.create(UiRes.button_middle_up);
        if(cc.sys.isNative) {
            var s = cc.shaderCache.getProgram('gray_shader');
            dis.setShaderProgram(s);
        } else {
            dis.color = cc.color.GRAY;
        }
        this.btn_get.setDisabledImage(dis);
        this._txt_get = NumUnit.initLabelWithStrParser(this.btn_get.width/2, this.btn_get.height/2, this.btn_get,LANSTR.GiftView_get,null,null, null, null,null,null, null,gameColor.btn_yellow,3);

        var btn_recharge = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toRecharge, this);
        btn_recharge.setPosition(bg.width/2 + 170, 55);
        NumUnit.initLabelWithStrParser(btn_recharge.width/2, btn_recharge.height/2, btn_recharge,LANSTR.GiftView_gorecharge,null,null, null, null,null,null, null,gameColor.btn_yellow,3);
        var menu = cc.Menu.create(this.btn_get, btn_recharge);
        menu.setPosition(0,0);
        bg.addChild(menu);

        this.item_bg = cc.Layer.create();
        this.anchorX = this.anchorY = 0;
        bg.addChild(this.item_bg, 3);

        // 礼包内容
        if(gamePlayer.had_recharge_gift == 0) {
            this.initGift(ConfigGlobalVar.FIRST_RECHARGE_ID);
        } else {
            this.updateGift();
        }
    },

    initGift:function(ids) {
        var bg = this._bg;
        this.item_bg.removeAllChildren();

        var reward = Config.box_drop[ids];
        var len = Object.keys(reward).length;
        var xx = bg.width/2 - 60*(len-1);
        var yy = bg.height/2 - 55;

        for(var id in reward) {
            var item = new GiftItem(reward[id]);
            item.setPosition(xx, yy);
            this.item_bg.addChild(item, 1);
            xx += 120;
        }
    },

    // 更新礼包
    updateGift:function() {
        this._txt_recharge.setString(LANSTR.GiftView_reachargeto);

        if(gamePlayer.had_vip5_gift == 0) {
            this._title.setSpriteFrame("libao_panel_title_v5.png");
            this._txt_anyMoney.setSpriteFrame("VIP_5.png");
            this._txt_num.setString(Cache.languageConfig.GiftView_vip5Num);
            this.initGift(ConfigGlobalVar.VIP_5_BOX);
        } else if(gamePlayer.had_vip9_gift == 0) {
            this._title.setSpriteFrame("libao_panel_title_v9.png");
            this._txt_anyMoney.setSpriteFrame("VIP_9.png");
            this._txt_num.setString(Cache.languageConfig.GiftView_vip9Num);
            this.initGift(ConfigGlobalVar.VIP_9_BOX);
        } else if(gamePlayer.had_vip11_gift == 0) {
            this._title.setSpriteFrame("libao_panel_title_v11.png");
            this._txt_anyMoney.setSpriteFrame("VIP_11.png");
            this._txt_num.setString(Cache.languageConfig.GiftView_vip11Num);
            this.initGift(ConfigGlobalVar.VIP_11_BOX);
        } else {
            this._title.setSpriteFrame("libao_panel_title_v13.png");
            this._txt_anyMoney.setSpriteFrame("VIP_13.png");
            this._txt_num.setString(Cache.languageConfig.GiftView_vip13Num);
            this.initGift(ConfigGlobalVar.VIP_13_BOX);
        }
    },

    toget:function() {
        if(gamePlayer.had_recharge_gift == 0)
        {
            // 领首充礼包
            EventDispatcher.shared().addListener(SVRCMD.ReceiveFirstRecharge, function(cmd, data) {
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode) {
                    return;
                }
                NumUnit.prompts(LANSTR.GiftView_receive);
                gamePlayer.had_recharge_gift = 1;
                this.removeFromParent()
                //this.updateGift();
            }, this);
            Loading.add();
            Netty.shared().sendPackage(SVRCMD.ReceiveFirstRecharge, []);
        }
        else
        {
            var vip = 5;
            if(gamePlayer.had_vip5_gift == 0)
                vip = 5;
            else if(gamePlayer.had_vip9_gift == 0)
                vip = 9;
            else if(gamePlayer.had_vip11_gift == 0)
                vip = 11;
            else
                vip = 13;

            if(gamePlayer.vip_lv < vip) {
                NumUnit.prompts(LANSTR.error_16001);
                return ;
            }

            // 领VIP礼包
            EventDispatcher.shared().addListener(SVRCMD.ReceiveVipGiftBag, function(cmd, data) {
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode) {
                    return;
                }
                NumUnit.prompts(LANSTR.GiftView_receive);

                if(vip == 5) {
                    gamePlayer.had_vip5_gift = 1;
                    this.updateGift();
                } else if(vip == 9) {
                    gamePlayer.had_vip9_gift = 1;
                    this.updateGift();
                } else if(vip == 11) {
                    gamePlayer.had_vip11_gift = 1;
                    this.updateGift();
                } else {
                    this.btn_get.setEnabled(false);
                    if(cc.sys.isNative) {
                        var s = cc.shaderCache.getProgram('gray_shader');
                        this._txt_get.setShaderProgram(s);
                    } else {
                        this._txt_get.color = cc.color.GRAY;
                    }
                }

            }, this);
            Loading.add();
            Netty.shared().sendPackage(SVRCMD.ReceiveVipGiftBag, [vip]);
        }
    },

    toRecharge:function() {
        var shop = new ShopStone();
        var mainScene = this.parent;
        mainScene.addChild(shop, tagMain.ABOARD_LAYER);
        this.onClose();
    },

    onExit:function() {
        EventDispatcher.shared().dispatchEvent(EventConst.redMarkHonor);
        this._super();
    }
});