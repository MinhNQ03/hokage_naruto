/**
 * Created by Administrator on 2014/6/12.
 */

ccui.Layout.extend = cc.Class.extend;

var HonorItemRender = ccui.Layout.extend({

    _data: null,
    _svrcmd: null,
    _targe: null,

    ctor: function(data, svrcmd, targe) {
        this._super();

        this._data = data;
        this._svrcmd = svrcmd;
        this._targe = targe;

        var itemBg = null;
        if (data.reach == Honor.REACH)
        {
            itemBg = NumUnit.initButtonUI(resPlist.mission_panel_light, resPlist.mission_panel_light, this.toReach, this);
            itemBg.anchorX = itemBg.anchorY = 0;
            this.addChild(itemBg);

            NumUnit.initImage(itemBg.width - 100, itemBg.height / 2, resPlist.icon_award, this);
        } else
        {
            itemBg = NumUnit.initImageUI(0, 0, resPlist.mission_panel, this, 0, 0, 0);

            if (this._data.config.amount > 0 || data.id == Mission.TYPE_CARD || data.id == Mission.TYPE_GOLD || data.id == Mission.TYPE_CARD_FOREVER || data.id == Mission.TYPE_PLATINA || data.id == Mission.TYPE_WEEK_CARD || data.id == Mission.TYPE_WEEK_CARD_BO || data.id == Mission.TYPE_KEY_CARD)
            {
                var btn_go = NumUnit.initButtonUI(UiRes.button_small_up, UiRes.button_small_down, this.toDone, this);

                btn_go.setPosition(itemBg.width - 100, 50);
                this.addChild(btn_go);
                NumUnit.initLabelYellow(btn_go.x, btn_go.y, this, 30, LANSTR.HonorItemRender_go);

                if (data.id == Mission.TYPE_CARD || data.id == Mission.TYPE_GOLD || data.id == Mission.TYPE_PLATINA || data.id == Mission.TYPE_CARD_FOREVER)
                    NumUnit.initLabel(btn_go.x, btn_go.y + 50, this, Cache.languageConfig.HonorItemRender_nobuy, LANSTR.HonorItemRender_notbuy);
                else
                    NumUnit.initLabel(btn_go.x, btn_go.y + 50, this, 26, this._data.amount + "/" + this._data.config.amount);
            }
        }

        this.setSize(cc.size(itemBg.width, itemBg.height));

        // icon 图标 (任务)
        if (this._svrcmd != SVRCMD.ReceiveAchievement)
        {
            if (this._data.config.task_type <= 12 || this._data.config.task_type == 16 || this._data.config.task_type == 17  || this._data.config.task_type == 20)
                NumUnit.initImage(85, itemBg.height / 2, "#mission_" + this._data.config.task_type + ".png", this);
            else
                NumUnit.initImageTwo(85, itemBg.height / 2, "#equip_20807.jpg", "#item_frame_3.png", this);
        } else
        {
            NumUnit.initImageTwo(85, itemBg.height / 2, "#equip_20807.jpg", "#item_frame_3.png", this);
        }

        var name_floor = NumUnit.initImage(145, 105, resPlist.name_floor_2, this, 0, 0);
        NumUnit.initLabel(name_floor.x + 55, name_floor.y, this, 26, data.config.name, gameColor.gold, null, 0, 0, 0);

        // 完成
        var intro = data.config.intro;
        if (data.id == Mission.TYPE_VIP)
        {
            if (gamePlayer.vip_lv == 0)
                intro = LANSTR.HonorItemRender_vip1 + data.rewards[0].amount + LANSTR.HonorItemRender_saodangjuan;
            else
                intro = "VIP" + gamePlayer.vip_lv + LANSTR.HonorItemRender_dayget + (data.rewards[0].amount + (gamePlayer.vip_lv - 1) * 10) + LANSTR.HonorItemRender_saodangjuan;
        }
        var txt_intro = NumUnit.initLabel(name_floor.x + 3, name_floor.y - 45, this, 18, intro, null, null, 350, 0, 0);
        txt_intro.setHorizontalAlignment(cc.TEXT_ALIGNMENT_LEFT);

        // 奖励
        var img_reward = NumUnit.initImage(name_floor.x, 23, resPlist.txt_reward, this, 0, 0);
        //        var icon_title = null;  // 该成就图标
        for (var inx in data.rewards)
        {
            var icon_reward = TaskReward.getIcon(225 + 120 * inx, 23, this, data.rewards[inx], 0.5);
            //            if(this._svrcmd == SVRCMD.ReceiveAchievement && !icon_title) // 取第一种奖励图标
            //                icon_title = TaskReward.getIcon(85, itemBg.height / 2, this, data.rewards[inx], 1.6);

            if (data.id == Mission.TYPE_VIP)
                NumUnit.initLabel(icon_reward.x + 20, icon_reward.y, this, 20, "×" + (data.rewards[inx].amount + Math.max(gamePlayer.vip_lv - 1, 0) * 10), null, null, 0, 0, 0);
            else
                NumUnit.initLabel(icon_reward.x + 20, icon_reward.y, this, 20, "×" + data.rewards[inx].amount, null, null, 0, 0, 0);
        }
    },

    // 领奖励
    toReach: function() {
        EventDispatcher.shared().addListener(this._svrcmd, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, this._svrcmd);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            this._data.reach = Honor.COMPLETE;
            var scene = cc.director.getRunningScene();
            var popup = new RewardPopup(this._data, function() {
                // 是否第一次召唤英雄
                var result = false;
                gameGuide.getGuideResult("callHero", function(value) {
                    result = value;

                    for (var i in gamePlayer.unGetHeros)
                    {
                        var soul = gamePlayer.findSoulNum(gamePlayer.unGetHeros[i].id);
                        if (soul >= gamePlayer.unGetHeros[i].config.sum_soul)
                        {
                            // 新手引导：第一次召唤英雄
                            if (!result)
                            {
                                //                                gameGuide.onGuideCallHero(0);
                                EventDispatcher.shared().dispatchEvent(EventConst.guide, ["callHero"]);
                            }
                            gameGuide.setGuideResult("callHero", 1);
                        }
                    }
                });
            });

            if (this._svrcmd == SVRCMD.ReceiveAchievement)
            {
                EventDispatcher.shared().dispatchEvent(EventConst.redMarkHonor);

                // 设置新手引导步数
                //                if(GameGuideStep == 9) {
                //                    gameGuide.setGuideStep(10);
                //                }
                if (GuideSmallSteps == 14)
                {
                    EventDispatcher.shared().dispatchEvent(EventConst.gameGuideStepComplete, []);
                }

            } else
            {
                EventDispatcher.shared().dispatchEvent(EventConst.redMarkMission);
            }
            scene.addChild(popup, 2);
            Netty.shared().sendPackage(SVRCMD.SpInfo, []);  // 领体力时 刷新
        }, this);

        Loading.add();
        Netty.shared().sendPackage(this._svrcmd, [this._data.id]);
    },

    // 前往
    toDone: function() {
        var mainScene = this._targe.parent;

        switch (this._data.config.task_type)
        {
            case 0:     // 月卡
            case 1:     // 黄金月卡
            case 17:    // 白金月卡
            case 19:    // 永久月卡
            case 21:    // 白金周卡
                var shop = new ShopStone();
                mainScene.addChild(shop, tagMain.ABOARD_LAYER);
                break;
            case 2:     // 宝箱
                var box = new TreasureBoxView();
                mainScene.addChild(box, tagMain.ABOARD_LAYER);
                break;
            case 3:     // 普通副本
                var layer = new MapMainLayer(mainScene);
                mainScene.addChild(layer, tagMain.NINJA_MAIN_LAYER, mainScene.popupTag);
                break;
            case 4:     // 精英副本
                if (gamePlayer.team_lv < ConfigGlobalVar.DIFF_2_OPEN_LV)
                {
                    NumUnit.prompts(LANSTR.HonorItemRender_jingyingguanka + ConfigGlobalVar.DIFF_2_OPEN_LV + LANSTR.HonorItemRender_jikaifang);
                    return;
                }
                mapMainChapterId = 0;
                if (gameMap.eliteArrLen <= 0)
                {
                    mapMainChapterId = gameMap.mapAllEliteArr[0].id;
                } else if (gameMap.mapAllEliteArr[gameMap.eliteArrLen - 1].status == gameMap.ALLOPEN_STATUS)
                {
                    mapMainChapterId = gameMap.mapAllEliteArr[gameMap.eliteArrLen - 1].id;
                } else
                {
                    for (var i in gameMap.mapAllEliteArr)
                    {
                        if (gameMap.mapAllEliteArr[i].status == gameMap.STAY_STATUS)
                        {
                            mapMainChapterId = gameMap.mapAllEliteArr[i].id;
                            break;
                        }
                    }
                }
                var layer = new MapMainLayer(mainScene);
                mainScene.addChild(layer, tagMain.NINJA_MAIN_LAYER, mainScene.popupTag);
                break;
            case 5:     // 英雄副本
                if (gamePlayer.team_lv < ConfigGlobalVar.DIFF_3_OPEN_LV)
                {
                    NumUnit.prompts(LANSTR.HonorItemRender_yingxiongguanka + ConfigGlobalVar.DIFF_3_OPEN_LV + LANSTR.HonorItemRender_jikaifang);
                    return;
                }
                mapMainChapterId = 0;
                if (gameMap.hellArrLen <= 0)
                {
                    mapMainChapterId = gameMap.mapAllHellArr[0].id;
                } else if (gameMap.mapAllHellArr[gameMap.hellArrLen - 1].status == gameMap.ALLOPEN_STATUS)
                {
                    mapMainChapterId = gameMap.mapAllHellArr[gameMap.hellArrLen - 1].id;
                } else
                {
                    for (var i in gameMap.mapAllHellArr)
                    {
                        if (gameMap.mapAllHellArr[i].status == gameMap.STAY_STATUS)
                        {
                            mapMainChapterId = gameMap.mapAllHellArr[i].id;
                            break;
                        }
                    }
                }
                var layer = new MapMainLayer(mainScene);
                mainScene.addChild(layer, tagMain.NINJA_MAIN_LAYER, mainScene.popupTag);
                break;
            case 6:     // 忍者试炼
                if (gamePlayer.team_lv < ConfigGlobalVar.RENZHE_SHILIAN_OPEN_LV)
                {
                    NumUnit.prompts(LANSTR.HonorItemRender_leveldaoda + ConfigGlobalVar.RENZHE_SHILIAN_OPEN_LV + LANSTR.HonorItemRender_jikaiqi);
                    return;
                }
                var layer = new TrialsMainLayer(mainScene);
                mainScene.addChild(layer, tagMain.NINJA_MAIN_LAYER, mainScene.popupTag);
                break;
            case 7:     // 技能升级
                var layer = new NinjaMainLayer(mainScene);
                mainScene.addChild(layer, tagMain.NINJA_MAIN_LAYER, mainScene.popupTag);
                break;
            case 8:     // 竞技场
                if (gamePlayer.team_lv < ConfigGlobalVar.ARENA_OPEN_LV)
                {
                    NumUnit.prompts(LANSTR.HonorItemRender_leveldaoda + ConfigGlobalVar.ARENA_OPEN_LV + LANSTR.HonorItemRender_jikaiqi);
                    return;
                }
                var layer = new ArenaModeView(mainScene);
                mainScene.addChild(layer, tagMain.NINJA_MAIN_LAYER, mainScene.popupTag);
                break;
            case 9:     // 狩猎森林
                if (gamePlayer.team_lv < ConfigGlobalVar.SHOULIE_OPEN_LV)
                {
                    NumUnit.prompts(LANSTR.HonorItemRender_leveldaoda + ConfigGlobalVar.SHOULIE_OPEN_LV + LANSTR.HonorItemRender_jikaiqi);
                    return;
                }
                var layer = new TrainMainLayer(mainScene);
                mainScene.addChild(layer, tagMain.NINJA_MAIN_LAYER, mainScene.popupTag);
                break;
            case 10:    // 尾兽
                if (gamePlayer.team_lv < ConfigGlobalVar.BEAST_OPEN_LV)
                {
                    NumUnit.prompts(LANSTR.HonorItemRender_leveldaoda + ConfigGlobalVar.BEAST_OPEN_LV + LANSTR.HonorItemRender_jikaiqi);
                    return;
                }
                var layer = new TailsUpgrade();
                mainScene.addChild(layer, tagMain.ABOARD_LAYER);
                break;
            case 11:     // 忍界争霸
                if (gamePlayer.team_lv < ConfigGlobalVar.NINJA_FIGHT_OPEN_LV)
                {
                    NumUnit.prompts(LANSTR.HonorItemRender_leveldaoda + ConfigGlobalVar.NINJA_FIGHT_OPEN_LV + LANSTR.HonorItemRender_jikaiqi);
                    return;
                }
                var layer = new ExpeditionMainLayer(mainScene);
                mainScene.addChild(layer, tagMain.NINJA_MAIN_LAYER, mainScene.popupTag);
                break;
            case 14:     // 买金币
                var shop = new ShopGold();
                mainScene.addChild(shop, tagMain.ABOARD_LAYER);
                break;
            case 15:     // 派遣佣兵
                if (gamePlayer.team_lv < ConfigGlobalVar.GROUP_OPEN_LV)
                {
                    NumUnit.prompts(LANSTR.HonorItemRender_leveldaoda + ConfigGlobalVar.GROUP_OPEN_LV + LANSTR.HonorItemRender_jikaiqi);
                    return;
                }
                EventDispatcher.shared().addListener(SVRCMD.PlayerGroupInfo, function(cmd, data) {
                    EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerGroupInfo);
                    Loading.remove();
                    var errorcode = pkgReader.getPkgError(data);
                    if (errorcode)
                    {
                        return;
                    }

                    var union = new UnionView(data.data);
                    mainScene.addChild(union, tagMain.ABOARD_LAYER);
                    this._targe.onClose();
                }, this);

                Loading.add();
                Netty.shared().sendPackage(SVRCMD.PlayerGroupInfo, []);
                return;
            case 16:     // 占领据点
                if (gamePlayer.team_lv < ConfigGlobalVar.TREASURE_OPEN_LV)
                {
                    NumUnit.prompts(LANSTR.HonorItemRender_leveldaoda + ConfigGlobalVar.TREASURE_OPEN_LV + LANSTR.HonorItemRender_jikaiqi);
                    return;
                }
                var mineral = new MineralView();
                mainScene.addChild(mineral, tagMain.ABOARD_LAYER);
                break;
            case 18:     // 讨伐尾兽
                if (gamePlayer.team_lv < ConfigGlobalVar.BEAST_FIGHT_OPEN_LV)
                {
                    NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.BEAST_FIGHT_OPEN_LV + LANSTR.jiopen);
                    return;
                }
                var layer = new BeastMain(mainScene);
                mainScene.addChild(layer, tagMain.NINJA_MAIN_LAYER, mainScene.popupTag);
                break;
            case 20:     // 无尽塔
                if (gamePlayer.team_lv < ConfigGlobalVar.TOWER_OPEN_LV)
                {
                    NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.TOWER_OPEN_LV + LANSTR.jiopen);
                    return;
                }

                mainScene.goWujinTower();
                break;
        }

        this._targe.onClose();
    }
});
