// Display only: numbers come from the same goods_drop/daily_task rows as backend billing.
var ShopBillingDisplay = {
    cards: {3101: 0, 3102: 19, 3103: 1, 3104: 21, 3105: 23},
    number: function(value) { return String(Number(value) || 0).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); },
    cardStatus: function(id, player, now, vietnamese) {
        if(id===3102)return player.is_card_forever===1 ? (vietnamese?'Đã kích hoạt · Trọn đời':'Active · Lifetime') : (vietnamese?'Chưa kích hoạt':'Not activated');
        var field={3101:'card_time',3103:'card_gold_time',3104:'card_week_time',3105:'card_week_bo_time'}[id];
        if(!field)return '';
        var expiry=Number(player[field])||0;
        if(expiry*1000>now){var days=Math.ceil((expiry*1000-now)/86400000);return vietnamese?'Đang hoạt động · Còn '+days+' ngày':'Active · '+days+' days left';}
        return expiry>0?(vietnamese?'Đã hết hạn':'Expired'):(vietnamese?'Chưa kích hoạt':'Not activated');
    },
    describe: function(good, ids, config, vietnamese) {
        var drop = config.goodsDrop[good.id];
        if (!drop) return null;
        var card = Object.prototype.hasOwnProperty.call(this.cards, good.id);
        var bought = false;
        for (var i = 0; i < ids.length; i++) if (Number(ids[i]) === Number(good.id)) bought = true;
        var base = Number(card ? drop.first_buy_extra_stone : drop.amount) || 0;
        var bonus = !card && !bought ? Number(drop.first_buy_extra_stone) || 0 : 0;
        var name = card ? good.name : this.number(base) + (vietnamese ? ' Kim cương' : ' Diamonds');
        var daily = config.daily_task[this.cards[good.id]], parts = [];
        if (card && daily) {
            for (var slot = 1; slot <= 3; slot++) {
                var kind = Number(daily['award_type_' + slot]);
                var amount = Number(daily['award_amount_' + slot]);
                if (!kind || amount <= 0) continue;
                var itemId = daily['award_id_' + slot];
                var item = config.item[itemId];
                var label = kind === 5 ? (vietnamese ? 'KC' : 'Diamonds') :
                    kind === 4 ? (vietnamese ? 'Vàng' : 'Gold') :
                    item ? item.name : (vietnamese ? 'Vật phẩm #' : 'Item #') + itemId;
                parts.push(this.number(amount) + ' ' + label);
            }
        }
        return {name: name, price: '$' + (Number(good.price) / 100).toFixed(2), baseDiamond: base,
            firstBonus: bonus, card: card,
            immediate: (vietnamese ? 'Nhận ngay: ' : 'Receive: ') + this.number(base) + ' KC' +
                (bonus ? (vietnamese ? ' + lần đầu ' : ' + first purchase ') + this.number(bonus) + ' KC' : ''),
            daily: parts.length ? (vietnamese ? 'Mỗi ngày: ' : 'Daily: ') + parts.join(' + ') : ''};
    }
};

/**
 * Created by Administrator on 2014/6/19.
 */

