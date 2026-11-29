/**
 * Created by Administrator on 2014/7/30.
 *
 * "世界聊天界面"
 */
// #144: người chơi vừa bị chặn (ChatHeroPopup → AddBlack) — bỏ ngay các dòng của họ khỏi danh sách
// ĐANG hiện. Chỉ sửa danh sách trong bộ nhớ; lịch sử server đã lọc theo danh sách đen.
var ChatFilter = {
    dropPlayer : function (arr, playerId) {
        var id = Number(playerId);
        if (!arr || !id) return arr;
        var out = [];
        for (var i = 0; i < arr.length; i++) {
            if (Number(arr[i] && arr[i].player_id) !== id) out.push(arr[i]);
        }
        return out;
    },
    listen : function (view) {
        EventDispatcher.shared().addListener("ChatBlackAdded", function (cmd, data) {
            view.dropChatOfPlayer(data && data.length ? data[0] : 0);
        }, view);
    }
};

var ChatWorldView = cc.Layer.extend({

    _targe : null,
    _freeNum : null,
    _inputTxt : null,
    _freeTxt : null,
    _chat_arr : null,

    _scrollView : null,
    _scroll_W : null,
    _scroll_H : null,
    _itemH : 102,
    _all_content_height : null,
    _asked : false,

    ctor : function (targe) {
        this._super();

        this._targe = targe;
        ChatFilter.listen(this);   // #144

        // 获取每日信息
        EventDispatcher.shared().addListener(SVRCMD.DailyGet, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.DailyGet);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            if(ConfigGlobalVar.WORLD_CHAT_FREE_COUNT > 0)
                this._freeNum = ConfigGlobalVar.WORLD_CHAT_FREE_COUNT - data.data.value;
            this._scroll_W = 710;
            this._scroll_H = 420;
            this.init_bg();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.DailyGet, ["WORLD_CHAT_COUNT"]);
    },

    init_bg : function() {
        // Thanh nhập ở ĐÁY (y = -248)
        NumUnit.initImage(0, -248, ChatRes.chat_panel, this);

        // Ô nhập nội dung
        this._inputTxt = cc.EditBox.create(cc.size(390, 48), cc.Scale9Sprite.createWithSpriteFrameName("chat_text_frame.png", cc.rect(15, 15, 10, 10)));
        this._inputTxt.x = -135;
        this._inputTxt.y = -248;
        this._inputTxt.setDelegate(this);
        this._inputTxt.setMaxLength(46);
        this.addChild(this._inputTxt, 1);
        this._inputTxt.setFont(font.font_name, 30);
        this._inputTxt.setFontColor(cc.color.BLACK);

        if(ConfigGlobalVar.WORLD_CHAT_FREE_COUNT > 0)
        {
            var free_floor = NumUnit.initImage(this._inputTxt.x + this._inputTxt.width/2 + 65, this._inputTxt.y, ChatRes.chat_name_floor, this, 1);
            var freeString = cc.formatStr(LANSTR.ChatWorldView_free, this._freeNum);
            this._freeTxt = NumUnit.initLabel(free_floor.width/2, free_floor.height/2, free_floor, 24, freeString, gameColor.gold);
        }

        // Nút Gửi ở đáy
        var send_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.toSend, this);
        send_btn.setPosition(265, this._inputTxt.y);
        NumUnit.initLabelYellow(send_btn.width/2, send_btn.height/2, send_btn, 28, LANSTR.ChatPrivateView_send);
        var menu = cc.Menu.create(send_btn);
        menu.setPosition(0, 0);
        this.addChild(menu, 1);

        // Hỏi lịch sử NGAY khi khung chat dựng xong: trước đây chỉ ChatView.getChatViewData() (điều kiện
        // `_isChangeTablt`) và callback sau hoạt ảnh của MainScene gửi ChatMessage, nên mở tab Thế giới
        // KHÔNG gửi lệnh nào (mock không nhận `ChatMessage`), `_chat_arr` ở lại null ⇒ danh sách trống
        // dù server có tin. Tin mới vẫn hiện vì đi qua listener push `Chat`.
        this.getChatWorldData();
    },

    getChatWorldData : function() {
        if (this._asked) return;    // mỗi khung chỉ hỏi MỘT lần (ChatView/MainScene có thể gọi thêm)
        this._asked = true;
        // 获取聊天信息
        EventDispatcher.shared().addListener(SVRCMD.ChatMessage, function(cmd, data) {
            //EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ChatMessage);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            this._chat_arr = data.data.chats;
            if(data.data.chats.length > 0){
                this.showContent();
            }
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ChatMessage, [ChatConst.TYPE_WORLD]);

        // 监听聊天信息及时更新
        var _this = this;
        EventDispatcher.shared().addListener(SVRCMD.Chat, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            if(!data.data)
                return;

            if(data.data.chat.send_to != 0) // 0 世界聊天信息；-1 公会聊天信息； 其他则为私聊对象id
                return;

            // 更新聊天内容
            _this._chat_arr.unshift(data.data.chat);
            _this.showContent();
//            _this._inputTxt.setString("");
        }, Delgate.delgate_WorldChat);
    },

    // #144: bỏ dòng của người vừa bị chặn khỏi danh sách đang hiện.
    dropChatOfPlayer : function (playerId) {
        if (!this._chat_arr) return;
        this._chat_arr = ChatFilter.dropPlayer(this._chat_arr, playerId);
        this.showContent();
    },

    // 显示聊天信息
    showContent : function() {

        if(this._scrollView) {
            this._scrollView.removeFromParent();
            this._scrollView = null;
        }

        var len = this._chat_arr.length;
        if(len > 30)
            len = 30;

        var items = [];
        var total_height = 0;
        for(var i = 0; i < len; i++)
        {
            var chatData = this._chat_arr[i];
var item = new ChatContentItemRender(chatData, this._targe);
            items.push(item);
            total_height += item.height;
        }

        if(total_height < this._scroll_H)
            total_height = this._scroll_H;

        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._scrollView.setSize(cc.size(this._scroll_W, this._scroll_H));
        this._scrollView.setInnerContainerSize(cc.size(this._scroll_W, total_height));
        this._scrollView.setPosition(cc.p(-355, -205));

        var currentY = total_height;
        for(var j = 0; j < items.length; j++)
        {
            var curItem = items[j];
            curItem.x = this._scrollView.width / 2;
            curItem.y = currentY - curItem.height / 2;
            currentY -= curItem.height;
            this._scrollView.addChild(curItem);
        }

        this.addChild(this._scrollView, 2);
    },

    // 发送
    toSend : function() {
        //if(gamePlayer.team_lv < ConfigGlobalVar.CHAT_OPEN_LV) {
        //    var limitString = cc.formatStr(LANSTR.ChatPrivateView_leveldao, ConfigGlobalVar.CHAT_OPEN_LV);
        //    NumUnit.prompts(limitString);
        //    return;
        //}
        if(gamePlayer.team_name == "" || gamePlayer.team_name == null) {
            var target = cc.director.getRunningScene();
            var layer = new CreateRoleView();
            target.addChild(layer);
            return;
        }

//        if(cc.sys.isNative) {
            if (this._inputTxt.getString() == "") {
                NumUnit.prompts(LANSTR.ChatPrivateView_notnull);
                return;
            }
//        } else {
//            if(this._inputTxt.getString().length == 0) {
//                NumUnit.prompts(LANSTR.ChatPrivateView_notnull);
//                return;
//            }
//        }

        // 购买聊天次数
        if(this._freeNum <= 0 && ConfigGlobalVar.WORLD_CHAT_FREE_COUNT > 0)
        {
            var _this = this;
            NumUnit.confirm(LANSTR.ChatWorldView_buywordchatcount, function(){
                EventDispatcher.shared().addListener(SVRCMD.BuyWorldChatCount, function(cmd, data) {
                    EventDispatcher.shared().removeListenerByDelgate(_this, SVRCMD.BuyWorldChatCount);
                    Loading.remove();
                    var errorcode = pkgReader.getPkgError(data);
                    if (errorcode) {
                        return;
                    }
                    _this._freeNum = 10;
                    var freeString = cc.formatStr(LANSTR.ChatWorldView_free, _this._freeNum);
                    _this._freeTxt.setString(freeString);
                }, _this);

                Loading.add();
                Netty.shared().sendPackage(SVRCMD.BuyWorldChatCount, []);
            });

            return;
        }

        EventDispatcher.shared().addListener(SVRCMD.Chat, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Chat);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            this._inputTxt.setString("");

            if(ConfigGlobalVar.WORLD_CHAT_FREE_COUNT > 0)
            {
                EventDispatcher.shared().addListener(SVRCMD.DailyGet, function(cmd, data) {
                    EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.DailyGet);
                    var errorcode = pkgReader.getPkgError(data);
                    if (errorcode) {
                        return;
                    }
                    this._freeNum = ConfigGlobalVar.WORLD_CHAT_FREE_COUNT - data.data.value;
                    var freeString = cc.formatStr(LANSTR.ChatWorldView_free, this._freeNum);
                    this._freeTxt.setString(freeString);
                }, this);
                Netty.shared().sendPackage(SVRCMD.DailyGet, ["WORLD_CHAT_COUNT"]);
            }

        }, this);

        Loading.add();
        var chatLog = this._inputTxt.getString();
        chatLog = NumUnit.replaceEmojiCharacter(chatLog);
        Netty.shared().sendPackage(SVRCMD.Chat, [ChatConst.TYPE_WORLD, "", 0, chatLog, 0]);
    },

    onExit : function () {
        this._chat_arr = null;
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_WorldChat);
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});

