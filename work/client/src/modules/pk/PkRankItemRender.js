/**
 * Created by Administrator on 2014/7/4.
 */

ccui.Layout.extend = cc.Class.extend;

var PkRankItemRender = ccui.Layout.extend({

    _targe:null,
    _data:null,

    ctor: function (targe, data) {
        this._super();

        this._targe = targe;
        this._data = data;

        var bg = null;

        if(data.rank <= 3) {
            bg = NumUnit.initButtonUI("#pvp_panel_" + data.rank + ".png", "#pvp_panel_" + data.rank + ".png", this.onShow, this);
            NumUnit.initImage(70, bg.height/2, resPlist.rank_floor, bg);
            NumUnit.initImage(70, bg.height/2, "#pvp_win_" + data.rank + ".png", bg);
        } else {
            bg = NumUnit.initButtonUI(resPlist.pvp_panel, resPlist.pvp_panel, this.onShow, this);
            NumUnit.initLabelBMF(70, 75, bg, 30, data.rank, font.font_rank_fnt);
        }
        bg.anchorX = bg.anchorY = 0;
        bg.setPosition(0,0);
        this.addChild(bg);
        this.setSize(cc.size(bg.width, bg.height));

        // 头像
        var icon = NumUnit.initImageTwo(190, bg.height/2, gamePlayer.getIcon(data.icon), gamePlayer.getFrame(data.icon), bg);
        icon.setScale(0.75);

        var name_floor = NumUnit.initImage(320, bg.height/2, resPlist.rank_name_floor, bg, 0, 0);
        var player_name = data.player_name;
        if(player_name == "")
            player_name = LANSTR.nonameteam;
        var txt_name = NumUnit.initLabel(name_floor.width/2, name_floor.height/2, name_floor, 24, player_name);
        var img_level = NumUnit.initImage(name_floor.x, name_floor.y, resPlist.lv_iron_floor, bg);
        var txt_level = NumUnit.initLabel(img_level.x + 20, img_level.y, bg, 24, data.player_lv, cc.color.BLACK);
    },

    onShow:function() {
        // J131: dòng BXH Đấu Trường Giới Hạn gửi kèm `info_cmd` (LimitedArenaPlayerInfo) ⇒ mở chi tiết
        // bằng đúng lệnh của chế độ đó; Đấu trường thường không có `info_cmd` ⇒ giữ nguyên PlayerArenaInfo.
        var cmd = (this._data && this._data.info_cmd) || SVRCMD.PlayerArenaInfo;
        EventDispatcher.shared().addListener(cmd, function(c, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, cmd);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            this._data.updateDefHeros(data.data["def_heros"]);
            this._data.fight_value = data.data.fight_value;
            this._data.win_count = data.data.win_count;

            var detial = new PkFoeDetial(this._data);
            cc.director.getRunningScene().addChild(detial, 2);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(cmd, [this._data.fighter_id]);
    }
});