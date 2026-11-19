/**
 * Created by Administrator on 2014/5/15.
 */

var DropMenu = cc.Layer.extend ({
    bg:null,
    menu_main:null,
    menu_normal:[],
    select_frame:null,  // 选中框
    _mx:0,
    _my:0,
    isMoving:false, // 正在移动
    isOpen:false,   // 菜单是否打开
    gap:110,        // 次级菜单间隔
    speed:1300,     // 速度
    posX:0,         // 下拉背景 X 点
    posStartY:0,    // 下拉背景起始 Y 点
    posEndY:0,      // 下拉背景终点 Y 点

    new_wear:false,
    new_soul:false,
    new_mission:false,
    new_honor:false,

    mark_main:null, // 主标记
    mark_hero:null, // 伙伴标记
    mark_honor:null, // 成就标记
    mark_mission:null, // 每日任务标记

    _bronze_count:0,        // 已抽次数 （免费）－铜
    _bronze_time:0,         // 上次抽的时间
    _gold_time:0,           // 上次抽的时间

    /**
     * 一主按钮，一些次按钮
     * @param {menu_main, ...menu_normal|null} menuItems
     */
    ctor:function(menu_main, menu_normal) {
        this._super();

        // 菜单底部 遮罩
        var mask = cc.ClippingNode.create();
        mask.width = menu_main.width;
        mask.height = WINSIZE.height;
        mask.anchorX = 0.5;
        mask.anchorY = 1;
        mask.x = menu_main.x;
        mask.y = menu_main.y;


        var stencil = cc.DrawNode.create();
        var rectangle = [cc.p(0, 0),cc.p(mask.width, 0),
            cc.p(mask.width, mask.height),
            cc.p(0, mask.height)];

        stencil.drawPoly(rectangle, cc.color.WHITE, 1, cc.color.WHITE);
        mask.stencil = stencil;

        // 菜单底部 底图
        this.bg = cc.Sprite.create(resPlist.button_menu_diwen);
        this.bg.anchorX = 0.5;
        this.bg.anchorY = 0;
        this.bg.x = mask.width / 2;
        this.bg.y = mask.height - 15;

        // 卷轴开口
        NumUnit.initImage(this.bg.width / 2, -5, resPlist.button_menu_down, this.bg, 1);

        mask.addChild(this.bg);
        this.addChild(mask, 0);

        // 初始化下拉菜单开启与关闭的坐标
        this.posX = mask.width / 2;
        this.posStartY = this.bg.y;
        this.posEndY = WINSIZE.height - this.bg.height;

        // 主菜单
        var menuMain = cc.Menu.create();
        this.menu_main = menu_main;
        this.menu_main.setCallback(this.clickMainMenu, this);
        this._mx = menu_main.x;
        this._my = menu_main.y;

        menuMain.addChild(menu_main);
        menuMain.setPosition(0, 0);
        this.addChild(menuMain);

        // 次菜单
        var menuNormal = cc.Menu.create();
        menuNormal.setContentSize(cc.size(this.bg.width, this.bg.height));
        var argc = arguments.length;
        for(var i = 0; i < argc - 1; i++) {
            this.menu_normal[i] = arguments[i + 1];
            this.menu_normal[i].setPosition(this.bg.width / 2, this.bg.height - 75 - this.gap * i);
            menuNormal.addChild(this.menu_normal[i]);
        }

        menuNormal.setPosition(0, 0);
        this.bg.addChild(menuNormal);

        // 点击空白 关闭菜单
        var self = this;
        var rectTouch = cc.rect(mask.x - mask.width / 2, mask.y - mask.height, mask.width, mask.height);
        var onTouch = cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: false, // true 只会触发一个
            onTouchBegan: function (touch, event) {
                if(self.isOpen && !cc.rectContainsPoint(rectTouch, touch.getLocation())) {
                    return true;
                }
                return false;
            },
            onTouchEnded: function (touch, event) {
                cc.log("dropMenu close");
                self.closeMenu();
            }
        });

        cc.eventManager.addListener(onTouch, this);


        // 红色标记提示
        this.mark_main = NumUnit.initImage(menu_main.width - 30, menu_main.height - 10, UiRes.icon_red, menu_main, 3);
        this.mark_main.visible = false;
        this.mark_hero = NumUnit.initImage(this.menu_normal[0].width - 20, this.menu_normal[0].height - 20, UiRes.icon_red, this.menu_normal[0]);
        this.mark_hero.visible = false;
        this.mark_honor = NumUnit.initImage(this.menu_normal[3].width - 20, this.menu_normal[3].height - 20, UiRes.icon_red, this.menu_normal[3]);
        this.mark_honor.visible = false;
        this.mark_mission = NumUnit.initImage(this.menu_normal[4].width - 20, this.menu_normal[4].height - 20, UiRes.icon_red, this.menu_normal[4]);
        this.mark_mission.visible = false;


        EventDispatcher.shared().addListener(EventConst.redMarkNinja, function() {
            self.updateEquipWear();
        }, Delgate.delgate_MainScene);

        EventDispatcher.shared().addListener(EventConst.redMarkHonor, function() {
            self.updateHonorGet();
        }, Delgate.delgate_MainScene);

        EventDispatcher.shared().addListener(EventConst.redMarkMission, function() {
            self.updateMissionGet();
        }, Delgate.delgate_MainScene);

        this.updateEquipWear();
        this.updateHonorGet();
        this.updateMissionGet();
    },

    // 点击主菜单时判断
    clickMainMenu:function() {
        if(this.isMoving)
            return ;
        this.bg.stopAllActions();

        if(this.isOpen) {
            this.closeMenu();
        } else {
            this.openMenu();
        }
    },

    // 打开菜单
    openMenu:function() {
        if(this.isOpen || this.isMoving)
            return ;
        this.isMoving = true;
        for(var i in this.menu_normal) {
            this.menu_normal[i].setEnabled(false);
        }
        var time = Math.abs(this.bg.y - this.posEndY) / this.speed;
        var bgMoveOpen = cc.MoveTo.create(time, cc.p(this.posX, this.posEndY));
        var bgEaseMove = cc.EaseOut.create(bgMoveOpen, 3);
        var callfun = cc.CallFunc.create(function() {
            this.isMoving = false;
            for(var i in this.menu_normal) {
                this.menu_normal[i].setEnabled(true);
            }
        }, this);
        this.bg.runAction(cc.Sequence.create(bgEaseMove, callfun));
        this.isOpen = true;

        // 新手引导
        if((GameGuideStep == 7 && GuideSmallSteps == 9) ||
            (GameGuideStep == 9 && GuideSmallSteps == 13) ||
            (GameGuideStep == 11 && GuideSmallSteps == 15)) {
            gameGuide.continueStep(GuideSmallSteps, this.menu_main);
        }
    },

    // 关闭菜单
    closeMenu:function() {
        if(!this.isOpen || this.isMoving)
            return ;
        this.isMoving = true;
        for(var i in this.menu_normal) {
            this.menu_normal[i].setEnabled(false);
        }
        var time = Math.abs(this.posStartY - this.bg.y) / this.speed;
        var bgMoveClose = cc.MoveTo.create(time, cc.p(this.posX, this.posStartY));
        var bgEaseMove = cc.EaseIn.create(bgMoveClose, 3);
        var callfun = cc.CallFunc.create(function() {
            this.isMoving = false;
            for(var i in this.menu_normal) {
                this.menu_normal[i].setEnabled(true);
            }
        }, this);
        this.bg.runAction(cc.Sequence.create(bgEaseMove, callfun));
        this.isOpen = false;
    },

    // 选中时 添加选中框
    selectMenu:function(index) {
        if(!index) {
            if(this.select_frame) {
                this.select_frame.removeFromParent();
                this.select_frame = null;
            }
            return ;
        }
        if(!this.select_frame)
            this.select_frame = NumUnit.initImage(this.menu_normal[index - 1].x, this.menu_normal[index - 1].y, resPlist.icon_choose, this.bg, 1);

        this.select_frame.setPosition(this.menu_normal[index - 1].x, this.menu_normal[index - 1].y);
    },

    // 更新可装备
    updateEquipWear:function() {
        this.new_wear = false; // 有可穿装备
        this.new_soul = false; // 有可召唤忍者

        for(var id in gamePlayer.getHeros) {
            var hero = gamePlayer.getHeros[id];
            var equips = hero.getEquip()
            if(equips)
            {
                for(var i = 1; i <= 6; i++) {
                    var equip = equips[i];
                    if(equip && equip.status == Equip.EQUIP_NONE) {
                        if(gamePlayer.findEquipNum(equip.id) || gamePlayer.findForgeResult(equip)) {
                            if(equip.config.level <= hero.level && equip.config.quality <= hero.quality.quality) {
                                this.new_wear = true;
                                break ;
                            }
                        }
                    }
                }
                if(this.new_wear) {
                    break ;
                }
            }
        }

        // 更新有新英雄可召唤
        if(!this.new_wear) {
            for(var i in gamePlayer.unGetHeros) {
                var soul = gamePlayer.findSoulNum(gamePlayer.unGetHeros[i].id);
                if(soul >= gamePlayer.unGetHeros[i].config.sum_soul) {
                    this.new_soul = true;
                    break ;
                }
            }
        }

        if(this.new_wear || this.new_soul) {
            this.mark_main.setVisible(true);
            this.mark_hero.setVisible(true);
        } else {
            this.mark_hero.setVisible(false);
            if(!this.new_honor && !this.new_mission)
                this.mark_main.setVisible(false);
        }
    },

    // 每日任务可领奖
    updateMissionGet:function() {
        var missions = [];
        this.new_mission = false;    // 有可领奖 任务

        for(var i in Config.daily_task) {
            var mission = new Mission(Config.daily_task[i]);
            missions[i] = mission;
        }

        EventDispatcher.shared().addListener(SVRCMD.DailyInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.DailyInfo);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            var dailyCount = data.data["dailyCount"];

            for(var i in missions) {
                if(missions[i].id == Mission.TYPE_SP) {    // 领体力
                    var myDate = NumUnit.getServerTimeByZone();
                    var hour = myDate.getHours();
                    if(hour >= 12 && hour < 14) {
                        if(!dailyCount || !dailyCount['PLAYER_COMPLETE_DAILT_TASK_' + Mission.TYPE_SP + "_12"]) {
                            this.new_mission = true;
                            break ;
                        }
                    } else if(hour >= 18 && hour < 20) {
                        if(!dailyCount || !dailyCount['PLAYER_COMPLETE_DAILT_TASK_' + Mission.TYPE_SP + "_18"]) {
                            this.new_mission = true;
                            break ;
                        }
                    } else if(hour >= 21 && hour < 24) {
                        if(!dailyCount || !dailyCount['PLAYER_COMPLETE_DAILT_TASK_' + Mission.TYPE_SP + "_21"]) {
                            this.new_mission = true;
                            break ;
                        }
                    }
                } else if(missions[i].id == Mission.TYPE_CARD) {    // 月卡
                    if(dailyCount && !dailyCount['PLAYER_COMPLETE_DAILT_TASK_' + missions[i].id]) {
                        if (gamePlayer.card_time * 1000 - Cache.getServerTime() > 0) {
                            this.new_mission = true;
                            break;
                        }
                    }
                } else if(missions[i].id == Mission.TYPE_GOLD) {    // 黄金月卡
                    if(dailyCount && !dailyCount['PLAYER_COMPLETE_DAILT_TASK_' + missions[i].id]) {
                        if (gamePlayer.card_gold_time * 1000 - Cache.getServerTime() > 0) {
                            this.new_mission = true;
                            break;
                        }
                    }
                } else if(missions[i].id == Mission.TYPE_WEEK_CARD) {    // 白金周卡
                    if(dailyCount && !dailyCount['PLAYER_WEEK_CARD_EXPIRE_TIME' + missions[i].id]) {
                        if (gamePlayer.card_week_time * 1000 - Cache.getServerTime() > 0) {
                            this.new_mission = true;
                            break;
                        }
                    }
                }else if(missions[i].id == Mission.TYPE_PLATINA) {    // 白金月卡
                    if(dailyCount && !dailyCount['PLAYER_COMPLETE_DAILT_TASK_' + missions[i].id]) {
                        if (gamePlayer.card_platina_time * 1000 - Cache.getServerTime() > 0) {
                            this.new_mission = true;
                            break;
                        }
                    }
                } else if(missions[i].id == Mission.TYPE_VIP) {     // vip拿扫荡卷
                    if(dailyCount && !dailyCount['PLAYER_COMPLETE_DAILT_TASK_' + missions[i].id]) {
                        if (gamePlayer.vip_lv > 0) {
                            this.new_mission = true;
                            break;
                        }
                    }
                } else {
                    if(dailyCount) {
                        if(!dailyCount['PLAYER_COMPLETE_DAILT_TASK_' + missions[i].id]) {
                            var amount = dailyCount["PLAYER_DIALY_TASK_" + missions[i].id];
                            if(amount) {
                                if (amount >= missions[i].config.amount) {
                                    this.new_mission = true;
                                    break ;
                                }
                            }
                        }
                    }
                }
            }

            if(this.new_mission) {
                this.mark_main.setVisible(true);
                this.mark_mission.setVisible(true);
            } else {
                this.mark_mission.setVisible(false);
                if(!this.new_honor && !this.new_wear && !this.new_soul)
                    this.mark_main.setVisible(false);
            }

            // 宝箱红点
            if(dailyCount) {
                this._bronze_count = dailyCount["BRONZE_BOX_TODAY_BUT_COUNT"] ? dailyCount["BRONZE_BOX_TODAY_BUT_COUNT"] : 0;
                this._bronze_time = dailyCount["BRONZE_BOX_LAST_BUT_TIME"] ? dailyCount["BRONZE_BOX_LAST_BUT_TIME"] : 0;
            }

            // 免费次数 有
            if(this._bronze_count < parseInt(ConfigGlobalVar.BRONZE_FREE_COUNT)) {
                var time_dif = (Cache.getServerTime() - this._bronze_time * 1000) / 1000;
                // 在计时中
                if(time_dif < parseInt(ConfigGlobalVar.BRONE_FREE_TIME)) {
                    this.unschedule(this.bronzeTime);
                    this.schedule(this.bronzeTime, 1.0);
                } else {
                    EventDispatcher.shared().dispatchEvent(EventConst.redMarkBox, true);
                }
            }

        }, this);
        Netty.shared().sendPackage(SVRCMD.DailyInfo, []);
    },

    // 成就可领奖
    updateHonorGet:function() {
        this.new_honor = false;    // 有可领奖 成就

        EventDispatcher.shared().addListener(SVRCMD.ServerInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ServerInfo);
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            var completes = []; // 所有完成ID
            var honors = [];    // 所有成就

            var serverInfo = data.data["serverInfo"];
            var dailyCount = data.data["playerInfo"];

            // 开服时间
            if(serverInfo && serverInfo["START_TIME"])
                gamePlayer.start_time = serverInfo["START_TIME"] * 1000;

            if(dailyCount)
            {
                // 月卡剩余时间
                gamePlayer.card_time = 0;
                if(dailyCount["PLAYER_CARD_EXPIRE_TIME"]) {
                    gamePlayer.card_time = dailyCount["PLAYER_CARD_EXPIRE_TIME"];
                }

                if(dailyCount["MONTH_CARD_FOREVER"]) {
                    gamePlayer.is_card_forever = dailyCount["MONTH_CARD_FOREVER"] || 0;
                }

                // 黄金月卡剩余时间
                gamePlayer.card_gold_time = 0;
                if(dailyCount && dailyCount["PLAYER_GOLD_CARD_EXPIRE_TIME"]) {
                    gamePlayer.card_gold_time = dailyCount["PLAYER_GOLD_CARD_EXPIRE_TIME"];
                }

                // 白金月卡剩余时间
                gamePlayer.card_platina_time = 0;
                if(dailyCount && dailyCount["PLAYER_WHITE_GOLD_EXPIRE_TIME"]) {
                    gamePlayer.card_platina_time = dailyCount["PLAYER_WHITE_GOLD_EXPIRE_TIME"];
                }

                // 白金周卡剩余时间
                gamePlayer.card_week_time = 0;
                if(dailyCount && dailyCount["PLAYER_WEEK_CARD_EXPIRE_TIME"]) {
                    gamePlayer.card_week_time = dailyCount["PLAYER_WEEK_CARD_EXPIRE_TIME"];
                }

                // 铂金周卡剩余时间
                gamePlayer.card_week_bo_time = 0;
                if(dailyCount && dailyCount["PLAYER_PLATINUM_WEEK_CARD_EXPIRE_TIME"]) {
                    gamePlayer.card_week_bo_time = dailyCount["PLAYER_PLATINUM_WEEK_CARD_EXPIRE_TIME"];
                }

                // J334: Thẻ Tháng Bạch Kim
                gamePlayer.card_key_time = 0;
                if(dailyCount && dailyCount["PLAYER_KEY_CARD_EXPIRE_TIME"]) {
                    gamePlayer.card_key_time = dailyCount["PLAYER_KEY_CARD_EXPIRE_TIME"];
                }

                // 竞技场历史最高排名
                gamePlayer.best_rank = 0;
                if(dailyCount["ARENA_BEAST_RANK"]) {
                    gamePlayer.best_rank = dailyCount["ARENA_BEAST_RANK"];
                }

                // 已领过首充礼包
                gamePlayer.had_recharge_gift = 0;
                if(dailyCount["FIRST_RECHARGE"]) {
                    gamePlayer.had_recharge_gift = dailyCount["FIRST_RECHARGE"];
                }

                // 已领过VIP5礼包
                gamePlayer.had_vip5_gift = 0;
                if(dailyCount["VIP_GIFTBAG_5"]) {
                    gamePlayer.had_vip5_gift = dailyCount["VIP_GIFTBAG_5"];
                }

                // 已领过VIP9礼包
                gamePlayer.had_vip9_gift = 0;
                if(dailyCount["VIP_GIFTBAG_9"]) {
                    gamePlayer.had_vip9_gift = dailyCount["VIP_GIFTBAG_9"];
                }

                // 已领过VIP11礼包
                gamePlayer.had_vip11_gift = 0;
                if(dailyCount["VIP_GIFTBAG_11"]) {
                    gamePlayer.had_vip11_gift = dailyCount["VIP_GIFTBAG_11"];
                }

                // 已领过VIP13礼包
                gamePlayer.had_vip13_gift = 0;
                if(dailyCount["VIP_GIFTBAG_13"]) {
                    gamePlayer.had_vip13_gift = dailyCount["VIP_GIFTBAG_13"];
                }
                EventDispatcher.shared().dispatchEvent(EventConst.GotReachargeGift);
            }

            for (var name in dailyCount) {
                if(NumUnit.startWith(name, "PLAYER_ACHIEVEMENT_")) {
                    completes.push(name.split("_")[2]);
                }
            }

            // 区分已领奖的 所有成就
            for(var i in Config.achievement) {
                var honor = new Honor(Config.achievement[i]);
                for(var j in completes) {
                    if(completes[j] == honor.id) {
                        honor.reach = Honor.COMPLETE;   // 领完
                        break ;
                    }
                }
                honors[i] = honor;
            }

            for(var i in honors) {
                if(honors[i].config.pre_id == 0 || honors[honors[i].config.pre_id].reach == Honor.COMPLETE)    // 没有前置成就 或 前一个成就完成
                {
                    if(honors[i].reach == Honor.COMPLETE) {       // 当前成就已领奖 不加入显示
                        continue;
                    }
                    HonorMain.updateHonorReach(i, honors); // 判断成就达成情况
                    if(honors[i].reach == Honor.REACH) {
                        this.new_honor = true;
                        break ;
                    }
                }
            }

            if(this.new_honor) {
                if(!this.mark_main) {
                    cc.log("aa");
                }
                this.mark_main.setVisible(true);
                this.mark_honor.setVisible(true);
            } else {
                this.mark_honor.setVisible(false);
                if(!this.new_mission && !this.new_wear && !this.new_soul)
                    this.mark_main.setVisible(false);
            }

            // 宝箱红点
            if(dailyCount) {
                this._gold_time = dailyCount["GOLD_BOX_LAST_BUY_TIME"] ? dailyCount["GOLD_BOX_LAST_BUY_TIME"] : 0;
            }

            var time_dif = (Cache.getServerTime() - this._gold_time * 1000) / 1000;
            // 在计时中
            if(time_dif < parseInt(ConfigGlobalVar.GOLD_FREE_TIME)) {
                this.unschedule(this.goldTime);
                this.schedule(this.goldTime, 1.0);
            } else {
                EventDispatcher.shared().dispatchEvent(EventConst.redMarkBox, true);
            }
        }, this);
        Netty.shared().sendPackage(SVRCMD.ServerInfo, []);
    },

    // 铜箱计时
    bronzeTime:function() {
        var allTime = Math.round((Cache.getServerTime() - this._bronze_time * 1000) / 1000);
        if(allTime > parseInt(ConfigGlobalVar.BRONE_FREE_TIME)) {
            this.unschedule(this.bronzeTime);
            EventDispatcher.shared().dispatchEvent(EventConst.redMarkBox, true);
        }
    },

    // 金箱计时
    goldTime:function() {
        var allTime = Math.round((Cache.getServerTime() - this._gold_time * 1000) / 1000);
        if(allTime > parseInt(ConfigGlobalVar.GOLD_FREE_TIME)) {
            this.unschedule(this.goldTime);
            EventDispatcher.shared().dispatchEvent(EventConst.redMarkBox, true);
        }
    },

    onExit : function() {
        cc.eventManager.removeListeners(this);
        this._super();
    }

});