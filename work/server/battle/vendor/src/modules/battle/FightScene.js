/**
 * Created by YanNX on 2014/5/13.
 */

/*
战斗场景层*/


// var testBattleData =  {
//     "agroup":[
//         {"heroId":10320,"heroQuality":10,"hp":58445,"maxhp":58445,"level":113,"physicDmg":3401,"physicDef":1464,"mp":0,"magicDmg":2870,"magicDef":1681,"physicCirt":0.15,"magicCirt":0.06,"skill_1":80,"skill_2":80,"skill_3":60,"skill_4":40,"skill_5":0,"has_awake":0,"isMonster":0,"isBoss":0,"secret_1_id":54001,"secret_1_lv":1,"secret_2_id":54006,"secret_2_lv":1,"secret_3_id":54001,"secret_3_lv":1,"secret_4_id":54008,"secret_4_lv":1,"secret_5_id":54006,"secret_5_lv":1,"secret_6_id":53003,"secret_6_lv":1},
//         {"heroId":10110,"heroQuality":10,"hp":33959,"maxhp":33959,"level":100,"physicDmg":2740,"physicDef":659,"mp":0,"magicDmg":1897,"magicDef":788,"physicCirt":0.2,"magicCirt":0.1,"skill_1":80,"skill_2":80,"skill_3":60,"skill_4":40,"skill_5":0,"has_awake":0,"isMonster":0,"isBoss":0,"secret_1_id":54008,"secret_1_lv":1,"secret_2_id":54004,"secret_2_lv":1,"secret_3_id":54004,"secret_3_lv":1,"secret_4_id":54005,"secret_4_lv":1,"secret_5_id":54005,"secret_5_lv":1,"secret_6_id":53002,"secret_6_lv":1},
//         {"heroId":10570,"heroQuality":9,"hp":33688,"maxhp":33688,"level":100,"physicDmg":2097,"physicDef":683,"mp":0,"magicDmg":2254,"magicDef":800,"physicCirt":0.18,"magicCirt":0.18,"skill_1":1,"skill_2":1,"skill_3":1,"skill_4":1,"skill_5":0,"has_awake":0,"isMonster":0,"isBoss":0,"secret_1_id":52008,"secret_1_lv":1,"secret_2_id":52004,"secret_2_lv":1,"secret_3_id":52003,"secret_3_lv":1,"secret_4_id":52008,"secret_4_lv":1,"secret_5_id":52003,"secret_5_lv":1,"secret_6_id":53002,"secret_6_lv":1},
//         {"heroId":10380,"heroQuality":9,"hp":30208,"maxhp":30208,"level":100,"physicDmg":2391,"physicDef":578,"mp":0,"magicDmg":2157,"magicDef":695,"physicCirt":0.15,"magicCirt":0.15,"skill_1":80,"skill_2":80,"skill_3":60,"skill_4":40,"skill_5":0,"has_awake":0,"isMonster":0,"isBoss":0,"secret_1_id":52008,"secret_1_lv":1,"secret_2_id":52006,"secret_2_lv":1,"secret_3_id":52003,"secret_3_lv":1,"secret_4_id":52005,"secret_4_lv":1,"secret_5_id":52003,"secret_5_lv":1,"secret_6_id":0,"secret_6_lv":0},
//         {"heroId":10120,"heroQuality":10,"hp":28301,"maxhp":28301,"level":100,"physicDmg":2416,"physicDef":733,"mp":0,"magicDmg":3264,"magicDef":869,"physicCirt":0.1,"magicCirt":0.21,"skill_1":80,"skill_2":80,"skill_3":60,"skill_4":40,"skill_5":0,"has_awake":0,"isMonster":0,"isBoss":0,"secret_1_id":54008,"secret_1_lv":1,"secret_2_id":54004,"secret_2_lv":1,"secret_3_id":54004,"secret_3_lv":1,"secret_4_id":54005,"secret_4_lv":1,"secret_5_id":52005,"secret_5_lv":1,"secret_6_id":53003,"secret_6_lv":10}
//     ],
//     "chapter_id":85099,
//     "difficulty":10,
//     "fight_type":2,
//     "para":"{\"skillCastList\":[{\"timepoint\":13216,\"unit_id\":4},{\"timepoint\":16464,\"unit_id\":5},{\"timepoint\":20176,\"unit_id\":1},{\"timepoint\":24784,\"unit_id\":4},{\"timepoint\":26320,\"unit_id\":2},{\"timepoint\":48496,\"unit_id\":4},{\"timepoint\":59744,\"unit_id\":5},{\"timepoint\":62784,\"unit_id\":3}],\"WINSIZE\":{\"width\":1139,\"height\":640},\"BATTLE_POSITION\":{\"x\":-390.5,\"y\":250}}",
//     "seed":490317446,
//     "wave":1
// }

