/**
 * Created by Administrator on 2014/9/22.
 */

// J133 (người dùng chốt 10/11): đếm số lần mở mục quà trong MỘT phiên chơi. Khai báo cấp module nên
// app khởi động lại là về 0 — KHÔNG lưu localStorage. Lần mở ĐẦU ⇒ quà VIP theo cấp hiện tại; lần
// thứ 2 trở đi ⇒ quà nạp đầu (FIRST_RECHARGE_ID). Đã nhận quà nạp đầu ⇒ luôn quà VIP.
var _giftOpenCount = 0;

var GiftView = BaseLayer.extend({

    _bg:null,
    btn_get:null,
    _title:null,
    _txt_recharge:null,     // 首次充值 || 充值至
    _txt_anyMoney:null,     // img 任何金额 || vip 5 10 15
    _txt_num:null,          // 钱数
    _txt_get:null,          // 领取礼包
    item_bg:null,           // 所有奖励
    _tier:5,                // bậc quà VIP đang hiện (server trả, không tự suy)
    _tier_state:0,          // 0 = chưa đủ VIP, 1 = nhận được, 2 = đã nhận
    _is_first:true,         // màn đang hiện là quà nạp đầu (nút Nhận gửi ReceiveFirstRecharge)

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
        // J123: quà VIP KHÔNG tự suy bậc — hỏi server bằng `VipGiftInfo` (recharge_gifts.vipGiftState).
        // J133 (người dùng chốt 10/11), trong MỘT phiên chơi:
        //  · đã nhận quà nạp đầu ⇒ LUÔN quà VIP (hết bậc ⇒ server trả state 2 "Đã nhận");
        //  · lần mở ĐẦU ⇒ quà VIP, nhưng server báo không bậc nào nhận được (vip < 5 / đã nhận hết)
        //    ⇒ rơi về quà nạp đầu (xem loadVipGift);
        //  · lần mở thứ 2 trở đi ⇒ quà nạp đầu (rương FIRST_RECHARGE_ID).
        var firstOpen = _giftOpenCount === 0;
        _giftOpenCount++;
        if(gamePlayer.had_recharge_gift != 0) {
            this.loadVipGift();
        } else if(firstOpen) {
            // Không tự đoán bậc: hỏi server, không nhận được bậc nào thì hiện quà nạp đầu.
            this._fallbackFirst = true;
            this.loadVipGift();
        } else {
            this.showFirstGift();
        }
    },

    // Quà nạp đầu (rương ConfigGlobalVar.FIRST_RECHARGE_ID): lần mở thứ 2 trong phiên + lần mở đầu
    // khi không có bậc VIP nào nhận được.
    showFirstGift:function() {
        this._is_first = true;
        this.initGift(ConfigGlobalVar.FIRST_RECHARGE_ID);
    },

    initGift:function(ids) {
        var bg = this._bg;
        this.item_bg.removeAllChildren();

        var reward = Config.box_drop[ids];
        // J154: admin đặt bảng quà nạp đầu riêng (server_state 'uiConfig'.first_gift) ⇒ vẽ ĐÚNG các dòng
        // đó thay cho rương config. Mảng cũng chạy được vòng for-in bên dưới; server cũ/chưa nạp cấu
        // hình (Cache.uiConfig trống) ⇒ giữ nguyên đường cũ.
        var custom = Cache.uiConfig && Cache.uiConfig.first_gift;
        if (ids == ConfigGlobalVar.FIRST_RECHARGE_ID && custom && custom.length) reward = custom;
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

    // Hỏi server bậc quà VIP đang hiện + trạng thái từng bậc. Máy cũ (client cũ) không gửi lệnh này.
    loadVipGift:function() {
        var fallbackFirst = this._fallbackFirst === true;
        this._fallbackFirst = false;
        EventDispatcher.shared().addListener(SVRCMD.VipGiftInfo, function(cmd, data) {
            Loading.remove();
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.VipGiftInfo);
            if (pkgReader.getPkgError(data)) {
                // Server cũ chưa có lệnh: hiện bậc 5 khoá như bản trước, không đoán bậc khác.
                this.updateGift({tier:5, state:0});
                return;
            }
            var info = data.data || {};
            // J133: lần mở ĐẦU trong phiên mà không có bậc VIP nào nhận được (vip < 5 hoặc đã nhận
            // hết bậc) ⇒ hiện quà nạp đầu, đúng như lần mở thứ 2.
            if (fallbackFirst && Number(info.state) !== 1) {
                this.showFirstGift();
                return;
            }
            this.updateGift(info);
        }, this);
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.VipGiftInfo, []);
    },

    // 更新礼包 — bậc + trạng thái do server quyết (recharge_gifts.js vipGiftState):
    // bậc lớn nhất trong [5,9,11,13] ≤ vip hiện tại mà CHƯA nhận (state 1); đã nhận hết bậc ≤ vip ⇒
    // hiện bậc hiện tại state 2 ("Đã nhận"); vip < 5 ⇒ bậc 5 khoá (state 0, nút Nhận báo 16001 như cũ).
    updateGift:function(info) {
        this._is_first = false; // J133b: màn đang hiện quà VIP ⇒ nút Nhận gửi ReceiveVipGiftBag
        info = info || {};
        var tier = Number(info.tier) || 5;
        var state = Number(info.state);
        this._tier = tier;
        this._tier_state = state;

        this._txt_recharge.setString(LANSTR.GiftView_reachargeto);
        this._title.setSpriteFrame("libao_panel_title_v" + tier + ".png");
        this._txt_anyMoney.setSpriteFrame("VIP_" + tier + ".png");
        this._txt_num.setString(Cache.languageConfig["GiftView_vip" + tier + "Num"]);
        // state 1 = nhận được ⇒ bật nút. state 0 (chưa đủ VIP) vẫn bấm được để server/client báo mã
        // 16001 như bản cũ; state 2 = đã nhận ⇒ tắt nút, nhãn "Đã nhận".
        this.setGetState(state === 1 || state === 0, state === 2);
        this.initGift(info.box || ConfigGlobalVar["VIP_" + tier + "_BOX"]);
    },

    // Nút "Nhận quà": bật theo trạng thái server; đã nhận ⇒ tắt + nhãn "Đã nhận" (LANSTR không có chuỗi riêng cho nút, dùng error_40004 "Đã nhận thưởng").
    setGetState:function(enabled, claimed) {
        this.btn_get.setEnabled(enabled);
        this._txt_get.setString(claimed ? LANSTR.error_40004 : LANSTR.GiftView_get.replace(/\[f\d*\]([\s\S]*?)\[\/f\]/g, "$1"));
        this._txt_get.setColor(claimed ? cc.color.GRAY : gameColor.btn_yellow);
    },

    toget:function() {
        // J133: theo MÀN ĐANG HIỆN, không theo cờ had_recharge_gift — lần mở đầu trong phiên có thể
        // hiện quà VIP dù quà nạp đầu chưa nhận.
        if(this._is_first)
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
            // J123: bậc lấy từ server (this._tier), không tự chọn VIP_5 như trước.
            var vip = Number(this._tier) || 0;
            if(this._tier_state !== 1) {
                NumUnit.prompts(this._tier_state === 2 ? LANSTR.error_14003 : LANSTR.error_16001);
                return ;
            }

            // 领VIP礼包
            EventDispatcher.shared().addListener(SVRCMD.ReceiveVipGiftBag, function(cmd, data) {
                Loading.remove();
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ReceiveVipGiftBag);
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode) {
                    return;
                }
                NumUnit.prompts(LANSTR.GiftView_receive);
                // Cờ chỉ để icon quà ở MainScene/DropMenu đọc như cũ; bậc kế tiếp HỎI LẠI server.
                gamePlayer["had_vip" + vip + "_gift"] = 1;
                this.loadVipGift();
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