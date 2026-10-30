/**
 * Created by Administrator on 2014/7/31.
 *
 * "私聊窗口ItemRender"
 */
ccui.Layout.extend = cc.Class.extend;

var ChatPrivateContentItemRender = ccui.Layout.extend({

    _targe : null,
    _obj : null,
    _name : null,

    ctor : function (obj, targe) {
        this._super();
        this.setSize(cc.size(700, 100));

        this._obj = obj;
        this._targe = targe;
        this.init_bg();
        this.init_content();
    },

    init_bg : function () {
        if (!this._obj || this._obj.send_to == 0 || this._obj.send_to == -1) {
            this.setVisible(false);
            return;
        }

        var line = NumUnit.initImage(0, -this.height/2, ChatRes.chat_line, this, 1);
        line.scaleX = this.width/line.width;

        if(this._obj.send_to != gamePlayer.id)  // 私聊别人 (Mình gửi cho người khác)
        {
            var sendToTxt = NumUnit.initLabel(-this.width/2 + 30, 30, this, 20, LANSTR.ChatPrivateContentItemRender_sendToTxt, gameColor.gold, null, 0, 0, 0, 0.5);
            var toNameStr = this._obj.send_to_name || (this._obj.send_to ? ("ID: " + this._obj.send_to) : "");
            this._name = NumUnit.initLabel(sendToTxt.x + sendToTxt.width + 10, sendToTxt.y, this, 22, toNameStr, gameColor.gold, null, 0, 0, 0, 0.5);

            var myDate = new Date(this._obj.create_time*1000);
            var h = myDate.getHours();
            var m = myDate.getMinutes();
            var show_time = (h > 9 ? h : ("0" + h)) + ":" + (m > 9 ? m : ("0" + m));
            var timeTxt = NumUnit.initLabel(this.width/2 - 100, sendToTxt.y, this, 22, show_time, gameColor.gold, null, 0, 0, 0, 0.5);
        }
        else    // 别人私聊自己 (Người khác gửi cho mình)
        {
            var icon_id = this._obj.player_icon > 0 ? this._obj.player_icon : 1010020;
            var headImg = NumUnit.initImage(-this.width/2 + 50, 0, gamePlayer.getIcon(icon_id), this);
            headImg.scale = 0.6;

            var frame = gamePlayer.getFrame(icon_id);
            var btn = NumUnit.initButtonUI(frame, frame, this.heroMessagePopup, this);
            btn.setPosition(headImg.x, headImg.y);
            this.addChild(btn);
            btn.setScale(0.6);

            var level_floor = NumUnit.initImage(headImg.x + 36, headImg.y - 22, UiRes.team_level, this, 1);
            level_floor.setScale(0.8);
            var level = NumUnit.initLabel(level_floor.width/2, level_floor.height/2, level_floor, 20, this._obj.player_lv);
            this._name = NumUnit.initLabel(level_floor.x + 30, headImg.y + 30, this, 22, this._obj.player_name || LANSTR.nonameteam, gameColor.gold, null, 0, 0, 0, 0.5);

            var speaktoTxt = NumUnit.initLabel(this._name.x + this._name.width + 10, headImg.y + 30, this, 20, LANSTR.ChatPrivateContentItemRender_speaktoTxt, gameColor.gold, null, 0, 0, 0, 0.5);

            var myDate = new Date(this._obj.create_time*1000);
            var h = myDate.getHours();
            var m = myDate.getMinutes();
            var show_time = (h > 9 ? h : ("0" + h)) + ":" + (m > 9 ? m : ("0" + m));
            var timeTxt = NumUnit.initLabel(this.width/2 - 100, this._name.y, this, 22, show_time, gameColor.gold, null, 0, 0, 0, 0.5);
        }
    },

    init_content : function() {
        if (!this._obj || !this._name) return;
        if(this._obj.fight_record_id == 0)  // 纯聊天信息
        {
            var msg = NumUnit.initLabel(this._name.x, this._name.y - 25, this, 22, this._obj.msg || "", cc.color.WHITE, null, 530, 0, 0, 1);
            ChatConst.applyVipTextEffect(msg, this._obj);
        }
    },

    heroMessagePopup : function(){
        if(this._obj.player_id == gamePlayer.id)
            return;

        EventDispatcher.shared().addListener(SVRCMD.GetPlayerInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetPlayerInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }
            var layer = new ChatHeroPopup(this._obj, data.data);
            this._targe.addChild(layer, 30);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GetPlayerInfo, [this._obj.player_id]);
    }
});