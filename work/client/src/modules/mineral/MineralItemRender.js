/**
 * Created by Administrator on 2014/10/8.
 */

var MineralItemRender = ccui.Layout.extend({

    _data: null,
    _page: null,
    _holdCan: false,
    _holdMaxCan: false,
    _plunderCan: false,
    _flag: null,
    _effect_coin: null,

    _btn_gold: null,
    _btn_stone: null,
    _point_left: null,
    _point_right: null,

    ctor: function(data, page, holdCan, holdMaxCan, plunderCan) {
        this._super();

        this.setSize(cc.size(920, 520));
        this._data = data;
        this._page = page;
        this._holdCan = holdCan;
        this._holdMaxCan = holdMaxCan;
        this._plunderCan = plunderCan;
        var type = data.type;

        var bg = NumUnit.initImage(this.width / 2, this.height / 2, "#judian_scene_" + data.types + ".jpg", this, -1);

        if (type == MineralData.TYPE_NONE)
            this.initSelect();
        else if (type == MineralData.TYPE_HOLD)
            this.initHold();
        else if (type == MineralData.TYPE_PLUNDER)
            this.initFoe();
        else if (type == MineralData.TYPE_FIGHT)
            this.initFight();
        else if (type == MineralData.TYPE_REWARD)
            this.initReward();
    },

    // 选择 占领 或 掠夺 或 攻城
    initSelect: function() {
        // 占领
        var btn_hold = NumUnit.initButtonUI(resPlist.icon_hold, resPlist.icon_hold, this.onHold, this);
        btn_hold.setPosition(this.width / 2 - 140, 320);
        this.addChild(btn_hold);
        var name_floor_1 = NumUnit.initImage(btn_hold.x, btn_hold.y - 110, resPlist.judian_text_frame, this);
        NumUnit.initImage(name_floor_1.width / 2, name_floor_1.height / 2, resPlist.judian_text_hold, name_floor_1);
        var freeStr = NumUnit.stringParser(LANSTR.TreasureBoxView_free);
        NumUnit.initLabel(name_floor_1.x, name_floor_1.y - 50, this, 26, freeStr, cc.color.YELLOW);

        // 掠夺
        var btn_plunder = NumUnit.initButtonUI(resPlist.icon_plunder, resPlist.icon_plunder, this.onPlunder, this);
        btn_plunder.setPosition(this.width / 2 + 160, 320);
        this.addChild(btn_plunder);
        var name_floor_2 = NumUnit.initImage(btn_plunder.x, btn_plunder.y - 110, resPlist.judian_text_frame, this);
        NumUnit.initImage(name_floor_2.width / 2, name_floor_2.height / 2, resPlist.judian_text_plunder, name_floor_2);
        var icon_2 = NumUnit.initImage(name_floor_2.x - 20, name_floor_2.y - 50, UiRes.icon_gold, this);
        icon_2.scale = 0.7;
        NumUnit.initLabel(name_floor_2.x + 10, name_floor_2.y - 50, this, 26, MineralData.FIND_GOLD, cc.color.YELLOW, null, 0, 0, 0);

        // 攻城
        //        var btn_fight = NumUnit.initButtonUI(MapRes.icon_fight_up, MapRes.icon_fight_down, this.onFight, this);
        //        btn_fight.setPosition(this.width/2 + 220, 380);
        //        this.addChild(btn_fight);
        //        var name_floor_3 = NumUnit.initImage(btn_fight.x, btn_fight.y - 100, resPlist.name_frame, this);
        //        NumUnit.initLabel(name_floor_3.width/2, name_floor_3.height/2, name_floor_3, 24, "攻城");
        //        var icon_3 = NumUnit.initImage(name_floor_3.x - 20, name_floor_3.y - 50, UiRes.icon_money, this);
        //        icon_3.scale = 0.7;
        //        NumUnit.initLabel(name_floor_3.x + 10, name_floor_3.y - 50, this, 24, "1000", null,null,0,0,0);
    },

    // 占领
    initHold: function() {
        var btn_team_my = NumUnit.initButtonUI(resPlist.judian_hold_floor, resPlist.judian_hold_floor, this.showMyTeam, this);
        btn_team_my.setPosition(this.width / 2, 140);
        this.addChild(btn_team_my);

        if (this._data.types == MineralData.HOLD_CUN)
        {
            this._flag = NumUnit.onEffectforever(this, btn_team_my.x + 23, btn_team_my.y + 70, "skeleton_hold_red", "texture_hold_red", "effect_hold_red");
        } else if (this._data.types == MineralData.HOLD_GANG)
        {
            this._flag = NumUnit.onEffectforever(this, btn_team_my.x + 23, btn_team_my.y + 70, "skeleton_hold_blue", "texture_hold_blue", "effect_hold_blue");
        } else
        {
            this._flag = NumUnit.onEffectforever(this, btn_team_my.x + 23, btn_team_my.y + 70, "skeleton_hold_green", "texture_hold_green", "effect_hold_green");
        }
    },

    // 敌方 (掠夺)
    initFoe: function() {
        var btn_team_foe = NumUnit.initButtonUI(resPlist.judian_hold_floor, resPlist.judian_hold_floor, this.showFoeTeam, this);
        btn_team_foe.setPosition(this.width / 2, 140);
        this.addChild(btn_team_foe);

        var allTime = Math.floor((Cache.getServerTime() - this._data.create_time * 1000) / 1000);
        if (allTime < 0)
        {
            cc.log(allTime + "...........时间有误！！");
            allTime = 0;
        }
        var times = Math.floor(allTime / 180);    // N 个 3分钟

        var txt_1 = null;
        var txt_2 = null;
        var icon_1 = null;
        var icon_2 = null;

        if (this._data.types == MineralData.HOLD_CUN)
        {
            this._flag = NumUnit.onEffectforever(this, btn_team_foe.x + 23, btn_team_foe.y + 70, "skeleton_hold_red", "texture_hold_red", "effect_hold_red");
            txt_1 = NumUnit.initLabel(btn_team_foe.x - 125, btn_team_foe.y - 15, this, 26, LANSTR.Mineral_canplunder, cc.color.YELLOW, null, 0, 0, 0);
            icon_1 = NumUnit.initImage(txt_1.x + txt_1.getContentSize().width + 25, txt_1.y, UiRes.icon_gold, this);
            icon_1.scale = 0.6;
            txt_2 = NumUnit.initLabel(icon_1.x + 25, icon_1.y, this, 26, 5 * Math.floor(times * MineralData.getCunRes(this._data.player_lv) / 20 / 2), cc.color.YELLOW, null, 0, 0, 0);
        }
        else if (this._data.types == MineralData.HOLD_GANG)
        {
            this._flag = NumUnit.onEffectforever(this, btn_team_foe.x + 23, btn_team_foe.y + 70, "skeleton_hold_blue", "texture_hold_blue", "effect_hold_blue");
            txt_1 = NumUnit.initLabel(btn_team_foe.x - 125, btn_team_foe.y - 15, this, 26, LANSTR.Mineral_canplunder, cc.color.YELLOW, null, 0, 0, 0);
            icon_1 = NumUnit.initImageTwo(txt_1.x + txt_1.getContentSize().width + 25, txt_1.y, "#item_1002.jpg", "#item_frame_2.png", this);
            icon_1.scale = 0.35;
            txt_2 = NumUnit.initLabel(icon_1.x + 25, icon_1.y, this, 26, 5 * Math.floor(times * MineralData.getGangRes(this._data.player_lv) / 20 / 2), cc.color.YELLOW, null, 0, 0, 0);
        }
        else if (this._data.types == MineralData.HOLD_LIN)
        {
            this._flag = NumUnit.onEffectforever(this, btn_team_foe.x + 23, btn_team_foe.y + 70, "skeleton_hold_green", "texture_hold_green", "effect_hold_green");
            txt_1 = NumUnit.initLabel(btn_team_foe.x - 125, btn_team_foe.y - 15, this, 26, LANSTR.Mineral_canplunder, cc.color.YELLOW, null, 0, 0, 0);
            icon_1 = NumUnit.initImageTwo(txt_1.x + txt_1.getContentSize().width + 25, txt_1.y, "#item_6001.jpg", "#item_frame_2.png", this);
            icon_1.scale = 0.35;
            txt_2 = NumUnit.initLabel(icon_1.x + 25, icon_1.y, this, 26, 5 * Math.floor(times * MineralData.getLinRes(this._data.player_lv) / 20 / 2), cc.color.YELLOW, null, 0, 0, 0);
        }
        icon_2 = NumUnit.initImage(txt_2.x + txt_2.getContentSize().width + 45, icon_1.y, UiRes.icon_money, this);
        icon_2.scale = 0.6;
        NumUnit.initLabel(icon_2.x + 25, icon_2.y, this, 26, 5 * Math.floor(times * (MineralData.getStone() / 20 / 2)), cc.color.YELLOW, null, 0, 0, 0);

        var point = NumUnit.initImage(btn_team_foe.x - 4, btn_team_foe.y + 190, resPlist.judian_point, this);
        var move = cc.moveBy(2, 0, -40);
        point.runAction(cc.repeatForever(cc.sequence(move, move.reverse())));

        // 重新查找用
        EventDispatcher.shared().addListener(EventConst.findNewMineral, function() {
            this.onPlunder();
        }, this);
    },

    // 攻城战
    initFight: function() {
        //        var city_1 = NumUnit.initButtonUI(resPlist.icon_libao, resPlist.icon_libao, this.onHold, this);
        //        city_1.setPosition(this.width/2 - 220, 400);
        //        this.addChild(city_1);
        //        NumUnit.initLabel(city_1.x, city_1.y - 80, this, 24, "被XXX公会占领\n无法攻打");
        //
        //        var city_2 = NumUnit.initButtonUI(resPlist.icon_libao, resPlist.icon_libao, this.onHold, this);
        //        city_2.setPosition(this.width/2 + 220, 400);
        //        this.addChild(city_2);
        //        NumUnit.initLabel(city_2.x, city_2.y - 80, this, 24, "被XXX公会占领\n正在征战");
        //
        //        var city_3 = NumUnit.initButtonUI(resPlist.icon_libao, resPlist.icon_libao, this.onHold, this);
        //        city_3.setPosition(this.width/2, 350);
        //        this.addChild(city_3);
        //        NumUnit.initLabel(city_3.x, city_3.y - 80, this, 24, "");
        //
        //        var city_4 = NumUnit.initButtonUI(resPlist.icon_libao, resPlist.icon_libao, this.onHold, this);
        //        city_4.setPosition(this.width/2 - 220, 300);
        //        this.addChild(city_4);
        //        NumUnit.initLabel(city_4.x, city_4.y - 80, this, 24, "被XXX公会占领\n正在征战");
        //
        //        var city_5 = NumUnit.initButtonUI(resPlist.icon_libao, resPlist.icon_libao, this.onHold, this);
        //        city_5.setPosition(this.width/2 + 220, 300);
        //        this.addChild(city_5);
        //        NumUnit.initLabel(city_5.x, city_5.y - 80, this, 24, "被XXX公会占领\n无法攻打");
    },

    // 奖励
    initReward: function() {
        if (this._data.types == MineralData.HOLD_CUN)
        {
            this._btn_gold = NumUnit.initButtonUI(resPlist.judian_gold, resPlist.judian_gold, this.getReward, this);
        } else if (this._data.types == MineralData.HOLD_GANG)
        {
            this._btn_gold = NumUnit.initButtonUI(resPlist.judian_book, resPlist.judian_book, this.getReward, this);
        } else
        {
            this._btn_gold = NumUnit.initButtonUI(resPlist.judian_bone, resPlist.judian_bone, this.getReward, this);
        }

        this._btn_gold.setPosition(this.width / 2 - 200, 180);
        this.addChild(this._btn_gold);

        this._btn_stone = NumUnit.initButtonUI(resPlist.judian_stone, resPlist.judian_stone, this.getReward, this);
        this._btn_stone.setPosition(this.width / 2 , 180);
        this.addChild(this._btn_stone);

        this._btn_saoDao = NumUnit.initButtonUI("#judian_item2.png", "#judian_item2.png", this.getReward, this);
        this._btn_saoDao.setPosition(this.width / 2 + 200, 180);
        this.addChild(this._btn_saoDao);

        this._point_left = NumUnit.initImage(this._btn_gold.x, this._btn_gold.y + 100, resPlist.judian_point, this);
        this._point_right = NumUnit.initImage(this._btn_stone.x, this._btn_stone.y + 100, resPlist.judian_point, this);
        this._point_saodao = NumUnit.initImage(this._btn_saoDao.x, this._btn_saoDao.y + 100, resPlist.judian_point, this);

        var move1 = cc.moveBy(2, 0, -40);
        var move2 = cc.moveBy(2, 0, -40);
        var move3 = cc.moveBy(2, 0, -40);
        this._point_left.runAction(cc.repeatForever(cc.sequence(move1, move1.reverse())));
        this._point_right.runAction(cc.repeatForever(cc.sequence(move2, move2.reverse())));
        this._point_saodao.runAction(cc.repeatForever(cc.sequence(move3, move3.reverse())));

        // 掠夺别人，直接领奖
        if (this._data.status == MineralData.REWARD_LITTLE && this._data.player_id != gamePlayer.id)
        {
            this.getReward();
        }
    },

    // 占领
    onHold: function() {
        if (!this._holdCan)
        {
            NumUnit.prompts(LANSTR.error_29000);
            return;
        }
        if (!this._holdMaxCan)
        {
            NumUnit.prompts(LANSTR.error_29001);
            return;
        }
        var hold = new MineralSelectHold(this._page);
        cc.director.getRunningScene().addChild(hold, 2);
    },

    // 掠夺
    onPlunder: function() {
        if (!this._plunderCan)
        {
            NumUnit.prompts(LANSTR.Mineral_plunderisover);

            var buy = new BuyPlunderTimes();
            cc.director.getRunningScene().addChild(buy, 2);
            return;
        }

        if (gamePlayer.gold < MineralData.FIND_GOLD)
        {
            NumUnit.prompts(LANSTR.error_12002);
            return;
        }

        if (this._flag)
        {
            juggler.remove(this._flag);
        }

        var findEnd = false;    // 是否搜完
        var plunderData = null; // 敌方数据

        var nodes = this.getChildren();

        for (var i = nodes.length - 1; i >= 0; i--)
        {
            if (nodes[i].getLocalZOrder() >= 0)
            {
                nodes[i].visible = false;
            }
        }

        var p = cc.p(this.width / 2, this.height / 2);
        var moveto1 = cc.moveTo(0.1, NumUnit.getPointByDu(p, 60, 30));
        var moveto2 = cc.moveTo(0.1, NumUnit.getPointByDu(p, 60, 60));
        var moveto3 = cc.moveTo(0.1, NumUnit.getPointByDu(p, 60, 90));
        var moveto4 = cc.moveTo(0.1, NumUnit.getPointByDu(p, 60, 120));
        var moveto5 = cc.moveTo(0.1, NumUnit.getPointByDu(p, 60, 150));
        var moveto6 = cc.moveTo(0.1, NumUnit.getPointByDu(p, 60, 180));
        var moveto7 = cc.moveTo(0.1, NumUnit.getPointByDu(p, 60, 210));
        var moveto8 = cc.moveTo(0.1, NumUnit.getPointByDu(p, 60, 240));
        var moveto9 = cc.moveTo(0.1, NumUnit.getPointByDu(p, 60, 270));
        var moveto10 = cc.moveTo(0.1, NumUnit.getPointByDu(p, 60, 300));
        var moveto11 = cc.moveTo(0.1, NumUnit.getPointByDu(p, 60, 330));
        var moveto12 = cc.moveTo(0.1, NumUnit.getPointByDu(p, 60, 360));

        var seq = cc.sequence(moveto1, moveto2, moveto3, moveto4, moveto5, moveto6, moveto7, moveto8, moveto9, moveto10, moveto11, moveto12);
        var callfun = cc.callFunc(function() {
            if (!findEnd)
            {
                findEnd = true;
                Loading.add();
            } else
            {
                if (!plunderData || plunderData.id == 0)
                {
                    NumUnit.prompts(LANSTR.Mineral_nofindplunder);
                    EventDispatcher.shared().dispatchEvent(EventConst.updateMineral, [this._page, null, this._data]);
                } else
                {
                    var vo = new PlunderVo(plunderData);
                    EventDispatcher.shared().dispatchEvent(EventConst.updateMineral, [this._page, vo]);

                    if (vo.types == MineralData.HOLD_CUN)
                    {
                        NumUnit.prompts(LANSTR.Mineral_findcun);
                    } else if (vo.types == MineralData.HOLD_GANG)
                    {
                        NumUnit.prompts(LANSTR.Mineral_findgang);
                    } else if (vo.types == MineralData.HOLD_LIN)
                    {
                        NumUnit.prompts(LANSTR.Mineral_findlin);
                    }
                }
            }
        }, this);
        var icon_find = NumUnit.initImage(this.width / 2 + 60, this.height / 2, resPlist.judian_find, this);
        icon_find.runAction(cc.sequence(seq, seq.clone(), callfun));

        // 搜索
        EventDispatcher.shared().addListener(SVRCMD.SearchTreasure, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.SearchTreasure);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }
            var dd = data.data;
            MineralItemRender.foe_group_name = "";
            if (dd)
            {
                plunderData = dd["treasure"];
                MineralItemRender.foe_group_name = dd["group_name"] ? dd["group_name"] : "";
            }

            if (!findEnd)
            {
                findEnd = true;
            } else
            {
                if (!dd || !plunderData || plunderData.id == 0)
                {
                    NumUnit.prompts(LANSTR.Mineral_nofindplunder);
                    EventDispatcher.shared().dispatchEvent(EventConst.updateMineral, [this._page, null, this._data]);
                } else
                {
                    var vo = new PlunderVo(plunderData);
                    EventDispatcher.shared().dispatchEvent(EventConst.updateMineral, [this._page, vo]);

                    if (vo.types == MineralData.HOLD_CUN)
                    {
                        NumUnit.prompts(LANSTR.Mineral_findcun);
                    } else if (vo.types == MineralData.HOLD_GANG)
                    {
                        NumUnit.prompts(LANSTR.Mineral_findgang);
                    } else if (vo.types == MineralData.HOLD_LIN)
                    {
                        NumUnit.prompts(LANSTR.Mineral_findlin);
                    }
                }
            }
        }, this);

        //Loading.add();
        Netty.shared().sendPackage(SVRCMD.SearchTreasure, []);
    },

    // 攻城
    onFight: function() {
        //EventDispatcher.shared().dispatchEvent(EventConst.updateMineral, [this._page, MineralData.TYPE_FIGHT]);
    },

    // 查看自己队伍 占领
    showMyTeam: function() {
        EventDispatcher.shared().addListener(SVRCMD.TreasureInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.TreasureInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var vo = new PlunderVo(data.data["treasure"]);
            var team = new MineralPlunderTeam(vo);
            cc.director.getRunningScene().addChild(team, 2);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.TreasureInfo, [gamePlayer.id, this._data.id]);
    },

    // 查看敌方队伍 掠夺
    showFoeTeam: function() {
        EventDispatcher.shared().addListener(SVRCMD.TreasureInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.TreasureInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            var vo = new PlunderVo(data.data["treasure"]);
            var team = new MineralPlunderTeam(vo, MineralItemRender.foe_group_name);
            cc.director.getRunningScene().addChild(team, 2);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.TreasureInfo, [this._data.player_id, this._data.id]);
    },

    // 领取奖励
    getReward: function() {
        var _this = this;
        // isPlunder 是否为掠夺
        var rewardFun = function(isPlunder) {
            var allTime = 0;
            if (_this._data.plunder_time <= 0)
            {
                allTime = 3600 * parseInt(ConfigGlobalVar.TREASURE_FULL_HORE);
            } else
            {
                allTime = _this._data.plunder_time - _this._data.create_time;
            }
            var times = Math.floor(allTime / 180);    // N 个 3分钟
            if (_this._data.status == MineralData.REWARD_LITTLE)  // 被抢 减半
                times = times / 2;

            var gold_img = null;
            var gold_num = 0;
            if (_this._data.types == MineralData.HOLD_CUN)
            {
                gold_img = NumUnit.initImage(_this._btn_gold.x - 30, _this._btn_gold.y, UiRes.icon_gold, _this);
                if (isPlunder && _this._data.player_id == gamePlayer.id)
                    gold_num = Math.ceil(times * MineralData.getCunRes(_this._data.player_lv) / 20);
                else
                    gold_num = 5 * Math.floor(times * MineralData.getCunRes(_this._data.player_lv) / 20);
                NumUnit.initLabel(70, gold_img.height / 2, gold_img, 30, gold_num, null, null, 0, 0, 0);

                // 金币effect
                _this._effect_coin = NumUnit.onEffectOnce(_this, _this._btn_gold.x, _this._btn_gold.y, "skeleton_reward_coin", "texture_reward_coin", "effect_reward_coin");
            } else if (_this._data.types == MineralData.HOLD_GANG)
            {
                gold_img = NumUnit.initImageTwo(_this._btn_gold.x - 30, _this._btn_gold.y, "#item_1002.jpg", "#item_frame_2.png", _this);
                if (isPlunder && _this._data.player_id == gamePlayer.id)
                    gold_num = Math.ceil(times * MineralData.getGangRes(_this._data.player_lv) / 20);
                else
                    gold_num = 5 * Math.floor(times * MineralData.getGangRes(_this._data.player_lv) / 20);
                NumUnit.initLabel(120, gold_img.height / 2, gold_img, 50, gold_num, null, null, 0, 0, 0);
                gold_img.scale = 0.62;
            } else
            {
                gold_img = NumUnit.initImageTwo(_this._btn_gold.x - 30, _this._btn_gold.y, "#item_6001.jpg", "#item_frame_2.png", _this);
                if (isPlunder && _this._data.player_id == gamePlayer.id)
                    gold_num = Math.ceil(times * MineralData.getLinRes(_this._data.player_lv) / 20);
                else
                    gold_num = 5 * Math.floor(times * MineralData.getLinRes(_this._data.player_lv) / 20);
                NumUnit.initLabel(120, gold_img.height / 2, gold_img, 50, gold_num, null, null, 0, 0, 0);
                gold_img.scale = 0.62;
            }
            var stone_img = NumUnit.initImage(_this._btn_stone.x - 30, _this._btn_stone.y, UiRes.icon_money, _this);
            var stone_num = 5 * Math.floor(times * (MineralData.getStone() / 20));
            NumUnit.initLabel(70, stone_img.height / 2, stone_img, 30, stone_num, null, null, 0, 0, 0);


            var saodao_img = NumUnit.initImage(_this._btn_saoDao.x - 30, _this._btn_stone.y, "#icon_money2.png", _this);
            var saodao_num = ((Cache.uiConfig && Number(Cache.uiConfig.candy_per_period)) || 5) * Math.floor(times * (MineralData.getSaoDaoQuan() / 20));
            var saodaostr = NumUnit.initLabel(70, saodao_img.height / 2, saodao_img, 30, saodao_num, null, null, 0, 0, 0);

            if (_this._data.status == MineralData.REWARD_LITTLE)  // 被抢 减半
            {
                if(MineralData.tg_num > 0)
                {
                    saodaostr.setString(MineralData.tg_num);
                }
                else{
                    saodao_img.setVisible(false);
                }

            }

            _this._btn_gold.removeFromParent();
            _this._btn_stone.removeFromParent();
            _this._point_left.removeFromParent();
            _this._point_right.removeFromParent();
            _this._point_saodao.removeFromParent();
            _this._btn_saoDao.removeFromParent();

            var moveby = cc.moveBy(1.0, cc.p(0, 100));
            var callfun = cc.callFunc(function() {
                EventDispatcher.shared().dispatchEvent(EventConst.updateMineral, [_this._page, _this._data]);
            }, _this);

            gold_img.runAction(moveby);
            saodao_img.runAction(moveby.clone());
            stone_img.runAction(cc.sequence(moveby.clone(), callfun));
        };

        // 掠夺别人 （已得）
        if (this._data.status == MineralData.REWARD_LITTLE && this._data.player_id != gamePlayer.id)
        {
            rewardFun(true);
            return;
        }

        EventDispatcher.shared().addListener(SVRCMD.ReviceTreasure, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ReviceTreasure);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
            {
                return;
            }

            rewardFun(false);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ReviceTreasure, [this._data.id]);
    },

    onExit: function() {
        if (this._flag)
            juggler.remove(this._flag);
        if (this._effect_coin)
            juggler.remove(this._effect_coin);

        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});

MineralItemRender.foe_group_name = "";   // 敌方公会名

