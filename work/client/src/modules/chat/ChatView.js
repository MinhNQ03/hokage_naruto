/**
 * Created by Administrator on 2014/7/29.
 *
 * '聊天主界面'
 */

var ChatView = cc.Layer.extend({

    _targe :null,
    _blackListArr : [],     // 黑名单
    _binUnion : null,
    bg : null,
    _sprite_select : null,
    _sprite_select_txt : null,
    _layer : null,
    _isChangeTablt : false,
    mark_world : null,
    mark_society : null,
    mark_chat : null,
    mark_lsv : null,
    _bmark : false,

    tabName : [],

    ctor : function (targe, blackListArr, binUnion) {
        this._super();
        this._targe = targe;
        this._binUnion = binUnion;

        this.tabName.push(LANSTR.ChatView_tabName01);
        this.tabName.push(LANSTR.ChatView_tabName02);
        this.tabName.push(LANSTR.ChatView_tabName03);
        this.tabName.push(LANSTR.ChatView_tabName04);
        this.tabName.push("Liên SV");
        this.init_bg();

        // 告知服务器 打开聊天界面
        gameGuide.setGuideResult("openChat", 1);

        if(blackListArr)
            this._blackListArr = blackListArr;

        MAINSCENE.currentViewStatus = null;
        this.init_data();
        this.init_touch();
    },

    init_bg : function () {
        this.bg = NumUnit.initPopupBg(0, 0, ChatRes.chat_bg, this);
        this.setContentSize(this.bg.width, this.bg.height);

        // 页签
        var tablt_select = cc.Menu.create();
        for(var i = 0; i < ChatConst.TAB_NUM; i++)
        {
            var btn = new cc.MenuItemImage(ChatRes.tabs_chat_up, ChatRes.tabs_chat_up, this.onTableSelect, this);
            btn.x = this.bg.x - 260 + 130 * i;
            btn.y = this.bg.y + this.bg.height/2 - 43;
            btn.tag = ChatConst.TAB_WORLD + i;
            btn.setScaleX(0.8);
            NumUnit.initLabelBlue(btn.width/2, btn.height/2, btn, 24, this.tabName[i]);
            tablt_select.addChild(btn);
        }
        tablt_select.setPosition(0, 0);
        this.addChild(tablt_select, 1);

        // 选中页签时加一层覆盖其上， kèm dấu gạch sáng luminous chakra
        this._sprite_select = NumUnit.initImage(this.bg.x - 260 + MainSceneLayer.chatSelectTable*130, this.bg.y  + this.bg.height/2 - 43, ChatRes.tabs_chat_down, this, 2);
        this._sprite_select.setScaleX(0.8);
        this._sprite_select_txt = NumUnit.initLabel(this._sprite_select.width/2, this._sprite_select.height/2 + 2, this._sprite_select, 26, this.tabName[MainSceneLayer.chatSelectTable], gameColor.gold);

        // Dấu gạch sáng luminous chakra dưới tab đang chọn
        this._tab_light_bar = NumUnit.initImage(this._sprite_select.width/2, 4, ChatRes.chat_line, this._sprite_select, 3);
        this._tab_light_bar.setScaleX(100 / this._tab_light_bar.width);
        this._tab_light_bar.setScaleY(3 / this._tab_light_bar.height);
        this._tab_light_bar.setColor(cc.color(0, 229, 255));

        // 世界聊天红点
        this.mark_world = NumUnit.initImage(this.bg.x - 260 + 0*130 + 70, this.bg.y + this.bg.height/2 - 30, UiRes.icon_red, null);
        this.addChild(this.mark_world, 3);
        this.mark_world.setVisible(false);

        // 公会聊天红点
        this.mark_society = NumUnit.initImage(this.bg.x - 260 + 1*130 + 70, this.bg.y + this.bg.height/2 - 30, UiRes.icon_red, null);
        this.addChild(this.mark_society, 3);
        this.mark_society.setVisible(false);

        // 私聊标记
        this.mark_chat = NumUnit.initImage(this.bg.x - 260 + 2*130 + 70, this.bg.y + this.bg.height/2 - 30, UiRes.icon_red, null);
        this.addChild(this.mark_chat, 3);
        this.mark_chat.setVisible(false);

        // J434: chấm đỏ tab Liên SV — có tin mới lúc khung chat đóng (MainScene đặt cờ) thì hiện ngay khi mở,
        // trừ khi tab đang chọn chính là Liên SV (đang xem rồi ⇒ xoá cờ).
        this.mark_lsv = NumUnit.initImage(this.bg.x - 260 + ChatConst.TAB_LSV*130 + 70, this.bg.y + this.bg.height/2 - 30, UiRes.icon_red, null);
        this.addChild(this.mark_lsv, 3);
        if (MainSceneLayer.chatSelectTable == ChatConst.TAB_LSV) MainSceneLayer.lsvUnread = false;
        this.mark_lsv.setVisible(!!MainSceneLayer.lsvUnread);

        // 初始化是否有私聊未读信息
        EventDispatcher.shared().addListener(SVRCMD.ChatMessage, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ChatMessage);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            var rawChats = (data.data && data.data.chats) ? data.data.chats : [];
            var unreadChats = [];
            for (var i = 0; i < rawChats.length; i++) {
                var c = rawChats[i];
                if (c && c.send_to == gamePlayer.id && c.player_id != gamePlayer.id) {
                    unreadChats.push(c);
                }
            }
            if(unreadChats.length > 0) {
                if(gameArmy.private_chat_create_time < unreadChats[0].create_time)
                {
                    if(MainSceneLayer.chatSelectTable == ChatConst.TAB_PRIVATE) {
                        EventDispatcher.shared().dispatchEvent(EventConst.updatePrivateMark, [false]);
                        this.mark_chat.setVisible(false);
                    } else {
                        this.mark_chat.setVisible(true);
                    }
                }
            }
        }, this);
        Netty.shared().sendPackage(SVRCMD.ChatMessage, [ChatConst.TYPE_PRIVATE]);

        var _this = this;
        // 监听切换私聊窗口
        EventDispatcher.shared().addListener(EventConst.changePrivateChat, function(cmd, data) {
            _this.toChangeTableSelect(ChatConst.TAB_PRIVATE);
        }, this);

        // 监听聊天红点标记
        EventDispatcher.shared().addListener(SVRCMD.Chat, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            if(data.data && data.data.chat) {
                var chat = data.data.chat;
                if(chat.player_id != gamePlayer.id) {
                    if(chat.send_to == 0) {
                        if(MainSceneLayer.chatSelectTable != ChatConst.TAB_WORLD && _this.mark_world) {
                            _this.mark_world.setVisible(true);
                        }
                    } else if(chat.send_to == -1) {
                        if(MainSceneLayer.chatSelectTable != ChatConst.TAB_SOCIETY && _this.mark_society) {
                            _this.mark_society.setVisible(true);
                        }
                    } else if(chat.send_to == gamePlayer.id) {
                        if(MainSceneLayer.chatSelectTable != ChatConst.TAB_PRIVATE && _this.mark_chat) {
                            _this.mark_chat.setVisible(true);
                            _this._bmark = true;
                        }
                    }
                }
            }
        }, this);

        // J434: tin Liên SV mới khi đang ở tab khác ⇒ chấm đỏ tab Liên SV (đang ở tab Liên SV thì
        // ChatLsvView tự tải lại danh sách).
        EventDispatcher.shared().addListener("LsvChatNew", function(cmd, data) {
            if (pkgReader.getPkgError(data)) return;
            var chat = data.data && data.data.chat;
            if (!chat || chat.player_id == gamePlayer.id) return;
            if (MainSceneLayer.chatSelectTable != ChatConst.TAB_LSV && _this.mark_lsv) {
                _this.mark_lsv.setVisible(true);
                MainSceneLayer.lsvUnread = true;
            }
        }, this);
    },

    // 选择页签
    onTableSelect : function (btn) {
        this.toChangeTableSelect(btn.tag);
    },

    toChangeTableSelect : function(tag) {
        if(tag == ChatConst.TAB_SOCIETY && !this._binUnion) {
            NumUnit.prompts(LANSTR.PkSharePopup_notjoinunion);
            return;
        }
        if(MainSceneLayer.chatSelectTable == tag)
            return;
        if(tag == ChatConst.TAB_WORLD) {
            if(this.mark_world) this.mark_world.setVisible(false);
        } else if(tag == ChatConst.TAB_SOCIETY) {
            if(this.mark_society) this.mark_society.setVisible(false);
        } else if(tag == ChatConst.TAB_PRIVATE) {
            if(this.mark_chat) this.mark_chat.setVisible(false);
            this._bmark = false;
            EventDispatcher.shared().dispatchEvent(EventConst.updatePrivateMark, [this._bmark]);
        } else if(tag == ChatConst.TAB_LSV) {
            if(this.mark_lsv) this.mark_lsv.setVisible(false);
            MainSceneLayer.lsvUnread = false;
        }
        MainSceneLayer.chatSelectTable = tag;
        this._isChangeTablt = true;
        this.init_data();
        this._sprite_select.x = this.bg.x - 260 + MainSceneLayer.chatSelectTable*130;
        this._sprite_select_txt.setString(this.tabName[MainSceneLayer.chatSelectTable]);
        cc.log("切页" + this.tabName[MainSceneLayer.chatSelectTable]);
    },

    init_data : function () {
        if(MainSceneLayer.chatSelectTable == ChatConst.TAB_WORLD)           // 世界聊天
        {
            if(this._layer)
                this.removeChatContent();

            this._layer = new ChatWorldView(this._targe);
            this.addChild(this._layer, 3);

            if(this._isChangeTablt)
                this.getChatViewData();
        }
        else if(MainSceneLayer.chatSelectTable == ChatConst.TAB_SOCIETY)    // 公会聊天
        {
            if(this._layer)
                this.removeChatContent();

            this._layer = new ChatSocietyView(this._targe);
            this.addChild(this._layer, 3);

            if(this._isChangeTablt)
                this.getChatViewData();
        }
        else if(MainSceneLayer.chatSelectTable == ChatConst.TAB_PRIVATE)    // 私聊
        {
            if(this._layer)
                this.removeChatContent();

            this._layer = new ChatPrivateView(this._targe, this._blackListArr);
            this.addChild(this._layer, 3);

            if(this._isChangeTablt)
                this.getChatViewData();
        }
        else if(MainSceneLayer.chatSelectTable == ChatConst.TAB_LSV) {
            if(this._layer) this.removeChatContent();
            this._layer = new ChatLsvView(this._targe);
            this.addChild(this._layer, 3);
        }
        else                                                                // 喊话
        {
            if(this._layer)
                this.removeChatContent();

            this._layer = new ChatShoutView();
            this.addChild(this._layer, 3);
        }
    },

    init_touch : function() {
        var _this = this;
        var onTouch = cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: false, // true 只会触发一个
            onTouchBegan: function (touch, event) {
                var target = event.getCurrentTarget();

                var locationInNode = target.convertToNodeSpace(touch.getLocation());
                var rect = cc.rect(-_this.bg.width/2, -_this.bg.height/2, _this.bg.width, _this.bg.height);

                if (!cc.rectContainsPoint(rect, locationInNode)) {
                    return true;
                }
                return false;
            },
            onTouchEnded: function (touch, event) {
                cc.eventManager.removeListener(onTouch);
                _this._targe.openChatView();
            }
        });

        cc.eventManager.addListener(onTouch, this);
    },

    getChatViewData : function() {
        if(MainSceneLayer.chatSelectTable == ChatConst.TAB_WORLD)
            this._layer.getChatWorldData();
        else if(MainSceneLayer.chatSelectTable == ChatConst.TAB_SOCIETY)
            this._layer.getChatSocietyData();
        else if(MainSceneLayer.chatSelectTable == ChatConst.TAB_PRIVATE)
            this._layer.getChatPrivateData();
    },

    removeChatContent : function() {
        this._layer.removeFromParent(true);
        this._layer = null;
    },

    onExit : function() {
        // 告知服务器 已关掉聊天界面
        gameGuide.setGuideResult("openChat", 0);

        cc.eventManager.removeListeners(this);
        if(this.bg)
            cc.eventManager.removeListeners(this.bg);

        EventDispatcher.shared().removeListener(EventConst.changePrivateChat);
        EventDispatcher.shared().removeListener(EventConst.uptatePrivateName);
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._isChangeTablt = false;
        this._super();
    }
});