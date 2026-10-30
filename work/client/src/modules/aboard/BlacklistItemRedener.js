/**
 * Created by Administrator on 2014/8/13.
 */
ccui.Layout.extend = cc.Class.extend;

var BlacklistItemRedener = ccui.Layout.extend({

    _obj : null,

    ctor : function(obj) {
        this._super();
        this.setSize(cc.size(500, 100));

        this._obj = obj;
        this.init_bg();
    },

    init_bg : function() {
        var bg = NumUnit.initScale9Sprite(0,0, 490, 95, this, 1);

        var icon_id = this._obj["icon"] > 0 ? this._obj["icon"] : 10010;
        var headImg = NumUnit.initImageTwo(-bg.width/2 + 70, bg.y, gamePlayer.getIcon(icon_id),gamePlayer.getFrame(icon_id), this);
        headImg.setScale(0.6);

        var level_floor = NumUnit.initImage(headImg.x + 80, headImg.y, UiRes.team_level, this);
        var level = NumUnit.initLabel(level_floor.width/2, level_floor.height/2, level_floor, 20, this._obj.lv);
        var name = NumUnit.initLabel(level_floor.x + 50, headImg.y, this, 22, this._obj.name, gameColor.gold, null, 0, 0, 0);
        if(this._obj.name == null || this._obj.name == "") {
            name.setString(LANSTR.nonameteam);
        }

        var remove_btn = NumUnit.initButtonUI(UiRes.button_small_up, UiRes.button_small_down, function() {
            this.toRemoveBlacklist();
        }, this);
        remove_btn.setPosition(bg.width/2 - 80, bg.y);
        this.addChild(remove_btn);
        NumUnit.initLabelYellow(remove_btn.x, remove_btn.y, this, 24, LANSTR.BlacklistItemRedener_remove, gameColor.gold);
    },

    toRemoveBlacklist : function(){

        EventDispatcher.shared().addListener(SVRCMD.RemoveFromBlack, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.RemoveFromBlack);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode)
                return;

            NumUnit.prompts(LANSTR.BlacklistItemRedener_removeBlackList);
            EventDispatcher.shared().dispatchEvent(EventConst.updateBlacklist, [this._obj.target_id]);

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.RemoveFromBlack, [this._obj.target_id]);
    }
});