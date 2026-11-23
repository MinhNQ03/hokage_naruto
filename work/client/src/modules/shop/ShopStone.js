/**
 * Created by Administrator on 2014/6/19.
 */

var ShopStone = BaseLayer.extend({

    _bg: null,
    _txt_vip: null,
    _txt_vip_up: null,
    _txt_stone_up: null,
    _expTop: null,
    _txt_recharge: null,
    _txt_tobe: null,
    _small_vip: null,
    _txt_max_vip: null,
    _txt_special: null,
    _daily_6yuan: null,

    _txt_page_vip: null,
    _txt_page_left: null,
    _txt_page_right: null,
    _page_now: 0,
    _page_all: 0,

    scrollView: null,
    pageView: null,
    vipExplain: null,
    tabName : [],

    scroll_W: 0,
    scroll_H: 0,
    gap: 10,         // 滚动条各元素间距
    _heroH: 136,     // 单个 item 的高度
    _rechargeExpTxt: null, //vip经验条文本
    rechageStartId: 3001,  // 充值 起始id
    _chargeData:{},


    ctor: function() {
        this.tabName = [];
        this._chargeData = {};
        this._super();
    },

    addRes: function() {
        this._super(res_shop_stone);
    },

    initLayer: function() {
        this._super();
        this.initBg();
        this.initTab()
        this.updateSeverInfo();
        // J136: số dư ví $ lấy từ WalletInfo
        this.requestWalletInfo();

        EventDispatcher.shared().addListener(EventConst.rechargeSuccessUpdate, function() {
            this.updateSeverInfo();
            this.updateVip();
            this.updateWalletLabel();
            // J284: mua xong phải cập nhật NGAY (không cần vào lại màn): hỏi lại ví để lấy
            // "gói KC đã mua hôm nay" + mốc reset kế tiếp; ServerInfo (updateSeverInfo) trả hạn thẻ mới.
            this.requestWalletInfo();

            EventDispatcher.shared().dispatchEvent(EventConst.redMarkActivity);
        }, this);
    },

    // J136: WalletInfo [] ⇒ {balance, content, rate_text}. Server chưa có lệnh ⇒ coi như chưa biết số dư.
    requestWalletInfo: function() {
        EventDispatcher.shared().addListener(SVRCMD.WalletInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.WalletInfo);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }
            var reply = (data && data.data) ? data.data : {};
            gamePlayer.wallet_balance = Number(reply.balance) || 0;
            gamePlayer.wallet_content = reply.content || "";
            gamePlayer.wallet_rate_text = reply.rate_text || "";
            // J284: đồng hồ màn Nạp (gói KC đã mua hôm nay, mốc reset kế tiếp, N ngày gia hạn, giờ reset).
            ShopBillingDisplay.applyWallet(gamePlayer, reply);
            this.refreshTimers();
            this.updateWalletLabel();
        }, this);
        Netty.shared().sendPackage(SVRCMD.WalletInfo, []);
    },

    // J284: vẽ lại đồng hồ của mọi ô Nạp đang hiện (sau khi ví/ServerInfo trả dữ liệu mới).
    refreshTimers: function() {
        var kids = (this.scrollView && this.scrollView.getChildren) ? this.scrollView.getChildren() : null;
        if (!kids) return;
        for (var i = 0; i < kids.length; i++)
            if (kids[i] && kids[i].tickTimers) kids[i].tickTimers();
    },

    updateWalletLabel: function() {
        if (!this._txt_wallet)
        {
            return;
        }
        var balance = Number(gamePlayer.wallet_balance) || 0;
        this._txt_wallet.setString("Ví: " + balance.toFixed(2) + "$");
    },

    updateSeverInfo: function() {
        EventDispatcher.shared().addListener(SVRCMD.ServerInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ServerInfo);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                Loading.remove();
                return;
            }

            // 已买过的物品ID
            var ids = [];
            var playerInfo = data.data["playerInfo"];
            for (var name in playerInfo)
            {
                if (NumUnit.startWith(name, "PLAYER_GOODS_COUNT_ID_"))
                {
                    var id = name.split("_")[4];
                    ids.push(id);
                    this._chargeData[id] = playerInfo[name]
                }
            }

            // 月卡剩余时间
            gamePlayer.card_time = 0;
            if (playerInfo && playerInfo["PLAYER_CARD_EXPIRE_TIME"])
            {
                gamePlayer.card_time = playerInfo["PLAYER_CARD_EXPIRE_TIME"];
            }

            if (playerInfo && playerInfo["MONTH_CARD_FOREVER"])
            {
                gamePlayer.is_card_forever = playerInfo["MONTH_CARD_FOREVER"] || 0;
            }

            // 黄金月卡到期时间
            gamePlayer.card_gold_time = 0;
            if (playerInfo && playerInfo["PLAYER_GOLD_CARD_EXPIRE_TIME"])
            {
                gamePlayer.card_gold_time = playerInfo["PLAYER_GOLD_CARD_EXPIRE_TIME"];
            }

            // 白金月卡到期时间
            gamePlayer.card_platina_time = 0;
            if (playerInfo && playerInfo["PLAYER_WHITE_GOLD_EXPIRE_TIME"])
            {
                gamePlayer.card_platina_time = playerInfo["PLAYER_WHITE_GOLD_EXPIRE_TIME"];
            }

            // 周卡月卡到期时间
            gamePlayer.card_week_time = 0;
            if (playerInfo && playerInfo["PLAYER_WEEK_CARD_EXPIRE_TIME"])
            {
                gamePlayer.card_week_time = playerInfo["PLAYER_WEEK_CARD_EXPIRE_TIME"];
            }

            // 铂金周卡
            gamePlayer.card_week_bo_time = 0;
            if (playerInfo && playerInfo["PLAYER_PLATINUM_WEEK_CARD_EXPIRE_TIME"])
            {
                gamePlayer.card_week_bo_time = playerInfo["PLAYER_PLATINUM_WEEK_CARD_EXPIRE_TIME"];
            }

            // J334: Thẻ Tháng Bạch Kim
            gamePlayer.card_key_time = 0;
            if (playerInfo && playerInfo["PLAYER_KEY_CARD_EXPIRE_TIME"])
            {
                gamePlayer.card_key_time = playerInfo["PLAYER_KEY_CARD_EXPIRE_TIME"];
            }

            // J284: đồng hồ màn Nạp đi CÙNG playerInfo với hạn thẻ (cards.rechargeKeys WALLET_*).
            ShopBillingDisplay.applyWallet(gamePlayer, playerInfo);
            if(this.gitLayer != null)
                this.requsetGitinfo()
            this.initScrollBg(ids);

            if (!this.vipExplain)
                this.initPageBg();
        }, this);

        EventDispatcher.shared().addListener(SVRCMD.DailyGet, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.DailyGet);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            this._daily_6yuan = data.data["value"];
            Netty.shared().sendPackage(SVRCMD.ServerInfo, []);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.DailyGet, ["PLAYER_GOODS_COUNT_ID_3001"]);
    },

    initTab: function(){
        this.tabName.push(LANSTR.ShopStone_chongzhibtn);
        this.tabName.push(LANSTR.ShopStone_Git);

        // 页签
        var tablt_select = cc.Menu.create();
        for(var i = 0; i < 2; i++)
        {
            var btn = new cc.MenuItemImage(resPlist.pay_btn_up, resPlist.pay_btn_down, this.onTableSelect, this);
            btn.x = this._bg.x - 125 + (i) * 250
            btn.y = this._bg.y + this._bg.height / 2 +20;
            btn.tag = i;
            NumUnit.initLabelBlue(btn.width/2, btn.height/2, btn, 28, this.tabName[i]);
            tablt_select.addChild(btn);

            if(i == 0) this.onTableSelect(btn)
        }
        tablt_select.setPosition(0, 0);
        this.addChild(tablt_select, 2);

        // 选中页签时加一层假的覆盖其上
        this._sprite_select = NumUnit.initImage(this._bg.x - 125, this._bg.y + this._bg.height / 2 +20, resPlist.pay_btn_down, this, 2);
        this._sprite_select_txt = NumUnit.initLabelBlue(this._sprite_select.width/2, this._sprite_select.height/2, this._sprite_select, 28, this.tabName[0]);

    },

    onTableSelect: function(btn){

        if(btn.tag == 1){
            NumUnit.prompts(LANSTR.BeastItemRender_weikaifang)
            return
            if(this.gitLayer != null){
                this.gitLayer.setVisible(true)
            }
            else
                this.requsetGitinfo()

            if(this.rechargeLayer != null) this.rechargeLayer.setVisible(false)

        }else{
            if(this.rechargeLayer != null){
                this.rechargeLayer.setVisible(true)
            }
            else{
                this.initRechargeLayer()
            }

            if(this.gitLayer != null) this.gitLayer.setVisible(false)
        }

        if(this._sprite_select != null) this._sprite_select.setPositionX(btn.getPositionX())
        if(this._sprite_select_txt != null) this._sprite_select_txt.setString(this.tabName[btn.tag])

    },

    initBg: function() {
        var bg = this._bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2 - 30, MapRes.Map_fightgo_bg, this);
        NumUnit.initImage(bg.width / 2, bg.height - 50, MapRes.intro_bg, bg);
        NumUnit.initBtnBack(50, WINSIZE.height - 50, this, this.onClose, 3);

        // J136: "Ví: <balance>$" — cập nhật khi WalletInfo về và sau khi mua thành công.
        this._txt_wallet = NumUnit.initLabel(bg.x + bg.width / 2 - 120, WINSIZE.height - 50,
            this, 24, "Ví: 0.00$", gameColor.gold, null, 0, 0, 0.5, 0.5);

        // J284 (người dùng chốt 17/11): nút "Quy tắc nạp" — luật nạp + giờ mua lại + hạn thẻ, số liệu
        // lấy từ server đang chạy. Chữ Việt nằm trong JS vì gói ngôn ngữ không cập nhật nóng được.
        var btn_rule = new cc.MenuItemImage(UiRes.button_blue_up, UiRes.button_blue_down, this.onRule, this);
        btn_rule.setPosition(bg.x - bg.width / 2 + 90, WINSIZE.height - 50);
        NumUnit.initLabelBlue(btn_rule.width / 2, btn_rule.height / 2, btn_rule, 20, "Quy tắc nạp");
        var menu_rule = cc.Menu.create(btn_rule);
        menu_rule.setPosition(0, 0);
        this.addChild(menu_rule, 3);

        // this.scroll_W = bg.width - 50;
        // this.scroll_H = bg.height - 120;

        // var btn_special = new cc.MenuItemImage(UiRes.button_blue_up, UiRes.button_blue_down, this.onSpecial, this);
        // btn_special.setPosition(bg.x - bg.width / 2 + 90, bg.y + bg.height / 2 - 50);
        // this._txt_special = NumUnit.initLabelBlue(btn_special.width / 2, btn_special.height / 2, btn_special, Cache.languageConfig.ShopStone_specialSize, LANSTR.ShopStone_special);

        // var menu = cc.Menu.create(btn_special);
        // menu.setPosition(0, 0);
        // this.addChild(menu, 3);

        // NumUnit.initBtnBack(50, WINSIZE.height - 50, this, this.onClose, 3);

        // var img_vip = NumUnit.initImage(btn_special.x + 110, btn_special.y, resPlist.pay_VIP, this);
        // this._txt_vip = NumUnit.initLabel(img_vip.x + img_vip.width / 2 + 5, img_vip.y, this, 32, gamePlayer.vip_lv, gameColor.gold, null, 0, 0, 0);

        // var expBottom = NumUnit.initImage(img_vip.x + 215, img_vip.y, resPlist.pay_bar_panel, this);

        // this._expTop = cc.ProgressTimer.create(cc.Sprite.create(resPlist.pay_bar));
        // this._expTop.setType(cc.ProgressTimer.TYPE_BAR);
        // this._expTop.x = expBottom.x;
        // this._expTop.y = expBottom.y;
        // this._expTop.midPoint = cc.p(0, 0.5);
        // this._expTop.barChangeRate = cc.p(1, 0);
        // this._expTop.setPercentage(0);
        // this.addChild(this._expTop);

        // this._rechargeExpTxt = NumUnit.initLabel(this._expTop.x, this._expTop.y, this, 24, "", null, null, null, null, 0.5, 0.5);

        // this._txt_max_vip = NumUnit.initLabel(expBottom.x + expBottom.width / 2 + 50, expBottom.y, this, Cache.languageConfig.ShopStone_maxVipLv, LANSTR.ShopStone_maxVIP, gameColor.orange, null, 0, 0, 0);
        // this._txt_max_vip.setVisible(false);

        // if (Config.vipLevel[gamePlayer.vip_lv])
        // {
        //     this._txt_recharge = NumUnit.initLabel(expBottom.x + expBottom.width / 2 + 5, expBottom.y, this, Cache.languageConfig.ShopStone_expSize, LANSTR.ShopStone_recharge, null, null, 0, 0, 0);
        //     this._txt_stone_up = NumUnit.initLabel(this._txt_recharge.x + this._txt_recharge.width, expBottom.y, this, Cache.languageConfig.ShopStone_expSize, Config.vipLevel[gamePlayer.vip_lv].upg_vip_exp - gamePlayer.vip_exp, cc.color.GREEN, null, null, null, 0);
        //     this._txt_tobe = NumUnit.initLabel(this._txt_stone_up.x + this._txt_stone_up.width, expBottom.y, this, Cache.languageConfig.ShopStone_expSize, cc.formatStr(LANSTR.ShopStone_tobe, "Diamonds"), null, null, 0, 0, 0);
        //     this._small_vip = NumUnit.initImage(expBottom.x + expBottom.width / 2 + 315, expBottom.y, resPlist.pay_VIP, this);
        //     this._small_vip.scaleX = this._small_vip.scaleY = 0.7;
        //     this._txt_vip_up = NumUnit.initLabel(this._small_vip.x + this._small_vip.width / 2 - 8, this._small_vip.y, this, 28, gamePlayer.vip_lv + 1, gameColor.gold, null, 0, 0, 0);
        //     this.updateVip();
        // } else
        // {
        //     this._txt_max_vip.setVisible(true);
        //     this._expTop.setPercentage(100);
        // }
    },

    initRechargeLayer: function(){
        this.rechargeLayer = cc.Layer.create();
        this.addChild(this.rechargeLayer, 1)

        var bg = this._bg
        this.scroll_W = bg.width - 50;
        this.scroll_H = bg.height - 120;

        var _this = this
        cc.eventManager.addListener(cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true,
            onTouchBegan: function() {
                if(_this.rechargeLayer.isVisible()){
                    return true
                }
                return false;
            }
        }), this.rechargeLayer);


        var btn_special = new cc.MenuItemImage(UiRes.button_blue_up, UiRes.button_blue_down, this.onSpecial, this);
        btn_special.setPosition(bg.x - bg.width / 2 + 90, bg.y + bg.height / 2 - 50);
        this._txt_special = NumUnit.initLabelBlue(btn_special.width / 2, btn_special.height / 2, btn_special, Cache.languageConfig.ShopStone_specialSize, LANSTR.ShopStone_special);

        var menu = cc.Menu.create(btn_special);
        menu.setPosition(0, 0);
        this.rechargeLayer.addChild(menu, 3);


        var img_vip = NumUnit.initImage(btn_special.x + 110, btn_special.y, this.getVipImage(gamePlayer.vip_lv), this.rechargeLayer);
        this._iamge_vip = img_vip;
        this._txt_vip = NumUnit.initLabel(img_vip.x + img_vip.width / 2 + 5, img_vip.y, this.rechargeLayer, 32, this.getVipLevel(gamePlayer.vip_lv), gameColor.gold, null, 0, 0, 0);

        var expBottom = NumUnit.initImage(img_vip.x + 215, img_vip.y, resPlist.pay_bar_panel, this.rechargeLayer);

        this._expTop = cc.ProgressTimer.create(cc.Sprite.create(resPlist.pay_bar));
        this._expTop.setType(cc.ProgressTimer.TYPE_BAR);
        this._expTop.x = expBottom.x;
        this._expTop.y = expBottom.y;
        this._expTop.midPoint = cc.p(0, 0.5);
        this._expTop.barChangeRate = cc.p(1, 0);
        this._expTop.setPercentage(0);
        this.rechargeLayer.addChild(this._expTop);

        this._rechargeExpTxt = NumUnit.initLabel(this._expTop.x, this._expTop.y, this.rechargeLayer, 24, "", null, null, null, null, 0.5, 0.5);

        this._txt_max_vip = NumUnit.initLabel(expBottom.x + expBottom.width / 2 + 50, expBottom.y, this.rechargeLayer, Cache.languageConfig.ShopStone_maxVipLv, LANSTR.ShopStone_maxVIP, gameColor.orange, null, 0, 0, 0);
        this._txt_max_vip.setVisible(false);

        if (Config.vipLevel[gamePlayer.vip_lv])
        {
            this._txt_recharge = NumUnit.initLabel(expBottom.x + expBottom.width / 2 + 5, expBottom.y, this.rechargeLayer, Cache.languageConfig.ShopStone_expSize, LANSTR.ShopStone_recharge, null, null, 0, 0, 0);
            this._txt_stone_up = NumUnit.initLabel(this._txt_recharge.x + this._txt_recharge.width, expBottom.y, this.rechargeLayer, Cache.languageConfig.ShopStone_expSize, Config.vipLevel[gamePlayer.vip_lv].upg_vip_exp - gamePlayer.vip_exp, cc.color.GREEN, null, null, null, 0);
            this._txt_tobe = NumUnit.initLabel(this._txt_stone_up.x + this._txt_stone_up.width, expBottom.y, this.rechargeLayer, Cache.languageConfig.ShopStone_expSize, cc.formatStr(LANSTR.ShopStone_tobe, "Diamonds"), null, null, 0, 0, 0);
            this._small_vip = NumUnit.initImage(expBottom.x + expBottom.width / 2 + 315, expBottom.y, resPlist.pay_VIP, this.rechargeLayer);
            this._small_vip.scaleX = this._small_vip.scaleY = 0.7;
            this._txt_vip_up = NumUnit.initLabel(this._small_vip.x + this._small_vip.width / 2 - 8, this._small_vip.y, this.rechargeLayer, 28, gamePlayer.vip_lv + 1, gameColor.gold, null, 0, 0, 0);
            this.updateVip();
        } else
        {
            this._txt_max_vip.setVisible(true);
            this._expTop.setPercentage(100);
        }

    },

    getVipImage : function(level){
        return level > 15 ? resPlist.pay_VIP2 : resPlist.pay_VIP;
    },

    getVipFrame : function(level){
        return level > 15 ? "pay_VIP2.png" : "pay_VIP.png";
    },

    getVipLevel : function(level){
        return level > 15 ? level - 15 : level;
    },

    requsetGitinfo: function(){
        EventDispatcher.shared().addListener(SVRCMD.GoodsInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GoodsInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var info = data.data
            if(info){
                var gitIds = info.goodsId.split(";")
                var counts = info.buyCount.split(",")
                for(var i = 0; i < gitIds.length; i++){
                    var id = gitIds[i]
                    this._chargeData[id] = counts[i];
                }
                this.initGitLayer()
            }


        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GoodsInfo, ["1001;1002;1003;1004;1005;1006;1007"]);

    },

    initGitLayer : function(){
        if(this.gitLayer!= null){
            this.gitLayer.removeAllChildren()
        }
        else
        {
            this.gitLayer = cc.Layer.create();
            this.addChild(this.gitLayer)
        }

        NumUnit.initLabel(this._bg.x + this._bg.width / 2 - 50, this._bg.y + this._bg.height/2 - 25, this.gitLayer, 22, LANSTR.ShopGitRefresh, null, null, null, null, 1);

        var scroll_W = this._bg.width - 50;
        var scroll_H = this._bg.height - 60;

        var gits = []
        var good_ids = Object.keys(Config.goods)
        good_ids.sort()
        for (var i in good_ids)
        {
            var id = good_ids[i]
            if (Config.goods[id].price_type == ConfigGoods2.PRICE_RMB)
            {
                if (Config.goods[id].id < this.rechageStartId)
                {
                    gits.push(Config.goods[id]);
                }
            }
        }

        var len = gits.length;
        var heroH = this._heroH;            // 单个 hero item 的高度
        var all_heroH = (heroH + this.gap) * (len);  // 全部 heroes 的总高度

        var scrollView = ccui.ScrollView.create();

        for (var i = 0; i < len; i++)
        {
            var item = this.initGiftItem(gits[i]);
            var y = all_heroH - (heroH + this.gap) * i - 70
            item.setPosition(scroll_W /2, y)
            scrollView.addChild(item);
        }

        // 设置滑动方向
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        // 可视区域大小
        scrollView.setSize(cc.size(scroll_W, scroll_H));
        // 总区域大小
        scrollView.setInnerContainerSize(cc.size(scroll_W, all_heroH));
        scrollView.setPosition(this._bg.x - this._bg.width / 2 + 25, this._bg.y - this._bg.height / 2 + 25);
        // 是否回弹
        this.gitLayer.addChild(scrollView, 2);
    },

    initGiftItem: function(data){
        var item = cc.Node.create()
        var bg = NumUnit.initImage(0, 0, resPlist.pay_zhigou_floor, item);

        var namebg = NumUnit.initImage(120, bg.height/2+20, resPlist.pay_zhigou_name_floor, bg);
        var name = "pay_zhigou_name_" + data.id
        NumUnit.initImage(namebg.width/2, namebg.height/2, resPlist[name], namebg);

        var good = Config.goodsDrop[data.id]
        var items = Config.box_drop[good.target_id]
        var reward = [];
        for (var id in items)
        {
            reward.push(items[id]);
        }


        for (var i = 0; i < reward.length; i++)
        {
            var gift = new GiftItem(reward[i]);
            gift.scale = 0.8
            var x = i* 100 + 255
            gift.setPosition(x, bg.height/2)
            bg.addChild(gift);
        }


        var buybtn = NumUnit.initButtonUI(resPlist.pay_btn_buy, resPlist.pay_btn_buy, this.toBuyGit, this);
        bg.addChild(buybtn)
        buybtn.data = data
        buybtn.setPosition(bg.width - 100, bg.height/2-5)
        NumUnit.initLabelBlack(buybtn.width / 2 - 13, buybtn.height / 2, buybtn, 20, "$" + (data.price/100), gameColor.color2, null, null, null, 0);

        var curcount = this._chargeData[data.id] || 0
        NumUnit.initLabel(bg.width - 95, bg.height / 2 + 40, bg, 22, curcount + "/"+data.buy_count, gameColor.color2);

        item.setContentSize(bg.getContentSize())
        return item
    },

    toBuyGit:function(btn){
        var gitdata = btn.data
        EventDispatcher.shared().addListener(SVRCMD.CreateOrder, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CreateOrder);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var orderId = data.data["orderId"]; // 定单号

            if (Cache.isUseSdk)
            {
                SdkManager.instance().startPay(orderId, gitdata);
            }
        }, this);

        Loading.add();
        if (Cache.currentSdkName == "vietnam" || Cache.currentSdkName == "vietnamios")
        {
            Netty.shared().sendPackage(SVRCMD.CreateOrder, [ConfigGoods2.Special_Goods, Cache.sdk_channelId ? Cache.sdk_channelId : gameFrom]);
        } else
        {
            Netty.shared().sendPackage(SVRCMD.CreateOrder, [gitdata.id, Cache.sdk_channelId ? Cache.sdk_channelId : gameFrom]);
        }

    },

    // 创建滚动条
    initScrollBg: function(ids) {
        if(this.rechargeLayer == null) {
            this.initRechargeLayer()
            this.rechargeLayer.setVisible(false)
        }

        if (this.scrollView)
        {
            this.scrollView.removeFromParent();
            this.scrollView = null;
        }
        this.scrollView = ccui.ScrollView.create();

        var rmbGoods = [];

        // J334: Thẻ Tháng Bạch Kim ở Ô ĐẦU (hàng mới luôn lên đầu).
        var keyGoods = Config.goods[ConfigGoods2.Key_card];
        if (keyGoods)
        {
            rmbGoods.push(keyGoods);
        }

        var monthGoods = Config.goods[ConfigGoods2.Month];
        if (monthGoods)
        {
            rmbGoods.push(monthGoods);
        }

        var goldMonthGoods = Config.goods[ConfigGoods2.Month_gold];
        if (goldMonthGoods)
        {
            rmbGoods.push(goldMonthGoods);
        }

        var forevergoods = Config.goods[ConfigGoods2.ForeverCard];
        if (forevergoods)
        {
            rmbGoods.push(forevergoods);
        }

        var weekgoods = Config.goods[ConfigGoods2.Week_card];
        if (weekgoods)
        {
            rmbGoods.push(weekgoods);
        }

        var weekgoodsBo = Config.goods[ConfigGoods2.Week_card_bo];
        if (weekgoodsBo)
        {
            rmbGoods.push(weekgoodsBo);
        }


        // var platinaMonthGoods = Config.goods[ConfigGoods2.Month_platina];
        // if (platinaMonthGoods)
        // {
        //     rmbGoods.push(platinaMonthGoods);
        // }

        var good_ids = Object.keys(Config.goods)
        // J310 (review): GIỮ thứ tự cũ (theo id, như good_ids.sort() gốc) — chỉ chèn gói mới 3008 ($800)
        // ngay SAU 3004 ($500), trước 3005 ($1.252). Không xếp theo giá: thẻ (giá khác nhau) sẽ đổi chỗ.
        // J396: gói $200 (3009) chèn sau 3002 ($128), trước 3003 ($252).
        var orderKey = function(id) { id = Number(id); return id === 3008 ? 3004.5 : id === 3009 ? 3002.5 : id; };
        good_ids.sort(function(a, b) { return orderKey(a) - orderKey(b); })
        for (var i in good_ids)
        {
            var id = good_ids[i]
            if (Config.goods[id].price_type == ConfigGoods2.PRICE_RMB)
            {
                if (Config.goods[id].id != ConfigGoods2.Month && Config.goods[id].id != ConfigGoods2.Month_gold && Config.goods[id].id != ConfigGoods2.ForeverCard
                    && Config.goods[id].id != ConfigGoods2.Month_platina && Config.goods[id].id != ConfigGoods2.Week_card && Config.goods[id].id != ConfigGoods2.Week_card_bo && Config.goods[id].id != ConfigGoods2.Key_card && Config.goods[id].id != ConfigGoods2.Special_Goods && Config.goods[id].id >= this.rechageStartId)
                {
                    rmbGoods.push(Config.goods[id]);
                }
            }
        }

        var len = rmbGoods.length;
        var heroH = this._heroH;            // 单个 hero item 的高度
        var all_heroH = (heroH + this.gap) * (Math.ceil(len / 2));  // 全部 heroes 的总高度

        // 已得
        for (var i = 0; i < len; i++)
        {
            var getHero = new ShopStoneItemRender(rmbGoods[i], ids, this._daily_6yuan, this);
            if (i % 2 == 0)
                getHero.x = this.scroll_W / 4;
            else
                getHero.x = this.scroll_W / 4 * 3;
            getHero.y = all_heroH - heroH / 2 - (heroH + this.gap) * parseInt(i / 2); // 从上往下排, 最后一个 pos(0,0)

            this.scrollView.addChild(getHero);
        }

        // 设置滑动方向
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        // 可视区域大小
        this.scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        // 总区域大小
        this.scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_heroH));
        this.scrollView.setPosition(this._bg.x - this._bg.width / 2 + 25, this._bg.y - this._bg.height / 2 + 25);
        // 是否回弹
        //this.scrollView.setBounceEnabled(true);
        this.rechargeLayer.addChild(this.scrollView, 2);
    },

    initPageBg: function() {
        var vipExplain = this.vipExplain = cc.Layer.create();
        vipExplain.setContentSize(cc.size(this.scroll_W, this.scroll_H));
        vipExplain.setPosition(this._bg.x - this._bg.width / 2 + 25, this._bg.y - this._bg.height / 2 + 25);
        this.rechargeLayer.addChild(vipExplain, 2);

        // title
        var img_vip = NumUnit.initImage(vipExplain.width / 2 - 60, vipExplain.height - 30, resPlist.pay_VIP, vipExplain);
        this._image_page_vip = img_vip;
        this._txt_page_vip = NumUnit.initLabel(img_vip.x + 65, img_vip.y, vipExplain, 34, "1", gameColor.gold);
        NumUnit.initLabel(img_vip.x + 90, img_vip.y, vipExplain, 30, LANSTR.ShopStone_lvspecial, gameColor.orange, null, 0, 0, 0);

        // pageview
        this.pageView = ccui.PageView.create();
        this.pageView.setSize(cc.size(this.scroll_W - 180, this.scroll_H - 40));
        this.pageView.setPosition(90, -15);
        //this.pageView.setTouchEnabled(false);
        this.vipExplain.addChild(this.pageView);

        this.vipExplain.y += WINSIZE.height;

        this._page_all = Object.keys(Config.vipLevel).length;
        for (var i = 1; i <= this._page_all; i++)
        {
            var layout = ccui.Layout.create();
            layout.setSize(this.pageView.getSize());
            this.getVipSpecial(layout, i);
            this.pageView.addPage(layout);
        }

        this._page_now = Math.max(0, Math.min(this._page_all - 1, (Number(gamePlayer.vip_lv) || 0) - 1));
        // 左翻页
        this.leftBtn = new cc.MenuItemImage(UiRes.button_arrow_left, UiRes.button_arrow_left, this.onLeft, this);
        this.leftBtn.setPosition(35, this.pageView.y + this.pageView.height / 2);
        NumUnit.initLabel(this.leftBtn.width / 2 + 5, 120, this.leftBtn, 24, LANSTR.ShopStone_look, gameColor.gold);
        var vip_left = NumUnit.initImage(35, 90, resPlist.pay_VIP, this.leftBtn);
        vip_left.scaleX = vip_left.scaleY = 0.6;
        this._iamge_vip_page_left = vip_left;
        this._txt_page_left = NumUnit.initLabel(vip_left.x + 40, vip_left.y, this.leftBtn, 24, this._page_now - 1, gameColor.gold);

        // 右翻页
        this.rightBtn = new cc.MenuItemImage(UiRes.button_arrow_right, UiRes.button_arrow_right, this.onRight, this);
        this.rightBtn.setPosition(this.pageView.x + this.pageView.width + 55, this.leftBtn.y);
        NumUnit.initLabel(this.rightBtn.width / 2 - 5, 120, this.rightBtn, 24, LANSTR.ShopStone_look, gameColor.gold);
        var vip_right = NumUnit.initImage(25, 90, resPlist.pay_VIP, this.rightBtn);
        this._iamge_vip_page_right = vip_right;
        vip_right.scaleX = vip_right.scaleY = 0.6;
        this._txt_page_right = NumUnit.initLabel(vip_right.x + 40, vip_right.y, this.rightBtn, 24, this._page_now + 2, gameColor.gold);

        var menu_btn = cc.Menu.create(this.leftBtn, this.rightBtn);
        menu_btn.setPosition(0, 0);
        this.vipExplain.addChild(menu_btn, 1);
        this.pageView.addEventListener(this.pageViewEvent.bind(this));
        this.pageView.scrollToPage(this._page_now);
    },

    pageViewEvent: function(sender, type) {
        if (type != ccui.PageView.EVENT_TURNING &&
            type != ccui.ScrollView.EVENT_AUTOSCROLL_ENDED)
            return;

        var pageView = sender;
        this._page_now = pageView.getCurPageIndex();
        this._txt_page_vip.setString(this.getVipLevel(this._page_now + 1));
        this._txt_page_left.setString(this.getVipLevel(this._page_now));
        this._txt_page_right.setString(this.getVipLevel(this._page_now + 2));

        this._iamge_vip_page_left.setSpriteFrame(this.getVipFrame(this._page_now));
        this._iamge_vip_page_right.setSpriteFrame(this.getVipFrame(this._page_now+2));
        this._image_page_vip.setSpriteFrame(this.getVipFrame(this._page_now+1));

        if (pageView.getCurPageIndex() == 0)
        {
            this.leftBtn.visible = false;
        } else
        {
            this.leftBtn.visible = true;
        }
        if (pageView.getCurPageIndex() == this._page_all - 1)
        {
            this.rightBtn.visible = false;
        } else
        {
            this.rightBtn.visible = true;
        }
    },

    onLeft: function() {
        if (this._page_now == 0)
            return;

        this._page_now--;
        this.pageView.scrollToPage(this._page_now);
    },

    onRight: function() {
        if (this._page_now == this._page_all - 1)
            return;

        this._page_now++;
        this.pageView.scrollToPage(this._page_now);
    },

    // 更新数值
    updateVip: function() {
        if (!this._txt_vip || !this._iamge_vip) return;
        this._txt_vip.setString(this.getVipLevel(gamePlayer.vip_lv));
        this._iamge_vip.setSpriteFrame(this.getVipFrame(gamePlayer.vip_lv))

        if (Config.vipLevel[gamePlayer.vip_lv])
        {
            this._txt_vip_up.setString(this.getVipLevel(gamePlayer.vip_lv+1));
            this._txt_stone_up.setString(Math.max(0, Number(Config.vipLevel[gamePlayer.vip_lv].upg_vip_exp) - (Number(gamePlayer.vip_exp) || 0)));

            var required = Number(Config.vipLevel[gamePlayer.vip_lv].upg_vip_exp);
            var current = Number(gamePlayer.vip_exp);
            if (!isFinite(current) || current < 0) current = 0;
            var percent = isFinite(required) && required > 0 ? Math.max(0, Math.min(100, current / required * 100)) : 100;
            this._expTop.setPercentage(percent);
            this._rechargeExpTxt.string = gamePlayer.vip_exp + "/" + Config.vipLevel[gamePlayer.vip_lv].upg_vip_exp;
            this._small_vip.setSpriteFrame(this.getVipFrame(gamePlayer.vip_lv+1));
        } else
        {
            if (this._txt_recharge)
            {
                this._txt_recharge.setVisible(false);
                this._txt_stone_up.setVisible(false);
                this._txt_tobe.setVisible(false);
                this._small_vip.setVisible(false);
                this._txt_vip_up.setVisible(false);
            }

            this._txt_max_vip.setVisible(true);
            this._expTop.setPercentage(100);
        }
    },

    // 特权按钮
    onSpecial: function() {
        if (!this.vipExplain || !this.scrollView) return;
        if (this.vipExplain.y > WINSIZE.height)
        {
            this.vipExplain.y -= WINSIZE.height;
            this.scrollView.y += WINSIZE.height;
            this._txt_special.setString(LANSTR.ShopStone_chongzhibtn);
        } else
        {
            this.vipExplain.y += WINSIZE.height;
            this.scrollView.y -= WINSIZE.height;
            this._txt_special.setString(LANSTR.ShopStone_special);
        }
    },

    // 特权详细
    getVipSpecial: function(layout, lv) {
        var xx = 120;
        var yy = layout.height - 30;
        var gap = 30;

        switch (lv)
        {
            case 1:
                NumUnit.initLabelThree(xx, yy, layout, 24, LANSTR.ShopStone_leiji, " " + this.getAllVipExp(1) + " ", cc.formatStr(LANSTR.ShopStone_xiangshou, "Diamonds"), gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap, layout, 24, LANSTR.ShopStone_momup, " 20 ", LANSTR.ShopStone_zhang, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 2, layout, 24, LANSTR.ShopStone_buysp, " 2 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 3, layout, 24, LANSTR.ShopStone_buygold, " " + this.getBuyGoldTimes(1) + " ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 4, layout, 24, LANSTR.ShopStone_buyskill, " 2 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 5, layout, 24, LANSTR.ShopStone_buyplunder, " 2 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 6, layout, 24, LANSTR.ShopStone_chongzhi, " 2 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabel(xx, yy - gap * 7 - gap / 2, layout, 24, LANSTR.ShopStone_ninjamission, gameColor.gold, null, 500, 0, 0);
                break;
            case 2:
                NumUnit.initLabelThree(xx, yy, layout, 24, LANSTR.ShopStone_leiji, " " + this.getAllVipExp(2) + " ", cc.formatStr(LANSTR.ShopStone_xiangshou, "Diamonds"), gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap, layout, 24, LANSTR.ShopStone_baohan, " VIP1 ", LANSTR.ShopStone_all, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 2, layout, 24, LANSTR.ShopStone_momup, " 30 ", LANSTR.ShopStone_zhang, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 3, layout, 24, LANSTR.ShopStone_buysp, " 3 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 4, layout, 24, LANSTR.ShopStone_buygold, " " + this.getBuyGoldTimes(2) + " ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 5, layout, 24, LANSTR.ShopStone_buyskill, " 3 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 6, layout, 24, LANSTR.ShopStone_buyplunder, " 3 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 7, layout, 24, LANSTR.ShopStone_chongzhi, " 3 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 8, layout, 24, LANSTR.ShopStone_buypk, " 1 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                break;
            case 3:
                NumUnit.initLabelThree(xx, yy, layout, 24, LANSTR.ShopStone_leiji, " " + this.getAllVipExp(3) + " ", cc.formatStr(LANSTR.ShopStone_xiangshou, "Diamonds"), gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap, layout, 24, LANSTR.ShopStone_baohan, " VIP2 ", LANSTR.ShopStone_all, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 2, layout, 24, LANSTR.ShopStone_momup, " 40 ", LANSTR.ShopStone_zhang, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 3, layout, 24, LANSTR.ShopStone_buysp, " 4 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 4, layout, 24, LANSTR.ShopStone_buygold, " " + this.getBuyGoldTimes(3) + " ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 5, layout, 24, LANSTR.ShopStone_buyskill, " 4 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 6, layout, 24, LANSTR.ShopStone_buyplunder, " 4 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 7, layout, 24, LANSTR.ShopStone_chongzhi, " 4 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 8, layout, 24, LANSTR.ShopStone_buypk, " 2 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                break;
            case 4:
                NumUnit.initLabelThree(xx, yy, layout, 24, LANSTR.ShopStone_leiji, " " + this.getAllVipExp(4) + " ", cc.formatStr(LANSTR.ShopStone_xiangshou, "Diamonds"), gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap, layout, 24, LANSTR.ShopStone_baohan, " VIP3 ", LANSTR.ShopStone_all, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 2, layout, 24, LANSTR.ShopStone_momup, " 50 ", LANSTR.ShopStone_zhang, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 3, layout, 24, LANSTR.ShopStone_buysp, " 5 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 4, layout, 24, LANSTR.ShopStone_buygold, " " + this.getBuyGoldTimes(4) + " ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 5, layout, 24, LANSTR.ShopStone_buyskill, " 5 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 6, layout, 24, LANSTR.ShopStone_buyplunder, " 5 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 7, layout, 24, LANSTR.ShopStone_chongzhi, " 5 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 8, layout, 24, LANSTR.ShopStone_buypk, " 3 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabel(xx, yy - gap * 9, layout, 24, LANSTR.ShopStone_souliemore, gameColor.gold, null, 0, 0, 0);
                break;
            case 5:
                NumUnit.initLabelThree(xx, yy, layout, 24, LANSTR.ShopStone_leiji, " " + this.getAllVipExp(5) + " ", cc.formatStr(LANSTR.ShopStone_xiangshou, "Diamonds"), gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap, layout, 24, LANSTR.ShopStone_baohan, " VIP4 ", LANSTR.ShopStone_all, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 2, layout, 24, LANSTR.ShopStone_momup, " 60 ", LANSTR.ShopStone_zhang, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 3, layout, 24, LANSTR.ShopStone_buysp, " 6 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 4, layout, 24, LANSTR.ShopStone_buygold, " " + this.getBuyGoldTimes(5) + " ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 5, layout, 24, LANSTR.ShopStone_buyskill, " 6 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 6, layout, 24, LANSTR.ShopStone_buyplunder, " 6 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 7, layout, 24, LANSTR.ShopStone_chongzhi, " 6 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 8, layout, 24, LANSTR.ShopStone_buypk, " 4 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 9, layout, 24, LANSTR.ShopStone_skilladd, " 50 ", LANSTR.ShopStone_dian, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabel(xx, yy - gap * 10, layout, 24, LANSTR.ShopStone_usestonechange, gameColor.gold, null, 0, 0, 0);
                NumUnit.initLabel(xx, yy - gap * 11, layout, 24, LANSTR.ShopStone_stonerefninja, gameColor.gold, null, 0, 0, 0);
                break;
            case 6:
                NumUnit.initLabelThree(xx, yy, layout, 24, LANSTR.ShopStone_leiji, " " + this.getAllVipExp(6) + " ", cc.formatStr(LANSTR.ShopStone_xiangshou, "Diamonds"), gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap, layout, 24, LANSTR.ShopStone_baohan, " VIP5 ", LANSTR.ShopStone_all, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 2, layout, 24, LANSTR.ShopStone_momup, " 70 ", LANSTR.ShopStone_zhang, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 3, layout, 24, LANSTR.ShopStone_buysp, " 7 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 4, layout, 24, LANSTR.ShopStone_buygold, " " + this.getBuyGoldTimes(6) + " ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 5, layout, 24, LANSTR.ShopStone_buyskill, " 7 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 6, layout, 24, LANSTR.ShopStone_buyplunder, " 7 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 7, layout, 24, LANSTR.ShopStone_chongzhi, " 7 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 8, layout, 24, LANSTR.ShopStone_buypk, " 5 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 9, layout, 24, LANSTR.ShopStone_canhold, " 3 ", LANSTR.ShopStone_holdplace, gameColor.gold, cc.color.WHITE);
                break;
            case 7:
                NumUnit.initLabelThree(xx, yy, layout, 24, LANSTR.ShopStone_leiji, " " + this.getAllVipExp(7) + " ", cc.formatStr(LANSTR.ShopStone_xiangshou, "Diamonds"), gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap, layout, 24, LANSTR.ShopStone_baohan, " VIP6 ", LANSTR.ShopStone_all, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 2, layout, 24, LANSTR.ShopStone_momup, " 80 ", LANSTR.ShopStone_zhang, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 3, layout, 24, LANSTR.ShopStone_buysp, " 8 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 4, layout, 24, LANSTR.ShopStone_buygold, " " + this.getBuyGoldTimes(7) + " ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 5, layout, 24, LANSTR.ShopStone_buyskill, " 8 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 6, layout, 24, LANSTR.ShopStone_buyplunder, " 8 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 7, layout, 24, LANSTR.ShopStone_chongzhi, " 8 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 8, layout, 24, LANSTR.ShopStone_buypk, " 6 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 9, layout, 24, LANSTR.ShopStone_tails, " 70 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabel(xx, yy - gap * 10, layout, 24, LANSTR.ShopStone_quicklyninja, gameColor.gold, null, 0, 0, 0);
                break;
            case 8:
                NumUnit.initLabelThree(xx, yy, layout, 24, LANSTR.ShopStone_leiji, " " + this.getAllVipExp(8) + " ", cc.formatStr(LANSTR.ShopStone_xiangshou, "Diamonds"), gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap, layout, 24, LANSTR.ShopStone_baohan, " VIP7 ", LANSTR.ShopStone_all, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 2, layout, 24, LANSTR.ShopStone_momup, " 90 ", LANSTR.ShopStone_zhang, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 3, layout, 24, LANSTR.ShopStone_buysp, " 9 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 4, layout, 24, LANSTR.ShopStone_buygold, " " + this.getBuyGoldTimes(8) + " ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 5, layout, 24, LANSTR.ShopStone_buyskill, " 9 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 6, layout, 24, LANSTR.ShopStone_buyplunder, " 9 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 7, layout, 24, LANSTR.ShopStone_chongzhi, " 9 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 8, layout, 24, LANSTR.ShopStone_buypk, " 7 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 9, layout, 24, LANSTR.ShopStone_tailseat, " 80 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                break;
            case 9:
                NumUnit.initLabelThree(xx, yy, layout, 24, LANSTR.ShopStone_leiji, " " + this.getAllVipExp(9) + " ", cc.formatStr(LANSTR.ShopStone_xiangshou, "Diamonds"), gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap, layout, 24, LANSTR.ShopStone_baohan, " VIP8 ", LANSTR.ShopStone_all, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 2, layout, 24, LANSTR.ShopStone_momup, " 100 ", LANSTR.ShopStone_zhang, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 3, layout, 24, LANSTR.ShopStone_buysp, " 10 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 4, layout, 24, LANSTR.ShopStone_buygold, " " + this.getBuyGoldTimes(9) + " ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 5, layout, 24, LANSTR.ShopStone_buyskill, " 10 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 6, layout, 24, LANSTR.ShopStone_buyplunder, " 10 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 7, layout, 24, LANSTR.ShopStone_chongzhi, " 10 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 8, layout, 24, LANSTR.ShopStone_buypk, " 8 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 9, layout, 24, LANSTR.ShopStone_tailseat, " 90 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                break;
            case 10:
                NumUnit.initLabelThree(xx, yy, layout, 24, LANSTR.ShopStone_leiji, " " + this.getAllVipExp(10) + " ", cc.formatStr(LANSTR.ShopStone_xiangshou, "Diamonds"), gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap, layout, 24, LANSTR.ShopStone_baohan, " VIP9 ", LANSTR.ShopStone_all, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 2, layout, 24, LANSTR.ShopStone_momup, " 110 ", LANSTR.ShopStone_zhang, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 3, layout, 24, LANSTR.ShopStone_buysp, " 11 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 4, layout, 24, LANSTR.ShopStone_buygold, " " + this.getBuyGoldTimes(10) + " ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 5, layout, 24, LANSTR.ShopStone_buyskill, " 11 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 6, layout, 24, LANSTR.ShopStone_buyplunder, " 11 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 7, layout, 24, LANSTR.ShopStone_chongzhi, " 11 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 8, layout, 24, LANSTR.ShopStone_buypk, " 9 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelTwoColor(xx, yy - gap * 9, layout, 24, LANSTR.ShopStone_zhengbareward, gameColor.gold, " 100%", cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelThree(xx, yy - gap * 10, layout, 24, LANSTR.ShopStone_tailseat, " 100 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                break;
            case 11:
                NumUnit.initLabelThree(xx, yy, layout, 24, LANSTR.ShopStone_leiji, " " + this.getAllVipExp(11) + " ", cc.formatStr(LANSTR.ShopStone_xiangshou, "Diamonds"), gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap, layout, 24, LANSTR.ShopStone_baohan, " VIP10 ", LANSTR.ShopStone_all, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 2, layout, 24, LANSTR.ShopStone_momup, " 120 ", LANSTR.ShopStone_zhang, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 3, layout, 24, LANSTR.ShopStone_buysp, " 12 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 4, layout, 24, LANSTR.ShopStone_buygold, " " + this.getBuyGoldTimes(11) + " ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 5, layout, 24, LANSTR.ShopStone_buyskill, " 12 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 6, layout, 24, LANSTR.ShopStone_buyplunder, " 12 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 7, layout, 24, LANSTR.ShopStone_chongzhi, " 12 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 8, layout, 24, LANSTR.ShopStone_buypk, " 10 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabel(xx, yy - gap * 9, layout, 24, LANSTR.ShopStone_qinrezhanshu, gameColor.gold, null, 0, 0, 0);
                NumUnit.initLabelThree(xx, yy - gap * 10, layout, 24, LANSTR.ShopStone_tailseat, " 110 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabel(xx, yy - gap * 11, layout, 24, LANSTR.ShopStone_cancelwaiting, gameColor.gold, null, 0, 0, 0);
                break;
            case 12:
                NumUnit.initLabelThree(xx, yy, layout, 24, LANSTR.ShopStone_leiji, " " + this.getAllVipExp(12) + " ", cc.formatStr(LANSTR.ShopStone_xiangshou, "Diamonds"), gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap, layout, 24, LANSTR.ShopStone_baohan, " VIP11 ", LANSTR.ShopStone_all, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 2, layout, 24, LANSTR.ShopStone_momup, " 130 ", LANSTR.ShopStone_zhang, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 3, layout, 24, LANSTR.ShopStone_buysp, " 13 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 4, layout, 24, LANSTR.ShopStone_buygold, " " + this.getBuyGoldTimes(12) + " ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 5, layout, 24, LANSTR.ShopStone_buyskill, " 13 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 6, layout, 24, LANSTR.ShopStone_buyplunder, " 13 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 7, layout, 24, LANSTR.ShopStone_chongzhi, " 13 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 8, layout, 24, LANSTR.ShopStone_buypk, " 11 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 9, layout, 24, LANSTR.ShopStone_canhold, " 4 ", LANSTR.ShopStone_holdplace, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 10, layout, 24, LANSTR.ShopStone_tailseat, " 120 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                break;
            case 13:
                NumUnit.initLabelThree(xx, yy, layout, 24, LANSTR.ShopStone_leiji, " " + this.getAllVipExp(13) + " ", cc.formatStr(LANSTR.ShopStone_xiangshou, "Diamonds"), gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap, layout, 24, LANSTR.ShopStone_baohan, " VIP12 ", LANSTR.ShopStone_all, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 2, layout, 24, LANSTR.ShopStone_momup, " 140 ", LANSTR.ShopStone_zhang, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 3, layout, 24, LANSTR.ShopStone_buysp, " 14 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 4, layout, 24, LANSTR.ShopStone_buygold, " " + this.getBuyGoldTimes(13) + " ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 5, layout, 24, LANSTR.ShopStone_buyskill, " 14 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 6, layout, 24, LANSTR.ShopStone_buyplunder, " 14 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 7, layout, 24, LANSTR.ShopStone_chongzhi, " 14 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 8, layout, 24, LANSTR.ShopStone_buypk, " 12 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelTwoColor(xx, yy - gap * 9, layout, 24, LANSTR.ShopStone_zhengbareward, gameColor.gold, " 200%", cc.color.WHITE, 0, 0.5);
                NumUnit.initLabelThree(xx, yy - gap * 10, layout, 24, LANSTR.ShopStone_tailseat, " 130 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                break;
            case 14:
                NumUnit.initLabelThree(xx, yy, layout, 24, LANSTR.ShopStone_leiji, " " + this.getAllVipExp(14) + " ", cc.formatStr(LANSTR.ShopStone_xiangshou, "Diamonds"), gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap, layout, 24, LANSTR.ShopStone_baohan, " VIP13 ", LANSTR.ShopStone_all, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 2, layout, 24, LANSTR.ShopStone_momup, " 150 ", LANSTR.ShopStone_zhang, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 3, layout, 24, LANSTR.ShopStone_buysp, " 15 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 4, layout, 24, LANSTR.ShopStone_buygold, " " + this.getBuyGoldTimes(14) + " ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 5, layout, 24, LANSTR.ShopStone_buyskill, " 15 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 6, layout, 24, LANSTR.ShopStone_buyplunder, " 15 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 7, layout, 24, LANSTR.ShopStone_chongzhi, " 15 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 8, layout, 24, LANSTR.ShopStone_buypk, " 13 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 9, layout, 24, LANSTR.ShopStone_tailseat, " 140 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                break;
            case 15:
                NumUnit.initLabelThree(xx, yy, layout, 24, LANSTR.ShopStone_leiji, " " + this.getAllVipExp(15) + " ", cc.formatStr(LANSTR.ShopStone_xiangshou, "Diamonds"), gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap, layout, 24, LANSTR.ShopStone_baohan, " VIP14 ", LANSTR.ShopStone_all, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 2, layout, 24, LANSTR.ShopStone_momup, " 160 ", LANSTR.ShopStone_zhang, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 3, layout, 24, LANSTR.ShopStone_buysp, " 16 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 4, layout, 24, LANSTR.ShopStone_buygold, " " + this.getBuyGoldTimes(15) + " ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 5, layout, 24, LANSTR.ShopStone_buyskill, " 16 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 6, layout, 24, LANSTR.ShopStone_buyplunder, " 16 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 7, layout, 24, LANSTR.ShopStone_chongzhi, " 16 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 8, layout, 24, LANSTR.ShopStone_buypk, " 16 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 9, layout, 24, LANSTR.ShopStone_tailseat, " 150 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                break;
            case 16:
                NumUnit.initLabelThree(xx, yy, layout, 24, LANSTR.ShopStone_leiji, " " + this.getAllVipExp(16) + " ", cc.formatStr(LANSTR.ShopStone_xiangshou, "Diamonds"), gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap, layout, 24, LANSTR.ShopStone_baohan, " VIP15 ", LANSTR.ShopStone_all, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 2, layout, 24, LANSTR.ShopStone_momup, " 170 ", LANSTR.ShopStone_zhang, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 3, layout, 24, LANSTR.ShopStone_buysp, " 17 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 4, layout, 24, LANSTR.ShopStone_buygold, " " + this.getBuyGoldTimes(16) + " ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 5, layout, 24, LANSTR.ShopStone_buyskill, " 17 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 6, layout, 24, LANSTR.ShopStone_buyplunder, " 17 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 7, layout, 24, LANSTR.ShopStone_chongzhi, " 17 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 8, layout, 24, LANSTR.ShopStone_buypk, " 17 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 9, layout, 24, LANSTR.ShopStone_tailseat, " 160 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                break;
            case 17:
                NumUnit.initLabelThree(xx, yy, layout, 24, LANSTR.ShopStone_leiji, " " + this.getAllVipExp(17) + " ", cc.formatStr(LANSTR.ShopStone_xiangshou, "Diamonds"), gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap, layout, 24, LANSTR.ShopStone_baohan, " svip1 ", LANSTR.ShopStone_all, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 2, layout, 24, LANSTR.ShopStone_momup, " 180 ", LANSTR.ShopStone_zhang, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 3, layout, 24, LANSTR.ShopStone_buysp, " 18 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 4, layout, 24, LANSTR.ShopStone_buygold, " " + this.getBuyGoldTimes(17) + " ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 5, layout, 24, LANSTR.ShopStone_buyskill, " 18 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 6, layout, 24, LANSTR.ShopStone_buyplunder, " 18 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 7, layout, 24, LANSTR.ShopStone_chongzhi, " 18 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 8, layout, 24, LANSTR.ShopStone_buypk, " 18 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 9, layout, 24, LANSTR.ShopStone_tailseat, " 170 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                break;

            case 18:
                NumUnit.initLabelThree(xx, yy, layout, 24, LANSTR.ShopStone_leiji, " " + this.getAllVipExp(18) + " ", cc.formatStr(LANSTR.ShopStone_xiangshou, "Diamonds"), gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap, layout, 24, LANSTR.ShopStone_baohan, " svip2 ", LANSTR.ShopStone_all, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 2, layout, 24, LANSTR.ShopStone_momup, " 190 ", LANSTR.ShopStone_zhang, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 3, layout, 24, LANSTR.ShopStone_buysp, " 19 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 4, layout, 24, LANSTR.ShopStone_buygold, " " + this.getBuyGoldTimes(18) + " ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 5, layout, 24, LANSTR.ShopStone_buyskill, " 19 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 6, layout, 24, LANSTR.ShopStone_buyplunder, " 19 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 7, layout, 24, LANSTR.ShopStone_chongzhi, " 19 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 8, layout, 24, LANSTR.ShopStone_buypk, " 19 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 9, layout, 24, LANSTR.ShopStone_tailseat, " 180 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                break;
            case 19:
                NumUnit.initLabelThree(xx, yy, layout, 24, LANSTR.ShopStone_leiji, " " + this.getAllVipExp(19) + " ", cc.formatStr(LANSTR.ShopStone_xiangshou, "Diamonds"), gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap, layout, 24, LANSTR.ShopStone_baohan, " svip3 ", LANSTR.ShopStone_all, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 2, layout, 24, LANSTR.ShopStone_momup, " 200 ", LANSTR.ShopStone_zhang, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 3, layout, 24, LANSTR.ShopStone_buysp, " 20 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 4, layout, 24, LANSTR.ShopStone_buygold, " " + this.getBuyGoldTimes(19) + " ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 5, layout, 24, LANSTR.ShopStone_buyskill, " 20 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 6, layout, 24, LANSTR.ShopStone_buyplunder, " 20 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 7, layout, 24, LANSTR.ShopStone_chongzhi, " 20 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 8, layout, 24, LANSTR.ShopStone_buypk, " 20 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 9, layout, 24, LANSTR.ShopStone_tailseat, " 190 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                break;
            case 20:
                NumUnit.initLabelThree(xx, yy, layout, 24, LANSTR.ShopStone_leiji, " " + this.getAllVipExp(20) + " ", cc.formatStr(LANSTR.ShopStone_xiangshou, "Diamonds"), gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap, layout, 24, LANSTR.ShopStone_baohan, " svip4 ", LANSTR.ShopStone_all, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 2, layout, 24, LANSTR.ShopStone_momup, " 210 ", LANSTR.ShopStone_zhang, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 3, layout, 24, LANSTR.ShopStone_buysp, " 21 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 4, layout, 24, LANSTR.ShopStone_buygold, " " + this.getBuyGoldTimes(20) + " ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 5, layout, 24, LANSTR.ShopStone_buyskill, " 21 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 6, layout, 24, LANSTR.ShopStone_buyplunder, " 21 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 7, layout, 24, LANSTR.ShopStone_chongzhi, " 21 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 8, layout, 24, LANSTR.ShopStone_buypk, " 21 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                NumUnit.initLabelThree(xx, yy - gap * 9, layout, 24, LANSTR.ShopStone_tailseat, " 200 ", LANSTR.ShopStone_ci, gameColor.gold, cc.color.WHITE);
                break;
        }
    },

    getBuyGoldTimes: function(level) {
        var maxTimes = 0;
        var goldGoods = Config.goods2[ConfigGoods2.ID_GOLD];
        for (var i in goldGoods)
        {
            if (goldGoods[i].need_vip_lv == level)
            {
                if (goldGoods[i].buy_count >= maxTimes)
                {
                    maxTimes = goldGoods[i].buy_count;
                }
            }
        }
        return maxTimes;
    },

    getAllVipExp: function(num) {
        var exp = 0;
        for (var i = 0; i < num; i++)
        {
            exp += Config.vipLevel[i].upg_vip_exp;
        }
        return exp;
    },

    // J284: "Quy tắc nạp" — MỌI con số lấy từ cấu hình đang chạy (RuleVars + dữ liệu server gửi trong
    // gamePlayer), không chép cứng: đổi tunable wallet.card_renew_days / RESET_HOUR / tỉ giá là chữ đổi
    // theo (memory feedback-rule-text-follows-config).
    onRule: function() {
        if (typeof RuleText !== 'undefined' && RuleText.refresh) RuleText.refresh(); // xin biến mới nhất
        var vars = (typeof RuleText !== 'undefined' && RuleText.vars) ? RuleText.vars : {};
        var numOr = function(v, d) { return (v === undefined || v === null || v === '' || !isFinite(Number(v))) ? d : Number(v); };
        var n = ShopBillingDisplay.renewDays(gamePlayer);
        var hour = ShopBillingDisplay.resetHour(gamePlayer);
        var per = ShopBillingDisplay.goodsPerDay(gamePlayer);
        var vnd = numOr(vars.wallet_rate_vnd, 1000), usd = numOr(vars.wallet_rate_usd, 4);
        var thousands = function(v) { return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
        var lines = [
            '1. Tỉ giá nạp: ' + thousands(vnd) + ' VND = ' + usd + '$ vào ví.',
            '2. Gói kim cương: mỗi gói mua ' + per + ' lần/ngày, làm mới lúc ' + hour + 'h sáng.',
            '3. Gói đã mua hôm nay chỉ hiện đồng hồ đếm ngược tới ' + hour + 'h sáng hôm sau, bấm vào chỉ nhắc lại giờ mua.',
            '4. Thẻ ngày: còn ≤ ' + n + ' ngày mới mua GIA HẠN được; ngày mua thêm NỐI TIẾP hạn cũ, không mất ngày nào.',
            '5. Còn nhiều hơn ' + n + ' ngày: chưa gia hạn được, bấm mua chỉ hiện lời nhắc thời điểm gia hạn.',
            '6. Thẻ trọn đời chỉ mua 1 lần.',
            '7. Mua gói kim cương hoặc thẻ đều được tính vào Nạp Mỗi Ngày / Nạp 3 Ngày / Nạp Tuần.',
            // J350 (người dùng chốt 20/11): Nạp Đơn cộng dồn gói KC lẻ trong cùng ngày (activity_store.lastPackOrder).
            '8. Nạp Đơn: chỉ tính gói kim cương lẻ (không tính thẻ); tổng giá các gói mua trong cùng một ngày (làm mới ' + hour + 'h sáng) đạt mốc là nhận quà mốc đó. Đã nhận mốc thì gói mua sau đó mới được cộng để nhận lại.'
        ];
        ShopRuleView.show(this, 'Quy tắc nạp', lines.join('\n'));
    },

    onExit: function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        EventDispatcher.shared().dispatchEvent(EventConst.redMarkMission);
        this._super();
    }
});

// J284 (người dùng chốt 17/11): popup "Quy tắc nạp" — cùng khuôn LostTowerRuleView (nền 9-slice +
// tiêu đề + ScrollView dọc). Nội dung do ShopStone.onRule dựng từ cấu hình server đang chạy.
var ShopRuleView = BaseLayer.extend({
    ctor: function (title, content) {
        this._super();

        var bg = NumUnit.initScale9Sprite(WINSIZE.width / 2, WINSIZE.height / 2, 800, 500, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width / 2 - 10, bg.y + bg.height / 2 - 10, this, this.onClose);

        var title_img = NumUnit.initImage(bg.width / 2, bg.height - 30, UiRes.text_di_red, bg);
        NumUnit.initImage(title_img.x - 220, title_img.y, UiRes.explain_zs, bg, 1);
        var zs_right = NumUnit.initImage(title_img.x + 220, title_img.y, UiRes.explain_zs, bg, 1);
        zs_right.scaleX = -1;
        NumUnit.initLabel(title_img.width / 2, title_img.height / 2, title_img, 30, title, cc.color.YELLOW);

        var intro = NumUnit.initLabel(0, 0, null, 22, content, gameColor.orange, null, 720, 0, 0, 1);
        var hei = intro.getContentSize().height + 50;
        if (hei < 420) hei = 420;

        var scrollView = ccui.ScrollView.create();
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scrollView.setSize(cc.size(720, 420));
        scrollView.setInnerContainerSize(cc.size(720, hei));
        scrollView.setPosition(bg.x - bg.width / 2 + 40, bg.y - bg.height / 2 + 10);
        this.addChild(scrollView, 2);

        intro.y = hei;
        scrollView.addChild(intro);
    }
});

ShopRuleView.show = function (parent, title, content) {
    if (!parent) return null;
    var view = new ShopRuleView(title, content);
    parent.addChild(view, 100);
    return view;
};
