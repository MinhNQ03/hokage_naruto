/**
 * Created by Administrator on 2014/12/9.
 */
ccui.Layout.extend = cc.Class.extend;

var ShadowNotesItemRender = ccui.Layout.extend({

    _data : null,

    ctor : function (data) {
        this._super();

        this._data = data;
        this.initBg();
    },

    initBg : function() {
        var bg = NumUnit.initImage(0,0,resPlist.pvp_panel, this, 0,0,0);
        this.setSize(cc.size(bg.width, bg.height));

        // 0为战斗未计算，1胜利，2失败
        var is_win = null;
        if(this._data.atk_id == gamePlayer.id){
            if(this._data.is_atk_win_1 == 1 && this._data.is_atk_win_2 == 1)
                is_win = 1;
            else if(this._data.is_atk_win_1 == 2 && this._data.is_atk_win_2 == 2)
                is_win = 2;
            else
                is_win = this._data.is_atk_win_3;
        } else {
            if(this._data.is_atk_win_1 == 1 && this._data.is_atk_win_2 == 1)
                is_win = 2;
            else if(this._data.is_atk_win_1 == 2 && this._data.is_atk_win_2 == 2)
                is_win = 1;
            else{
                if(this._data.is_atk_win_3 == 1)
                    is_win = 2;
                else
                    is_win = 1;
            }
        }

        if(is_win == 1) {
            NumUnit.initImage(55, bg.height/2, resPlist.pvp_icon_win, this);
            if(this._data.rank_change > 0) {
                var img_up = NumUnit.initImage(120, 65, resPlist.pvp_icon_up, this);
                NumUnit.initLabel(img_up.x+3, img_up.y - 42, this, 26, this._data.rank_change, gameColor.gold);
            }
        } else {
            NumUnit.initImage(55, bg.height/2, resPlist.pvp_icon_lose, this);
            //if(is_win == 2 && this._data.def_id == gamePlayer.id) {
            if(this._data.rank_change != 0) {
                var img_down = NumUnit.initImage(120, 65, resPlist.pvp_icon_down, this);
                NumUnit.initLabel(img_down.x+3, img_down.y - 42, this, 26, this._data.rank_change, gameColor.gold);
            }
        }

        // 头像
        var iconId = this._data.atk_id == gamePlayer.id ? this._data.def_icon : this._data.atk_icon
        var icon = NumUnit.initImageTwo(210, bg.height/2, gamePlayer.getIcon(iconId), gamePlayer.getFrame(iconId), this);
        icon.setScale(0.75);

        var name_floor = NumUnit.initImage(320, 70, resPlist.rank_name_floor, this, 0, 0);
        var foe_name = "";
        if(this._data.atk_id == gamePlayer.id)
            foe_name = this._data.def_name;
        else
            foe_name = this._data.atk_name;
        if(foe_name == "")
            foe_name = LANSTR.nonameteam;
        var txt_name = NumUnit.initLabel(name_floor.width/2, name_floor.height/2, name_floor, 24, foe_name);
        var img_level = NumUnit.initImage(name_floor.x, name_floor.y, resPlist.lv_iron_floor, this);
        var level = this._data.atk_id == gamePlayer.id ? this._data.def_lv : this._data.atk_lv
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
        var layer = new NotesView(this._data);
        cc.director.getRunningScene().addChild(layer, 2);
    }
});