/**
 * Created by Administrator on 2014/12/9.
 */
ccui.Layout.extend = cc.Class.extend;

var CrossBossRankItemRender = ccui.Layout.extend({

    _data : null,

    ctor : function (data, lv) {
        this._super();

        this._data = data;
        this.lv = lv

        var bg = null;

        if(this._data.rank <= 3) {
            bg = NumUnit.initButtonUI("#pvp_panel_" + this._data.rank + ".png", "#pvp_panel_" + this._data.rank + ".png", this.onShow, this);
            NumUnit.initImage(70, bg.height/2, resPlist.rank_floor, this);
            NumUnit.initImage(70, bg.height/2, "#pvp_win_" + this._data.rank + ".png", this);
        } else {
            bg = NumUnit.initButtonUI(resPlist.pvp_panel, resPlist.pvp_panel, this.onShow, this);
            NumUnit.initLabelBMF(70, 75, this, 30, this._data.rank, font.font_rank_fnt);
        }
        bg.anchorX = bg.anchorY = 0;

        bg.scaleX = 0.8
        bg.setPosition(0,0);
        this.addChild(bg);
        this.setSize(cc.size(bg.width * 0.8, bg.height));


        // 头僝
        var icon = NumUnit.initImageTwo(190, bg.height/2, gamePlayer.getIcon(this._data.icon), gamePlayer.getFrame(this._data.icon), this);
        icon.setScale(0.75);

        //var name_floor = NumUnit.initImage(320, bg.height/2, resPlist.rank_name_floor, this, 0, 0);
        var player_name = this._data.player_name;
        if(player_name == "")
            player_name = LANSTR.nonameteam;

        var txt_name = NumUnit.initLabel(320, bg.height/2 + 20, this, 24, player_name);
        var txt_server = NumUnit.initLabel(680, txt_name.y, this, 24, "S" + this._data.server_id, cc.color.WHITE, null, null, null, 1, 0.5);
        var img_level = NumUnit.initImage(320, bg.height/2 - 20, resPlist.lv_iron_floor, this);
        var txt_level = NumUnit.initLabel(img_level.x + 20, img_level.y, this, 24, this._data.player_lv, cc.color.BLACK);
        var txt_guild = NumUnit.initLabel(680, img_level.y, this, 24, this._data.group_name || "", cc.color.WHITE, null, null, null, 1, 0.5);
        NumUnit.initLabel(505, img_level.y+20, this, 40, this._data.total_damage, cc.color.RED, null, null, null, 0.5, 0.5);
    },

    onShow:function() {
        // EventDispatcher.shared().addListener(SVRCMD.CrossPlayerArenaInfo, function(cmd, data) {
        //     EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossPlayerArenaInfo);
        //     Loading.remove();
        //     var errorcode = pkgReader.getPkgError(data);
        //     if (errorcode) {
        //         return;
        //     }

        //     var detial = new CrossPKFoeDetial(data.data, this._data);
        //     cc.director.getRunningScene().addChild(detial, 2);
        // }, this);

        // Loading.add();
        // Netty.shared().sendPackage(SVRCMD.CrossPlayerArenaInfo, [this.lv, this._data.server_id, this._data.fighter_id]);
    }
});
