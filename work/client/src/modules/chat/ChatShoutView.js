/**
 * Created by Administrator on 2014/11/8.
 *
 * "聊天喊话界面"
 */
var ChatShoutView = cc.Layer.extend({

    _inputTxt : null,
    _stone_price : null,
    _shout_count : null,        // 每天喊话次数

    ctor : function() {
        this._super();

        this.init_bg();
    },

    init_bg : function() {
        // Thanh nhập ở ĐÁY (y = -248)
        NumUnit.initImage(0, -248, ChatRes.chat_panel, this);

        // Ô nhập nội dung
        this._inputTxt = cc.EditBox.create(cc.size(390, 48), cc.Scale9Sprite.createWithSpriteFrameName("chat_text_frame.png", cc.rect(15, 15, 10, 10)));
        this._inputTxt.x = -135;
        this._inputTxt.y = -248;
        this._inputTxt.setDelegate(this);
        this._inputTxt.setMaxLength(50);
        this.addChild(this._inputTxt, 1);
        this._inputTxt.setFont(font.font_name, 30);
        this._inputTxt.setFontColor(cc.color.BLACK);

        var free_floor = NumUnit.initImage(this._inputTxt.x + this._inputTxt.width/2 + 65, this._inputTxt.y, ChatRes.chat_name_floor, this, 1);
        var moneyIcon = NumUnit.initImage(free_floor.width/2 - 20, free_floor.height/2, UiRes.icon_money, free_floor);
        moneyIcon.setScale(0.7);
        this._stone_price = NumUnit.initLabel(free_floor.width/2 + 20, free_floor.height/2, free_floor, 24, "", gameColor.gold);

        // Nút Gửi ở đáy
        var send_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.toSend, this);
        send_btn.setPosition(265, this._inputTxt.y);
        NumUnit.initLabelYellow(send_btn.width/2, send_btn.height/2, send_btn, 28, LANSTR.ChatPrivateView_send);
        var menu = cc.Menu.create(send_btn);
        menu.setPosition(0, 0);
        this.addChild(menu, 1);

        NumUnit.initLabel(0, 50, this, 24, LANSTR.ChatPrivateView_neirongxianshi, null, null, 500);
        // Mốc VIP lấy từ CONFIG `goods2[11001].need_vip_lv` (= 12), không viết cứng trong chữ: câu cũ
        // "VIP1 trở lên có thể sử dụng" trái với điều kiện thật trong toSend (`gamePlayer.vip_lv < 12`)
        // nên người chơi VIP 8 đọc "VIP1 là dùng được" rồi bấm Gửi chỉ nhận toast đòi VIP 12.
        var shoutVip = Number((Config.goods2[ConfigGoods2.ID_SHOUT_BUY][0] || {}).need_vip_lv) || 0;
        NumUnit.initLabel(0, 0, this, 24, shoutVip > 0
            ? "VIP" + shoutVip + " trở lên có thể sử dụng"
            : LANSTR.ChatPrivateView_vip1);

        EventDispatcher.shared().addListener(SVRCMD.DailyGet, function(cmd, data) {
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            var count = data.data["value"];
            this._shout_count = count;
            cc.log(count);

            var good = this._good = Config.goods2[ConfigGoods2.ID_SHOUT_BUY][count + 1];
            if(!good)
                good = Config.goods2[ConfigGoods2.ID_SHOUT_BUY][count];
            this._stone_price.setString(good.price);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.DailyGet, ["PLAYER_GOODS2_COUNT_ID_11001"]);
    },

    toSend : function() {
        if(this._shout_count >= (Config.goods2[ConfigGoods2.ID_SHOUT_BUY].length - 1)) {
            NumUnit.prompts(LANSTR.ChatPrivateView_shoutcount);
            return;
        }

        if (this._inputTxt.getString() == "") {
            NumUnit.prompts(LANSTR.ChatPrivateView_notnull);
            return;
        }

        var needVip = Number((Config.goods2[ConfigGoods2.ID_SHOUT_BUY][0] || {}).need_vip_lv) || 12; // T181: cùng nguồn với dòng chữ "VIPn trở lên"
        if(gamePlayer.vip_lv < needVip) {
            NumUnit.prompts("Cần đạt VIP " + needVip + " để hét loa Thế Giới!");
            return;
        }

        if(gamePlayer.team_name == "" || gamePlayer.team_name == null) {
            var target = cc.director.getRunningScene();
            var layer = new CreateRoleView();
            target.addChild(layer);
            return;
        }

        if(gamePlayer.stone < 50) {
            NumUnit.confirm(LANSTR.ChatPrivateView_ischongzhi, function() {
                var target = cc.director.getRunningScene();
                var shop = new ShopStone();
                target.addChild(shop);
            });
            return;
        }

        EventDispatcher.shared().addListener(SVRCMD.BuyGoods2, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.BuyGoods2);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                Loading.remove();
                return;
            }
            Netty.shared().sendPackage(SVRCMD.SendLatern, [this._inputTxt.getString()]);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.BuyGoods2, [ConfigGoods2.ID_SHOUT_BUY]);

        EventDispatcher.shared().addListener(SVRCMD.SendLatern, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.SendLatern);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            cc.log("喊话");
            this._inputTxt.setString("");
            Loading.add();
            Netty.shared().sendPackage(SVRCMD.DailyGet, ["PLAYER_GOODS2_COUNT_ID_11001"]);
        }, this);
    },

    onExit:function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});