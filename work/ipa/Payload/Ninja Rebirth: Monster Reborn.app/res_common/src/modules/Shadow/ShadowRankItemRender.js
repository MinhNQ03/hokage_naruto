/**
 * Created by Administrator on 2014/12/9.
 */
ccui.Layout.extend = cc.Class.extend;

var ShadowRankItemRender = ccui.Layout.extend({

    _data : null,

    ctor : function (data) {
        this._super();

        this._data = data;

        var bg = null;

        if(this._data.rank <= 3) {
            bg = NumUnit.initButtonUI("#pvp_panel_" + this._data.rank + ".png", "#pvp_panel_" + this._data.rank + ".png", this.onShow, this);
            NumUnit.initImage(70, bg.height/2, resPlist.rank_floor, bg);
            NumUnit.initImage(70, bg.height/2, "#pvp_win_" + this._data.rank + ".png", bg);
        } else {
            bg = NumUnit.initButtonUI(resPlist.pvp_panel, resPlist.pvp_panel, this.onShow, this);
            NumUnit.initLabelBMF(70, 75, bg, 30, this._data.rank, font.font_rank_fnt);
        }
        bg.anchorX = bg.anchorY = 0;
        bg.setPosition(0,0);
        this.addChild(bg);
        this.setSize(cc.size(bg.width, bg.height));

        // 头像
        var icon = NumUnit.initImageTwo(190, bg.height/2, gamePlayer.getIcon(this._data.icon), gamePlayer.getFrame(this._data.icon), bg);
        icon.setScale(0.75);

        var name_floor = NumUnit.initImage(320, bg.height/2, resPlist.rank_name_floor, bg, 0, 0);
        var player_name = this._data.player_name;
        if(player_name == "")
            player_name = LANSTR.nonameteam;
        var txt_name = NumUnit.initLabel(name_floor.width/2, name_floor.height/2, name_floor, 24, player_name);
        var img_level = NumUnit.initImage(name_floor.x, name_floor.y, resPlist.lv_iron_floor, bg);
        var txt_level = NumUnit.initLabel(img_level.x + 20, img_level.y, bg, 24, this._data.player_lv, cc.color.BLACK);

    },

    onShow:function() {
        EventDispatcher.shared().addListener(SVRCMD.PlayerDarkArenaInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerDarkArenaInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            var detial = new ShadowFoeDetial(data.data, this._data);
            cc.director.getRunningScene().addChild(detial, 2);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.PlayerDarkArenaInfo, [this._data.fighter_id]);
    }
});