/**
 * Created by Administrator on 2014/12/9.
 */
ccui.Layout.extend = cc.Class.extend;

var CrossShadowNotesItemRender = ccui.Layout.extend({

    _data : null,

    ctor : function (data) {
        this._super();

        this._data = data;
        this.initBg();
    },

    initBg : function() {
        var bg = NumUnit.initImage(0,0,resPlist.pvp_panel, this, 0,0,0);
        this.setSize(cc.size(bg.width, bg.height));

        var wincount = 0
        var vaildCount = 0
        var teamMax = 7
        for(var i = 1; i <= teamMax; i++)
        {
            if(this._data["is_atk_win_" + i] == 1)
            {
                wincount++
            }

            if(this._data["is_atk_win_" + i] != 3)
            {
                vaildCount++
            }
        }
        var is_win = (wincount >= Math.ceil(vaildCount/2))

        if(!Netty.isHistoryAttacker(this._data))
        {
            is_win = !is_win
        }



        if (this._data.viewer_is_win !== undefined) is_win = Number(this._data.viewer_is_win) === 1;
        var rankChange = this._data.viewer_rank_change !== undefined ? Number(this._data.viewer_rank_change) :
            (Netty.isHistoryAttacker(this._data) ? Number(this._data.rank_change || 0) : -Number(this._data.rank_change || 0));

        if(is_win) {
            NumUnit.initImage(55, bg.height/2, resPlist.pvp_icon_win, this);
            if(rankChange > 0) {
                var img_up = NumUnit.initImage(120, 65, resPlist.pvp_icon_up, this);
                NumUnit.initLabel(img_up.x+3, img_up.y - 42, this, 26, Math.abs(rankChange), gameColor.gold);
            }
        } else {
            NumUnit.initImage(55, bg.height/2, resPlist.pvp_icon_lose, this);
            //if(is_win == 2 && this._data.def_id == gamePlayer.id) {
            if(rankChange < 0) {
                var img_down = NumUnit.initImage(120, 65, resPlist.pvp_icon_down, this);
                NumUnit.initLabel(img_down.x+3, img_down.y - 42, this, 26, Math.abs(rankChange), gameColor.gold);
            }
        }

        // 头像
        var iconId = Netty.isHistoryAttacker(this._data) ? this._data.def_icon : this._data.atk_icon
        var icon = NumUnit.initImageTwo(210, bg.height/2, gamePlayer.getIcon(iconId), gamePlayer.getFrame(iconId), this);
        icon.setScale(0.75);

        var name_floor = NumUnit.initImage(320, 70, resPlist.rank_name_floor, this, 0, 0);
        var foe_name = "";
        if(Netty.isHistoryAttacker(this._data))
            foe_name = this._data.def_name;
        else
            foe_name = this._data.atk_name;
        if(foe_name == "")
            foe_name = LANSTR.nonameteam;
        var txt_name = NumUnit.initLabel(name_floor.width/2, name_floor.height/2, name_floor, 24, foe_name);
        var img_level = NumUnit.initImage(name_floor.x, name_floor.y, resPlist.lv_iron_floor, this);
        var level = Netty.isHistoryAttacker(this._data) ? this._data.def_lv : this._data.atk_lv
        var txt_level = NumUnit.initLabel(img_level.x + 20, img_level.y, this, 24, level, cc.color.BLACK);
        var txt_time = NumUnit.initLabel(img_level.x - img_level.width/2, 20, this, 26, "", null, null, 0,0,0);

        var time_gap = null;
        var gap = (Cache.getServerTime() - this._data.create_time * 1000) / 1000;
        if(gap < 60) {
            time_gap = Math.floor(gap) + LANSTR.secondbefore;
        } else if(gap < 3600) {
            time_gap = Math.floor(gap/60) + LANSTR.minutebefore;
        } else if(gap < 3600*24) {
            time_gap = Math.floor(gap/3600) + LANSTR.hourbefore;
        } else {
            time_gap = LANSTR.onedaybefore;
        }
        txt_time.setString(time_gap);

        // 查看按钮
        var btn_video = NumUnit.initButtonUI(ShadowRes.shadow_check, ShadowRes.shadow_check, this.onVideo, this);
        btn_video.setPosition(820, bg.height/2);
        this.addChild(btn_video);
    },

    onVideo:function() {
        var layer = new CrossNotesView(this._data);
        cc.director.getRunningScene().addChild(layer, 2);
    }
});