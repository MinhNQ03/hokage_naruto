/**
 * Created by Administrator on 2014/10/16.
 */

ccui.Layout.extend = cc.Class.extend;

var MineralNotesItem = ccui.Layout.extend({

    _data:null,
    _targe : null,
    _isMove:false,

    ctor:function(data) {
        this._super();

        this._data = data;
        this.initBg();
    },

    initBg:function() {
        var bg = NumUnit.initButtonUI(resPlist.pvp_panel, resPlist.pvp_panel, this.seeNotes, this);
        bg.anchorX = bg.anchorY = 0;
        bg.setPosition(0,0);
        this.addChild(bg);
        this.setSize(cc.size(bg.width, bg.height));

        if(this._data.is_win == 1) {
            NumUnit.initImage(60, bg.height/2, resPlist.pvp_icon_win, this);
        } else {
            NumUnit.initImage(60, bg.height/2, resPlist.pvp_icon_lose, this);
        }

        // 头像
        var icon = NumUnit.initImageTwo(190, bg.height/2, gamePlayer.getIcon(this._data.foe_icon), gamePlayer.getFrame(this._data.foe_icon), this);
        icon.setScale(0.75);

        var name_floor = NumUnit.initImage(310, 70, resPlist.rank_name_floor, this, 0, 0);
        var txt_name = NumUnit.initLabel(name_floor.width/2, name_floor.height/2, name_floor, 24, this._data.foe_name);
        var img_level = NumUnit.initImage(name_floor.x, name_floor.y, resPlist.lv_iron_floor, this);
        var txt_level = NumUnit.initLabel(img_level.x + 20, img_level.y, this, 24, this._data.foe_lv, cc.color.BLACK);

        var str = "";
        if(this._data.type == MineralData.HOLD_CUN)
            str = this._data.time_gap + "  " + LANSTR.Mineral_atkyoucun;
        else if(this._data.type == MineralData.HOLD_GANG)
            str = this._data.time_gap + "  " + LANSTR.Mineral_atkyougang;
        else
            str = this._data.time_gap + "  " + LANSTR.Mineral_atkyoulin;

        var txt_time = NumUnit.initLabel(img_level.x - img_level.width/2, 20, this, 26, str, null, null, 0,0,0);
    },

    seeNotes:function() {
        this._data.loadTeams();
        var show = new ShowPlunderTeam(this._data);
        cc.director.getRunningScene().addChild(show, 2);

//        EventDispatcher.shared().addListener(SVRCMD.PlunderHistoryInfo, function (cmd, data) {
//            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlunderHistoryInfo);
//            Loading.remove();
//            var errorcode = pkgReader.getPkgError(data);
//            if (errorcode) {
//                return;
//            }
//
//        }, this);
//
//        Loading.add();
//        Netty.shared().sendPackage(SVRCMD.PlunderHistoryInfo, [this._data.treasure_id]);
    }
});