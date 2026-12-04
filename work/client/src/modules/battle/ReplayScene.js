/**
 * Created by a2 on 2014/9/30.
 */

/*
战斗场景层*/


var ReplayLayer = cc.Layer.extend({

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

    //锁定操作
    lock: false,

    firstplay: false,

    //战斗模型列表
    bm: null,
    bg: null,

    //data
    _animationsArr: null, //特效数据

    _time: null,   // 每一小层战斗时间
    _time_lable: null,

    timepoint: 0,


    characterviews: null,
    _lastUpdate: 0,
    curfps: 0,
    lowfps: false,           //是否处在一个低性能的情况
    endViewadded: false,
    battleEnded: false,

    bm_arr: null,

    initWith: function(bg, battlemodle, lock, firstplay, bm_arr) {
        var bRet = false;
        if (this.init())
        {
            this._animationsArr = [];

            Loading.addPlist(res_fight);

            this.bg = bg;
            this.bm = battlemodle;
            this.lock = lock;
            this.firstplay = firstplay;
            this.bm_arr = bm_arr;



            //背景层
            this._bgLayer = cc.Layer.create();
            this.changeBackground(this.bg);
            this.addChild(this._bgLayer, -8);

            this.greyMask = cc.Sprite.create();
            this.greyMask.setTextureRect(cc.rect(0, 0, cc.winSize.width, cc.winSize.height));
            this.greyMask.setColor(cc.color(0, 0, 0, 180));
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

            bRet = true;
        }

        return bRet;
    },


    onEnter: function() {
        this._super();
        this.onDataReady();
    },

    renderView: function(dt) {
        juggler.update(dt);
        skillJuggler.update(dt);
        departJuggler.update(dt);
    },

    render: function(dt) {
        this.renderView(dt);

        this._characterLayer.updateZOrder(dt);

        this.onCountdown();

        // T301: bước trận theo THỜI GIAN THẬT, không theo số khung hình. Bản cũ +16 ms mỗi khung × tốc độ ⇒
        // màn 120 Hz (web/điện thoại 120 Hz) chạy x2, 30 Hz chạy x0,5 ("trong game 45s, ngoài 22s").
        // dt của scheduler ĐÃ nhân timeScale = tốc độ x1/x3 (BattleManager.setSpeed) nên không nhân thêm.
        // Trần 30 bước/khung (~0,5 s trận) để khung giật/tạm dừng không nhảy cóc. Huyết Nguyệt/RAID có render riêng.
        this._replayAcc = (this._replayAcc || 0) + Math.max(0, dt || 0) * 1000;
        var replaySteps = Math.min(30, Math.floor(this._replayAcc / _battle_runningout_split));
        this._replayAcc = Math.min(this._replayAcc - replaySteps * _battle_runningout_split, _battle_runningout_split);
        for (i = 0; i < replaySteps; ++i)
        {
            this._time -= _battle_runningout_split;
            this.timepoint += _battle_runningout_split;

            if (this.timepoint > this.bm.replaydata.data.maxframetime)
            {
                if (!this.endViewadded)
                {
                    this.onBattleEnd();
                    this.endViewadded = true;
                }
            }

            this.refreshPosHpMp();

            this.dispatchAction();


            this.genFPS();
            //当帧频小于40帧时，技能延迟较严重，修正视图帧频以适应战斗节奏
            if (this.curfps < 40)
            {
                this.lowfps = true;
                var tofps = Math.floor(24 * this.curfps / 60);
                this.changeViewFps(tofps);
            } else
            {
                if (this.lowfps)
                {
                    this.lowfps = false;
                    this.changeViewFps(this.curfps);
                }
            }
        }
    },

    changeViewFps: function(fr) {
        for (var i = 0; i < this.characterviews.length; i++)
        {
            this.characterviews[i].setFrameRate(fr);
        }
    },

    genFPS: function() {
        if (this._lastUpdate == 0)
        {
            this._lastUpdate = Cache.getServerTime();
            return;
        }
        var spl = Cache.getServerTime() - this._lastUpdate;
        this.curfps = Math.max(Math.floor(1000 / spl), 60);
        this._lastUpdate = Cache.getServerTime();
    },

    dispatchAction: function() {
        var timepoint = this.timepoint;
        var data = this.bm.replaydata.data;
        if (data[timepoint] && data[timepoint].e && data[timepoint].e.length > 0)
        {
            for (var i = 0; i < data[timepoint].e.length; i++)
            {
                var arr = data[timepoint].e[i];
                var evt = arr[0];
                switch (evt)
                {
                    case BattleEvent.onBuffEnd:
                        //                        arr.push(par[1].id);
                        //                        arr.push(par[2].id);
                        //                        arr.push(par[2].effects[0].buffStatus);
                        //                        arr.push(par[2].effects[1].buffStatus);
                        //                        arr.push(par[2].effects[2].buffStatus);
                        EventDispatcher.shared().dispatchEvent(evt, timepoint, { id: arr[1] }, {
                            id: arr[2],
                            effects: [
                                { "buffStatus": arr[3] },
                                { "buffStatus": arr[4] },
                                { "buffStatus": arr[5] }
                            ]
                        });
                        break;
                    case BattleEvent.onRevie:
                        //                        arr.push(par[1].id);
                        EventDispatcher.shared().dispatchEvent(evt, timepoint, { id: arr[1] });
                        break;
                    case BattleEvent.onHurt:
                        //                        arr.push(par[1].id);
                        //                        arr.push(par[2].breakcast?1:0);     //battleAction
                        //                        arr.push(par[2].target.id);
                        //                        arr.push(par[2].target.getCurPosition().x);
                        //                        arr.push(par[2].target.getCurPosition().y);
                        //                        arr.push(par[2].skill.config.id);
                        //                        arr.push(par[2].skill.effects[0].physicDmg);
                        //                        arr.push(par[2].skill.effects[0].magicDmg);
                        //                        arr.push(par[2].skill.effects[0].heal);
                        //                        arr.push(par[2].skill.effects[0].isCritHit);
                        //                        arr.push(par[2].skill.effects[1].physicDmg);
                        //                        arr.push(par[2].skill.effects[1].magicDmg);
                        //                        arr.push(par[2].skill.effects[1].heal);
                        //                        arr.push(par[2].skill.effects[1].isCritHit);
                        //                        arr.push(par[2].skill.effects[2].physicDmg);
                        //                        arr.push(par[2].skill.effects[2].magicDmg);
                        //                        arr.push(par[2].skill.effects[2].heal);
                        //                        arr.push(par[2].skill.effects[2].isCritHit);
                        EventDispatcher.shared().dispatchEvent(evt, timepoint, { id: arr[1] }, {
                            "breakcast": arr[2],
                            "target": {
                                "id": arr[3],
                                "curPosition": { "x": arr[4], "y": arr[5] },
                                "getCurPosition": function() { return this.curPosition }
                            },
                            "skill": {
                                "config": {
                                    "id": arr[6]
                                },
                                effects: [
                                    {
                                        "physicDmg": arr[7],
                                        "magicDmg": arr[8],
                                        "heal": arr[9],
                                        "isCritHit": arr[10]
                                    },
                                    {
                                        "physicDmg": arr[11],
                                        "magicDmg": arr[12],
                                        "heal": arr[13],
                                        "isCritHit": arr[14]
                                    },
                                    {
                                        "physicDmg": arr[15],
                                        "magicDmg": arr[16],
                                        "heal": arr[17],
                                        "isCritHit": arr[18]
                                    }
                                ]
                            }
                        });

                        break;
                    case BattleEvent.onImmunityEvent:
                    case BattleEvent.onHeal:
                    case BattleEvent.onPowerUp:
                    case BattleEvent.onDamageUp:
                        //                        arr.push(par[1].id);
                        //                        arr.push(par[2]);
                        if (arr[2] != null)
                        {
                            EventDispatcher.shared().dispatchEvent(evt, timepoint, { "id": arr[1] }, arr[2]);
                        }
                        break;
                    case BattleEvent.onCast:
                        //                        arr.push(par[1].id);
                        //                        arr.push(par[1].isMonster?1:0);
                        //                        arr.push(par[2].skill.config.id);
                        //                        arr.push(par[2].target.id);
                        //                        arr.push(par[2].target.getCurPosition().x);
                        //                        arr.push(par[2].target.getCurPosition().y);
                        //                        if(par[2].appendTargets){
                        //                            arr.push(par[2].appendTargets.length);
                        //                            for(var i=0;i<par[2].appendTargets.length;i++){
                        //                                arr.push(par[2].appendTargets[i].id);
                        //                                arr.push(par[2].appendTargets[i].getCurPosition().x);
                        //                                arr.push(par[2].appendTargets[i].getCurPosition().y);
                        //                            }
                        //                        }else{
                        //                            arr.push(0);
                        //                        }
                        var aparr = [];
                        var le = arr[7];
                        var ind = 8;
                        for (var j = 0; j < le; j++)
                        {
                            aparr.push({
                                "id": arr[ind],
                                "curPosition": { "x": arr[ind + 1], "y": arr[ind + 2] },
                                "getCurPosition": function() {
                                    return this.curPosition;
                                }
                            });
                            ind += 3;
                        }
                        EventDispatcher.shared().dispatchEvent(evt, timepoint, { "id": arr[1], "isMonster": arr[2] == 1 }, {
                            "skill": {
                                "id": arr[3],
                                "config": Config.skill[arr[3]]
                            },
                            "target": {
                                "id": arr[4],
                                "curPosition": { "x": arr[5], "y": arr[6] },
                                "getCurPosition": function() {
                                    return this.curPosition;
                                }
                            },
                            "appendTargets": aparr
                        });
                        break;
                    case BattleEvent.onSkillGuild:
                        //                        arr.push(par[1].id);
                        //                        arr.push(par[2].config.id);
                        EventDispatcher.shared().dispatchEvent(evt, timepoint, { id: arr[1] }, {
                            "config": { "id": arr[2] }
                        });
                        break;
                    case BattleEvent.onActionWillJump:
                        //                        arr.push(par[1].id);
                        //                        arr.push(par[2].skill.config.id);
                        //                        arr.push(par[2].target.id);
                        //                        arr.push(par[3]);
                        EventDispatcher.shared().dispatchEvent(evt, timepoint, { id: arr[1] }, {
                            "skill": {
                                "config": { id: arr[2] }
                            },
                            "target": { "id": arr[3] }
                        }, arr[4]);
                        break;
                    case BattleEvent.onPush:
                    case BattleEvent.onDrag:
                        //                        arr.push(par[1].id);
                        //                        arr.push(par[2].x);
                        //                        arr.push(par[2].y);
                        EventDispatcher.shared().dispatchEvent(evt, timepoint, { id: arr[1] }, {
                            "x": arr[2],
                            "y": arr[3]
                        });
                        break;
                    case BattleEvent.onPushFly:
                        EventDispatcher.shared().dispatchEvent(evt, timepoint, { id: arr[1] }, {
                            "x": arr[2],
                            "y": arr[3]
                        });
                        break;
                    case BattleEvent.onNewUnitJoin:
                        //                        arr.push(par[1].id);
                        //                        arr.push(par[2].id);
                        //                        arr.push(par[3].hero.config.id);
                        //                        arr.push(par[3].hero.quality.quality);
                        //                        arr.push(par[3].hero.level);
                        //                        arr.push(par[3].id);
                        //                        arr.push(par[3].getCurPosition().x);
                        //                        arr.push(par[3].getCurPosition().y);
                        //                        arr.push(par[3].getHp());
                        //                        arr.push(par[3].getPower());
                        var newunit = null;
                        if (arr.length > 11)
                        {
                            newunit = MonsterUnitGenerater.gen(arr[3], arr[4], arr[5], false, arr[11]);
                        } else
                        {
                            newunit = MonsterUnitGenerater.gen(arr[3], arr[4], arr[5], false);
                        }
                        newunit.id = arr[6];
                        newunit.setCurPosition(cc.p(arr[7], arr[8]));
                        newunit.setHp(arr[9]);
                        newunit.setMaxHp(arr[10]);

                        //判断是哪边的新单位
                        var isleft = false;
                        if (newunit.id > NEWUNITIDBEGIN)
                        {
                            var srcid = newunit.id - NEWUNITIDBEGIN;
                            //过滤自增长因子
                            srcid = srcid % 20;
                            for (var ijk = 0; ijk < this.bm.attackGroupBackup.length; ijk++)
                            {
                                if (this.bm.attackGroupBackup[ijk].id == srcid)
                                {
                                    isleft = true;
                                    break;
                                }
                            }
                            //判断是否秽土转生(是否有增加秽土转生增长值)，是则相反（转生id为 原敌方单位id + NEWUNITIDBEGIN + NEWUNITIHTZS）
                            if (newunit.id.toString().substring(1, 1) == "2")
                            {
                                isleft = !isleft;
                            }
                        }

                        if (isleft)
                        {
                            this.bm.attackGroup.push(newunit);
                        } else
                        {
                            this.bm.defenceGroup.push(newunit);
                        }

                        EventDispatcher.shared().dispatchEvent(evt, timepoint, { id: arr[1] }, { id: arr[2] }, newunit);
                        break;
                    case BattleEvent.onPretendDead:
                    case BattleEvent.onBreakCast:
                        //                        arr.push(par[1].id);
                        EventDispatcher.shared().dispatchEvent(evt, timepoint, { id: arr[1] });
                        break;
                    case BattleEvent.killCalledUnit:
                        EventDispatcher.shared().dispatchEvent(evt, { id: arr[1] });
                        break;
                    case BattleEvent.onBuffStart:
                        //                        arr.push(par[1].id);
                        //                        arr.push(par[2].config.id);
                        //                        arr.push(par[2].effects[0].buffStatus);
                        //                        arr.push(par[2].effects[1].buffStatus);
                        //                        arr.push(par[2].effects[2].buffStatus);
                        EventDispatcher.shared().dispatchEvent(evt, timepoint, { id: arr[1] }, {
                            "config": { id: arr[2] },
                            effects: [
                                { buffStatus: arr[3], buffEffVal: arr.length > 6 ? arr[6] : 0 },
                                { buffStatus: arr[4], buffEffVal: arr.length > 6 ? arr[7] : 0 },
                                { buffStatus: arr[5], buffEffVal: arr.length > 6 ? arr[8] : 0 }
                            ]
                        });
                        break;
                    case BattleEvent.onSkillGuildEnd:
                        //                        arr.push(par[1].id);
                        EventDispatcher.shared().dispatchEvent(evt, timepoint, { id: arr[1] });
                        break;

                }
            }
        }
    },

    refreshPosHpMp: function() {
        var timepoint = this.timepoint;
        var data = this.bm.replaydata.data;

        if (timepoint > this.bm.replaydata.data.maxframetime)
        {
            this.battleEnded = true;
            return;
        }
        var allunit = this.bm.attackGroup.concat(this.bm.defenceGroup);
        var unit = null;
        for (var i = 0; i < allunit.length; i++)
        {
            unit = allunit[i];
            var frameinfo = data[timepoint.toString()];
            if (frameinfo && frameinfo.p)
            {
                var pinfo = frameinfo.p[unit.id.toString()];
                if (pinfo == undefined)
                {
                    pinfo = frameinfo.p[(unit.id + NEWUNITIDBEGIN).toString()];
                }
                if (pinfo == undefined)
                {
                    pinfo = frameinfo.p[(unit.id + NEWUNITIDBEGIN + NEWUNITIHTZS).toString()];
                }
                if (pinfo)
                {
                    unit.movingToTarget = pinfo[0] == 1;
                    unit.viewScale = pinfo[1];
                    if (unit.getHp() != pinfo[2])
                    {
                        unit.setHp(pinfo[2]);
                    }
                    if (unit.getPower() != pinfo[3])
                    {
                        unit.setPower(pinfo[3]);
                    }
                    unit.setCurPosition(cc.p(pinfo[4], pinfo[5]));
                }
            }
        }
    },

    changeBackground: function(res) {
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

        this.background.x = WINSIZE.width / 2;
        this.background.y = WINSIZE.height / 2;
        this._bgLayer.addChild(this.background);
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
        if (!this._animationsArr)
        {
            return;
        }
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


        var g = null;
        if (this.bm.isAttackAvatar)
            g = this.bm.attackGroup;
        else
            g = this.bm.defenceGroup;

        if (!this.bm.isAttackAvatar)
        {
            g.sort(function(a, b) {
                if (Config.skill[a.hero.config.id].getValByKey("target_point") > Config.skill[b.hero.config.id].getValByKey("target_point"))
                {
                    return -1;
                } else if (Config.skill[a.hero.config.id].getValByKey("target_point") < Config.skill[b.hero.config.id].getValByKey("target_point"))
                {
                    return 1;
                } else
                {
                    return b.hero.config.id - a.hero.config.id;
                }
            });
        } else
        {
            g.sort(function(a, b) {
                if (Config.skill[a.hero.config.id].getValByKey("target_point") > Config.skill[b.hero.config.id].getValByKey("target_point"))
                {
                    return 1;
                } else if (Config.skill[a.hero.config.id].getValByKey("target_point") < Config.skill[b.hero.config.id].getValByKey("target_point"))
                {
                    return -1;
                } else
                {
                    return a.hero.config.id - b.hero.config.id;
                }
            });
        }

        this.fightHudPanel.setData(g);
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


        // 倒计时
        var time_bg = NumUnit.initImage(210, btn.y, UiFightRes.board_time, this._topLayer);
        NumUnit.initImage(time_bg.x + 70, time_bg.y, UiFightRes.icon_time, this._topLayer, 1);
        BattleManager.shared().fightLastTime = 0;
        this._time = BattleManager.shared().lastTime();
        this._time_lable = NumUnit.initLabelBMF(time_bg.x, time_bg.y, this._topLayer, 38, "", font.font_white_fnt);
        this._time_lable.setLocalZOrder(2);
        this.onCountdown();
    },

    onCountdown: function() {
        if (this.battleEnded)
        {
            return;
        }
        this._time = Math.max(this._time, 0);
        var m = Math.floor(this._time / 1000 / 60);
        var s = Math.floor(this._time / 1000) % 60;
        this._time_lable.setString(((m < 10) ? "0" : "") + (m + ":") + ((s < 10) ? "0" : "") + s.toString());
    },

    /**
     * 游戏暂停
     */
    onPause: function() {
        this.pause();
        this.unschedule(this.render);

        var exitPanel = ExitBattlePanel.create();
        this.addChild(exitPanel);
    },

    /**
     * 游戏继续
     */
    onResume: function() {
        this.resume();
        this.schedule(this.render);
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


    onExit: function() {
        if (this._arenaReportTimeout) this.unschedule(this._arenaReportTimeout);
        if (this.bm && this.bm.arenaReportPending) Loading.remove();
        this.unschedule(this.render);
        this.clearAnimations();
        this._characterLayer.clear();
        this.bg = null;
        this.bm = null;
        this._animationsArr = null;
        EventDispatcher.shared().removeListenerByDelgate(this);
        cc.eventManager.removeListeners(this);

        this._characterLayer.clear();
        this.clearAnimations();

        this._super();
    },

    /**
     * 战斗结束
     * @param key
     * @param bmlist
     */
    onBattleEnd: function() {
        if (this.firstplay && this.bm.arenaFoeId && !this.bm.arenaSettled) {
            if (this.bm.arenaReportPending) return;
            this.bm.arenaReportPending = true;
            var self = this;
            Loading.add();
            var reportCmd = SVRCMD.ArenaFightReport || "ArenaFightReport";
            var fallbackDone = false;
            var fallbackFn = function() {
                if (fallbackDone) return;
                fallbackDone = true;
                EventDispatcher.shared().removeListenerByDelgate(self, reportCmd);
                Loading.remove();
                self.bm.arenaReportPending = false;
                NumUnit.prompts(LANSTR.Netty_fail);
                Loading.loadRes(res_main, function () {
                    cc.director.runScene(new MainScene());
                });
            };
            this._arenaReportTimeout = fallbackFn;
            this.scheduleOnce(fallbackFn, 15.0);
            EventDispatcher.shared().addListener(reportCmd, function(cmd, data) {
                if (fallbackDone) return;
                fallbackDone = true;
                self.unschedule(fallbackFn);
                self._arenaReportTimeout = null;
                self.bm.arenaReportPending = false;
                EventDispatcher.shared().removeListenerByDelgate(self, reportCmd);
                Loading.remove();
                if (pkgReader.getPkgError(data)) {
                    Loading.loadRes(res_main, function () {
                        cc.director.runScene(new MainScene());
                    });
                    return;
                }
                if (!data || !data.data || (data.data.isWin !== 0 && data.data.isWin !== 1) || (data.data.isWin === 1) !== self.bm.result) {
                    NumUnit.prompts(LANSTR.ERROR_REPLAYDATA);
                    Loading.loadRes(res_main, function () {
                        cc.director.runScene(new MainScene());
                    });
                    return;
                }
                if (data && data.data && data.data.reward) {
                    self.bm.arenaReward = data.data.reward;
                }
                self.bm.arenaSettled = true;
                self.onBattleEnd();
            }, this);
            Netty.shared().sendPackage(reportCmd, [this.bm.arenaFoeId, this.bm.result ? 1 : 0, this.bm.arenaSeed]);
            return;
        }
        //如果有人在跑停下来
        var characters = this._characterLayer.getAllCharacters();
        for (var i in characters)
        {
            if (characters[i].actionState == KACTIONSTATE_WALK)
            {
                characters[i].idle();
            }

            if (characters[i].data.calledUnit)
            {
                FightDataManager.instance().removeCharacterFromStage(characters[i]);
            }
        }

        var bm = this.bm;


        var allu = this.bm.attackGroupBackup.concat(this.bm.defenceGroupBackup);
        for (var i = 0; i < allu.length; i++)
        {
            allu[i].dmgTotal = this.bm.replaydata.data.d[allu[i].id];
        }


        if (this.firstplay)
        {
            var iswin = bm.result;
            var _this = this;
            juggler.delayCall(function() {

                // 若是影之竞技场 回调下一场战斗录像
                var backFunc = function() {
                    if (_this.bm_arr.length > 0)
                    {
                        var bg = "res/background/bg_1001.jpg";
                        if (MAINSCENE.currentViewStatus == MAINSCENE.CROSS_WAR_VIEW)
                        {
                            bg = Cache.crossWarBg;   
                        } 

                        var resources = NumUnit.prepareLoadingRes([_this.bm_arr[0]]);
                        resources = resources.concat(res_fight);
                        resources = resources.concat([bg]);
                        Loading.loadRes(resources, function() {
                            var rs = new ReplayScene();
                            rs.setReplayData(bg, _this.bm_arr[0], true, _this.bm_arr);
                            cc.director.runScene(rs);
                        });
                    }
                };

                //竞技场挑战
                var fightEnd = new FightEndView(null, backFunc, _this.bm_arr.length);
                var attackGroup = [];
                for (var i in bm.attackGroup)
                {
                    attackGroup.push(bm.attackGroup[i].clone());
                }
                fightEnd.setBm(bm);
                //            fightEnd.setStar(3);
                fightEnd.setAttackGroup(attackGroup);
                var goldReward = (bm.arenaReward && bm.arenaReward.gold) ? bm.arenaReward.gold : 0;
                var dropReward = [];
                if (bm.arenaReward && bm.arenaReward.items && bm.arenaReward.items.length > 0) {
                    for (var d = 0; d < bm.arenaReward.items.length; d++) {
                        dropReward.push({ item_id: bm.arenaReward.items[d].id, amount: bm.arenaReward.items[d].count });
                    }
                }
                fightEnd.setGold(goldReward);
                fightEnd.setHeroExp(0);
                fightEnd.setDrop(dropReward);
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
        else
        {
            var _this = this;

            juggler.delayCall(function() {
                var fightEnd = new PkVideoEndView(bm);
                _this.addChild(fightEnd);

            }, 2, this);
        }


        //关闭角色位置同步(清除人物身上特效）
        var characters = this._characterLayer.getAllCharacters();
        for (var i = 0; i < characters.length; i++)
        {
            //            characters[i].clearAnimations();
            characters[i].clearBuffEffect();
            characters[i].syncDataPosition = false;
        }


        if (bm.result)
        {
            juggler.delayCall(this.playWinAction, 1.5, this);
        }

        this.battleEnded = true;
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

    onDataReady: function() {
        var bm = this.bm;
        //开始播放录像
        bm.resetForReplay();

        bm.attackGroupBackup = bm.attackGroup.slice(0);
        bm.defenceGroupBackup = bm.defenceGroup.slice(0);

        var agv = FightDataManager.instance().createPlayer(bm.attackGroup, 1);
        var dgv = FightDataManager.instance().createPlayer(bm.defenceGroup);

        FightDataManager.instance().reorderCharactersByAltitude();


        this.initHudLayer();
        this.initTopLayer();

        this.schedule(this.render);

        var allv = agv.concat(dgv);

        this.characterviews = allv;

        var btnauto = cc.Sprite.create(UiFightRes.button_autocombat_lock);
        btnauto.setAnchorPoint(cc.p(0, 0));
        var xx = this.fightHudPanel.x + this.fightHudPanel.width - btnauto.width / 2 + (WINSIZE.width - this.fightHudPanel.width) / 4;
        btnauto.setPosition(cc.p(xx, 50));
        this._topLayer.addChild(btnauto);

        // 初始化战斗加速按钮
        // 默认关闭
        var speed = BattleManager.shared().getSpeed()
        BattleManager.shared().setSpeed(speed);
        var res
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


    isAgUnit: function(unit) {
        var rtn = false;
        var find = false;
        if (unit != null)
        {
            for (var i = 0; i < this.bm.attackGroupBackup.length; i++)
            {
                if (this.bm.attackGroupBackup[i].id == unit.id)
                {
                    rtn = true;
                    find = false;
                    break;
                }
            }
        }

        if (unit != null && !find && unit.id > NEWUNITIDBEGIN)
        {
            //没有在备份队伍内，为招出的单位，到队伍内查找
            for (var i = 0; i < this.bm.attackGroup.length; i++)
            {
                if (this.bm.attackGroup[i].id == unit.id)
                {
                    rtn = true;
                    break;
                }
            }
        }

        return rtn;
    }

});

ReplayLayer.create = function(bg, bm, lock, firstplay, bm_arr) {
    var layer = new ReplayLayer();
    if (layer && layer.initWith(bg, bm, lock, firstplay, bm_arr))
    {
        return layer;
    }
    return null;
};


/**
 * 战斗场景
 */
var ReplayScene = cc.Scene.extend({
    ctor: function() {
        try { if (typeof ArenaRunout !== "undefined") ArenaRunout.flush(); } catch (e) { cc.log("ArenaRunout.flush: " + e); }   // J479
        this._super();
    },
    bg: null,
    bm: null,
    lock: true,
    battleDone: false,
    layer: null,
    firstplay: false,
    bm_arr: null,

    onEnter: function() {
        this._super();

        if (cc.sys.isNative)
        {
            dgb.Cocos2dxFactory.destroyInstance();
        }

        var layer = ReplayLayer.create(this.bg, this.bm, this.lock, this.firstplay, this.bm_arr);
        this.layer = layer;
        this.addChild(layer);

        this.bm.attackGroupBackup = this.bm.attackGroup.slice(0);

        // 告知服务器 进入战斗
        gameGuide.setGuideResult("enterFight", 1);

        //初始化战斗监听
        FightDataManager.instance().initBattle();

        if (SoundManager.isEnabled)
        {
            if (NumUnit.hasHeroId(this.bm, 11060))
            {
                SoundManager.playMusic(res.hero11060Bgm);
            }
            else if (MAINSCENE.currentViewStatus == MAINSCENE.PK_VIEW || MAINSCENE.currentViewStatus == MAINSCENE.SHADOW_VIEW)
            {
                SoundManager.playMusic(res.pkBgm);
            } 
            else if (MAINSCENE.currentViewStatus == MAINSCENE.CROSS_WAR_VIEW)
            {
                SoundManager.playMusic(res.cross_war_battle);       
            } 
            else
            {
                SoundManager.playMusic(res.battlebgm);
            }
        }

        this.battleDone = false;


    },
    onExit: function() {
        try { SkinHitSnow.clear(); } catch (e) { }
        juggler.purge();
        skillJuggler.purge();
        departJuggler.purge();
        FightDataManager.destroyInstance();
        SkillHelper.destroyInstance();
        BattleManager.destroyInstance();
        this.bg = null;
        this.bm = null;
        SoundManager.stopAllSound();
        Loading.removeRes(res_fight);
        BattleManager.shared().resetActionSpeed(1);

        cc.sys.garbageCollect();

        SdkManager.instance().purgeMemory();
        this._super();
    },
    cleanup: function() {
        cc.eventManager.removeAllListeners();
        this._super();
    },

    /**
     * 设置战斗场景数据
     * @param bkg
     * @param battlemodle
     * @param firstplay
     * @param bm_arr
     */
    setReplayData: function(bkg, battlemodel, firstplay, bm_arr) {
        this.bg = bkg;
        this.bm = battlemodel;
        this.lock = true;

        if (firstplay != undefined)
        {
            this.firstplay = firstplay;
        }
        this.bm_arr = bm_arr;
        if (this.bm_arr != undefined)
        {
            if (this.bm_arr.length > 0)
                this.bm_arr.splice(0, 1);
            else
                this.bm_arr.length = 0;
        } else
        {
            this.bm_arr = [];
        }
    }
});
