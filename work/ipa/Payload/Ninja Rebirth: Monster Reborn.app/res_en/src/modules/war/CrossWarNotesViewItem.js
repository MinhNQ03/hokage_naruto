/**
 * Created by Administrator on 2014/12/9.
 */

ccui.Layout.extend = cc.Class.extend;

var CrossWarNotesViewItem = cc.Node.extend({

    _index : null,
    _data : null,
    _atk_obj : null,
    _def_obj : null,
    _is_win : null,

    ctor : function(index, data, atk_obj, def_obj, is_win) {
        this._super();

        this._index = index;
        this._data = data;
        this._atk_obj = atk_obj;
        this._def_obj = def_obj;
        this._is_win = is_win;
        this.init_bg();
    },

    init_bg : function () {
        var zs_left = NumUnit.initImage(-160, -20, UiRes.explain_zs, this);
        var zs_right = NumUnit.initImage(160, zs_left.y, UiRes.explain_zs, this);
        zs_right.scaleX = -1;
        var diString = cc.formatStr(LANSTR.NotesViewItemRender_di, (this._index+1));
        var title = NumUnit.initLabel(0, zs_left.y, this, 30, diString);

        // 进攻方
        var atk_bg = NumUnit.initImage(-240, -120, resPlist.pvp_group_bg, this);
        var atk_lvImg = NumUnit.initImage(atk_bg.x - 50, atk_bg.y + 40, UiRes.icon_lv, this);
        if(this._is_win == 1)
            NumUnit.initImage(atk_bg.x - atk_bg.width/2 + 20, -70, resPlist.pvp_icon_win, this);
        else
            NumUnit.initImage(atk_bg.x - atk_bg.width/2 + 20, -70, resPlist.pvp_icon_lose, this);

        NumUnit.initLabel(atk_lvImg.x + 30, atk_lvImg.y, this, 28, this._data.atk_lv, gameColor.gold, null, 0, 0, 0);
        var atk_name = this._data.atk_name;
        if(atk_name == "")
            atk_name = LANSTR.nonameteam;
        NumUnit.initLabel(atk_lvImg.x + 70, atk_lvImg.y, this, 24, atk_name, cc.color.WHITE, null, 0, 0, 0);

        for(var i = 0; i < this._atk_obj.length; i++) {
            var icon_id = Hero.getIconByHeroIdNQuality(this._atk_obj[i].hero_id, this._atk_obj[i].quality);
            var headImg = NumUnit.initImageTwo(atk_bg.x - 140 + 70*i, atk_bg.y - 20, "#head_" + icon_id + ".jpg", "#head_quality_" + this._atk_obj[i].quality + ".png", this);
            headImg.setScale(0.6);

            var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, headImg, 1);
            var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, this._atk_obj[i].lv);
            NumUnit.initLabelYellow(headImg.width-5, headImg.height-5, headImg, 26, Tails.TAILS_NUM[this._atk_obj[i].beast], null, null,0,0,1,1);
        }

        // 防守方
        var def_bg = NumUnit.initImage(180, atk_bg.y, resPlist.pvp_group_bg, this);
        var def_lvImg = NumUnit.initImage(def_bg.x - 50, atk_lvImg.y, UiRes.icon_lv, this);
        if(this._is_win != 1)
            NumUnit.initImage(def_bg.x - def_bg.width/2 + 20, -70, resPlist.pvp_icon_win, this);
        else
            NumUnit.initImage(def_bg.x - def_bg.width/2 + 20, -70, resPlist.pvp_icon_lose, this);

        NumUnit.initLabel(def_lvImg.x + 30, def_lvImg.y, this, 28, this._data.def_lv, gameColor.gold, null, 0, 0, 0);
        var def_name = this._data.def_name;
        if(def_name == "")
            def_name = LANSTR.nonameteam;
        NumUnit.initLabel(def_lvImg.x + 70, def_lvImg.y, this, 24, def_name, cc.color.WHITE, null, 0, 0, 0);

        for(var i = 0; i < this._def_obj.length; i++) {
            var icon_id = Hero.getIconByHeroIdNQuality(this._def_obj[i].hero_id, this._def_obj[i].quality);
            var headImg = NumUnit.initImageTwo(atk_bg.x + 280 + 70*i, atk_bg.y - 20, "#head_" + icon_id + ".jpg", "#head_quality_" + this._def_obj[i].quality + ".png", this);
            headImg.setScale(0.6);

            var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, headImg, 1);
            var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, this._def_obj[i].lv);

            var hero = this._def_obj[i]
            if(hero.bagate_level && hero.bagate_level> 0){
                NumUnit.initImage(headImg.width-15, headImg.height-15, NumUnit.getBamenSprite(hero.bagate_level), headImg);
            }
            else{
                NumUnit.initLabelYellow(headImg.width-5, headImg.height-5, headImg, 26, Tails.TAILS_NUM[hero.beast], null, null,0,0,1,1);
            }
        }

        NumUnit.initImage(-30, -130, resPlist.pvp_vs, this);

        var btn_video = NumUnit.initButtonUI(resPlist.pvp_button_video, resPlist.pvp_button_video, this.onVideo, this);
        btn_video.setPosition(410, - 110);
        this.addChild(btn_video);
    },

    onVideo : function() {
        cc.log("播放录像");



        EventDispatcher.shared().addListener(SVRCMD.CsGroupFightHistoryInfo, function(cmd, data){
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CsGroupFightHistoryInfo);
            Loading.remove();
            var errorCode = pkgReader.getPkgError(data);
            if (errorCode) {
                return;
            }

            var allstr = data.data.history.fight_data;
            var dataSource = getVideoBattleRecData(allstr);
            if(dataSource == ""){
                NumUnit.prompts(LANSTR.ERROR_REPLAYDATA);
                return;
            }

            var bm = BattleModle.getModleFromString(dataSource.bm.split(","));

            bm.atk_name = this._data.atk_name;
            bm.atk_lv = this._data.atk_lv;
            bm.def_name = this._data.def_name;
            bm.def_lv = this._data.def_lv;
            var defGroup = bm.defenceGroup;
            var atkGroup = bm.attackGroup;

            // 被打 败，名次下降 or 被打 胜，名次不变
            bm.attackGroup = atkGroup;
            bm.defenceGroup = defGroup;
            var rpd = new ReplayData(bm);
            rpd.data = dataSource;
            bm.replaydata = rpd;
            bm.result = rpd.data.result;

            if(!this._batk) {
                bm.isAttackAvatar = false;
            }

            bm.resetForReplay();

            //跳转至战斗场景并播放录像
            cc.log("开始播放录像");

            var bg = Cache.crossWarBg;
            var resources = NumUnit.prepareLoadingRes([bm]);
            resources = resources.concat(res_fight);
            resources = resources.concat([bg]);
            Loading.loadRes(resources, function () {
                MAINSCENE.currentViewStatus = MAINSCENE.CROSS_WAR_VIEW;
                var rs = new ReplayScene();
                rs.setReplayData(bg,bm,false);
                cc.director.runScene(rs);
            });

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.CsGroupFightHistoryInfo, [this._data.id, (this._index+1)]);


        // EventDispatcher.shared().addListener(SVRCMD.CrossDarkArenaFightHistoryInfo, function(cmd, data) {
        //     EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CrossDarkArenaFightHistoryInfo);
        //     Loading.remove();
        //     var errorcode = pkgReader.getPkgError(data);
        //     if (errorcode) {
        //         return;
        //     }

        //     var datasource = getVideoBattleRecData(data.data.history.fight_data);
        //     if(datasource == ""){
        //         NumUnit.prompts(LANSTR.ERROR_REPLAYDATA);
        //         return;
        //     }

        //     var bm = BattleModle.getModleFromString(datasource.bm.split(","));

        //     bm.atk_name = this._data.atk_name;
        //     bm.atk_lv = this._data.atk_lv;
        //     bm.def_name = this._data.def_name;
        //     bm.def_lv = this._data.def_lv;
        //     var defGroup = bm.defenceGroup;
        //     var atkGroup = bm.attackGroup;

        //     // 被打 败，名次下降 or 被打 胜，名次不变
        //     bm.attackGroup = atkGroup;
        //     bm.defenceGroup = defGroup;
        //     var rpd = new ReplayData(bm);
        //     rpd.data = datasource;
        //     bm.replaydata = rpd;
        //     bm.result = rpd.data.result;

        //     if(this._data.atk_id != gamePlayer.id) {
        //         bm.isAttackAvatar = false;
        //     }

        //     bm.resetForReplay();

        //     //跳转至战斗场景并播放录像
        //     cc.log("开始播放录像");

        //     var bg = "res/background/bg_1001.jpg";
        //     var resources = NumUnit.prepareLoadingRes([bm]);
        //     resources = resources.concat(res_fight);
        //     resources = resources.concat([bg]);
        //     Loading.loadRes(resources, function () {
        //         var rs = new ReplayScene();
        //         rs.setReplayData(bg,bm,false);
        //         cc.director.runScene(rs);
        //     });

        // }, this);

        // Loading.add();
        // Netty.shared().sendPackage(SVRCMD.CrossDarkArenaFightHistoryInfo, [this._data.id, (this._index+1)]);
    }
});
