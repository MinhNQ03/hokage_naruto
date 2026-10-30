/**
 * Created by Administrator on 2014/7/7.
 */

var CrossPkFoeItemRender = cc.Layer.extend({

    _par:null,
    _targe:null,
    _data:null,
    _myData:null,

    ctor:function(parent, targe, data, myData) {
        this._super();

        this._par = parent;
        this._targe = targe;
        this._data = data;
        this._myData = myData;

        var bg = NumUnit.initImage(0, 0, resPlist.pvp_foe_floor, this);
        this.setContentSize(cc.size(bg.width, bg.height));

        NumUnit.initLabel(15, bg.height - 25, bg, 26, "S"+data.server_id, null, null, null, null, 0);

        var foe_head = NumUnit.initImage(bg.width/2, bg.height - 65, gamePlayer.getIcon(data.icon), bg);
        foe_head.scale = 0.75;
        var frame = gamePlayer.getFrame(data.icon);
        var foe_frame = NumUnit.initButtonUI(frame, frame, this.onDetial, this);
        foe_frame.setPosition(foe_head.x, foe_head.y);
        foe_frame.tag = i;
        foe_frame.scale = 0.75;
        bg.addChild(foe_frame);

        var name = data.player_name;
        if(name.length <= 0)
            name = LANSTR.nonameteam;
        var foe_name = NumUnit.initLabel(foe_head.x, foe_head.y - 85, bg, 26, name);
        var level_floor = NumUnit.initImage(foe_head.x + 45, foe_head.y - 27, UiRes.team_level, bg, 1);
        var foe_level = NumUnit.initLabel(level_floor.width/2, level_floor.height/2, level_floor, 20, data.player_lv);
        var img_rank = NumUnit.initImage(20, 140, resPlist.txt_rank, bg, 0,0);
        var img_power = NumUnit.initImage(img_rank.x, img_rank.y-35, resPlist.txt_fight_count, bg, 0,0);
        var foe_rank = NumUnit.initLabel(130, img_rank.y, bg, 26, data.rank, null, null, 0,0,0);
        var foe_power = NumUnit.initLabel(foe_rank.x, foe_rank.y - 35, bg, 26, data.fight_value, null, null, 0,0,0);
        var foe_btn = NumUnit.initButtonUI(UiRes.button_small_up, UiRes.button_small_down, this.onPk, this);
        foe_btn.setPosition(foe_head.x, 45);
        bg.addChild(foe_btn);
        NumUnit.initLabelYellow(foe_btn.x, foe_btn.y, bg, Cache.languageConfig.PkFoeItemRender_challengeSize, LANSTR.PkFoeItemRender_tiaozhan);
    },

    // 挑战
    onPk:function() {
        if(this._par._myPkData.fightCount >= 5) {
            NumUnit.prompts(LANSTR.PkFoeItemRender_cishuyongwan);
//            SoundManager.playEffect(res.selectNotBgm);
            return ;
        }
        if(this._par.isCooling) {
            NumUnit.prompts(LANSTR.PkFoeItemRender_lengque);
//            SoundManager.playEffect(res.selectNotBgm);
            return ;
        }

        EventDispatcher.shared().addListener(SVRCMD.PlayerArenaInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerArenaInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            this._data.updateDefHeros(data.data["def_heros"]);
            this._data.fight_value = data.data.fight_value;
            this._data.win_count = data.data.win_count;

            var teamSet = new PkTeamSet(this._par._myPkData, PkVo.TEAM_ATK, this._data);
            this._targe.addChild(teamSet, 20);

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.PlayerArenaInfo, [this._data.fighter_id]);

    },

    // 敌方详细
    onDetial:function() {
        EventDispatcher.shared().addListener(SVRCMD.PlayerArenaInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerArenaInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            this._data.updateDefHeros(data.data["def_heros"]);
            this._data.fight_value = data.data.fight_value;
            this._data.win_count = data.data.win_count;

            var detial = new PkFoeDetial(this._data);
            this._targe.addChild(detial, 20);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.PlayerArenaInfo, [this._data.fighter_id]);
    }
});