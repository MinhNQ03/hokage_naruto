/**
 * Created by Administrator on 2014/7/30.
 *
 * "聊天界面-英雄弹窗"
 */
var ChatHeroPopup = BaseLayer.extend({

    _obj : null,
    _info : null,   // 玩家信息(目前只有公会名)

    ctor : function (obj, info) {
        this._super();

        this._obj = obj;
        this._info = info;
        this.init_bg();
    },

    init_bg : function() {
        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 540, 320, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 12, bg.y + bg.height/2 - 12, this, this.onClose);

        var icon_id = this._obj["player_icon"] > 0 ? this._obj["player_icon"] : 10010;

        // Avatar + Khung gọn gàng không che mặt
        var headImg = NumUnit.initImageTwo(bg.x - bg.width/2 + 80, bg.y + 55, gamePlayer.getIcon(icon_id), gamePlayer.getFrame(icon_id), this, 0, 0.5, 0.5, 0.7);
        headImg.setScale(0.7);

        // Thứ tự chuẩn: Avatar + Tên -> Bang / Danh hiệu -> Chỉ số -> Nút thao tác cùng 1 hàng
        var player_name = this._obj.player_name;
        if(player_name == "")
            player_name = LANSTR.nonameteam;
        var name = NumUnit.initLabel(headImg.x + 65, headImg.y + 25, this, 24, player_name, gameColor.gold, null, 0, 0, 0, 0.5);

        // Badge Level & VIP
        var lvText = "Lv." + (this._obj.player_lv || 1);
        var lvBadge = NumUnit.initLabel(name.x + name.width + 12, name.y, this, 18, lvText, cc.color(165, 195, 230), null, 0, 0, 0, 0.5);
        if (this._obj.player_vip || this._obj.vip_lv) {
            var vipBadge = NumUnit.initLabel(lvBadge.x + lvBadge.width + 10, name.y, this, 18, "VIP " + (this._obj.player_vip || this._obj.vip_lv), cc.color(255, 215, 0), null, 0, 0, 0, 0.5);
        }

        // Bang hội
        var unionNameString = (this._info && this._info.group_name && this._info.group_name != "") ? cc.formatStr(LANSTR.ChatHeroPopup_laizigonghui, this._info.group_name) : "Chưa gia nhập Bang Hội";
        NumUnit.initLabel(headImg.x + 65, headImg.y - 12, this, 20, unionNameString, cc.color(200, 215, 230), null, 0, 0, 0, 0.5);

        // Đường kẻ chia cắt mảnh
        var sepLine = NumUnit.initImage(bg.x, bg.y - 32, ChatRes.chat_line, this, 1);
        sepLine.scaleX = (bg.width - 60) / sepLine.width;
        sepLine.setColor(cc.color(45, 60, 80));

        // Nút thao tác cùng 1 hàng: Nhắn tin + Chặn
        var private_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toPrivateChat, this);
        private_btn.setPosition(bg.x - 110, bg.y - bg.height/2 + 48);
        NumUnit.initLabelYellow(private_btn.width/2, private_btn.height/2, private_btn, 24, LANSTR.ChatHeroPopup_private);

        var blacklist_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toBlacklist, this);
        blacklist_btn.setPosition(bg.x + 110, private_btn.y);
        NumUnit.initLabelYellow(blacklist_btn.width/2, blacklist_btn.height/2, blacklist_btn, 24, LANSTR.ChatHeroPopup_blacklist);

        var menu = cc.Menu.create(private_btn, blacklist_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);
    },

    // 私聊
    toPrivateChat : function() {
        MainSceneLayer.chatPrivateName = this._obj.player_name;
        MainSceneLayer.chatPrivateId = this._obj.player_id;
        this.onClose();
        // 切换到私聊窗口
        EventDispatcher.shared().dispatchEvent(EventConst.changePrivateChat, []);
        // 更新私聊对象名字
        EventDispatcher.shared().dispatchEvent(EventConst.uptatePrivateName, []);
    },

    // 拉黑
    toBlacklist : function() {
        EventDispatcher.shared().addListener(SVRCMD.AddBlack, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.AddBlack);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }

            NumUnit.prompts(LANSTR.ChatHeroPopup_pingbixinxi);
//            NumUnit.prompts("你已经成功屏蔽该玩家的所有聊天信息");
            // #144: server đã lọc lịch sử, nhưng các khung chat đang mở vẫn giữ danh sách trong BỘ NHỚ
            // (ChatWorldView/ChatSocietyView/ChatLsvView `_chat_arr`) ⇒ tin CŨ của người vừa chặn còn
            // nằm trên màn hình. Báo để chúng bỏ ngay các dòng của người đó.
            EventDispatcher.shared().dispatchEvent("ChatBlackAdded", [this._obj.player_id]);
            this.onClose();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.AddBlack, [this._obj.player_id, this._obj.player_icon, this._obj.player_lv, this._obj.player_name]);
    }
});