// Shared cross-server channel; refresh while visible, without affecting local chat events.
var ChatLsvView = cc.Layer.extend({
    _scrollView: null,
    ctor: function(targe) {
        this._super();
        this._targe = targe;
        this._scroll_W = 710; this._scroll_H = 420; this._chat_arr = [];
        this._lastContent = null;
        ChatFilter.listen(this);   // #144
        ChatSocietyView.prototype.init_bg.call(this);
        this._inputTxt.setMaxLength(120);
        EventDispatcher.shared().addListener("LsvChatHistory", function(cmd, packet) {
            if (pkgReader.getPkgError(packet)) return;
            var rows = packet.data && packet.data.chats ? packet.data.chats : [];
            // J434b: đang hiện tab Liên SV ⇒ đã xem tới tin mới nhất (đăng nhập lại không chấm đỏ tin này nữa).
            var newest = 0;
            for (var i = 0; i < rows.length; i++) newest = Math.max(newest, Number(rows[i] && rows[i].create_time) || 0);
            if (newest && typeof gameArmy !== "undefined" && gameArmy.updateLsvReadTime) gameArmy.updateLsvReadTime(newest);
            var content = JSON.stringify(rows);
            if (content !== this._lastContent) {
                this._lastContent = content; this._chat_arr = rows;
                ChatSocietyView.prototype.showContent.call(this);
            }
        }, this);
        EventDispatcher.shared().addListener("LsvChatSend", function(cmd, packet) {
            this._sending = false;
            if (pkgReader.getPkgError(packet)) return;
            this._inputTxt.setString(""); this.refreshLsv();
        }, this);
        MainSceneLayer.lsvViewing = true; MainSceneLayer.lsvUnread = false;   // J434b
        // J434: có tin Liên SV mới ⇒ tải lại ngay thay vì chờ nhịp 2 s; nhiều tin sát nhau gộp một lần hỏi.
        EventDispatcher.shared().addListener("LsvChatNew", function(cmd, packet) {
            if (this._lsvPending) return;
            this._lsvPending = true;
            this.scheduleOnce(function() { this._lsvPending = false; this.refreshLsv(); }, 0.3);
        }, this);
        this.refreshLsv(); this.schedule(this.refreshLsv, 2);
    },
    // #144: bỏ dòng của người vừa bị chặn khỏi kênh Liên SV đang hiện.
    dropChatOfPlayer : function (playerId) {
        if (!this._chat_arr) return;
        this._chat_arr = ChatFilter.dropPlayer(this._chat_arr, playerId);
        this._lastContent = null;
        ChatSocietyView.prototype.showContent.call(this);
    },
    refreshLsv: function() {
        if (Netty.shared().isConnected()) Netty.shared().sendPackage("LsvChatHistory", []);
    },
    toSend: function() {
        if (this._sending) return;
        var text = this._inputTxt.getString();
        if (!text || !text.replace(/\s/g, "")) { NumUnit.prompts("Nhập nội dung chat LSV"); return; }
        this._sending = true;
        this.scheduleOnce(function() { this._sending = false; }, 10);
        Netty.shared().sendPackage("LsvChatSend", [NumUnit.replaceEmojiCharacter(text), 0]);
    },
    onExit: function() {
        MainSceneLayer.lsvViewing = false;   // J434b
        this.unscheduleAllCallbacks();
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});