var FightLayer = cc.Layer.extend({

    //layers
    _bgLayer: null,
    _characterLayer: null,
    _animationLayer: null,
    _animationDownLayer: null,
    _hudLayer: null,
    _topLayer: null,
    background: null,
    greyMask: null,
    fightHudPanel: null,

    //当前关卡
    curbattleLevel: 0,

    //战斗模型列表
    bmList: [],

    //锁定操作
    lock: false,

    firstplay: false,

    //data
    _animationsArr: null, //特效数据

    _time: null,   // 每一小层战斗时间
    //    _time_string
    _time_lable: null,

    goldget: 0,
    boxget: 0,
    _coin: null,       // 获得金币
    _box: null,        // 获得宝箱数
    _floorTxt: null,     //关卡标签
    _floorTxt2: null,    // 关卡标签2

    goBtn: null,//正在等待点击下一关

    _waitingGo: false,
    _movingNext: false,
    _canauto: false,

    //引导层
    _guideLayer: null,
    _guideBg: null,      // 引导背景

    _btn_auto: null,

    _intv: null,

    seed: null,

    _btn_speed: null,

    initWith: function(backgroundlist, battleModelList, lock, canauto, firstplay, seed) {
        var bRet = false;
        if (this.init())
        {
            this._canauto = canauto;
            this.lock = lock;
            this.firstplay = firstplay;
            this._animationsArr = [];

            Loading.addPlist(res_fight);

            this.bglist = backgroundlist;
            this.bmList = battleModelList;

            this.seed = seed;

            //背景层
            this._bgLayer = cc.Layer.create();
            this.changeBackground(this.bglist[this.getCurBattleLvl()]);
            this.addChild(this._bgLayer, -8);

            this.greyMask = cc.Sprite.create();
            this.greyMask.setTextureRect(cc.rect(0, 0, cc.winSize.width, cc.winSize.height));
            this.greyMask.setColor(cc.color(0, 0, 0, 180));
            this.greyMask.setOpacity(180);
            this.greyMask.setAnchorPoint(cc.p(0, 0));
            //            this.greyMask.setPosition(350, -250);
            this.addChild(this.greyMask, -7);
            this.greyMask.setVisible(false);

            //底层特效层
            this._animationDownLayer = cc.Layer.create();
            this._animationDownLayer.setPosition(-(battleMap.width - WINSIZE.width) / 2, 250);
            this._animationDownLayer.setAnchorPoint(cc.p(0, 0));
            this.addChild(this._animationDownLayer, -6);

            //初始化角色层
            this.initCharacterLayer();
            //特效层
            this._animationLayer = cc.Layer.create();
            this._animationLayer.setPosition(-(battleMap.width - WINSIZE.width) / 2, 250);
            this._animationLayer.setAnchorPoint(cc.p(0, 0));
            this.addChild(this._animationLayer, -4);

            this.initHudLayer();
            this.initTopLayer();

            EventDispatcher.shared().addListener(BattleEvent.BATTLELOGENDEVENT, this.onBattleEnd, this);
            EventDispatcher.shared().addListener(EventConst.moneyDroped, this.onMoneyDrop, this);
            EventDispatcher.shared().addListener(EventConst.itemDroped, this.onItemDrop, this);
            EventDispatcher.shared().addListener(EventConst.itemBoxAddOne, this.onBoxAddOne, this);
            EventDispatcher.shared().addListener(BattleEvent.BATTLELOGQUIT, this.quitScene, this);
            this.schedule(this.render);
            this.onDataReady();


            if (BattleManager.shared().battleModle.chapterid >= 50011 && BattleManager.shared().battleModle.chapterid <= 50018 && !bGuideReleaseSkill && GameGuideStep < 12 && (!gamePlayer.level || gamePlayer.level <= 1))
            {
                var onTouch = cc.EventListener.create({
                    event: cc.EventListener.TOUCH_ONE_BY_ONE,
                    swallowTouches: false,
                    onTouchBegan: function() {
                        return true;
                    },
                    onTouchEnded: function() {
                        EventDispatcher.shared().dispatchEvent(EventConst.battleGuideGesture);
                    }
                });
                cc.eventManager.addListener(onTouch, this);
            }

            //观察战斗系统
            if (isInGuildMode)
            {
                var guide = new NewbieGuideLayer();
                this._guideLayer = guide;
                this.addChild(guide);
            }

            bRet = true;
        }

        return bRet;
    },

    quitScene: function(key) {

    },

    render: function(dt) {
        if (this._guideLayer)
        {
            this._guideLayer.guideProcess(this.fightHudPanel.getAvatar());
        }
        juggler.update(dt);
        skillJuggler.update(dt);
        BattleManager.shared().update(dt);
        this._characterLayer.updateZOrder(dt);
    },

    onPauseDialog: function() {
        BattleManager.shared().pauseProcess();
        this.pause();
        this.unschedule(this.render);
        this.unschedule(this.onCountdown);
        this.unschedule(this.moveCharacterToNext);
    },

    changeBackground: function(res) {
        if (isInGuildMode)
        {
            this._guideBg = DragonBonesNode.create("skeleton_fight_scene", "texture_fight_scene", "effect_fight_scene");
            if (this._guideBg)
            {
                this._guideBg.setPosition(WINSIZE.width / 2, WINSIZE.height / 2);
                this._bgLayer.addChild(this._guideBg);
                this._guideBg.gotoAndPlay("effect");
                departJuggler.add(this._guideBg);
            }
        }
        else
        {
            if (this.background)
            {
                this.background.removeFromParent();
                this.background = null;
            }
            this.background = cc.Sprite.create(res);
            var scale = 1;
            if (WINSIZE.height > this.background.height)
            {
                scale = WINSIZE.height / this.background.height;
                this.background.scale = scale;
            }
            if (WINSIZE.width > this.background.width)
            {
                scale = WINSIZE.width / this.background.width;
                this.background.scaleX = scale;
            }

            if (this.getCurBattleLvl() == 1)    // 第二层地图　反
                this.background.scaleX *= -1;
            this.background.x = WINSIZE.width / 2;
            this.background.y = WINSIZE.height / 2;
            this._bgLayer.addChild(this.background);
        }
    },

    /**
     * 增加特效到特效层
     */
    addAnimation: function(effect, zorder) {
        if (zorder)
        {
            this._animationDownLayer.addChild(effect);
        } else
        {
            this._animationLayer.addChild(effect);
        }
        this._animationsArr.push(effect);
    },

    /**
     * 删除特效
     * @param effect
     */
    removeAnimation: function(effect) {
        var index = this._animationsArr.indexOf(effect);
        if (index >= 0)
        {
            this._animationsArr.splice(index, 1);
            juggler.remove(effect);
            juggler.removeTweens(effect);
            skillJuggler.remove(effect);
            skillJuggler.removeTweens(effect);
            effect.removeFromParent();
        }
    },

    /**
     * 清除所有特效
     */
    clearAnimations: function() {
        while (this._animationsArr.length > 0)
        {
            this.removeAnimation(this._animationsArr[0]);
        }
    },

    /**
     * 创建添加角色
     * @param character
     */
    addCharacter: function(character) {
        this._characterLayer.addCharacter(character);
    },

    /**
     *  初始化Hud面板层
     */
    initHudLayer: function() {
        this._hudLayer = cc.Layer.create();
        this._hudLayer.retain();
        this.addChild(this._hudLayer, -4);

        var fightHudPanel = FightHudPanel.create();
        fightHudPanel.x = WINSIZE.width / 2 - fightHudPanel.width / 2;
        fightHudPanel.y = WINSIZE.height / 2 - fightHudPanel.height / 2 - 200;

        this.fightHudPanel = fightHudPanel;
        this._hudLayer.addChild(fightHudPanel);
        this._hudLayer.release();
    },

    /**
     * 初始化战斗场景上部图层
    */
    initTopLayer: function() {
        this._topLayer = cc.Layer.create();
        this.addChild(this._topLayer, -3);

        // 暂停
        var btn = new cc.MenuItemImage(UiFightRes.icon_pause_up, UiFightRes.icon_pause_down, this.onPause, this);
        btn.setPosition(btn.width / 2 + 20, WINSIZE.height - btn.height / 2 - 10);
        var menu = cc.Menu.create(btn);
        menu.setPosition(0, 0);
        this._topLayer.addChild(menu, 2);
        if (isInGuildMode)
        {
            menu.setVisible(false);
        }

        // 倒计时
        var time_bg = NumUnit.initImage(210, btn.y, UiFightRes.board_time, this._topLayer);
        NumUnit.initImage(time_bg.x + 70, time_bg.y, UiFightRes.icon_time, this._topLayer, 1);
        this._time = BattleManager.shared().lastTime();
        this._time_lable = NumUnit.initLabelBMF(time_bg.x, time_bg.y, this._topLayer, 38, "", font.font_white_fnt);
        this._time_lable.setLocalZOrder(2);
        this.onCountdown();
        this.schedule(this.onCountdown, .5);

        // 金币
        var gold_bg = NumUnit.initImage(WINSIZE.width - 280, btn.y, UiFightRes.board_money, this._topLayer);
        var coinImg = NumUnit.initImage(gold_bg.x + 40, gold_bg.y, UiRes.icon_gold, this._topLayer, 2);
        this._coin = NumUnit.initLabelBMF(gold_bg.x - 25, gold_bg.y, this._topLayer, 36, "", font.font_white_fnt);
        this._coin.setString(0);
        this._coin.setLocalZOrder(2);


        // 宝箱
        var box_bg = NumUnit.initImage(gold_bg.x + 180, gold_bg.y, UiFightRes.board_money, this._topLayer);
        var boxImg = NumUnit.initImage(box_bg.x + 40, box_bg.y, UiFightRes.icon_goldbox, this._topLayer, 2);
        this._box = NumUnit.initLabelBMF(box_bg.x - 25, box_bg.y, this._topLayer, 36, "", font.font_white_fnt);
        this._box.setString(this.boxget);
        this._box.setLocalZOrder(2);


        // 关层
        this._floorTxt2 = NumUnit.initLabelBMF(340, this._time_lable.y, this._topLayer, 38, "/" + this.bmList.length, font.font_white_fnt, 0);
        this._floorTxt = NumUnit.initLabelBMF(340, this._time_lable.y, this._topLayer, 38, "", font.font_white_fnt, 1);
        this._floorTxt2.setLocalZOrder(2);
        this._floorTxt.setLocalZOrder(2);

        if (this._canauto || MAINSCENE.currentViewStatus == MAINSCENE.TRAIN_VIEW ||
            MAINSCENE.currentViewStatus == MAINSCENE.TRIALS_VIEW || MAINSCENE.currentViewStatus == MAINSCENE.WORLD_VIEW
            || MAINSCENE.currentViewStatus == MAINSCENE.MISSION_VIEW || MAINSCENE.currentViewStatus == MAINSCENE.BEAST_VIEW
            || MAINSCENE.currentViewStatus == MAINSCENE.SCHOOL_VIEW || MAINSCENE.currentViewStatus == MAINSCENE.FIGHT_AREA_VIEW
            || MAINSCENE.currentViewStatus == MAINSCENE.NINJA_VIEW)
        {
            // 自动战斗按钮
            // Ải tiếp / Auto ải: bật lại Auto tung skill nếu trận trước đang bật (chỉ đường chuỗi ải).
            if (typeof NextStage !== "undefined" && NextStage.keepAutoSkill && !this.lock) {
                NextStage.keepAutoSkill = false;
                BattleManager.shared().ai.autoFight(true);
            }
            var res = UiFightRes.button_autocombat_up;
            if (BattleManager.shared().ai.isAutoFightOpen())
            {
                res = UiFightRes.button_autocombat_down;
            }

            if (this.lock)
            {
                res = UiFightRes.button_autocombat_lock;
            }

            var btnauto = this._btn_auto = cc.Sprite.create(res);
            btnauto.setAnchorPoint(cc.p(0, 0));
            var xx = this.fightHudPanel.x + this.fightHudPanel.width - btnauto.width / 2 + (WINSIZE.width - this.fightHudPanel.width) / 4;
            btnauto.setPosition(cc.p(xx, 50));
            this._topLayer.addChild(btnauto);

            if (!this.lock)
            {
                var self = this;
                var onTouch = cc.EventListener.create({
                    event: cc.EventListener.TOUCH_ONE_BY_ONE,
                    swallowTouches: true, // 只会触发一个
                    onTouchBegan: function(touch, event) {
                        var target = event.getCurrentTarget();
                        var locationInNode = target.convertToNodeSpace(touch.getLocation());
                        var rect = cc.rect(0, 0, btnauto.width, btnauto.height);

                        if (cc.rectContainsPoint(rect, locationInNode))
                        {
                            return true;
                        }
                        return false;
                    },

                    onTouchEnded: function(touch, event) {
                        BattleManager.shared().ai.autoFight(!BattleManager.shared().ai.isAutoFightOpen());
                        if (BattleManager.shared().ai.isAutoFightOpen())
                        {
                            btnauto.setSpriteFrame("button_autocombat_down.png");
                        } else
                        {
                            btnauto.setSpriteFrame("button_autocombat_up.png");
                        }

                        self.gotoNextBattle();
                    }
                });
                cc.eventManager.addListener(onTouch, btnauto);
            }
        }

        // 初始化战斗加速按钮
        // 默认关闭
        var speed = BattleManager.shared().getSpeed()
        BattleManager.shared().setSpeed(speed);
        if (BattleManager.shared().getSpeed() > 1)
        {
            res = UiFightRes.speedup1
        } else {
            res = UiFightRes.speedup2
        }

        var btnspeed = this._btn_speed = cc.Sprite.create(res);
        btnspeed.setAnchorPoint(cc.p(0, 0));
        var xx = this.fightHudPanel.x + this.fightHudPanel.width - btnspeed.width / 2 + (WINSIZE.width - this.fightHudPanel.width) / 4;
        btnspeed.setPosition(cc.p(xx, 150));
        this._topLayer.addChild(btnspeed);

        var self = this;
        var onTouch = cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true, // 只会触发一个
            onTouchBegan: function(touch, event) {
                var target = event.getCurrentTarget();
                var locationInNode = target.convertToNodeSpace(touch.getLocation());
                var rect = cc.rect(0, 0, btnspeed.width, btnspeed.height);
                if (cc.rectContainsPoint(rect, locationInNode))
                {
                    return true;
                }

                return false;
            },

            onTouchEnded: function(touch, event) {
                if (BattleManager.shared().getSpeed() > 1)
                {
                    btnspeed.setSpriteFrame("speedup2.png");
                    BattleManager.shared().setSpeed(1);
                } else
                {
                    btnspeed.setSpriteFrame("speedup1.png");
                    BattleManager.shared().setSpeed(3);
                }
            }
        });
        cc.eventManager.addListener(onTouch, btnspeed);
    },

    onCountdown: function() {
        if (!BattleManager.shared() || this._time < 0)
        {
            this.unschedule(this.onCountdown);
            return;
        }

        if (!BattleManager.shared().isBattleInRunning)
        {
            return;
        }

        if (BattleManager.shared()._battleBeginPoint == 0)
        {
            var m = Math.floor(this._time / 1000 / 60);
            var s = Math.floor(this._time / 1000) % 60;
            this._time_lable.setString(((m < 10) ? "0" : "") + (m + ":") + ((s < 10) ? "0" : "") + s.toString());
            return;
        }

        this._time = BattleManager.shared().lastTime() - BattleManager.shared().battleTime();
        this._time = Math.max(this._time, 0);
        var m = Math.floor(this._time / 1000 / 60);
        var s = Math.floor(this._time / 1000) % 60;
        this._time_lable.setString(((m < 10) ? "0" : "") + (m + ":") + ((s < 10) ? "0" : "") + s.toString());
    },

    /**
     * 游戏暂停
     */
    onPause: function() {
        NextStage.fail();   // tạm dừng/thoát = dừng Auto ải
        BattleManager.shared().pauseProcess();
        this.pause();
        this.unschedule(this.render);
        this.unschedule(this.onCountdown);
        this.unschedule(this.moveCharacterToNext);

        var exitPanel = ExitBattlePanel.create();
        this.addChild(exitPanel);
    },

    /**
     * 游戏继续
     */
    onResume: function() {
        if (BattleManager.shared() && BattleManager.shared().isBattleInRunning)
        {
            BattleManager.shared().resumeProcess();
        }
        this.resume();
        this.schedule(this.render);
        this.schedule(this.onCountdown, .5);
        if (this._movingNext)
        {
            this.schedule(this.moveCharacterToNext, .01);
        }
    },

    /**
     * 刪除角色
     * @param character
     */
    removeCharacter: function(character) {
        this._characterLayer.removeCharacter(character);
    },

    /**
    *  初始化角色人物层
    */
    initCharacterLayer: function() {
        this._characterLayer = CharacterLayer.create();
        this.addChild(this._characterLayer, -5);
    },

    cleanBattleView: function() {
        this._characterLayer.clear();
        this.clearAnimations();
    },

    onExit: function() {
        try { SkinHitSnow.clear(); } catch (e) { }
        this._characterLayer.clear();
        cc.eventManager.removeListeners(this);
        EventDispatcher.shared().removeListenerByDelgate(this);
        if (this._btn_auto)
            cc.eventManager.removeListeners(this._btn_auto);
        if (this.goBtn)
            cc.eventManager.removeListeners(this.goBtn);

        SdkManager.instance().purgeMemory();
        this._super();
    },

    /**
     * 与服务器通讯战斗结果
     */
    communicateToSvr: function() {
        cc.director.getRunningScene().battleDone = true;

        var bm = this.bmList[this.getCurBattleLvl() - 1];

        //        var attackGroup = bm.attackGroup.concat();
        var attackGroup = [];
        for (var i in bm.attackGroup)
        {
            attackGroup.push(bm.attackGroup[i].clone());
        }

        var iswin = bm.result;
        if (!bm.signCode)
        {
            return;
        }

        var dieunit = 0;
        var atkgroup = bm.attackGroupBackup;
        for (var i = 0; i < atkgroup.length; i++)
        {
            var unit = atkgroup[i];
            if (unit.getHp() <= 0)
            {
                dieunit++;
            }
        }

        var star = 3 - dieunit;
        star = Math.max(star, 1);

        gamePlayer.isFighting = true;

        if (MAINSCENE.currentViewStatus == MAINSCENE.MISSION_VIEW)   // 忍者任务结算界面
        {
            EventDispatcher.shared().addListener(SVRCMD.AfterTaskFight, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, cmd);
                Loading.remove();
                gamePlayer.isFighting = false;
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode)
                {
                    var str = LANSTR["error_" + errorcode];
                    if (errorcode == -1)
                        str = LANSTR.errorServer;
                    NumUnit.confirm(str, function() {
                        Loading.loadRes(res_main, function() {
                            cc.director.runScene(new MainScene());
                        });
                    }, false);
                    return;
                }
                if (!data.data)
                    return;
                juggler.delayCall(function() {
                    SoundManager.stopAllSound();

                    if (data.data.is_win)
                    {
                        var rewardView = new MissionRewardView(bm.task_id, data.data.items, 2);
                        this.addChild(rewardView);
                        SoundManager.playMusic(res.battlewinbgm, false);
                    } else
                    {
                        var fightEnd = new FightEndView(false);

                        fightEnd.setBm(bm);
                        fightEnd.setAttackGroup(attackGroup);
                        fightEnd.setStar(star);
                        fightEnd.setGold(data.data.gold);
                        fightEnd.setHeroExp(Config.chapter[bm.chapterid].hero_exp);
                        fightEnd.setDrop(null);
                        fightEnd.setCostSp(data.data.exp);
                        fightEnd.setGroup(bm.attackGroupBackup);
                        fightEnd.setChapterId(bm.chapterid);

                        fightEnd.refreshView(Cache.FAIl);
                        this.addChild(fightEnd);
                        SoundManager.playMusic(res.battlefailbgm, false);
                    }
                }, data.data.is_win ? 5 : 3, this);
            }, this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.AfterTaskFight, [bm.signCode, iswin]);
        }
        else if (MAINSCENE.currentViewStatus == MAINSCENE.SCHOOL_VIEW)       // 忍者学院结算界面
        {
            if (!iswin)
            {
                juggler.delayCall(function() {
                    SoundManager.stopAllSound();
                    var fightEnd = new FightEndView(false);
                    fightEnd.setBm(bm);
                    fightEnd.setAttackGroup(attackGroup);
                    fightEnd.setHeroExp(Config.chapter[bm.chapterid].hero_exp);
                    fightEnd.setDrop(null);
                    fightEnd.setGroup(bm.attackGroupBackup);
                    fightEnd.setChapterId(bm.chapterid);
                    fightEnd.refreshView(Cache.FAIl);
                    this.addChild(fightEnd);
                    SoundManager.playMusic(res.battlefailbgm, false);
                }, 3.0, this);
                return;
            }
            EventDispatcher.shared().addListener(SVRCMD.AfterSchoolFight, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, cmd);
                Loading.remove();
                gamePlayer.isFighting = false;
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode)
                {
                    var str = LANSTR["error_" + errorcode];
                    if (errorcode == -1)
                        str = LANSTR.errorServer;
                    NumUnit.confirm(str, function() {
                        Loading.loadRes(res_main, function() {
                            cc.director.runScene(new MainScene());
                        });
                    }, false);
                    return;
                }
                if (!data.data)
                    return;
                juggler.delayCall(function() {
                    SoundManager.stopAllSound();
                    var rewardView = new SchoolRewardView(data.data, bm.index, 2);
                    this.addChild(rewardView);
                    SoundManager.playMusic(res.battlewinbgm, false);
                }, 5.0, this);
            }, this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.AfterSchoolFight, [bm.signCode, iswin]);
        }
        else if (MAINSCENE.currentViewStatus == MAINSCENE.LOSTTOWER_VIEW)        // 失落之塔结算界面
        {
            if (!iswin)
            {
                juggler.delayCall(function() {
                    SoundManager.stopAllSound();
                    var fightEnd = new FightEndView(false);
                    fightEnd.setBm(bm);
                    fightEnd.setAttackGroup(attackGroup);
                    fightEnd.setHeroExp(0);
                    fightEnd.setDrop(null);
                    fightEnd.setGroup(bm.attackGroupBackup);
                    fightEnd.setChapterId(null);
                    fightEnd.refreshView(Cache.FAIl);
                    this.addChild(fightEnd);
                    SoundManager.playMusic(res.battlefailbgm, false);
                }, 3.0, this);
                return;
            }

            var attackGroupBackup = bm.attackGroupBackup;
            if (bm.attackGroupBackup == null || bm.attackGroupBackup.length == 0)
            {
                attackGroupBackup = bm.attackGroup;
            }

            var hero_obj = {};  // 自己英雄数据
            for (var i in attackGroupBackup)
            {
                hero_obj[attackGroupBackup[i].hero.id] = {
                    id: attackGroupBackup[i].hero.id,
                    hp: attackGroupBackup[i].getHp(),
                    power: attackGroupBackup[i].getPower()
                }
            }

            EventDispatcher.shared().addListener(SVRCMD.AfterTowerFight, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, cmd);
                Loading.remove();
                gamePlayer.isFighting = false;
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode)
                {
                    var str = LANSTR["error_" + errorcode];
                    if (errorcode == -1)
                        str = LANSTR.errorServer;
                    NumUnit.confirm(str, function() {
                        Loading.loadRes(res_main, function() {
                            cc.director.runScene(new MainScene());
                        });
                    }, false);
                    return;
                }
                if (!data.data)
                    return;
                juggler.delayCall(function() {
                    SoundManager.stopAllSound();
                    var fightEnd = new FightEndView(false);
                    fightEnd.setBm(bm);
                    fightEnd.setAttackGroup(attackGroup);
                    fightEnd.setHeroExp(0);
                    fightEnd.setDrop(null);
                    fightEnd.setGroup(bm.attackGroupBackup);
                    fightEnd.setChapterId(null);
                    fightEnd.refreshView(Cache.WIN_WORD);
                    this.addChild(fightEnd);
                    SoundManager.playMusic(res.battlewinbgm, false);
                }, 5.0, this);
            }, this);

            Loading.add();
            Netty.shared().sendPackage(SVRCMD.AfterTowerFight, [bm.signCode, hero_obj]);
        }
        else if(MAINSCENE.currentViewStatus == MAINSCENE.NOENDTOWER_VIEW || MAINSCENE.currentViewStatus == MAINSCENE.NOENDTOWER_EX) // 无尽之塔
        {
            this.NOEndFightEnd(bm);
        }
        else
        {
            EventDispatcher.shared().addListener(SVRCMD.AfterFight, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, cmd);
                Loading.remove();
                gamePlayer.isFighting = false;
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode)
                {
                    var str = LANSTR["error_" + errorcode];
                    if (errorcode == -1)
                        str = LANSTR.errorServer;
                    NextStage.fail();
                    NumUnit.confirm(str, function() {
                        Loading.loadRes(res_main, function() {
                            cc.director.runScene(new MainScene());
                        });
                    }, false);
                    return;
                }
                juggler.delayCall(function() {
                    var isfirst3star = false;
                    if (data.data)
                        isfirst3star = data.data["isFirst3Star"];
                    var fightEnd = new FightEndView(isfirst3star);
                    fightEnd.setBm(bm);
                    fightEnd.setAttackGroup(attackGroup);
                    fightEnd.setStar(star);
                    if (data.data)
                    {
                        fightEnd.setGold(data.data.gold);
                        fightEnd.setDrop(data.data.items);
                    }
                    fightEnd.setHeroExp(Config.chapter[bm.chapterid].hero_exp);
                    if (data.data)
                        fightEnd.setCostSp(data.data.exp);
                    fightEnd.setGroup(bm.attackGroupBackup);
                    fightEnd.setChapterId(bm.chapterid);

                    SoundManager.stopAllSound();
                    if (iswin)
                    {
                        fightEnd.refreshView(Cache.WIN_STAR);
                        SoundManager.playMusic(res.battlewinbgm, false);
                    } else
                    {
                        fightEnd.refreshView(Cache.FAIl);
                        SoundManager.playMusic(res.battlefailbgm, false);
                    }
                    this.addChild(fightEnd);
                }, iswin ? 5 : 3, this);
            }, this);
            Loading.add();
            Netty.shared().sendPackage(SVRCMD.AfterFight, [bm.signCode, iswin, star]);
        }


    },

    onMoneyDrop: function(key, num) {
        this.goldget += num;
        this._coin.setString(this.goldget.toString());
    },

    onItemDrop: function(key, itemlist, unit) {
        var i = 1;
        while (itemlist.length > 0)
        {
            var box = new BattleBox();
            itemlist.splice(0, 1);

            this._topLayer.addChild(box, 3);

            var px = Math.floor(unit.getCurPosition().x + this._characterLayer.getPosition().x);
            var py = Math.floor(unit.getCurPosition().y + this._characterLayer.getPosition().y);
            box.setPosition(cc.p(px, py));
            var p1 = cc.p(px, py);
            var p2 = cc.p(px - 50 * i, py + 100);
            var p3 = cc.p(px - 70 - 50 * i - Math.floor(Math.random() * 20), 220 + Math.floor(Math.random() * 20));

            var a1 = cc.BezierTo.create(.5, [p1, p2, p3]);
            box.runAction(a1);
            i++;
        }
    },

    onBoxAddOne: function(key) {
        this.boxget += 1;
        this._box.setString(this.boxget);
    },

    /**
     * Biên bản replay của trận Đấu trường vừa chạy — do CHÍNH engine ghi ra (BattleManager record = true
     * ⇒ ReplayData). ReplayScene phát lại đúng biên bản này nên "xem lại" ra đúng trận, cùng kết quả.
     * Trả "" khi chưa có biên bản: server KHÔNG được bịa replay.
     */
    arenaReplayData: function(bm) {
        return arenaReplayJson(bm);
    },

    /**
     * Báo kết quả THẬT của trận: ArenaFightReport [fighter_id, isWin, seed, biên bản replay]. Server áp
     * hạng + lịch sử theo đúng kết quả này và lưu biên bản (ArenaFightHistory / GetChatFightData). Mỗi
     * trận chỉ báo MỘT lần (arenaSettled).
     */
    /** T66: thoát giữa trận server-settle ⇒ báo server chốt lịch sử ngay (1 lần cho mỗi trận). */
    sendArenaQuit: function(obj, foeId) {
        var id = Number(foeId) || 0;
        if (!id || !obj || obj.quitSent) return;
        obj.quitSent = true;
        try { Netty.shared().sendPackage("ArenaFightQuit", [id]); } catch (e) { cc.log("ArenaFightQuit error: " + e); }
    },

    reportArenaFight: function(bm) {
        if (!bm || !bm.arenaFoeId || bm.arenaSettled) return;
        // #119: KHÔNG báo một trận không có biên bản. Biên bản do chính engine ghi (bm.replaydata, đặt
        // trong BattleManager.battleEnd) — không có nó thì server không lưu được gì ⇒ dòng lịch sử
        // "Bại" không xem lại được, đúng lỗi người dùng báo. Thà không ghi trận (lượt đã tiêu, server
        // bỏ biên nhận sau TTL) còn hơn ghi một trận không xem lại được / một kết quả không do trận.
        var replay = this.arenaReplayData(bm);
        if (!replay) {
            cc.log("arena: chưa có biên bản replay — không báo kết quả trận (không bịa)");
            return;
        }
        bm.arenaSettled = true;
        var seedVal = Number(bm.arenaSeed) || Number(this.seed) || 0;
        try {
            Netty.shared().sendPackage("ArenaFightReport",
                [Number(bm.arenaFoeId), bm.result ? 1 : 0, seedVal, replay]);
        } catch (e) {
            cc.log("ArenaFightReport error: " + e);
        }
    },

    /**
     * Thoát giữa trận: CHỈ bỏ qua phần XEM — trận vẫn tính đến hết (PkTeamSet.js:566 "Skip battle
     * show? (Be added to the battle record)"), kết quả do chính trận quyết định, KHÔNG phải thua.
     * `runOutBattle` chạy nốt bằng CHÍNH engine với cùng seed/trạng thái (cùng bước 16 ms) mà không vẽ,
     * rồi báo kết quả thật + biên bản replay (đúng trận người chơi vừa xem một phần).
     *
     * #119: phải gọi TRƯỚC `BattleManager.quit()` — quit() đặt isBattleInRunning = false và
     * clearIdea()/unit.reset(true) hồi đầy máu mọi unit, nên sau đó engine KHÔNG mô phỏng nốt được nữa
     * (battleTime() trả 0). Nơi gọi: ExitBattlePanel (nút "Thoát chiến đấu") và FightScene.onExit.
     */
    // `sceneExit` = đang bị HỦY CẢNH (onExit) chứ không phải người chơi bấm "Thoát" (ExitBattlePanel).
    // Chuyển ván Lôi Đài / Liên server mở FightScene MỚI ⇒ cảnh cũ onExit — lúc đó `darkLeft/crossLeft` = ván
    // này đã xong, đang mở ván kế: KHÔNG được chốt/mô phỏng nốt (sẽ destroy engine của cảnh mới ⇒ đứng hình
    // ở ván kế — lỗi 18/11). Chỉ chốt khi THOÁT THẬT (bấm Thoát) hoặc cảnh bị hủy giữa ván.
    finishArenaFight: function(sceneExit) {
        // J479: trận đã giao cho ArenaRunout — onExit gọi lại KHÔNG được báo biên bản dở dang.
        if (this._arenaBg) return;
        var bm = this.bmList && this.bmList[0];
        if (sceneExit && bm && ((bm.darkArenaMatch && bm.darkLeft) || (bm.crossArenaMatch && bm.crossLeft))) return;
        // 18/11 (J298): T66 "thoát là gửi ArenaFightQuit" ĐÃ BỎ cho Lôi Đài / Liên server nhiều ván: Quit
        // chốt NGAY theo mô phỏng của server, khác trận người chơi vừa xem (xem thắng 2 ván, thoát ra thành
        // thua 3-0). Nay mọi đường thoát đều mô phỏng nốt bằng CHÍNH engine (cùng seed) rồi báo
        // ArenaFightReport — server chốt theo trận người chơi vừa xem (T61); chỉ khi không có biên bản mới Quit.
        // J64: Lôi Đài — kể cả đang ở màn kết quả một ván (darkLeft) vẫn phải mô phỏng nốt các ván còn lại.
        if (bm && bm.darkArenaMatch && typeof ShadowArenaLocal !== "undefined") {
            if (ShadowArenaLocal.finishAll(bm, this) === "bg") this._arenaBg = true;   // J479
            return;
        }
        if (bm && bm.darkArenaMatch) return;
        // J109: Liên server 7v7 — như trên (mô phỏng nốt + báo, không Quit).
        if (bm && bm.crossArenaMatch && typeof CrossArenaLive !== "undefined") {
            if (CrossArenaLive.finishAll(bm, this) === "bg") this._arenaBg = true;   // J479
            return;
        }
        if (bm && bm.crossArenaMatch) return;
        if (!bm || !bm.arenaFoeId || bm.arenaSettled) return;
        var mgr = BattleManager.shared();
        if (mgr && mgr.isBattleInRunning) {
            this._arenaQuit = true;
            // J479: chạy nốt KHÔNG VẼ — như Lôi Đài/Liên server (#139). Trước đây đường 1 ván để nguyên
            // listener UI ⇒ mỗi chiêu/đòn/buff còn lại dựng DragonBones + âm thanh + số sát thương dồn
            // trong MỘT khung hình (iOS không JIT: treo nhiều giây). Engine không đọc gì từ phần vẽ
            // (server chạy cùng engine không có listener UI, golden khớp từng byte) ⇒ kết quả không đổi.
            try {
                var ed = EventDispatcher.shared();
                for (var k in BattleEvent) if (typeof BattleEvent[k] === "string") ed.removeListener(BattleEvent[k]);
                if (typeof FightDataManager !== "undefined" && FightDataManager.destroyInstance) FightDataManager.destroyInstance();
            } catch (e) { cc.log("arena mute battle listeners: " + e); }
            // J479: chạy nốt Ở NỀN (về làng ngay) rồi báo — đúng 2 dòng cuối hàm này của bản đồng bộ.
            var layer = this, bg = false;
            try {
                bg = ArenaRunout.start(mgr, [ArenaRunout.RUN, function() {
                    layer.reportArenaFight(bm);
                    if (!bm.arenaSettled) layer.sendArenaQuit(bm, bm.arenaFoeId);
                }], "arena");
            } catch (e) { cc.log("ArenaRunout.start: " + e); bg = false; }
            if (bg) { this._arenaBg = true; return; }
            var t0 = Date.now();
            try { mgr.runOutBattle(); } catch (e) { cc.log("arena runOutBattle error: " + e); }
            cc.log("[runout] arena sync ms=" + (Date.now() - t0));
            ArenaRunout.diag({mode: "sync", tag: "arena", ms: Date.now() - t0});
        }
        // T45d (1 ván: Đấu trường thường / Liên server 1v1): server_settle cũng báo kết quả THẬT của trận
        // người chơi vừa xem thay vì Quit; không có biên bản ⇒ Quit cho server tự chốt (không mất lượt).
        this.reportArenaFight(bm);
        if (!bm.arenaSettled) this.sendArenaQuit(bm, bm.arenaFoeId);
    },

    /**
     * 战斗结束
     * @param key
     * @param bmlist
     */
    onBattleEnd: function(key, bmlist) {
        // #117: thoát giữa trận (finishArenaFight) tự mô phỏng nốt rồi báo kết quả — lúc đó KHÔNG vẽ
        // bảng kết quả nữa (cảnh đang bị thay bằng màn khác).
        if (this._arenaQuit) return;
        //如果有人在跑停下来
        var characters = this._characterLayer.getAllCharacters();
        for (var i in characters)
        {
            if (characters[i].actionState == KACTIONSTATE_WALK)
            {
                characters[i].idle();
            }

            //关闭角色位置同步(清除人物身上特效）
            characters[i].clearBuffEffect();
            characters[i].syncDataPosition = false;
        }

        var bm = bmlist[0];
        // J64: Lôi Đài 3 ván — mỗi ván một FightScene (Đội 1/2/3 đấu T1/T2/T3 địch). Kết quả + biên bản
        // gom vào bm.darkArenaMatch; ShadowArenaLocal mở ván kế và chỉ báo server ở ván 3. Không đi qua
        // đường ArenaFightReport một trận của #117.
        if (bm.darkArenaMatch && typeof ShadowArenaLocal !== "undefined") {
            var darkLayer = this;
            juggler.delayCall(function() { ShadowArenaLocal.roundEnd(bm, darkLayer); }, 0);
            return;
        }
        // J109: Liên server 7v7 (7 ván, thắng 4) — kết quả + biên bản gom vào bm.crossArenaMatch;
        // CrossArenaLive mở ván kế và chỉ báo server ở ván quyết định. Không đi qua đường
        // ArenaFightReport một trận của #117.
        if (bm.crossArenaMatch && typeof CrossArenaLive !== "undefined") {
            var crossLayer = this;
            juggler.delayCall(function() { CrossArenaLive.roundEnd(bm, crossLayer); }, 0);
            return;
        }
        if (bm.chapterid > 60000 && bm.chapterid < 60016) // 忍界争霸
        {
            this.expeditionEndHandler(bm);
            juggler.delayCall(this.playWinAction, 1.5, this);
            return;
        }

        if (this.lock && this.firstplay)
        {
            var iswin = bm.result;
            var _this = this;

            // Báo cáo kết quả thật của sàn đấu FightScene về Server cho Arena (Đấu Trường) — kèm biên
            // bản replay của CHÍNH trận vừa chạy để server lưu cho "xem lại"/"chia sẻ trận" (#117).
            // Báo ở KHUNG HÌNH SAU: BattleManager.battleEnd() phát sự kiện này TRƯỚC khi đặt
            // `replaydata.data.maxframetime` + tổng sát thương, nên báo ngay tại đây là thiếu dữ liệu.
            if ((typeof MAINSCENE !== 'undefined' && MAINSCENE.currentViewStatus == MAINSCENE.PK_VIEW) || bm.arenaFoeId) {
                var self = this;
                juggler.delayCall(function() { self.reportArenaFight(bm); }, 0);
            }

            juggler.delayCall(function() {
                //竞技场挑战
                var fightEnd = new FightEndView();
                var attackGroup = [];
                for (var i in bm.attackGroup)
                {
                    attackGroup.push(bm.attackGroup[i].clone());
                }
                fightEnd.setBm(bm);
                //            fightEnd.setStar(3);
                fightEnd.setAttackGroup(attackGroup);
                fightEnd.setGold(0);
                fightEnd.setHeroExp(0);
                fightEnd.setDrop([]);
                fightEnd.setCostSp(0);
                fightEnd.setGroup(bm.attackGroupBackup);
                fightEnd.setChapterId(0);
                if (bm.result)
                    fightEnd.refreshView(Cache.WIN_WORD);
                else
                    fightEnd.refreshView(Cache.FAIl);
                _this.addChild(fightEnd);
            }, iswin ? 5 : 3, this);
        }

        if (this.lock && !this.firstplay)
        {
            this.scheduleOnce(function() {
                //是录像播放，不需要联系服务器
                var fightEnd = new PkVideoEndView(bm);
                this.addChild(fightEnd);
            }, 2);
            return;
        }

        // 据点的掠夺
        if (!this.lock && this.firstplay)
        {
            this.PlunderFightEnd(bm);
            juggler.delayCall(this.playWinAction, 1.5, this);
            return;
        }

        if (!bm.result)
        {
            this.setCurBattleLvl(this.getCurBattleLvl() + 1);
            //如果战败，则弹出失败界面
            this.communicateToSvr();
            return;
        }

        this.setCurBattleLvl(this.getCurBattleLvl() + 1);

        if (this.getCurBattleLvl() == this.bmList.length)
        {
            var callFunc = function()
            {
                this.playWinAction()

                //已是最后一关，弹胜利界面
                this.communicateToSvr();
            }

            juggler.delayCall(callFunc, 1, this);

        } else
        {

            if (BattleManager.shared().ai.isAutoFightOpen())
            {
                //还有其他关卡，自动进入下一关
                this._waitingGo = true;
                juggler.delayCall(this.gotoNextBattle, 2, this);
            } else
            {
                //还有其他关卡，显示继续箭头
                this.goBtn = cc.Sprite.create(UiRes.button_arrow_right);
                this.goBtn.setPosition(cc.pSub(cc.p(WINSIZE.width - 100, WINSIZE.height / 2), BATTLE_POSITION));

                var tween = juggler.tween(this.goBtn, 0.5, { x: this.goBtn.getPosition().x - 30 });
                tween.reverse = true;
                tween.repeatCount = 0;
                this.addAnimation(this.goBtn);

                this._waitingGo = true;

                var self = this;
                var onTouch = cc.EventListener.create({
                    event: cc.EventListener.TOUCH_ONE_BY_ONE,
                    swallowTouches: true, // 只会触发一个
                    onTouchBegan: function(touch, event) {
                        var target = event.getCurrentTarget();
                        var locationInNode = target.convertToNodeSpace(touch.getLocation());
                        var rect = cc.rect(-30, -100, self.goBtn.width + 60, self.goBtn.height + 200);

                        if (cc.rectContainsPoint(rect, locationInNode))
                        {
                            return true;
                        }
                        return false;
                    },

                    onTouchEnded: function(touch, event) {
                        //进入下一关卡
                        self.gotoNextBattle();
                    }
                });
                cc.eventManager.addListener(onTouch, this.goBtn);
            }
        }
    },

    // 据点的抢夺
    PlunderFightEnd: function(bm) {
        var iswin = bm.result;
        var is_win = 1;
        if (!iswin)
        {
            MineralData.PlunderData = null;
            MineralData.PlunderWin = false;
            MineralData.tg_num = 0
            is_win = 0;
        }

        EventDispatcher.shared().addListener(SVRCMD.AfterPlunderTreasure, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, cmd);
            Loading.remove();
            // Cờ "đang trong trận" phải hạ ở MỌI đường kết thúc, kể cả đường lỗi: trước đây ba đường
            // cướp kho / tháp vô hạn / chiến dịch không hạ nên cờ treo vĩnh viễn (T3q3).
            gamePlayer.isFighting = false;
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                var str = LANSTR["error_" + errorcode];
                if (errorcode == -1)
                    str = LANSTR.errorServer;

                if (! str) {
                    // Không còn mã nào lạ: server trả mã có trong bảng lỗi. Nếu vẫn lạ thì nói tiếng
                    // Việt (trước đây hiện "check fight error: N" cho người chơi — T3q5).
                    str = "Lỗi không xác định (mã " + errorcode + "). Vui lòng thử lại sau."
                }

                NumUnit.confirm(str, function() {
                    Loading.loadRes(res_main, function() {
                        cc.director.runScene(new MainScene());
                    });
                }, false);
                return;
            }

            juggler.delayCall(function() {
                var fightEnd = new FightEndView();
                var attackGroup = [];
                for (var i in bm.attackGroup)
                {
                    attackGroup.push(bm.attackGroup[i].clone());
                }
                fightEnd.setBm(bm);
                fightEnd.setAttackGroup(attackGroup);
                fightEnd.setGold(Number(data.data.gold) || 0);
                fightEnd.setHeroExp(0);
                fightEnd.setDrop((data.data.items || []).map(function(item) {
                    return {item_id: item.item_id, amount: item.amount, type: item.type};
                }));
                fightEnd.setCostSp(0);
                fightEnd.setGroup(bm.attackGroupBackup);
                fightEnd.setChapterId(0);
                if (bm.result)
                {
                    fightEnd.refreshView(Cache.WIN_WORD);
                    MineralData.PlunderWin = true;
                    MineralData.tg_num = data.data.tg_num
                }
                else
                    fightEnd.refreshView(Cache.FAIl);
                this.addChild(fightEnd);

            }, iswin ? 5 : 3, this);

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.AfterPlunderTreasure, [bm.signCode, is_win, this.collectFightData(bm)]);
    },

    collectFightData: function(bm) {
        return JSON.stringify({
            "skillCastList"     : bm.skillCastList || [],
            "WINSIZE"           : WINSIZE,
            "BATTLE_POSITION"   : BATTLE_POSITION,
        })
    },

    // 无尽之塔结束处理
    NOEndFightEnd: function(bm) {
        var iswin = bm.result;
        var is_win = iswin ? 1 : 0

        EventDispatcher.shared().addListener(SVRCMD.AfterNoEndTowerFight, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, cmd);
            Loading.remove();
            gamePlayer.isFighting = false;   // tháp vô hạn: hạ cờ ở cả đường thắng và đường lỗi
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                var str = LANSTR["error_" + errorcode];
                if (errorcode == -1)
                    str = LANSTR.errorServer;

                if (! str) {
                    // Không còn mã nào lạ: server trả mã có trong bảng lỗi. Nếu vẫn lạ thì nói tiếng
                    // Việt (trước đây hiện "check fight error: N" cho người chơi — T3q5).
                    str = "Lỗi không xác định (mã " + errorcode + "). Vui lòng thử lại sau."
                }

                NumUnit.confirm(str, function() {
                    Loading.loadRes(res_main, function() {
                        cc.director.runScene(new MainScene());
                    });
                }, false);
                return;
            }

            juggler.delayCall(function() {
                SoundManager.stopAllSound();
                var fightEnd = new FightEndView();
                var attackGroup = [];
                for (var i in bm.attackGroup)
                {
                    attackGroup.push(bm.attackGroup[i].clone());
                }
                fightEnd.setBm(bm);
                fightEnd.setAttackGroup(attackGroup);
                fightEnd.setGold(0);
                fightEnd.setHeroExp(0);
                fightEnd.setDrop([]);
                fightEnd.setCostSp(0);
                fightEnd.setGroup(bm.attackGroupBackup);
                fightEnd.setChapterId(null);
                if (bm.result)
                {
                    fightEnd.refreshView(Cache.WIN_WORD);
                }
                else
                    fightEnd.refreshView(Cache.FAIl);
                this.addChild(fightEnd);
                SoundManager.playMusic(res.battlewinbgm, false);

            }, iswin ? 5 : 3, this);

        }, this);


        Loading.add();
        Netty.shared().sendPackage(SVRCMD.AfterNoEndTowerFight, [bm.signCode, is_win, this.collectFightData(bm)]);
    },

    /**
     * 争霸赛结束处理
     * @param bm
     */
    expeditionEndHandler: function(bm) {
        var attackGroup = [];
        for (var i in bm.attackGroup)
        {
            attackGroup.push(bm.attackGroup[i].clone());
        }

        var attackGroupBackup = bm.attackGroupBackup;
        if (bm.attackGroupBackup == null || bm.attackGroupBackup.length == 0)
        {
            attackGroupBackup = bm.attackGroup;
        }
        var defenceGroupBackup = bm.defenceGroupBackup;
        if (bm.defenceGroupBackup == null || bm.defenceGroupBackup.length == 0)
        {
            defenceGroupBackup = bm.defenceGroup;
        }

        var hero_obj = {};  // 自己英雄数据
        var hire_obj = {};  // 佣兵数据
        for (var i in attackGroupBackup)
        {
            if (attackGroupBackup[i].hero.id <= Hero.Hire_ID_BASE)
            {
                hero_obj[attackGroupBackup[i].hero.id] = {
                    id: attackGroupBackup[i].hero.id,
                    hp: attackGroupBackup[i].getHp(),
                    power: attackGroupBackup[i].getPower()
                }
            } else
            {        // 当为佣兵时
                hire_obj[attackGroupBackup[i].hero.id] = {
                    id: attackGroupBackup[i].hero.id,
                    hp: attackGroupBackup[i].getHp(),
                    power: attackGroupBackup[i].getPower()
                }
            }
        }
        var npc_obj = {};   // 敌方英雄数据
        for (var i in defenceGroupBackup)
        {
            npc_obj[defenceGroupBackup[i].hero.id] = {
                id: defenceGroupBackup[i].hero.id,
                hp: defenceGroupBackup[i].getHp(),
                power: defenceGroupBackup[i].getPower()
            }
        }

        var iswin = bm.result;
        var is_win = iswin ? 1 : 0;

        // 防作弊
        var isDieAll = true;
        for (var i in defenceGroupBackup)
        {
            if (defenceGroupBackup[i].getHp() > 0)
            {
                isDieAll = false;
            }
        }
        if (!iswin && isDieAll)
        {   // 当打输 并且 对方全死（作弊时会出现）
            juggler.delayCall(function() {
                var fightEnd = new FightEndView();
                fightEnd.setBm(bm);
                fightEnd.setAttackGroup(attackGroup);
                //                fightEnd.setStar(star);
                fightEnd.setGold(0);
                fightEnd.setHeroExp(0);
                fightEnd.setDrop([]);
                fightEnd.setCostSp(0);
                fightEnd.setGroup(bm.attackGroupBackup);
                fightEnd.setChapterId(0);
                if (bm.result)
                    fightEnd.refreshView(Cache.WIN_WORD);
                else
                    fightEnd.refreshView(Cache.FAIl);
                cc.director.getRunningScene().addChild(fightEnd, 10);
            }, iswin ? 5 : 3, this);

            return;
        }

        var _this = this;
        EventDispatcher.shared().addListener(SVRCMD.AfterNinjaFight, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, cmd);
            Loading.remove();
            gamePlayer.isFighting = false;   // chiến dịch: hạ cờ ở cả đường thắng và đường lỗi
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                var str = LANSTR["error_" + errorcode];
                if (errorcode == -1)
                    str = LANSTR.errorServer;
                NumUnit.confirm(str, function() {
                    Loading.loadRes(res_main, function() {
                        cc.director.runScene(new MainScene());
                    });
                }, false);
                return;
            }
            juggler.delayCall(function() {
                var fightEnd = new FightEndView();
                fightEnd.setBm(bm);
                fightEnd.setAttackGroup(attackGroup);
                //                fightEnd.setStar(star);
                fightEnd.setGold(0);
                fightEnd.setHeroExp(0);
                fightEnd.setDrop([]);
                fightEnd.setCostSp(0);
                fightEnd.setGroup(bm.attackGroupBackup);
                fightEnd.setChapterId(0);
                if (bm.result)
                    fightEnd.refreshView(Cache.WIN_WORD);
                else
                    fightEnd.refreshView(Cache.FAIl);
                cc.director.getRunningScene().addChild(fightEnd, 10);
            }, iswin ? 5 : 3, this);
        }, _this);
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.AfterNinjaFight, [bm.signCode, is_win, hero_obj, npc_obj, hire_obj]);
    },

    /**
     * 播放胜利动作
     */
    playWinAction: function() {
        FightDataManager.instance().sweepDead(true);   // J395 (A4): hình đã chết mà còn đứng thì ngã trước, không ăn mừng
        var characters = this._characterLayer.getAllCharacters();
        for (var i in characters)
        {
            if (characters[i].actionState != KACTIONSTATE_KNOCKEDOUT)
            {
                characters[i].clearBuffEffect();
                characters[i].win();
            }
        }
        cc.audioEngine.stopMusic(false);
        SoundManager.playEffect(res.battleApplauseBgm, false);
    },

    //进入下一关卡
    gotoNextBattle: function() {
        if (!this._waitingGo)
        {
            return;
        }

        //清除人物身上特效
        var characters = this._characterLayer.getAllCharacters();
        for (var i = 0; i < characters.length; i++)
        {
            characters[i].clearAnimations();
        }

        if (this.goBtn != null)
        {
            this.removeAnimation(this.goBtn);
            this.goBtn = null;
        }

        //移动角色
        this.schedule(this.moveCharacterToNext, .01);
        this._movingNext = true;

        //为每个角色回复生命和能量
        var bm = BattleManager.shared().battleModle;
        var atkgroup = bm.attackGroup;
        for (var i = 0; i < atkgroup.length; i++)
        {
            //回复血量
            var unit = atkgroup[i];
            if (unit.getHp() > 0)
            {
                var resume = Math.floor(unit.getMaxHp() * (
                    (unit.hero.type == 1 ? .2 : (
                        unit.hero.type == 2 ? .15 : .1
                    ))
                ));
                unit.setHp(unit.getHp() + resume);
                var character = null;
                var characters = this._characterLayer.getAllCharacters();
                for (var j in characters)
                {
                    if (characters[j].data == unit)
                    {
                        character = characters[j];
                        break;
                    }
                }
                if (character != null)
                {
                    FightDataManager.instance().flyNumber(character, resume, 0, 1);
                }
                unit.setPower(unit.getPower() + 10);
            }

        }

        //满能量声音重置
        this.fightHudPanel.resetBaSound();

        this._waitingGo = false;
    },

    moveCharacterToNext: function(dt) {
        var minpos = 9999;
        for (var i = 0; i < this._characterLayer._charactersArr.length; i++)
        {
            var c = this._characterLayer._charactersArr[i];
            if (!c || c.actionState == KACTIONSTATE_KNOCKEDOUT) continue;
            c.syncDataPosition = false
            c.setScale(1);
            c.walk();
            c.x += 7 * BattleManager.shared().getSpeed();
            minpos = Math.min(minpos, c.x);
        }

        //如果最小位置的角色已出画面，则停止移动，初始化战斗场景准备进入下一场战斗
        if (minpos > WINSIZE.width - this._characterLayer.x + 100)
        {
            this.unschedule(this.moveCharacterToNext);
            this._movingNext = false;
            this.cleanBattleView();
            this.onDataReady();
        }
    },

    // getBattleModel: function (jsonObj) {
    //     var alist = jsonObj.agroup;
    //     var blist = jsonObj.dgroup;
    //     var bm = new BattleModle();
    //     var ag = new Array();
    //     var dg = new Array();

    //     for (var i = 0; i < alist.length; i++)
    //     {
    //         var unit = UnitGenerater.gen(alist[i]);
    //         unit.id = i + 1;
    //         ag.push(unit);
    //     }

    //     for (var j = 0; j < blist.length; j++)
    //     {
    //         var unit = UnitGenerater.gen(blist[j]);
    //         unit.id = 11 + j;
    //         dg.push(unit);
    //     }

    //     bm.attackGroup = ag;
    //     bm.defenceGroup = dg;

    //     return bm;
    // },

    // getChapterBattleModel:function (jsonObj) {
    //     var alist = jsonObj.agroup;
    //     var bm = new BattleModle();
    //     var ag = new Array();
    //     var dg = new Array();

    //     for (var i = 0; i < alist.length; i++)
    //     {
    //         var unit = UnitGenerater.gen(alist[i]);
    //         unit.id = i + 1;
    //         ag.push(unit);
    //     }

    //     var waveData = Config.chapter_npc[jsonObj.chapter_id][jsonObj.difficulty][jsonObj.wave]

    //     for (var k = 0; k < waveData.length; k++)
    //     {
    //         var mu = MonsterUnitGenerater.gen(waveData[k].hero_id, waveData[k].hero_quality, waveData[k].hero_level, waveData[k].isboss == 1);
    //         mu.id = 11 + k;
    //         dg.push(mu);
    //     }

    //     bm.attackGroup = ag;
    //     bm.defenceGroup = dg;
    //     return bm;
    // },

    onDataReady: function() {
        // var m = testBattleData
        // var bm = this.getChapterBattleModel(m)
        // this.seed = m.seed
        // var para = null
        // var para = JSON.parse(m["para"])

        var bm = this.bmList[this.getCurBattleLvl()];
        if (this.getCurBattleLvl() > 0)
        {
            this.changeBackground(this.bglist[this.getCurBattleLvl()]);


            //同步Unit的血量和能量
            var obm = this.bmList[this.getCurBattleLvl() - 1];
            for (var i = 0; i < obm.attackGroupBackup.length; i++)
            {
                for (var j = 0; j < bm.attackGroup.length; j++)
                {
                    if (obm.attackGroupBackup[i].id == bm.attackGroup[j].id)
                    {
                        bm.attackGroup[j].setHp(obm.attackGroupBackup[i].getHp());
                        bm.attackGroup[j].setPower(obm.attackGroupBackup[i].getPower());

                        var av = this.fightHudPanel.getAvatarByUnitid(bm.attackGroup[j].id);
                        if (av)
                        {
                            av.unit = bm.attackGroup[j];
                            av.setPersetHMImmd();
                        }
                    }
                }
            }
        }

        //战斗开始
        BattleManager.shared().init();
        if (bm) bm.seed = this.seed;
        // BattleManager.shared().beginWithModle(bm, false, this.seed, para);
        // #117: trận Đấu trường client tự chạy phải GHI biên bản NGAY TỪ ĐẦU (record = true) — engine ghi
        // cả frame, nên thoát giữa trận vẫn mô phỏng nốt được bằng cùng seed (finishArenaFight) và
        // "Lịch sử → xem lại" phát lại đúng trận này. Các chế độ khác giữ nguyên record = false.
        BattleManager.shared().beginWithModle(bm, !!(bm && bm.arenaFoeId), this.seed);
        if (this.lock)
        {
            BattleManager.shared().ai.autoFight(true);
        }

        this.refreshFloor();

        if (this.getCurBattleLvl() == 0)
        {
            if (BattleManager.shared().battleModle)
            {
                var g = null;
                if (BattleManager.shared().battleModle.isAttackAvatar)
                    g = BattleManager.shared().battleModle.attackGroup;
                else
                    g = BattleManager.shared().battleModle.defenceGroup;
                this.fightHudPanel.setData(g);
            }
        }

        // 是否有对话
        if (bm.chapterid == gameMap.chapterNow)
        {
            for (var wave in Config.dialog[bm.chapterid])
            {
                if (this.getCurBattleLvl() + 1 == wave)
                {
                    var lastChapter = parseInt(gameMap.lastDialogId / 10);
                    var lastWave = gameMap.lastDialogId % 10;
                    if (lastChapter != bm.chapterid || lastWave < wave)
                    {
                        this.scheduleOnce(function() {
                            this.onPauseDialog();

                            var fightDialog = new FightDialog(Config.dialog[bm.chapterid][wave], null, BattleManager.shared().ai.isAutoFightOpen());
                            cc.director.getRunningScene().addChild(fightDialog, 2);
                        }, 0.5);
                    }
                    break;
                }
            }
        }
    },

    refreshFloor: function() {
        this._floorTxt.setString((this.getCurBattleLvl() + 1));
        if (this.getCurBattleLvl() + 1 == this.bmList.length && this.bmList.length == 1)
        {
            this._floorTxt.setVisible(false);
            this._floorTxt2.setVisible(false);
        } else
        {
            this._floorTxt.setVisible(true);
            this._floorTxt2.setVisible(true);
        }
    },

    getCurBattleLvl: function() {
        if (this.curbattleLevel == 0)
        {
            this.setCurBattleLvl(0);
        }
        var rtn = zip_inflate(this.curbattleLevel);
        return rtn;
    },

    setCurBattleLvl: function(lv) {
        lv = zip_deflate(lv);
        this.curbattleLevel = lv;
    }


});

