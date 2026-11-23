// Display only: numbers come from the same goods_drop/daily_task rows as backend billing.
var ShopBillingDisplay = {
    cards: {3101: 0, 3102: 19, 3103: 1, 3104: 21, 3105: 23, 3106: 24},
    number: function(value) { return String(Number(value) || 0).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); },

    // ---- J284: giờ mua lại + hạn thẻ (màn NẠP) ------------------------------------------------
    // N ngày cuối còn lại thì mua GIA HẠN được (server: tunable wallet.card_renew_days, admin chỉnh).
    // Ba bậc: dữ liệu server vừa gửi (WalletInfo/playerInfo WALLET_CARD_RENEW_DAYS) → RuleVars → 3.
    renewDays: function(player) {
        var v = player ? player.card_renew_days : null;
        if (v !== undefined && v !== null && v !== '' && isFinite(Number(v))) return Number(v);
        if (typeof RuleText !== 'undefined' && RuleText.vars &&
            RuleText.vars.wallet_card_renew_days !== undefined)
            return Number(RuleText.vars.wallet_card_renew_days);
        return 3;
    },
    // Số lần mua mỗi NGÀY của gói KC + giờ reset: server gửi kèm (wallet.GOODS_PER_DAY /
    // side_effects.RESET_HOUR) → RuleVars → 1/5 (đúng DEFS) để không bao giờ hiện số lạ.
    goodsPerDay: function(player) {
        var v = player ? player.wallet_goods_per_day : null;
        if (v !== undefined && v !== null && v !== '' && isFinite(Number(v))) return Number(v);
        if (typeof RuleText !== 'undefined' && RuleText.vars && RuleText.vars.wallet_goods_per_day !== undefined)
            return Number(RuleText.vars.wallet_goods_per_day);
        return 1;
    },
    resetHour: function(player) {
        var v = player ? player.reset_hour : null;
        if (v !== undefined && v !== null && v !== '' && isFinite(Number(v))) return Number(v);
        if (typeof RuleText !== 'undefined' && RuleText.vars && RuleText.vars.reset_hour !== undefined)
            return Number(RuleText.vars.reset_hour);
        return 5;
    },
    // J284: ghi dữ liệu màn Nạp vào gamePlayer — MỘT chỗ, nhận được cả WalletInfo (snake_case) lẫn
    // ServerInfo.playerInfo (khoá WALLET_*), nhờ vậy ô Nạp đọc đúng một nguồn.
    applyWallet: function(player, src) {
        if (!player || !src) return false;
        var got = false, v;
        v = (src.goods_today !== undefined) ? src.goods_today : src.WALLET_GOODS_TODAY;
        if (v !== undefined && v !== null) { player.wallet_goods_today = v; got = true; }
        v = (src.reset_at !== undefined) ? src.reset_at : src.WALLET_RESET_AT;
        if (v !== undefined && v !== null) { player.wallet_reset_at = Number(v) || 0; got = true; }
        v = (src.card_renew_days !== undefined) ? src.card_renew_days : src.WALLET_CARD_RENEW_DAYS;
        if (v !== undefined && v !== null) { player.card_renew_days = Number(v); got = true; }
        v = (src.reset_hour !== undefined) ? src.reset_hour : src.WALLET_RESET_HOUR;
        if (v !== undefined && v !== null) { player.reset_hour = Number(v); got = true; }
        v = src.goods_per_day;
        if (v !== undefined && v !== null) { player.wallet_goods_per_day = Number(v); got = true; }
        return got;
    },
    // Mốc reset gói KC kế tiếp (ms). Server gửi giây TUYỆT ĐỐI (WALLET_RESET_AT) ⇒ client chỉ so với
    // giờ server, không tự đoán 5h. Thiếu dữ liệu ⇒ coi như chưa mua.
    resetAtMs: function(player) {
        var at = player ? Number(player.wallet_reset_at) : 0;
        return at > 0 ? at * 1000 : 0;
    },
    pad2: function(v) { return v < 10 ? '0' + v : '' + v; },
    hms: function(ms) { // "HH:MM:SS"
        var s = Math.max(0, Math.floor(ms / 1000));
        return this.pad2(Math.floor(s / 3600)) + ':' + this.pad2(Math.floor(s / 60) % 60) + ':' + this.pad2(s % 60);
    },
    dayTime: function(sec) { // "dd/mm HH:mm"
        var d = new Date((Number(sec) || 0) * 1000);
        return this.pad2(d.getDate()) + '/' + this.pad2(d.getMonth() + 1) + ' ' +
            this.pad2(d.getHours()) + ':' + this.pad2(d.getMinutes());
    },
    dayShort: function(sec) { // "dd/mm"
        var d = new Date((Number(sec) || 0) * 1000);
        return this.pad2(d.getDate()) + '/' + this.pad2(d.getMonth() + 1);
    },
    // Số ngày của một lần mua thẻ: đúng goods_drop.amount trong ConfigData (3101=30, 3104=7 …).
    cardDays: function(id) {
        var drop = (typeof Config !== 'undefined' && Config && Config.goodsDrop) ? Config.goodsDrop[id] : null;
        return drop ? (Number(drop.amount) || 0) : 0;
    },
    // J337: ảnh pay_3106.png không có trong atlas pay (hot update không đóng lại được) ⇒ đăng ký frame từ tệp rời, idempotent.
    registerArt: function() {
        try {
            var fn = 'pay_3106.png', p = 'res/pay_card/pay_3106.png';
            if (cc.spriteFrameCache.getSpriteFrame(fn)) return;
            var t = cc.textureCache.addImage(p);
            if (t) cc.spriteFrameCache.addSpriteFrame(new cc.SpriteFrame(t, cc.rect(0, 0, t.width || 104, t.height || 104)), fn);
            try { cc.loader.load([p], function() {}); } catch (e2) {}
        } catch (e) { /* bỏ qua */ }
    },
    cardField: function(id) {
        return {3101: 'card_time', 3103: 'card_gold_time', 3104: 'card_week_time', 3105: 'card_week_bo_time', 3106: 'card_key_time'}[id];
    },
    // Hạn thẻ (giây) đọc từ đúng field server gửi (cards.dailyKeys).
    cardEnd: function(id, player) {
        var field = this.cardField(id);
        return (field && player) ? (Number(player[field]) || 0) : 0;
    },
    // Dòng 1 ô thẻ: "Còn X ngày Y giờ · hết dd/mm HH:mm" / "Đã hết hạn · Mua ngay".
    cardStatus: function(id, player, now, vietnamese) {
        if (id === 3102) return player.is_card_forever === 1 ?
            (vietnamese ? 'Đã kích hoạt · Trọn đời' : 'Active · Lifetime') :
            (vietnamese ? 'Chưa kích hoạt' : 'Not activated');
        if (!this.cardField(id)) return '';
        var end = this.cardEnd(id, player);
        if (end * 1000 > now) {
            var left = end * 1000 - now;
            var days = Math.floor(left / 86400000), hours = Math.floor(left % 86400000 / 3600000);
            return vietnamese ? ('Còn ' + days + ' ngày ' + hours + ' giờ · hết ' + this.dayTime(end))
                : ('Active · ' + Math.ceil(left / 86400000) + ' days left');
        }
        return end > 0 ? (vietnamese ? 'Đã hết hạn · Mua ngay' : 'Expired') :
            (vietnamese ? 'Chưa kích hoạt · Mua ngay' : 'Not activated');
    },
    // Dòng 2 ô thẻ. Còn > N ngày ⇒ "Gia hạn được từ dd/mm HH:mm" (xám, bấm chưa được);
    // còn ≤ N ngày (hoặc đã hết hạn) ⇒ mua được, ngày mới NỐI TIẾP hạn cũ (cards.grant).
    cardRenewLine: function(id, player, now, vietnamese) {
        if (id === 3102 || !this.cardField(id)) return '';
        var end = this.cardEnd(id, player);
        var n = this.renewDays(player);
        var days = this.cardDays(id);
        if (end * 1000 > now) {
            var left = end * 1000 - now;
            if (left > n * 86400000) {
                return vietnamese ? ('Gia hạn được từ ' + this.dayTime(end - n * 86400))
                    : ('Renew from ' + this.dayTime(end - n * 86400));
            }
            // J284b: bỏ chữ "mới" — cỡ 15 thì chuỗi đầy đủ rộng 332px, vượt ô 440 (ô chỉ còn 320px
            // tính từ x=120) ⇒ tràn khỏi thẻ. "hết 26/11" vẫn đủ nghĩa, rộng 302px.
            return vietnamese ? ('GIA HẠN NGAY · +' + days + ' ngày nối tiếp · hết ' + this.dayShort(end + days * 86400))
                : ('RENEW NOW · +' + days + ' days');
        }
        return vietnamese ? ('Mua ngay · +' + days + ' ngày') : ('Buy now · +' + days + ' days');
    },
    // Đang trong cửa sổ gia hạn (bấm mua là mua được, không bị server từ chối)?
    canRenew: function(id, player, now) {
        if (id === 3102 || !this.cardField(id)) return true;
        var end = this.cardEnd(id, player);
        if (!(end * 1000 > now)) return true;                       // hết hạn/chưa có ⇒ mua được
        return (end * 1000 - now) <= this.renewDays(player) * 86400000;
    },
    // Lời từ chối của client = ĐÚNG câu server trả (wallet.cardLeftMsg) ⇒ bấm sớm chỉ hiện toast.
    cardDenyText: function(id, player, now, vietnamese) {
        if (!vietnamese) return 'Too early to renew';
        var end = this.cardEnd(id, player), n = this.renewDays(player);
        var left = Math.max(0, end * 1000 - now);
        return 'Thẻ còn ' + Math.ceil(left / 86400000) + ' ngày (hết ' + this.dayTime(end) + '). Còn ≤ ' + n +
            ' ngày mới gia hạn được — từ ' + this.dayTime(end - n * 86400);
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
            for (var slot = 1; slot <= 4; slot++) {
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
        // J334: thẻ có quà nhận ngay là VẬT PHẨM (goods_drop type 1/15) → thêm vào dòng "Nhận ngay".
        var extra = '', all = card && config.goodsDropAll ? (config.goodsDropAll[good.id] || []) : [];
        for (var e = 0; e < all.length; e++) {
            var it = Number(all[e].type) === 1 || Number(all[e].type) === 15 ? config.item[all[e].target_id] : null;
            if (it && Number(all[e].amount) > 0)
                extra += ' + ' + this.number(all[e].amount) + ' ' + it.name;
        }
        return {name: name, price: '$' + (Number(good.price) / 100).toFixed(2), baseDiamond: base,
            firstBonus: bonus, card: card,
            immediate: (vietnamese ? 'Nhận ngay: ' : 'Receive: ') + this.number(base) + ' KC' +
                (bonus ? (vietnamese ? ' + lần đầu ' : ' + first purchase ') + this.number(bonus) + ' KC' : '') + extra,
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
        if (id == 3106) ShopBillingDisplay.registerArt(); // J337: ảnh thẻ 3106 nằm ngoài atlas pay.png
        // J396: gói chỉ có trong ghi đè admin (vd 3009 $200) không có ảnh trong atlas pay ⇒ '#pay_3009.png' thiếu
        // frame (native: sprite null ⇒ văng). Không có frame thì dùng ảnh gói KC gần giá nhất (3003, 25.000 KC).
        if (!cc.spriteFrameCache.getSpriteFrame('pay_' + id + '.png')) id = cc.spriteFrameCache.getSpriteFrame('pay_3003.png') ? 3003 : 3001;
        NumUnit.initImage(60, itemBg.height / 2, '#pay_' + id + '.png', this);
        var title = NumUnit.initImage(120, 90, resPlist.pay_title_floor, this, 0, 0);
        NumUnit.initLabel(title.x + 10, title.y, this, 20, display ? display.name : good.name, null, null, 220, 28, 0, 0);
        NumUnit.initLabel(itemBg.width - Cache.languageConfig.ShopStoneItemRender_priceDx, title.y,
            this, Cache.languageConfig.ShopStoneItemRender_priceSize,
            display ? display.price : '$' + (Number(good.price) / 100).toFixed(2), gameColor.gold, null, 0, 0, 1);
        this._vietnamese = vietnamese;
        if (display) {
            this.txt_more = NumUnit.initLabel(title.x, 59, this, 16, display.immediate, null, null, 335, 24, 0, 0.5);
            if (display.card) {
                // J284b: chữ to hơn cho người dùng đọc được (hạn thẻ 15px · cửa sổ gia hạn 15px ·
                // quà/ngày 13px). Cao 17px mỗi dòng × 3 dòng = 51px, ô thẻ cao 136px nên dòng "Mỗi ngày"
                // hạ xuống y=8 (đáy 0,5) để không đè dòng gia hạn y=24 (đỉnh 32,5 = đáy dòng hạn thẻ).
                this.txt_card = NumUnit.initLabel(title.x, 41, this, 15, '', gameColor.gold2, null, 335, 18, 0, 0.5);
                this.txt_renew = NumUnit.initLabel(title.x, 24, this, 15, '', cc.color(160, 160, 160), null, 335, 18, 0, 0.5);
                this.txt_intro = NumUnit.initLabel(title.x, 8, this, 13, display.daily, null, null, 335, 16, 0, 0.5);
            } else {
                // J284: gói KC — "Mỗi ngày mua 1 lần · reset 5h sáng" hoặc đồng hồ "Mua lại sau HH:MM:SS".
                this.txt_rule = NumUnit.initLabel(title.x, 41, this, 15, '', cc.color(180, 180, 180), null, 335, 18, 0, 0.5);
                this.txt_intro = NumUnit.initLabel(title.x, 24, this, 13, display.daily, null, null, 335, 18, 0, 0.5);
            }
            this.tickTimers();
            this.schedule(this.tickTimers, 1);
        }
    },

    // Gói KC này đã mua trong NGÀY hiện tại chưa — server gửi kèm danh sách (cards.rechargeKeys).
    boughtToday: function() {
        var id = this._good ? Number(this._good.id) : 0;
        var list = gamePlayer.wallet_goods_today;
        if (!list || !list.length) return false;
        for (var i = 0; i < list.length; i++) if (Number(list[i]) === id) return true;
        return false;
    },

    // J284: đồng hồ mỗi giây. CHỈ vẽ lại chuỗi từ dữ liệu server gửi; mốc reset là giây tuyệt đối
    // (WALLET_RESET_AT) nên đếm ngược luôn khớp server, không tự đoán 5h.
    tickTimers: function() {
        var id = this._good ? this._good.id : 0;
        var now = Cache.getServerTime();
        if (this.txt_card) {
            this.txt_card.setString(ShopBillingDisplay.cardStatus(id, gamePlayer, now, this._vietnamese));
            this.txt_renew.setString(ShopBillingDisplay.cardRenewLine(id, gamePlayer, now, this._vietnamese));
            this.txt_renew.setColor(ShopBillingDisplay.canRenew(id, gamePlayer, now) ?
                gameColor.gold2 : cc.color(160, 160, 160));
            return;
        }
        if (!this.txt_rule) return;
        if (this.boughtToday()) {
            var left = ShopBillingDisplay.resetAtMs(gamePlayer) - now;
            if (left > 0) {
                this.txt_rule.setColor(gameColor.orange);
                this.txt_rule.setString(this._vietnamese ?
                    'Đã mua hôm nay · Mua lại sau ' + ShopBillingDisplay.hms(left) :
                    'Bought today · again in ' + ShopBillingDisplay.hms(left));
            } else {
                this.txt_rule.setColor(cc.color(180, 180, 180));
                this.txt_rule.setString(this._vietnamese ?
                    'Mỗi ngày mua ' + ShopBillingDisplay.goodsPerDay(gamePlayer) + ' lần · reset ' +
                    ShopBillingDisplay.resetHour(gamePlayer) + 'h sáng' : 'Once per day');
                // Vừa qua mốc reset: xin dữ liệu mới đúng 1 lần (không tự cho mua lại).
                if (!this._askedReset) {
                    this._askedReset = true;
                    if (this._owner && this._owner.requestWalletInfo) this._owner.requestWalletInfo();
                }
            }
        } else {
            this.txt_rule.setColor(cc.color(180, 180, 180));
            this.txt_rule.setString(this._vietnamese ?
                'Mỗi ngày mua ' + ShopBillingDisplay.goodsPerDay(gamePlayer) + ' lần · reset ' +
                ShopBillingDisplay.resetHour(gamePlayer) + 'h sáng' : 'Once per day');
        }
    },

    onExit: function() {
        this.unschedule(this.tickTimers);
        this._super();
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
        // J284: thẻ NGÀY còn > N ngày ⇒ chưa tới cửa sổ gia hạn: hiện ĐÚNG câu server sẽ trả, không gửi lệnh.
        if (ShopBillingDisplay.cardField(this._good.id) &&
            !ShopBillingDisplay.canRenew(this._good.id, gamePlayer, Cache.getServerTime()))
        {
            NumUnit.prompts(ShopBillingDisplay.cardDenyText(this._good.id, gamePlayer,
                Cache.getServerTime(), this._vietnamese));
            return;
        }
        // J284: gói KC mua 1 lần/ngày — đã mua hôm nay thì chỉ hiện toast đếm ngược, không gửi lệnh.
        if (this.txt_rule && this.boughtToday())
        {
            var leftMs = ShopBillingDisplay.resetAtMs(gamePlayer) - Cache.getServerTime();
            NumUnit.prompts(this._vietnamese ?
                'Đã mua hôm nay · Mua lại sau ' + ShopBillingDisplay.hms(leftMs) : 'Bought today');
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
