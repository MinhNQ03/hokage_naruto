/**
 * Created by Administrator on 2014/12/10.
 */

var CrossChallengeItemRender = cc.Layer.extend({

    _obj : null,
    _myDataInfo : null,

    ctor : function(obj, myDataInfo) {
        this._super();
        this._obj = obj;
        this._myDataInfo = myDataInfo;

        if(!this._obj || !this._myDataInfo)
            return;

        this.init_bg();
    },

    init_bg : function() {
        var bg = NumUnit.initImage(0, 0, resPlist.pvp_foe_floor, this);
        this.setContentSize(cc.size(bg.width, bg.height));

        var foe_head = NumUnit.initImage(bg.width/2, bg.height - 65, gamePlayer.getIcon(this._obj.icon), bg);
        foe_head.scale = 0.75;
        var frame = gamePlayer.getFrame(this._obj.icon);
        var foe_frame = NumUnit.initButtonUI(frame, frame, this.onDetial, this);
        foe_frame.setPosition(foe_head.x, foe_head.y);
        foe_frame.tag = this._obj.fighter_id;
        foe_frame.scale = 0.75;
        bg.addChild(foe_frame);

        var name = this._obj.player_name;
        if(name.length <= 0)
            name = LANSTR.nonameteam;
        var foe_name = NumUnit.initLabel(foe_head.x, foe_head.y - 85, bg, 26, name);
        var level_floor = NumUnit.initImage(foe_head.x + 45, foe_head.y - 27, UiRes.team_level, bg, 1);
        var foe_level = NumUnit.initLabel(level_floor.width/2, level_floor.height/2, level_floor, 20, this._obj.player_lv);
        var img_rank = NumUnit.initImage(20, 140, resPlist.txt_rank, bg, 0,0);
        var img_power = NumUnit.initImage(img_rank.x, img_rank.y-35, resPlist.txt_fight_count, bg, 0,0);
        var foe_rank = NumUnit.initLabel(130, img_rank.y, bg, 26, this._obj.rank, null, null, 0,0,0);
        var foe_power = NumUnit.initLabel(foe_rank.x, foe_rank.y - 35, bg, 26, this._obj.fight_value, null, null, 0,0,0);
        var foe_btn = NumUnit.initButtonUI(UiRes.button_small_up, UiRes.button_small_down, this.onPk, this);
        foe_btn.setPosition(foe_head.x, 45);
        bg.addChild(foe_btn);
        NumUnit.initLabelYellow(foe_btn.x, foe_btn.y, bg, Cache.languageConfig.PkFoeItemRender_challengeSize, LANSTR.PkFoeItemRender_tiaozhan);
    },

    // 挑战
    onPk:function() {
        cc.log("去挑战布阵");
        EventDispatcher.shared().addListener(SVRCMD.CrossPlayerDarkArenaInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossPlayerDarkArenaInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            var layer = new CrossShadowEmbattleView(data.data, this._obj.rank, this._myDataInfo);
            cc.director.getRunningScene().addChild(layer, 2);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.CrossPlayerDarkArenaInfo, [this._myDataInfo.arena_lv, this._obj.server_id, this._obj.fighter_id]);
    },

    // 敌方详细
    onDetial:function() {
        EventDispatcher.shared().addListener(SVRCMD.CrossPlayerDarkArenaInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossPlayerDarkArenaInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            var detial = new CrossShadowFoeDetial(data.data, this._obj);
            cc.director.getRunningScene().addChild(detial, 2);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.CrossPlayerDarkArenaInfo, [this._myDataInfo.arena_lv, this._obj.server_id, this._obj.fighter_id]);
    }
});