FightLayer.create = function(bglist, bmlist, lock, canauto, firstplay, seed) {
    var layer = new FightLayer();

    if (layer && layer.initWith(bglist, bmlist, lock, canauto, firstplay, seed))
    {
        return layer;
    }
    return null;
};


/**
 * 角色人物层
 */
var CharacterLayer = cc.Layer.extend({

    /**
     * 角色动画数据
     */
    _charactersArr: null,

    init: function() {
        var bRect = false;
        if (this._super())
        {
            this._charactersArr = [];
            this._charactersById = Object.create(null);
            this.setPosition(BATTLE_POSITION);
            this.setAnchorPoint(cc.p(0, 0));
            bRect = true;
        }

        return bRect;
    },

    updateZOrder: function(dt) {
        if (!this._charactersArr || !this._charactersArr.length) return;

        for (var i = 0; i < this._charactersArr.length; ++i)
        {
            for (var j = i + 1; j < this._charactersArr.length; j++)
            {
                //如果Y值较小，Z值也较小时
                if (this._charactersArr[i].y < this._charactersArr[j].y && this._charactersArr[i].getLocalZOrder() < this._charactersArr[j].getLocalZOrder())
                {
                    //如果角色正在飞行中，则不排序
                    if (!this._charactersArr[i].syncDataPosition || !this._charactersArr[j].syncDataPosition)
                    {
                        continue;
                    }
                    FightDataManager.instance().reorderCharactersByAltitude();
                    return; // A single full reorder resolves all inversions for this frame.
                }
            }
        }
    },

    clear: function() {
        if (!this._charactersArr || !this._charactersArr.length) return;

        while (this._charactersArr.length > 0)
        {
            this.removeCharacter(this._charactersArr[0]);
        }
    },

    addCharacter: function(character) {
        juggler.add(character);
        this.addChild(character);
        this._charactersArr.push(character);
        if (!this._charactersById[character.data.id]) this._charactersById[character.data.id] = character;
    },

    removeCharacter: function(character) {
        var characters = this._charactersArr;
        var index = characters.indexOf(character);
        if (index >= 0)
        {
            characters.splice(index, 1);
            if (this._charactersById[character.data.id] === character) {
                delete this._charactersById[character.data.id];
                for (var j = 0; j < characters.length; j++) {
                    if (characters[j].data.id == character.data.id) { this._charactersById[character.data.id] = characters[j]; break; }
                }
            }
            juggler.remove(character);
            juggler.removeTweens(character);
            skillJuggler.remove(character);
            skillJuggler.removeTweens(character);
            character.clearAnimations();
            character.removeFromParent();
        }
    },

    /**
     * 获取所有角色
     */
    getCharacterById: function(id) {
        return this._charactersById[id] || null;
    },

    getAllCharacters: function() {
        return this._charactersArr;
    }

});


