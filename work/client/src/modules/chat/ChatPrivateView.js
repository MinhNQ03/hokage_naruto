/**
 * Created by Administrator on 2014/7/30.
 *
 * "私聊界面"
 */
var ChatPrivateView = cc.Layer.extend({

    _targe : null,
    _blackListArr : [],
    _scroll_W : null,
    _scroll_H : null,
    _itemH : 102,
    _person : null,     // 私聊对象
    _inputTxt : null,
    _inputNameTxt : null,
    _chat_arr : [],
    _scrollView : null,
    _all_content_height : null,

    ctor : function(targe, blackListArr) {
        this._super();
        this._targe = targe;
        this._blackListArr = blackListArr;

        this._scroll_W = 710;
        this._scroll_H = 390;
        this.init_bg();
    },

    init_bg : function() {
        // Khung nhập ở ĐÁY (y = -235)
        var chat_panel = cc.Scale9Sprite.createWithSpriteFrameName("chat_panel.png", cc.rect(30, 20, 650, 40));
        chat_panel.width = 714;
        chat_panel.height = 120;
        chat_panel.anchorX = chat_panel.anchorY = 0.5;
        chat_panel.setPosition(0, -235);
        this.addChild(chat_panel);

        // Nhãn phải nằm GỌN bên trái ô nhập: trước đây width = 0 + anchor 0.5 (mặc định) nên chữ được
        // căn GIỮA tại x = -330 (mép khung) ⇒ nửa nhãn "Nhập đối tượng chat"/"Nhập nội dung" tràn ra
        // ngoài khung và bị ô nhập đè lên. Cho width + anchorX = 0 để chữ căn trái, xuống dòng trong khung.
        var name = NumUnit.initLabelWithStrParser(-330, -205, this, LANSTR.ChatPrivateView_name, null, cc.color.WHITE, null, 160, 40, 0);
        var content = NumUnit.initLabelWithStrParser(-330, -252, this, LANSTR.ChatPrivateView_content, null, cc.color.WHITE, null, 160, 40, 0);
        name.setLocalZOrder(1);
        content.setLocalZOrder(1);

        // Ô nhập đối tượng私聊
        this._inputNameTxt = cc.EditBox.create(cc.size(380, 42), cc.Scale9Sprite.createWithSpriteFrameName("chat_text_frame.png", cc.rect(15, 15, 10, 10)));
        this._inputNameTxt.x = 0;
        this._inputNameTxt.width = 300;
        this._inputNameTxt.y = -205;
        this._inputNameTxt.setDelegate(this);
        this._inputNameTxt.setMaxLength(18);
        this.addChild(this._inputNameTxt, 1);
        this._inputNameTxt.setFont(font.font_name, 26);
        this._inputNameTxt.setFontColor(cc.color.BLACK);
        this._inputNameTxt.setString(MainSceneLayer.chatPrivateName);

        // Ô nhập nội dung
        this._inputTxt = cc.EditBox.create(cc.size(380, 42), cc.Scale9Sprite.createWithSpriteFrameName("chat_text_frame.png", cc.rect(15, 15, 10, 10)));
        this._inputTxt.x = 0;
        this._inputTxt.width = 300;
        this._inputTxt.y = -252;
        this._inputTxt.setDelegate(this);
        this._inputTxt.setMaxLength(46);
        this.addChild(this._inputTxt, 1);
        this._inputTxt.setFont(font.font_name, 26);
        this._inputTxt.setFontColor(cc.color.BLACK);

        // Nút Gửi ở đáy
        var send_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.toSend, this);
        send_btn.setPosition(255, -252);
        NumUnit.initLabelYellow(send_btn.width/2, send_btn.height/2, send_btn, 24, LANSTR.ChatPrivateView_send);
        var menu = cc.Menu.create(send_btn);
        menu.setPosition(0, 0);
        this.addChild(menu, 1);

        var _this = this;
        EventDispatcher.shared().addListener(EventConst.uptatePrivateName, function(cmd, data) {
            _this._inputNameTxt.setString(MainSceneLayer.chatPrivateName);
        }, this);
    },

    getChatPrivateData : function () {
        // 获取聊天信息
        EventDispatcher.shared().addListener(SVRCMD.ChatMessage, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ChatMessage);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            var rawChats = (data.data && data.data.chats) ? data.data.chats : [];
            this._chat_arr = [];
            for (var i = 0; i < rawChats.length; i++) {
                var c = rawChats[i];
                if (c && c.send_to > 0) {
                    this._chat_arr.push(c);
                }
            }

            if(this._chat_arr.length > 0)
            {
                // 把最后一条私聊内容的时间存在本地
                var create_time = this._chat_arr[0].create_time;
                EventDispatcher.shared().dispatchEvent(EventConst.privateCreateTiem, [create_time]);
            }

            this.showContent();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ChatMessage, [ChatConst.TYPE_PRIVATE]);

        // 监听聊天信息及时更新
        var _this = this;
        EventDispatcher.shared().addListener(SVRCMD.Chat, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            if(!data.data || !data.data.chat)
                return;

            if(data.data.chat.send_to == 0 || data.data.chat.send_to == -1) // 0 世界聊天信息；-1 公会聊天信息； 其他则为私聊对象id
                return;

            // Bỏ qua tin nhắn do chính mình gửi vì đã được unshift trong toSend
            if(data.data.chat.player_id == gamePlayer.id)
                return;

            // 更新聊天内容
            _this._chat_arr.unshift(data.data.chat);
            _this.showContent();
//            _this._inputTxt.setString("");

        }, Delgate.delgate_PrivateChat);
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
        this._all_content_height = this._itemH * len;
        if(this._all_content_height < this._scroll_H)
            this._all_content_height = this._scroll_H;

        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._scrollView.setSize(cc.size(this._scroll_W, this._scroll_H));
        this._scrollView.setInnerContainerSize(cc.size(this._scroll_W, this._all_content_height));
        this._scrollView.setPosition(cc.p(-355, -170));

        for(var i = 0; i < len; i++)
        {
            var item = new ChatPrivateContentItemRender(this._chat_arr[i], this._targe);
            item.x = this._scrollView.width/2;
            item.y = this._all_content_height    - this._itemH/2 - this._itemH * i;
            this._scrollView.addChild(item);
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
            if (this._inputNameTxt.getString() == "") {
                NumUnit.prompts(LANSTR.ChatPrivateView_namenull);
                return;
            }
//        } else {
//            if(this._inputTxt.getString().length == 0) {
//                NumUnit.prompts(LANSTR.ChatPrivateView_notnull);
//                return;
//            }
//            if(this._inputNameTxt.getString().length == 0) {
//                NumUnit.prompts(LANSTR.ChatPrivateView_namenull);
//                return;
//            }
//        }

        for(var i = 0; i < this._blackListArr.length; i++) {
            if(MainSceneLayer.chatPrivateId == this._blackListArr[i].player_id) {
                NumUnit.prompts(LANSTR.ChatPrivateView_notsend);
                return;
            }
        }

        var _this = this;

        EventDispatcher.shared().addListener(SVRCMD.GetPlayerId, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetPlayerId);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                Loading.remove();
                return;
            }

            MainSceneLayer.chatPrivateId = data.data.playerId;
            MainSceneLayer.chatPrivateName = this._inputNameTxt.getString();

            EventDispatcher.shared().addListener(SVRCMD.Chat, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Chat);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode) {
                    return;
                }

                // Render the saved message returned by the authenticated server.
                var obj = data.data && data.data.chat;
                if (!obj || obj.player_id !== gamePlayer.id) return;

                // 更新聊天内容
                _this._chat_arr.unshift(obj);
                _this.showContent();
                _this._inputTxt.setString("");
                // 记录发言的时间
                var chat_time = Cache.getServerTime()/1000;
                EventDispatcher.shared().dispatchEvent(EventConst.privateCreateTiem, [chat_time]);
            }, this);

            var chatLog = this._inputTxt.getString();
            chatLog = NumUnit.replaceEmojiCharacter(chatLog);
            Netty.shared().sendPackage(SVRCMD.Chat, [ChatConst.TYPE_PRIVATE, MainSceneLayer.chatPrivateName, MainSceneLayer.chatPrivateId, chatLog, 0]);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GetPlayerId, [this._inputNameTxt.getString()]);
    },

    onExit : function () {
        this._chat_arr = null;
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_PrivateChat);
        this._super();
    }
})