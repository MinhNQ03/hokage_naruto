/**
 * Created by Administrator on 2014/7/8.
 */
var PkVideoEndView = BaseLayer.extend({

    _bm : null,

    ctor : function (bm) {
        this._bm = bm;
        this._super();
    },

    addRes:function() {
        this._super(res_pk_video_end);
    },

    initLayer : function () {
        this._super();
        var bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, resPlist.pvp_end_bg, this);

        // 再看一遍
        var again_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onAgain, this);
        again_btn.setPosition(WINSIZE.width/2 - 250, WINSIZE.height/2 - 80);
        NumUnit.initLabelYellow(again_btn.width/2, again_btn.height/2, again_btn, 30, LANSTR.PkVideoEndView_again, cc.color.WHITE);

        // 数据统计
        var statistical_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onStatistical, this);
        statistical_btn.setPosition(WINSIZE.width/2, again_btn.y);
        NumUnit.initLabelYellow(statistical_btn.width/2, statistical_btn.height/2, statistical_btn, 30, LANSTR.PkVideoEndView_tongji, cc.color.WHITE);

        // 退出回放
        var exit_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onClose, this);
        exit_btn.setPosition(WINSIZE.width/2 + 250, again_btn.y);
        NumUnit.initLabelYellow(exit_btn.width/2, exit_btn.height/2, exit_btn, 30, LANSTR.PkVideoEndView_back, cc.color.WHITE);

        var menu = cc.Menu.create(again_btn, statistical_btn, exit_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);

        for(var i = 0; i < 2; i++)
        {
            var item = new PkVideoEndViewItem(this._bm, i);
            item.x = WINSIZE.width/2 - 230 + 460 * i;
            item.y = WINSIZE.height/2 + 30;
            this.addChild(item);
        }

        NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2 + 30, resPlist.pvp_vs, this);
    },

    onAgain : function() {
        //跳转至战斗场景并播放录像
        cc.log("再放一次");
        var bm = this._bm;
        if (!bm) return;

        // Trường hợp 1: Có replaydata (chiếu lại từ replay packet truyền thống)
        if (bm.replaydata && bm.replaydata.modlestr) {
            var bg = Cache.pkBg || "res/background/bg_1001.jpg";
            var resources = NumUnit.prepareLoadingRes([bm]);
            resources = resources.concat(res_fight);
            resources = resources.concat([bg]);
            Loading.loadRes(resources, function () {
                var rs = new ReplayScene();
                var nbm = BattleModle.getModleFromString(bm.replaydata.modlestr.split(","));
                nbm.resetForReplay();
                nbm.atk_name = bm.atk_name;
                nbm.atk_lv = bm.atk_lv;
                nbm.def_name = bm.def_name;
                nbm.def_lv = bm.def_lv;
                nbm.bmstr = bm.bmstr;
                nbm.replaydata = bm.replaydata;
                nbm.isAttackAvatar = bm.isAttackAvatar;
                nbm.result = bm.result;
                rs.setReplayData(bg,nbm,false);
                cc.director.runScene(rs);
            });
            return;
        }

        // Trường hợp 2: Trận đấu FightScene không có replaydata, tái hiện lại bằng FightScene
        var bg = Cache.pkBg || "res/background/bg_1001.jpg";
        var bglist = [bg];
        var nbm = new BattleModle();
        var uid = 0;
        var atkGroup = [];
        var ag = (bm.attackGroupBackup && bm.attackGroupBackup.length > 0) ? bm.attackGroupBackup : bm.attackGroup;
        if (ag) {
            for (var i = 0; i < ag.length; i++) {
                var u = ag[i];
                var heroObj = u.hero || u;
                var bu = new BattleUnit(heroObj, heroObj.maxhp || 10000, 0);
                bu.id = ++uid;
                atkGroup.push(bu);
            }
        }
        nbm.attackGroup = atkGroup;
        nbm.attackGroupBackup = atkGroup.slice(0);

        var dg = (bm.defenceGroupBackup && bm.defenceGroupBackup.length > 0) ? bm.defenceGroupBackup : bm.defenceGroup;
        if (dg) {
            for (var k = 0; k < dg.length; k++) {
                var u = dg[k];
                var heroObj = u.hero || u;
                var mu = new BattleUnit(heroObj, heroObj.maxhp || 10000, 0);
                mu.id = ++uid;
                mu.isMonster = false;
                mu.isboss = false;
                nbm.defenceGroup.push(mu);
            }
        }

        nbm.atk_name = bm.atk_name;
        nbm.atk_lv = bm.atk_lv;
        nbm.def_name = bm.def_name;
        nbm.def_lv = bm.def_lv;
        nbm.isAttackAvatar = (bm.isAttackAvatar !== undefined) ? bm.isAttackAvatar : true;

        collectBattleModel(nbm);
        var bmlist = [nbm];
        var resources = NumUnit.prepareLoadingRes(bmlist);
        resources = resources.concat(res_fight);
        resources = resources.concat(bglist);

        Loading.loadRes(resources, function () {
            if (!checkBattleModel(bmlist)) {
                Loading.remove();
                return;
            }
            var fs = new FightScene();
            var replaySeed = (bm && bm.seed !== undefined && bm.seed !== null) ? bm.seed : 12345;
            fs.setBattleData(bglist, bmlist, "", true, true, false, replaySeed);
            cc.director.runScene(fs);
        });
    },

    onStatistical : function() {
        var layer = new FightEndDataView(this._bm);
        this.addChild(layer, 10);
    },

    onClose:function() {
        if(MAINSCENE.currentViewStatus == MAINSCENE.WAR_VIEW) {
            Loading.loadRes(res_war, function () {
                cc.director.runScene(new UnionWarScene());
            });
            return;
        }

        if(MAINSCENE.currentViewStatus == MAINSCENE.CROSS_WAR_VIEW) {
            Loading.loadRes(res_war, function () {
                cc.director.runScene(new CrossUnionWarScene());
            });
            return;
        }

        Loading.loadRes(res_main, function () {
            cc.director.runScene(new MainScene());
        });
    }

});