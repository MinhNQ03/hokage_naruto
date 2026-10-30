/**
 * Created by Administrator on 2014/7/31.
 *
 * "PK对战记录分享界面"
 */
var PkSharePopup = BaseLayer.extend({

    _data : null,
    _targe : null,

    ctor : function(data, targe) {
        this._super();
        this._data = data;
        this._targe = targe;

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 400, 380, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2-10, bg.y + bg.height/2-10, this, this.onClose);

        var society_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toShareSociety, this);
        society_btn.setPosition(bg.x, bg.y + 95);
        NumUnit.initLabelYellow(society_btn.width/2, society_btn.height/2, society_btn, 22, LANSTR.PkSharePopup_society);

        var world_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toShareWorld, this);
        world_btn.setPosition(bg.x, bg.y);
        NumUnit.initLabelYellow(world_btn.width/2, world_btn.height/2, world_btn, 22, LANSTR.PkSharePopup_world);

        var lsv_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toShareLsv, this);
        lsv_btn.setPosition(bg.x, bg.y - 95);
        NumUnit.initLabelYellow(lsv_btn.width/2, lsv_btn.height/2, lsv_btn, 22, "Liên server");
        var menu = cc.Menu.create(society_btn, world_btn, lsv_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);
    },

    toShareSociety : function() {
        cc.log("分享到公会聊天");
//        return;

        EventDispatcher.shared().addListener(SVRCMD.PlayerGroupInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerGroupInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }

            if(data.data.playerGroup)    // 判断是否在公会
            {
                var layer = new ChatSocietyShareDescribePopup(this._data);
                this._targe.addChild(layer, 10);
                this.onClose();
            }
            else
            {
                NumUnit.prompts(LANSTR.PkSharePopup_notjoinunion);
            }

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.PlayerGroupInfo, []);
    },

    
    toShareLsv: function() {
        if (this._sharingLsv) return;
        this._sharingLsv = true;
        EventDispatcher.shared().addListener("LsvChatSend", function(cmd, packet) {
            EventDispatcher.shared().removeListenerByDelgate(this, "LsvChatSend");
            this._sharingLsv = false;
            if (pkgReader.getPkgError(packet)) return;
            NumUnit.prompts("Đã chia sẻ vào LSV. Replay giữ 3 ngày.");
            this.onClose();
        }, this);
        this.scheduleOnce(function() { this._sharingLsv = false; EventDispatcher.shared().removeListenerByDelgate(this, "LsvChatSend"); }, 10);
        Netty.shared().sendPackage("LsvChatSend", ["", this._data.id]);
    },
    onExit: function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    },

    toShareWorld : function() {
        cc.log("分享到世界聊天");
        var layer = new ChatShareDescribePopup(this._data);
        this._targe.addChild(layer, 10);
        this.onClose();
    }
});