var ShopStoneItemRender = ccui.Layout.extend({

    _good: null,
    txt_more: null,
    txt_intro: null,
    more_stone: 0,       // 赠送宝石数
    _daily_6yuan: 0,

    // J136: `owner` = màn ShopStone đang hiện — popup ví phải mở trên chính màn đó.
    ctor: function(good, ids, daily_6yuan, owner) {
        this._super();
        this._owner = owner || null;
        this.anchorX = this.anchorY = 0.5;
        this._good = good;
        this._daily_6yuan = daily_6yuan;
        var itemBg = NumUnit.initButtonUI(resPlist.pay_panel_up, resPlist.pay_panel_down, this.onBuy, this);
        this.setSize(cc.size(itemBg.width, itemBg.height));
        itemBg.setPosition(itemBg.width / 2, itemBg.height / 2);
        this.addChild(itemBg);
        var vietnamese = typeof languagePack !== 'undefined' && languagePack === 'vn';
        var display = ShopBillingDisplay.describe(good, ids || [], Config, vietnamese);
        var id = good.id;
        if (id == 3103) id = 3102;
        NumUnit.initImage(60, itemBg.height / 2, '#pay_' + id + '.png', this);
        var title = NumUnit.initImage(120, 90, resPlist.pay_title_floor, this, 0, 0);
        NumUnit.initLabel(title.x + 10, title.y, this, 20, display ? display.name : good.name, null, null, 220, 28, 0, 0);
        NumUnit.initLabel(itemBg.width - Cache.languageConfig.ShopStoneItemRender_priceDx, title.y,
            this, Cache.languageConfig.ShopStoneItemRender_priceSize,
            display ? display.price : '$' + (Number(good.price) / 100).toFixed(2), gameColor.gold, null, 0, 0, 1);
        if (display) {
            this.txt_more = NumUnit.initLabel(title.x, 59, this, 16, display.immediate, null, null, 335, 24, 0, 0.5);
            this.txt_intro = NumUnit.initLabel(title.x, 28, this, 16, display.daily, null, null, 335, 42, 0, 0.5);
            if(display.card){this.txt_intro.setFontSize(13);this.txt_intro.setString(ShopBillingDisplay.cardStatus(good.id,gamePlayer,Cache.getServerTime(),vietnamese)+'\n'+display.daily);}
        }
    },

    // 用RMB买
    onBuy: function() {
        // if (this._good.id == ConfigGoods2.Month_gold && gamePlayer.vip_lv < 1)
        // {
        //     NumUnit.prompts(LANSTR.error_16010);
        //     return;
        // }
        if (this._good.id == ConfigGoods2.Month_platina && gamePlayer.vip_lv < 3)
        {
            NumUnit.prompts(LANSTR.error_16010);
            return;
        }
        if (this._good.id == ConfigGoods2.ForeverCard && gamePlayer.is_card_forever == 1)
        {
            NumUnit.prompts(LANSTR.error_16009);
            return;
        }

        EventDispatcher.shared().addListener(SVRCMD.CreateOrder, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CreateOrder);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var reply = data.data || {};
            // J136: ví $ — reply có `paid` thì KHÔNG còn là đơn SDK. paid 0 (thiếu tiền) là DATA,
            // không phải lỗi: mở popup chuyển khoản. paid 1: ví đã trừ, quà đã phát.
            var paid = (reply.paid === undefined || reply.paid === null) ? -1 : Number(reply.paid);
            if (paid === 1 || paid === 0)
            {
                this.onWalletReply(reply, paid);
                return;
            }

            var orderId = reply["orderId"]; // 定单号

            if (Cache.isUseSdk)
            {
                SdkManager.instance().startPay(orderId, this._good);
            }
        }, this);

        Loading.add();
        if (Cache.currentSdkName == "vietnam" || Cache.currentSdkName == "vietnamios")
        {
            Netty.shared().sendPackage(SVRCMD.CreateOrder, [ConfigGoods2.Special_Goods, Cache.sdk_channelId ? Cache.sdk_channelId : gameFrom]);
        } else
        {
            Netty.shared().sendPackage(SVRCMD.CreateOrder, [this._good.id, Cache.sdk_channelId ? Cache.sdk_channelId : gameFrom]);
        }
    },

    // J136: xử lý reply ví $. paid 1 ⇒ cập nhật số dư rồi đi đúng luồng RechargeSuccess sẵn có
    // (thông báo + làm mới cửa hàng/VIP). paid 0 ⇒ mở popup nạp ví bằng chuyển khoản.
    onWalletReply: function(reply, paid) {
        var balance = (reply.balance === undefined || reply.balance === null || reply.balance === "") ? NaN : Number(reply.balance);
        if (isFinite(balance) && balance >= 0)
        {
            gamePlayer.wallet_balance = balance;
            var layer = this._owner || this.findShopLayer();
            if (layer && layer.updateWalletLabel) layer.updateWalletLabel();
        }
        if (paid === 1)
        {
            NumUnit.prompts(LANSTR.rechargesucc);
            EventDispatcher.shared().dispatchEvent(EventConst.rechargeSuccessUpdate);
            return;
        }

        var owner = this._owner || this.findShopLayer();
        if (!owner)
        {
            cc.log("ShopStoneItemRender: không tìm được màn cửa hàng để mở popup ví");
            return;
        }
        owner.addChild(new WalletPayView(reply), 20);
    },

    // Màn cửa hàng = tổ tiên gần nhất có updateWalletLabel (ShopStone). Không có ⇒ null, không đoán.
    findShopLayer: function() {
        var node = this.getParent();
        while (node)
        {
            if (typeof node.updateWalletLabel === "function") return node;
            node = node.getParent();
        }
        return null;
    },

    onExit: function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});
