/**
 * Created by Administrator on 2014/10/9.
 */
/** 掠夺 或 调整队伍  */
var MineralPlunderTeam = BaseLayer.extend({

    _data: null,

    ctor: function(data, group_name) {
        this._super();

        this._data = data;

        var bg = NumUnit.initScale9Sprite(WINSIZE.width / 2, WINSIZE.height / 2, 640, 280, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width / 2 - 10, bg.y + bg.height / 2 - 10, this, this.onClose, 2);

        var txt_1 = null;
        var txt_2 = null;
        var icon_1 = null;
        var icon_2 = null;

        if (data.type == MineralData.TYPE_PLUNDER)       // 掠夺
        {
            var img_head = NumUnit.initImageTwo(90, bg.height - 60, gamePlayer.getIcon(data.player_icon), gamePlayer.getFrame(data.player_icon), bg);
            img_head.scaleX = img_head.scaleY = 0.6;
            var level_floor = NumUnit.initImage(img_head.x + 80, img_head.y + 15, UiRes.team_level, bg);
            NumUnit.initLabel(level_floor.width / 2, level_floor.height / 2, level_floor, 20, data.player_lv);
            level_floor.scaleX = level_floor.scaleY = 0.9;
            NumUnit.initLabel(img_head.x + 120, level_floor.y, bg, 24, data.player_name, null, null, 0, 0, 0);
            var str_name = LANSTR.AboardView_theUnion + LANSTR.none;
            if (group_name && group_name.length > 0)
            {
                str_name = LANSTR.AboardView_theUnion + group_name;
            }
            NumUnit.initLabel(img_head.x + 70, img_head.y - 25, bg, 22, str_name, null, null, 0, 0, 0);
            NumUnit.initLabel(50, 35, bg, 24, LANSTR.Mineral_fightpow + data.fight_value, cc.color.YELLOW, null, 0, 0, 0);

            var allTime = Math.floor((Cache.getServerTime() - this._data.create_time * 1000) / 1000);
            if (allTime < 0)
            {
                cc.log(allTime + "...........时间有误！！");
                allTime = 0;
            }
            var times = Math.floor(allTime / 180);    // N 个 3分钟

            if (this._data.types == MineralData.HOLD_CUN)
            {
                txt_1 = NumUnit.initLabel(bg.width / 2 - 60, 35, bg, 24, LANSTR.Mineral_canplunder, cc.color.YELLOW, null, 0, 0, 0);
                icon_1 = NumUnit.initImage(txt_1.x + txt_1.getContentSize().width + 25, txt_1.y, UiRes.icon_gold, bg);
                icon_1.scale = 0.6;
                txt_2 = NumUnit.initLabel(icon_1.x + 25, icon_1.y, bg, 24, 5 * Math.floor(times * MineralData.getCunRes(this._data.player_lv) / 20 / 2), cc.color.YELLOW, null, 0, 0, 0);
            } else if (this._data.types == MineralData.HOLD_GANG)
            {
                txt_1 = NumUnit.initLabel(bg.width / 2 - 60, 35, bg, 24, LANSTR.Mineral_canplunder, cc.color.YELLOW, null, 0, 0, 0);
                icon_1 = NumUnit.initImageTwo(txt_1.x + txt_1.getContentSize().width + 25, txt_1.y, "#item_1002.jpg", "#item_frame_2.png", bg);
                icon_1.scale = 0.35;
                txt_2 = NumUnit.initLabel(icon_1.x + 25, icon_1.y, bg, 24, 5 * Math.floor(times * MineralData.getGangRes(this._data.player_lv) / 20 / 2), cc.color.YELLOW, null, 0, 0, 0);
            } else if (this._data.types == MineralData.HOLD_LIN)
            {
                txt_1 = NumUnit.initLabel(bg.width / 2 - 60, 35, bg, 24, LANSTR.Mineral_canplunder, cc.color.YELLOW, null, 0, 0, 0);
                icon_1 = NumUnit.initImageTwo(txt_1.x + txt_1.getContentSize().width + 25, txt_1.y, "#item_6001.jpg", "#item_frame_2.png", bg);
                icon_1.scale = 0.35;
                txt_2 = NumUnit.initLabel(icon_1.x + 25, icon_1.y, bg, 24, 5 * Math.floor(times * MineralData.getLinRes(this._data.player_lv) / 20 / 2), cc.color.YELLOW, null, 0, 0, 0);
            }

            icon_2 = NumUnit.initImage(txt_2.x + txt_2.getContentSize().width + 45, icon_1.y, UiRes.icon_money, bg);
            icon_2.scale = 0.6;
            NumUnit.initLabel(icon_2.x + 25, icon_2.y, bg, 24, 5 * Math.floor(times * (MineralData.getStone() / 20 / 2)), cc.color.YELLOW, null, 0, 0, 0);

            var btn_hold = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, function() {
                this.toHold(MineralData.TYPE_PLUNDER);
            }, this);
            NumUnit.initLabel(btn_hold.width / 2, btn_hold.height / 2, btn_hold, 26, LANSTR.Mineral_plunder);
        }
        else if (data.type == MineralData.TYPE_HOLD)     // 调整
        {
            var img_head = NumUnit.initImageTwo(90, bg.height - 60, gamePlayer.getIcon(), gamePlayer.getFrame(), bg);
            img_head.scaleX = img_head.scaleY = 0.6;
            var level_floor = NumUnit.initImage(img_head.x + 80, img_head.y + 15, UiRes.team_level, bg);
            NumUnit.initLabel(level_floor.width / 2, level_floor.height / 2, level_floor, 20, gamePlayer.team_lv);
            level_floor.scaleX = level_floor.scaleY = 0.9;
            NumUnit.initLabel(img_head.x + 120, level_floor.y, bg, 24, gamePlayer.team_name, null, null, 0, 0, 0);

            var str_name = LANSTR.AboardView_theUnion + LANSTR.none;
            if (MineralView.group_name && MineralView.group_name.length > 0)
            {
                str_name = LANSTR.AboardView_theUnion + MineralView.group_name;
            }
            NumUnit.initLabel(img_head.x + 70, img_head.y - 25, bg, 22, str_name, null, null, 0, 0, 0);
            NumUnit.initLabel(40, 35, bg, 24, LANSTR.Mineral_fightpow + data.fight_value, cc.color.YELLOW, null, 0, 0, 0);

            if (this._data.types == MineralData.HOLD_CUN)
            {
                txt_1 = NumUnit.initLabel(bg.width / 2 - 60, 35, bg, 24, LANSTR.Mineral_everyhourget, cc.color.YELLOW, null, 0, 0, 0);
                icon_1 = NumUnit.initImage(txt_1.x + txt_1.getContentSize().width + 25, txt_1.y, UiRes.icon_gold, bg);
                icon_1.scale = 0.6;
                txt_2 = NumUnit.initLabel(icon_1.x + 25, icon_1.y, bg, 24, MineralData.getCunRes(this._data.player_lv), cc.color.YELLOW, null, 0, 0, 0);
            } else if (this._data.types == MineralData.HOLD_GANG)
            {
                txt_1 = NumUnit.initLabel(bg.width / 2 - 60, 35, bg, 24, LANSTR.Mineral_everyhourget, cc.color.YELLOW, null, 0, 0, 0);
                icon_1 = NumUnit.initImageTwo(txt_1.x + txt_1.getContentSize().width + 25, txt_1.y, "#item_1002.jpg", "#item_frame_2.png", bg);
                icon_1.scale = 0.35;
                txt_2 = NumUnit.initLabel(icon_1.x + 25, icon_1.y, bg, 24, MineralData.getGangRes(this._data.player_lv), cc.color.YELLOW, null, 0, 0, 0);
            } else if (this._data.types == MineralData.HOLD_LIN)
            {
                txt_1 = NumUnit.initLabel(bg.width / 2 - 60, 35, bg, 24, LANSTR.Mineral_everyhourget, cc.color.YELLOW, null, 0, 0, 0);
                icon_1 = NumUnit.initImageTwo(txt_1.x + txt_1.getContentSize().width + 25, txt_1.y, "#item_6001.jpg", "#item_frame_2.png", bg);
                icon_1.scale = 0.35;
                txt_2 = NumUnit.initLabel(icon_1.x + 25, icon_1.y, bg, 24, MineralData.getLinRes(this._data.player_lv), cc.color.YELLOW, null, 0, 0, 0);
            }

            icon_2 = NumUnit.initImage(txt_2.x + txt_2.getContentSize().width + 45, icon_1.y, UiRes.icon_money, bg);
            icon_2.scale = 0.6;
            NumUnit.initLabel(icon_2.x + 25, icon_2.y, bg, 24, MineralData.getStone(), cc.color.YELLOW, null, 0, 0, 0);

            var btn_hold = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, function() {
                this.toHold(MineralData.TYPE_HOLD);
            }, this);
            NumUnit.initLabel(btn_hold.width / 2, btn_hold.height / 2, btn_hold, 26, LANSTR.Mineral_adjust);
        }
        var menu = cc.Menu.create(btn_hold);
        menu.setPosition(bg.width - 80, 110);
        bg.addChild(menu);


        var heros = data.heros;

        heros.sort(function(hero_1, hero_2) {
            if (hero_1.quality.quality > hero_2.quality.quality)
            {
                return -1;
            } else if (hero_1.quality.quality == hero_2.quality.quality)
            {
                return hero_1.level < hero_2.level ? 1 : -1;
            } else
            {
                return 1;
            }
        });

        for (var i in heros)
        {
            var hero = heros[i];
            var icon_id = Hero.getHeroAwakenIconId(hero);
            var img = NumUnit.initImageTwo(70 + 95 * i, 110, "#head_" + icon_id + ".jpg", "#head_quality_" + hero.quality.quality + ".png", bg);
            var floor = NumUnit.initImage(20, 20, UiRes.team_level, img);
            NumUnit.initLabel(floor.width / 2, floor.height / 2, floor, 24, hero.level);
            NumUnit.initLabelYellow(img.width - 5, img.height - 5, img, 26, Tails.TAILS_NUM[hero.beast], null, null, 0, 0, 1, 1);
            img.scaleX = img.scaleY = 0.8;
        }
    },

    toHold: function(type) {
        if (type == MineralData.TYPE_HOLD)
        {     // 占领 调整
            // 更新 所有防守队伍
            EventDispatcher.shared().addListener(SVRCMD.PlayerTreasure, function(cmd, data) {
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerTreasure);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode)
                {
                    return;
                }
                MineralData.heros = [];
                var treasures = data.data["treasures"];
                for (var i in treasures)
                {
                    var vo = new PlunderVo(treasures[i]);
                    MineralData.heros = MineralData.heros.concat(vo.hero_ids);
                }

                var teamSet = new MineralTeamSet(MineralData.TYPE_HOLD, this._data.types, null, this, this._data.heros, this._data);
                cc.director.getRunningScene().addChild(teamSet, 3);
            }, this);
            Loading.add();
            Netty.shared().sendPackage(SVRCMD.PlayerTreasure, []);

        } else if (type == MineralData.TYPE_PLUNDER)
        {   // 抢夺
            //            // 获取公会佣兵
            //            EventDispatcher.shared().addListener(SVRCMD.GetGroupHires, function(cmd, data) {
            //                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetGroupHires);
            //                Loading.remove();
            //                var errorcode = pkgReader.getPkgError(data);
            //                if(errorcode) {
            //                    return;
            //                }
            //                gamePlayer.init_getHires(data.data.hires);

            var teamSet = new MineralTeamSet(MineralData.TYPE_PLUNDER, this._data.types, null, this, null, this._data);
            cc.director.getRunningScene().addChild(teamSet, 3);
            //            }, this);
            //            Loading.add();
            //            Netty.shared().sendPackage(SVRCMD.GetGroupHires, []);
        }

    }
});