CharacterLayer.create = function() {
    var layer = new CharacterLayer();
    if (layer && layer.init())
    {
        return layer;
    }
    return null;
};

/**
 * Biên bản replay của MỘT trận vừa chạy — MỘT chỗ sinh, dùng cho cả Đấu trường (#117/#119) và Lôi Đài
 * 3 ván (J64): FightLayer báo kết quả, và ShadowEmbattleView gom 3 ván (kể cả phần mô phỏng nốt khi
 * người chơi thoát giữa trận). Trả "" khi chưa có biên bản: server KHÔNG được bịa replay.
 */
arenaReplayJson = function(bm) {
    var rd = bm && bm.replaydata;
    if (!rd || typeof rd.modlestr !== "string" || !rd.modlestr || !rd.data) return "";
    // Độ dài trận: BattleManager.battleEnd() đặt `maxframetime` = 0 khi trận kết thúc vì HẾT MÁU
    // (`_runningout` còn 0 lúc đó — chỉ trận hết giờ mới có số > 0). Lấy mốc frame CUỐI đã ghi, đúng
    // độ dài trận và đúng cái ReplayScene cần để dừng ở cuối trận.
    var mf = Number(rd.data.maxframetime) || 0;
    if (!(mf > 0)) {
        for (var k in rd.data) {
            var n = Number(k);
            if (n > mf) mf = n;
        }
    }
    if (!(mf > 0)) return "";
    var rec = {};
    try { rec = JSON.parse(rd.getStringFromData()); } catch (e) { return ""; }
    // Ba trường client đòi khi phát lại (PkTeamSet.js:605) — cùng bộ kiểm với ReplayScene.
    rec.seed = Number(bm.arenaSeed) || 0;
    rec.arena_protocol = 2;
    rec.maxframetime = mf;
    rec.result = !!bm.result;
    try { return JSON.stringify(rec); } catch (e) { return ""; }
};

