/**
 * Created by Administrator on 2014/7/31.
 */
var ChatShareDescribePopup = BaseLayer.extend({

    _data : null,
    _inputTxt : null,
    _title : null,

    ctor : function (data) {
        this._super();
        this._data = data;

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 500, 300, this, 2);

        var share = NumUnit.initLabel(bg.x - bg.width/2 + 50, bg.y + bg.height/2 - 50, this, 24, LANSTR.ChatShareDescribePopup_share);
        var atk_name = this._data.atk_name;
        var def_name = this._data.def_name;
        if(atk_name == "")
            atk_name = LANSTR.nonameteam;
        if(def_name == "")
            def_name = LANSTR.nonameteam;
        this._title = NumUnit.initLabel(bg.x, share.y - 40, this, 24, "[" + atk_name + " VS " + def_name + "]", gameColor.gold);


        // 输入框
        this._inputTxt = cc.EditBox.create(cc.size(250, 50), cc.Scale9Sprite.createWithSpriteFrameName("chat_text_frame.png", cc.rect(15, 15, 10, 10)));
        this._inputTxt.x = bg.x;
        this._inputTxt.y = bg.y;
        this._inputTxt.setDelegate(this);
        this._inputTxt.setMaxLength(24);
        this.addChild(this._inputTxt);
        this._inputTxt.setFont(font.font_name, 30);
        this._inputTxt.setFontColor(cc.color.BLACK);

        var cancel_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onClose, this);
        cancel_btn.setPosition(bg.x - 80, bg.y - 90);
        NumUnit.initLabelYellow(cancel_btn.width/2, cancel_btn.height/2, cancel_btn, 24, LANSTR.ChatShareDescribePopup_cancel);

        var sure_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onShare, this);
        sure_btn.setPosition(bg.x + 80, cancel_btn.y);
        NumUnit.initLabelYellow(sure_btn.width/2, sure_btn.height/2, sure_btn, 24, LANSTR.ChatShareDescribePopup_sure);

        var menu = cc.Menu.create(cancel_btn, sure_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);
    },

    onShare : function() {

        if(gamePlayer.team_lv < ConfigGlobalVar.CHAT_OPEN_LV) {
            var limitString = cc.formatStr(LANSTR.ChatShareDescribePopup_leveldaonengchat, ConfigGlobalVar.CHAT_OPEN_LV);
            NumUnit.prompts(limitString);
            return;
        }

        EventDispatcher.shared().addListener(SVRCMD.DailyGet, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.DailyGet);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            var count = data.data["value"];
            var chatFreeNum = ConfigGlobalVar.WORLD_CHAT_FREE_COUNT - count;

            if(chatFreeNum <= 0 && ConfigGlobalVar.WORLD_CHAT_FREE_COUNT > 0)    // 没有世界聊天次数
            {
                var _this = this;
                NumUnit.confirm(LANSTR.ChatShareDescribePopup_bugchatcount, function(){
                    EventDispatcher.shared().addListener(SVRCMD.BuyWorldChatCount, function(cmd, data) {
                        EventDispatcher.shared().removeListenerByDelgate(_this, SVRCMD.BuyWorldChatCount);
                        Loading.remove();
                        var errorcode = pkgReader.getPkgError(data);
                        if (errorcode) {
                            return;
                        }
                    }, _this);

                    Loading.add();
                    Netty.shared().sendPackage(SVRCMD.BuyWorldChatCount, []);
                });
                this.onClose();
            }
            else
            {
                var chatLog = this._inputTxt.getString();
                chatLog = NumUnit.replaceEmojiCharacter(chatLog);

                var obj = {};
                obj.titl = this._title.getString();
                obj.msg = chatLog;
                obj.type = ChatConst.VIEDO_TYPE_PK;   // 0为pk战斗录像，1为公会战类型
                if(!obj.msg)
                    obj.msg = "";
                var json = JSON.stringify(obj);

                EventDispatcher.shared().addListener(SVRCMD.Chat, function(cmd, data){
                    EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Chat);
                    Loading.remove();
                    var errorcode = pkgReader.getPkgError(data);
                    if(errorcode) {
                        return;
                    }

                    NumUnit.prompts(LANSTR.ChatShareDescribePopup_sharesucceed);
                    this.onClose();
                }, this);

                Loading.add();
                Netty.shared().sendPackage(SVRCMD.Chat, [ChatConst.TYPE_WORLD, "", 0, json, this._data.id]);
            }
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.DailyGet, ["WORLD_CHAT_COUNT"]);
    }
});