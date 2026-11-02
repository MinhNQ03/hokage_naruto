/**
 * Created by Administrator on 2014/8/1.
 *
 * "公会聊天"界面
 */

var ChatSocietyView = cc.Layer.extend({

    _targe : null,
    _inputTxt : null,
    _chat_arr : null,

    _scrollView : null,
    _scroll_W : null,
    _scroll_H : null,
    _itemH : 102,

    ctor : function(targe) {
        this._super();

        this._targe = targe;
        ChatFilter.listen(this);   // #144

        this._scroll_W = 710;
        this._scroll_H = 420;
        this.init_bg();
    },

    init_bg : function() {
        // Thanh nhập ở ĐÁY (y = -248)
        NumUnit.initImage(0, -248, ChatRes.chat_panel, this);

        // Ô nhập nội dung
        this._inputTxt = cc.EditBox.create(cc.size(490, 48), cc.Scale9Sprite.createWithSpriteFrameName("chat_text_frame.png", cc.rect(15, 15, 10, 10)));
        this._inputTxt.x = -85;
        this._inputTxt.y = -248;
        this._inputTxt.setDelegate(this);
        this._inputTxt.setMaxLength(46);
        this.addChild(this._inputTxt, 1);
        this._inputTxt.setFont(font.font_name, 30);
        this._inputTxt.setFontColor(cc.color.BLACK);

        // Nút Gửi ở đáy
        var send_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.toSend, this);
        send_btn.setPosition(265, this._inputTxt.y);
        NumUnit.initLabelYellow(send_btn.width/2, send_btn.height/2, send_btn, 28, LANSTR.ChatPrivateView_send);
        var menu = cc.Menu.create(send_btn);
        menu.setPosition(0, 0);
        this.addChild(menu, 1);
    },

    getChatSocietyData : function() {
        // 获取聊天信息
        EventDispatcher.shared().addListener(SVRCMD.ChatMessage, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ChatMessage);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            this._chat_arr = data.data.chats;
            this.showContent();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ChatMessage, [ChatConst.TYPE_SOCIETY]);

        // 监听聊天信息及时更新
        var _this = this;
        EventDispatcher.shared().addListener(SVRCMD.Chat, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            if(!data.data)
                return;

            if(data.data.chat.send_to != -1) // 0 世界聊天信息；-1 公会聊天信息； 其他则为私聊对象id
                return;

            // 更新聊天内容
            _this._chat_arr.unshift(data.data.chat);
            _this.showContent();
//            _this._inputTxt.setString("");
        }, Delgate.delgate_SocietyChat);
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
        //if (gamePlayer.team_lv < ConfigGlobalVar.CHAT_OPEN_LV) {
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

        EventDispatcher.shared().addListener(SVRCMD.Chat, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Chat);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

//            var obj = {};
////            var myDate = new Date();
//            obj.create_time = parseInt(Cache.getServerTime()/1000);
//            obj.fight_record_id = 0;
//            obj.group_name = "";
//            obj.msg = this._inputTxt.getString();
//            obj.player_id = gamePlayer.id;
//            obj.player_lv = gamePlayer.team_lv;
//            obj.player_name = gamePlayer.team_name;
////            obj.send_to = MainSceneLayer.chatPrivateId;
////            obj.send_to_name = MainSceneLayer.chatPrivateName;
//
//            // 更新聊天内容
//            this._chat_arr.unshift(obj);
//            this.showContent();
            this._inputTxt.setString("");
        }, this);

        Loading.add();
        var chatLog = this._inputTxt.getString();
        chatLog = NumUnit.replaceEmojiCharacter(chatLog);
        Netty.shared().sendPackage(SVRCMD.Chat, [ChatConst.TYPE_SOCIETY, "", 0, chatLog, 0])
    },

    onExit : function () {
        this._chat_arr = null;
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_SocietyChat);
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});