/**
 * J479: "Thoát chiến đấu" Đấu trường — CHẠY NỐT Ở NỀN, chia lát theo khung hình.
 * Trước đây `runOutBattle()` chạy nốt cả trận trong MỘT khung hình (đội mạnh: 2,8 s CPU máy tính có JIT,
 * 6,9 s không JIT ⇒ iPhone treo 15–25 s, prod pid 25 04/12). T45d "để server chốt" nhanh nhưng SAI
 * (server lệch client 51/3238 trận 7 ngày — lý do J298 bỏ). Nay: về làng NGAY; CHÍNH phiên engine của trận
 * (cùng manager/seed/RNG) chạy tiếp từng lát ≤ BUDGET ms mỗi khung hình, xong mới báo ArenaFightReport ⇒
 * kết quả + biên bản y hệt chạy đồng bộ (t479 so từng byte).
 * Cô lập: mỗi lát tạm đặt các singleton engine (BattleManager/BattleAI/ActionGenerater) về đúng của trận rồi
 * trả lại; mảng dùng chung trên prototype (groundGrounp, castingBigSkill*) được tách bản riêng.
 * Trận mới (FightScene/ReplayScene dựng, hay gửi ArenaFight) ⇒ flush() chạy hết phần còn lại TRƯỚC, để
 * server nhận Report trước khi tự chốt bằng kết quả của nó (bg_settle flush khi có trận mới cùng loại).
 */
