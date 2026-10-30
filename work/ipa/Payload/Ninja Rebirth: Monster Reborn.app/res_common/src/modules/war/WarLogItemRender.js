/**
 * Created by YanNX on 2015/1/16.
 */
ccui.Layout.extend = cc.Class.extend;

var WarLogItemRender =  ccui.Layout.extend({

    _data:null,
    _myName:null,
    _winIcon:null,
    _loseIcon:null,
    _btnShare:null,
    _btnVideo:null,
    _opponentName:null,

    ctor: function () {

        this._super();
        NumUnit.initScale9Sprite(0, 0, 740, 90, this, 5, null, 0, 0);

        this.setContentSize(cc.size(740, 90));
        this.setAnchorPoint(0, 0);

        NumUnit.initImage(220, this.height/2 - 15, WarRes.war_logbuch_name_bg, this);
        this._myName = NumUnit.initLabel(220, this.height/2 - 15, this, 24, "");
        var vs_text = NumUnit.initLabel(this._myName.x + 120, this.height/2 - 15, this, 30, "VS", gameColor.brown);
        NumUnit.initImage(vs_text.x + 120, this.height/2 - 15, WarRes.war_logbuch_name_bg, this);
        this._opponentName = NumUnit.initLabel(vs_text.x + 120, this.height/2 - 15, this, 24, "");

        //初始化黑星星
        for(var u = 0; u < 5; u++) {
            var darkStar = NumUnit.initImage(340 - 60 + 30*u, this.height/2 + 25, UiRes.icon_star_dark, this);
            darkStar.setScale(0.5);
        }

        this._winIcon = NumUnit.initImage(60, this.height/2, UnionRes.war_icon_win, this);
        this._loseIcon = NumUnit.initImage(60, this.height/2, UnionRes.war_icon_lose, this);
        this._winIcon.visible = false;
        this._loseIcon.visible = false;

        // 分享
        this._btnShare = NumUnit.initButtonUI(WarRes.war_button_share, WarRes.war_button_share, this.onShare, this);
        this._btnShare.setPosition(this.width - 130, this.height/2);
        this._btnShare.setScale(0.8);
        this.addChild(this._btnShare);

        // 回放
        this._btnVideo = NumUnit.initButtonUI(WarRes.war_button_video, WarRes.war_button_video, this.onVideo, this);
        this._btnVideo.setPosition(this.width - 50, this.height/2);
        this._btnVideo.setScale(0.8);
        this.addChild(this._btnVideo);
    },


    setData: function (data) {
        this._data = data;
        this.commitData();
    },

    commitData: function () {
        if(!this._data) return;

        this._btnShare.data = this._data;
        this._btnVideo.data = this._data;
        this._myName.setString(this._data.atk_name);
        this._opponentName.setString(this._data.def_name);

        if(this._data.is_atk_win){ // 如果获胜显示星星
            this._winIcon.visible = true;
            for(var j = 0; j < this._data.star; j++) {
                var lightStar = NumUnit.initImage(340 - 60 + 30*j, this.height/2 + 25, UiRes.icon_star_light, this);
                lightStar.setScale(0.5);
            }
        }else{
            this._loseIcon.visible = true;
        }
    },

    onShare:function(target) {
        cc.log("分享战斗录像");

        var layer = new WarSharePopup(target.data);
        cc.director.getRunningScene().addChild(layer);
    },

    onVideo:function(target) {
        cc.log("回放战斗录像");
        EventDispatcher.shared().addListener(SVRCMD.GroupFightHistoryInfo, function(cmd, data){
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GroupFightHistoryInfo);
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

            bm.atk_name = target.data.atk_name;
            bm.atk_lv = target.data.atk_lv;
            bm.def_name = target.data.def_name;
            bm.def_lv = target.data.def_lv;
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

            var bg = Cache.unionWarBg;
            var resources = NumUnit.prepareLoadingRes([bm]);
            resources = resources.concat(res_fight);
            resources = resources.concat([bg]);
            Loading.loadRes(resources, function () {
                MAINSCENE.currentViewStatus = MAINSCENE.WAR_VIEW;
                var rs = new ReplayScene();
                rs.setReplayData(bg,bm,false);
                cc.director.runScene(rs);
            });

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GroupFightHistoryInfo, [target.data.id]);
    }

});
