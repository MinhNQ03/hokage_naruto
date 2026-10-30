/**
 * Created by Administrator on 2014/10/20.
 *
 * "公会对战记录分享"弹窗
 */
var WarSharePopup = BaseLayer.extend({

    _obj : null,

    ctor : function(obj) {
        this._super();

        this._obj = obj;

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 400, 300, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2-10, bg.y + bg.height/2-10, this, this.onClose);

        var society_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toShareSociety, this);
        society_btn.setPosition(bg.x, bg.y + 50);
        NumUnit.initLabelYellow(society_btn.width/2, society_btn.height/2, society_btn, 22, LANSTR.PkSharePopup_society);

        var world_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toShareWorld, this);
        world_btn.setPosition(bg.x, bg.y - 50);
        NumUnit.initLabelYellow(world_btn.width/2, world_btn.height/2, world_btn, 22, LANSTR.PkSharePopup_world);

        var menu = cc.Menu.create(society_btn, world_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);
    },

    toShareSociety : function() {
        cc.log("分享到公会聊天");
        EventDispatcher.shared().addListener(SVRCMD.PlayerGroupInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerGroupInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }

            if(data.data.playerGroup)    // 判断是否在公会
            {
                var target = cc.director.getRunningScene();
                var layer = new ChatSocietyShareWarPopup(this._obj);
                target.addChild(layer, 10);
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

    toShareWorld : function() {
        cc.log("分享到世界聊天");
        var target = cc.director.getRunningScene();
        var layer = new ChatShareWarPopup(this._obj);
        target.addChild(layer, 10);
        this.onClose();
    }
});