var ArenaRunout = {
    BUDGET: 8,
    RUN: "RUN",
    job: null,
    _swap: function(job, enter) {
        if (enter) {
            job.saved = { m: _battle_manager_shared, c: Cache.battlemng, ai: _battle_AI_shared, g: actionGeneraterInstance };
            _battle_manager_shared = job.mgr; Cache.battlemng = job.mgr;
            _battle_AI_shared = job.ai; actionGeneraterInstance = job.gen;
        } else {
            job.ai = _battle_AI_shared; job.gen = actionGeneraterInstance;
            var s = job.saved || {};
            _battle_manager_shared = s.m || null; Cache.battlemng = s.c || null;
            _battle_AI_shared = s.ai || null; actionGeneraterInstance = s.g || null;
            job.saved = null;
        }
    },
    // Nhận manager của trận + chuỗi bước để chạy ở nền. Bước = ArenaRunout.RUN (chạy nốt trận manager đang có,
    // y hệt BattleManager.runOutBattle) hoặc function(job) gọi trong ngữ cảnh singleton của trận (capture ván,
    // mở ván kế bằng BattleManager.shared().beginWithModle, báo kết quả); hàm có thể trả mảng bước chèn ngay sau nó.
    // false ⇒ người gọi chạy đồng bộ như cũ.
    start: function(mgr, steps, tag) {
        if (ArenaRunout.job) ArenaRunout.flush();
        if (!mgr || !steps) return false;
        var job = { mgr: mgr, list: steps.slice(0), i: 0, running: false, tag: tag || "arena", runErr: null,
            ai: _battle_AI_shared, gen: actionGeneraterInstance, t0: Date.now(), cpu: 0, n: 0 };
        // Mảng dùng chung trên prototype: manager mới (init) / trận mới (beginWithModle) xoá chúng ⇒ tách bản riêng.
        mgr.groundGrounp = (mgr.groundGrounp || []).slice();
        mgr.castingBigSkill = (mgr.castingBigSkill || []).slice();
        mgr.castingBigSkillIds = (mgr.castingBigSkillIds || []).slice();
        mgr.castingBigSkillRemoveOnPoint = (mgr.castingBigSkillRemoveOnPoint || []).slice();
        // Manager nền không nghe ẩn/hiện app (pauseProcess): bản đồng bộ cũ chạy trọn 1 khung hình nên không bao giờ gặp.
        try { EventDispatcher.shared().removeListenerByDelgate(mgr); } catch (e) { }
        // Tách khỏi singleton: cảnh trận đóng (quit/destroyInstance/resetActionSpeed) chỉ đụng manager MỚI.
        _battle_manager_shared = null; Cache.battlemng = null;
        _battle_AI_shared = null; actionGeneraterInstance = null;
        ArenaRunout.job = job;
        var sch = null;
        try { sch = cc.director && cc.director.getScheduler && cc.director.getScheduler(); } catch (e) { sch = null; }
        if (sch) sch.scheduleCallbackForTarget(ArenaRunout, ArenaRunout.tick, 0);
        else ArenaRunout.flush();       // không có scheduler ⇒ chạy hết ngay (như bản đồng bộ)
        return true;
    },
    // Chạy tối đa `budget` ms; true = hết chuỗi bước.
    _run: function(job, budget) {
        var t = Date.now();
        ArenaRunout._swap(job, true);
        try {
            while (job.i < job.list.length) {
                var s = job.list[job.i];
                if (s === ArenaRunout.RUN) {
                    var m = job.mgr, ended = false;
                    try {
                        if (!job.running) {
                            // Cùng thứ tự với BattleManager.runOutBattle (nối liền mạch đồng hồ #119).
                            m.unscheduleUpdate();
                            m._runningout = Math.max(1, Math.round((m._runningprocess * _battle_check_time) / _battle_runningout_split));
                            m.ai.autoFight(true);
                            job.running = true;
                        }
                        do { ended = m.onProcess(); job.n++; } while (!ended && Date.now() - t < budget);
                        if (ended && m.battleTimeup) m.battleEnd();
                    } catch (e) {
                        // Như try/catch quanh runOutBattle() ở bản đồng bộ: ghi lỗi, bước sau tự xử lý (job.runErr).
                        job.runErr = e; ended = true;
                        cc.log("[runout] " + job.tag + " run error: " + e);
                    }
                    if (!ended) break;          // hết ngân sách khung hình này
                    job.running = false; job.i++;
                } else {
                    job.i++;
                    var more = null;
                    try { more = s(job); } catch (e2) { cc.log("[runout] " + job.tag + " step error: " + e2); }
                    if (more && more.length) Array.prototype.splice.apply(job.list, [job.i, 0].concat(more));
                }
                if (Date.now() - t >= budget) break;
            }
        } finally {
            ArenaRunout._swap(job, false);
            job.cpu += Date.now() - t;
        }
        return job.i >= job.list.length;
    },
    tick: function() {
        var job = ArenaRunout.job;
        if (!job) { ArenaRunout._stop(); return; }
        if (ArenaRunout._run(job, ArenaRunout.BUDGET)) ArenaRunout._done(job);
    },
    // Trận mới chen vào (dựng FightScene/ReplayScene, gửi lệnh trận PK) ⇒ chạy hết phần còn lại NGAY.
    flush: function() {
        var job = ArenaRunout.job;
        if (!job) return;
        job.flushed = 1;
        while (!ArenaRunout._run(job, 1e9)) { }
        ArenaRunout._done(job);
    },
    _stop: function() {
        try { cc.director.getScheduler().unscheduleCallbackForTarget(ArenaRunout, ArenaRunout.tick); } catch (e) { }
    },
    _done: function(job) {
        if (ArenaRunout.job === job) ArenaRunout.job = null;
        ArenaRunout._stop();
        var wall = Date.now() - job.t0;
        cc.log("[runout] " + job.tag + " bg cpu=" + job.cpu + " wall=" + wall + " steps=" + job.n);
        ArenaRunout.diag({mode: "bg", tag: job.tag, cpu: job.cpu, wall: wall, n: job.n, flush: job.flushed ? 1 : 0,
            err: job.runErr ? String(job.runErr).slice(0, 200) : undefined});
    },
    // J479: gửi 1 dòng [diag] k:"runout" lên server (grep journal prod) — lỗi gửi không ảnh hưởng trận.
    diag: function(o) {
        try {
            o.k = "runout";
            o.native = (cc.sys && cc.sys.isNative) ? 1 : 0;
            o.ver = (cc.sys && cc.sys.os) || "";
            if (typeof Netty !== "undefined" && Netty.shared) Netty.shared().sendPackage("ClientDiag", o);
        } catch (e) { }
    }
};

/**
 * 战斗场景
 */
var FightScene = cc.Scene.extend({
    ctor: function() {
        try { ArenaRunout.flush(); } catch (e) { cc.log("ArenaRunout.flush: " + e); }   // J479: trận nền xong trước trận mới
        this._super();
    },
    bglist: null,
    bmlist: null,
    canauto: false,
    signcode: null,
    lock: false,
    battleDone: false,
    layer: null,
    firstplay: false,

    onEnter: function() {
        this._super();

        if (cc.sys.isNative)
        {
            dgb.Cocos2dxFactory.destroyInstance();
        }
        if (this.bmlist == null || this.bmlist.length == 0 || this.bglist == null || this.bglist.length == 0)
        {
            cc.log("没有战斗模型");
            return;
        }
        var layer = FightLayer.create(this.bglist, this.bmlist, this.lock, this.canauto, this.firstplay, this.seed);
        this.layer = layer;
        this.addChild(layer);

        // 告知服务器 进入战斗
        gameGuide.setGuideResult("enterFight", 1);

        //初始化战斗监听
        FightDataManager.instance().initBattle();

        SoundManager.stopAllSound();
        if (SoundManager.isEnabled)
        {
            if (MAINSCENE.currentViewStatus == MAINSCENE.PK_VIEW)
            {
                SoundManager.playMusic(res.pkBgm);
            } else if (MAINSCENE.currentViewStatus == MAINSCENE.WAR_VIEW)
            {
                SoundManager.playMusic(res.war_battle);
            } else if (MAINSCENE.currentViewStatus == MAINSCENE.CROSS_WAR_VIEW)
            {
                SoundManager.playMusic(res.cross_war_battle);
            }
            else
            {
                SoundManager.playMusic(res.battlebgm);
            }
        }

        this.battleDone = false;
        this.scheduleUpdate();
    },

    update: function(dt) {
        this._super(dt);
        departJuggler.update(dt);
    },

    onExit: function() {
        // #117: rời cảnh khi trận Đấu trường CHƯA có kết quả (bấm tạm dừng → "Thoát", hoặc cảnh bị thay
        // bằng màn khác): trận vẫn phải tính đến hết — mô phỏng nốt (không vẽ) + báo kết quả thật TRƯỚC
        // khi engine bị huỷ. Thoát không phải thua, và lượt của trận không quay lại.
        if (this.layer && this.layer.finishArenaFight) this.layer.finishArenaFight(true);
        juggler.purge();
        skillJuggler.purge();
        departJuggler.purge();
        FightDataManager.destroyInstance();
        SkillHelper.destroyInstance();
        BattleManager.destroyInstance();
        this.bglist = null;
        this.bmlist = null;
        SoundManager.stopAllSound();
        Loading.removeRes(res_fight);
        BattleManager.shared().resetActionSpeed(1);

        cc.sys.garbageCollect();

        this._super();
    },

    cleanup: function() {
        cc.eventManager.removeAllListeners();
        this._super();
    },

    /**
     * 设置战斗场景数据
     * @param bkglist
     * @param battlemodlelist
     * @param signCode          验证信息
     * @param lock              自动战斗锁定 pk
     * @param canauto           显示 自动战斗按钮
     * @param firstplay         pk第一播放（是否为录像） || 据点的掠夺 true
     */
    setBattleData: function(bkglist, battlemodlelist, signCode, lock, canauto, firstplay, seed) {
        this.canauto = canauto;
        this.bglist = bkglist;
        this.bmlist = battlemodlelist;
        this.signcode = signCode;
        this.lock = lock;
        this.seed = seed;
        // Thời gian trận riêng (chỉ Tháp mở rộng gán fs.fightLastTime); trận khác luôn về mặc định.
        BattleManager.shared().fightLastTime = this.fightLastTime || 0;
        if (firstplay != undefined)
        {
            this.firstplay = firstplay;
        }
    }
});
