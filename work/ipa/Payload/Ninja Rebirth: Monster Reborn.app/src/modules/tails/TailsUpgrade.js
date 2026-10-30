/**
 * Created by Administrator on 2014/7/16.
 */

var TailsUpgrade = BaseLayer.extend({

    _hero:null,
    _bg:null,
    scrollView:null,
    _img_head:null,
    _btn_head:null,
    _tails_effect:null,
    _tails_mask:null,

    _expBottom:null,    // 经验条底
    _expTop:null,       // 经验条
    _txt_exp:null,      // 经验条文本
    _last_lv:0,         // 上一等级
    _virtual_lv:0,      // 虚拟等级
    _virtual_exp:0,     // 虚拟经验
    _move_lv:0,         // 动态等级
    _move_exp:0,        // 动态经验
    _virtual_exp_all:0, // 所有虚拟经验
    _virtual_exp_out:0, // 满级时多出的经验
    _moving:0,          // 1加经验 -1减经验 0
    _now_move:0,        // 当前加减经验情况

    _beast_name:null,       // 尾兽名字
    _beast_property:null,   // 尾兽属性
    _beast_property2:null,  // 尾兽属性2
    _beast_intro:null,      // 尾兽介绍
    _beast_none:null,       // 未解锁一只尾兽说明

    btn_tails:null,     // 九个尾兽 圆型按钮
    tails_names:null,   // 九个尾兽 名字
    star_levels:null,   // 十个等级 星星图
    star_blur:null,     // 十个等级 星星淡灰
    star_effect:null,   // 十个等级 星星等待提升特效
    star_particle:null, // 十个等级 等级提升特效
    star_show_nums:null,// 十个等级 所需等级提升数字储存
    unLock_soul:null,   // 解锁对应尾兽需要魂魄
    effect_open:null,   // 解锁特效
    effect_wait:null,   // 可以解锁特效

    _max_tails:0,       // 最大尾兽 0 未解锁一个
    _select_tails:0,    // 当前选择的尾兽
    _txt_unLock:null,   // 解锁所需魂魄文本
    _txt_gold:null,     // 喂养所需gold
    _txt_equip:null,    // 提示打开背包文本
    _stone_times:0,     // 一键喂养次数

//    Tails.TAILS_NAME
    tabName : [],

    ctor: function (hero) {
        this.btn_tails = [];
        this.star_levels = [];
        this.star_blur = [];
        this.star_effect = [];
        this.star_particle = [];
        this.star_show_nums = [];
        this.tails_names = [];
        this._tails_effect = [];
        this.unLock_soul = ConfigGlobalVar.BEAST_UNLOCK_NEED_SOUL.split(",");

        this.tabName.push(LANSTR.Tails_Name_01);
        this.tabName.push(LANSTR.Tails_Name_02);
        this.tabName.push(LANSTR.Tails_Name_03);
        this.tabName.push(LANSTR.Tails_Name_04);
        this.tabName.push(LANSTR.Tails_Name_05);
        this.tabName.push(LANSTR.Tails_Name_06);
        this.tabName.push(LANSTR.Tails_Name_07);
        this.tabName.push(LANSTR.Tails_Name_08);
        this.tabName.push(LANSTR.Tails_Name_09);

        if(hero && hero.link) {
            this._hero = hero.link;
        }else if(hero && !hero.link){
            this._hero = hero;
        } else {
            for(var i in gamePlayer.getHeros) {
                if(gamePlayer.getHeros[i]) {
                    this._hero = gamePlayer.getHeros[i];
                    break ;
                }
            }
        }

        this._super();
    },

    addRes:function() {
        this._super(res_tails);
    },

    initLayer:function() {
        this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2-25, resPlist.tails_main_panel, this);
        NumUnit.initBtnBack(50, WINSIZE.height-50, this, this.onClose, 2);

        EventDispatcher.shared().addListener(SVRCMD.BeastInfo, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.BeastInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            var beasts = data.data["Beasts"];
            for (var id in beasts) {
                for (var hero_id in gamePlayer.getHeros) {
                    var hero = gamePlayer.getHeros[hero_id];
                    if (hero.id == id) {
                        hero.beasts = [];
                        for (var i in beasts[id]) {
                            hero.beasts[beasts[id][i]["beast_id"]] = new Tails(Config.beast[beasts[id][i]["beast_id"]][beasts[id][i]["lv"]]);
                            hero.beasts[beasts[id][i]["beast_id"]].exp = beasts[id][i]["exp"];
                        }
                        break;
                    }
                }
            }

            this.initBg();
        }, this);
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.BeastInfo, []);
    },

    initBg:function() {

        var icon_id = Hero.getHeroAwakenIconId(this._hero);

        this._img_head = NumUnit.initImage(70, this._bg.height - 62, "#head_" + icon_id + ".jpg", this._bg, 2);
        this._btn_head = new cc.MenuItemImage("#head_quality_" + this._hero.quality.quality + ".png", "#head_quality_" + this._hero.quality.quality + ".png", this.onSelectHero, this);
        this._btn_head.setPosition(this._img_head.x, this._img_head.y);
        this._img_head.scale = 0.75;
        this._btn_head.scale = 0.75;

        var txt_click = NumUnit.initLabel(20, this._bg.height - 125, this._bg, 20, LANSTR.TailsUpgrade_changehero, null, null,0,0,0);
        txt_click.setLocalZOrder(3);

        var menu = cc.Menu.create(this._btn_head);
        menu.setPosition(0,0);
        this._bg.addChild(menu, 3);

        // 九个圆球
        for(var i = 0; i < 9; i++) {
            this.btn_tails[i] = new cc.MenuItemImage(resPlist.tails_icon, resPlist.tails_icon, this.onSelectTails, this);
            var disSprite = cc.Sprite.create(resPlist.tails_icon_dark);
            this.btn_tails[i].setDisabledImage(disSprite);  // c++ 上直接设disable 会默认disable的图片

            this.btn_tails[i].tag = Tails.TAILS_ID_ONE + i;
            this.btn_tails[i].setPosition(165 + 75*i, this._bg.height - 60);
            menu.addChild(this.btn_tails[i]);
            this.tails_names[i] = NumUnit.initLabel(this.btn_tails[i].width/2, this.btn_tails[i].height/2, this.btn_tails[i], 22, this.tabName[i]);

            if(!this._hero.beasts[Tails.TAILS_ID_ONE + i]) {
                this.btn_tails[i].setEnabled(false);
                this.tails_names[i].visible = false;
            } else {
                this._max_tails = i + 1;    // 获取当前最高尾兽
            }
        }

        // 解锁
        var btn_unLock = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onUnLock, this);
        btn_unLock.setPosition(this._bg.width - 85, this._bg.height - 75);
        menu.addChild(btn_unLock);
        NumUnit.initLabelYellow(btn_unLock.width/2, btn_unLock.height/2, btn_unLock, 28, LANSTR.TailsUpgrade_unlock);

        if(this._max_tails < 9)
            this._txt_unLock = NumUnit.initLabel(btn_unLock.x, btn_unLock.y + 45, this._bg, 22, LANSTR.TailsUpgrade_soul + gamePlayer.findSoulNum(this._hero.id) + "/" + this.unLock_soul[this._max_tails]);
        else
            this._txt_unLock = NumUnit.initLabel(btn_unLock.x, btn_unLock.y + 45, this._bg, 22, LANSTR.TailsUpgrade_soul + gamePlayer.findSoulNum(this._hero.id) + "/-");

        // 下方喂养区域
        var btn_equip_bg = new cc.MenuItemImage(resPlist.tails_equip, resPlist.tails_equip, this.addEquip, this);
        btn_equip_bg.anchorX = btn_equip_bg.anchorY = 0;
        btn_equip_bg.setPosition(15, 15);
        menu.addChild(btn_equip_bg);
        this._txt_equip = NumUnit.initLabel(btn_equip_bg.width/2, btn_equip_bg.height/2, btn_equip_bg, 24, LANSTR.TailsUpgrade_bag);
        this._txt_equip.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);

        var btn_upgrade_equip = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onUpgradeEquip, this);
        btn_upgrade_equip.setPosition(this._bg.width - 108, 140);
        menu.addChild(btn_upgrade_equip);
        NumUnit.initLabelYellow(btn_upgrade_equip.width/2, btn_upgrade_equip.height/2, btn_upgrade_equip, 28, LANSTR.TailsUpgrade_weiyang);
        this._txt_gold = NumUnit.initLabel(btn_upgrade_equip.x + 20, btn_upgrade_equip.y + 45, this._bg, 24, "0");
        var icon_gold = NumUnit.initImage(this._txt_gold.x - 60, this._txt_gold.y, UiRes.icon_gold, this._bg);
        icon_gold.scaleX = icon_gold.scaleY = 0.5;

        var btn_upgrade_stone = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onUpgradeStone, this);
        btn_upgrade_stone.setPosition(this._bg.width - 108, 50);
        menu.addChild(btn_upgrade_stone);
        NumUnit.initLabelWithStrParser(btn_upgrade_stone.width/2, btn_upgrade_stone.height/2, btn_upgrade_stone,LANSTR.TailsUpgrade_yijianweiyang, null,null,null,null,null, null,null, gameColor.btn_yellow, 3);
        var txt_stone = NumUnit.initLabel(btn_upgrade_stone.x + 20, btn_upgrade_stone.y + 45, this._bg, 24, ConfigGlobalVar.BEAST_PER_STONE);
        var icon_stone = NumUnit.initImage(txt_stone.x - 60, txt_stone.y, UiRes.icon_money, this._bg);
        icon_stone.scaleX = icon_stone.scaleY = 0.5;

        // 星星等级
        for(var i = 0; i < Tails.MAX_LEVEL; i++) {
            this.star_levels[i] = NumUnit.initImage(350 + 60*i, 410, resPlist.tails_star_light, this._bg);
            this.star_blur[i] = NumUnit.initImage(350 + 60*i, 410, resPlist.tails_blur, this._bg, 1);
            this.star_blur[i].setOpacity(0);
            this.star_blur[i].scale = 0.66;
        }

        // 尾兽遮罩
        var mask = this._tails_mask = cc.ClippingNode.create();
        mask.width = 400;
        mask.height = 240;
        mask.setPosition(20, 200);

        var stencil = cc.DrawNode.create();
        var rectangle = [cc.p(0, 0),cc.p(mask.width, 0),
            cc.p(mask.width, mask.height),
            cc.p(0, mask.height)];

        stencil.drawPoly(rectangle, cc.color.WHITE, 1, cc.color.WHITE);
        mask.stencil = stencil;
        this._bg.addChild(mask);

        // 详细
        this._beast_none = NumUnit.initLabel(350, 275, this._bg, 24, LANSTR.TailsUpgrade_beastnone, null, null, 0,0,0);
        this._beast_none.visible = false;
        if(this._max_tails == 0) {
            this._beast_name = NumUnit.initLabel(350, 340, this._bg, Cache.languageConfig.TailsUpgrade_nameSize, LANSTR.TailsUpgrade_beastname, gameColor.gold, null, 0,0,0);
            this._beast_property = NumUnit.initLabel(this._beast_name.x, 320, this._bg, Cache.languageConfig.TailsUpgrade_propSize, "", null,null,0,0,0,1);
            this._beast_property2 = NumUnit.initLabel(this._beast_name.x+110, 320, this._bg, Cache.languageConfig.TailsUpgrade_propSize, "", null,null,0,0,0,1);
            this._beast_none.visible = true;
            for(var i = 0; i < Tails.MAX_LEVEL; i++) {
                this.star_levels[i].visible = false;
            }
            this._last_lv = 0;
            // 更新尾兽可解锁
            this.updateTailsWait();
            // 尾兽图
            this.addTailsEffect(1);
        } else {
            var beast = this._select_tails = this._hero.beasts[Tails.TAILS_ID_ONE + this._max_tails - 1];

            this._last_lv = this._select_tails.level;
            this._beast_name = NumUnit.initLabel(350, 340, this._bg, Cache.languageConfig.TailsUpgrade_nameSize, beast.config.name, gameColor.gold,null, 0,0,0);
            this._beast_intro = NumUnit.initLabel(Cache.languageConfig.TailsUpgrade_introPosX, 350, this._bg, Cache.languageConfig.TailsUpgrade_introSize, beast.config.intro, null,null, 250, 0, 0,1);
            this._beast_property = NumUnit.initLabel(this._beast_name.x, 320, this._bg, Cache.languageConfig.TailsUpgrade_propSize, "", null,null,0,0,0,1);
            this._beast_property2 = NumUnit.initLabel(this._beast_name.x+Cache.languageConfig.TailsUpgrade_propDx, 320, this._bg, Cache.languageConfig.TailsUpgrade_propSize, "", null,null,0,0,0,1);
            this.updatePro(beast.config);

            // 经验条
            this.addExpFloor();
            // 尾兽图
            this.addTailsEffect(this._max_tails);
        }

        EventDispatcher.shared().addListener(SVRCMD.DailyInfo, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            var dailyCount = data.data["dailyCount"];
            if(dailyCount) {
                this._stone_times = dailyCount["BEAST_STONE_EXP"] ? dailyCount["BEAST_STONE_EXP"] : 0;
            }
        }, this);

        // 装备喂养更新
        EventDispatcher.shared().addListener(EventConst.updateTailsEquip, function(cmd, data) {
            this._move_exp = this._virtual_exp;
            this._move_lv = this._virtual_lv;   // 重置移动中的经验等级
            if(data > 0)
                this._now_move = 1;
            else
                this._now_move = -1;

            this._virtual_exp += data;
            this._virtual_exp_all += data;

            if(this._virtual_exp_out > 0) {
                this._virtual_exp_out += data;
                if(this._virtual_exp_out > 0) {
                    this.updateExpVirtual();
                    return ;
                } else if(this._virtual_exp_out == 0) {
                    this._now_move = 0;
                } else {
                    this._virtual_exp_out = 0;
                }
            }

            // 超出最大经验
            while (this._virtual_exp >= Config.beast[this._select_tails.id][this._virtual_lv].upg_exp) {
                this._virtual_exp -= Config.beast[this._select_tails.id][this._virtual_lv].upg_exp;
                this._virtual_lv += 1;
                if(this._virtual_lv >= Tails.MAX_LEVEL) {
                    TailsUpgrade.max_level = true;
                    this._virtual_exp_out = this._virtual_exp;
                    this._virtual_lv = Tails.MAX_LEVEL;
                    break ;
                }
            }
            // 降经验
            while (this._virtual_exp < 0) {
                TailsUpgrade.max_level = false;
                this._virtual_exp = Config.beast[this._select_tails.id][this._virtual_lv - 1].upg_exp + this._virtual_exp;
                this._virtual_lv -= 1;
            }

            this.updateExpVirtual();

        }, this);

        // 更新尾兽信息
        EventDispatcher.shared().addListener(SVRCMD.Beast, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            this.updateTails(data.data.beast);
        }, this);

        // 更新尾兽英雄
        EventDispatcher.shared().addListener(EventConst.updateTailsHero, function(cmd, data) {
            this._hero = data;
            this._max_tails = 0;
            this.star_show_nums = [];
            TailsUpgrade.use_equips = {};
            TailsUpgrade.use_items = {};
            this._txt_gold.setString("0");

            var icon_id = Hero.getHeroAwakenIconId(this._hero);

            this._img_head.setSpriteFrame("head_" + icon_id + ".jpg");
            this._btn_head.setNormalImage(cc.Sprite.create("#head_quality_" + this._hero.quality.quality + ".png"));
            this._btn_head.setSelectedImage(cc.Sprite.create("#head_quality_" + this._hero.quality.quality + ".png"));

            // 闪星效果
            for(var i = 0; i < Tails.MAX_LEVEL; i++) {
                if (this.star_effect[i])
                    this.star_effect[i].visible = false;
            }

            // 九个圆球
            for(var i = 0; i < 9; i++) {
                if(!this._hero.beasts[Tails.TAILS_ID_ONE + i]) {
                    this.btn_tails[i].setEnabled(false);
                    this.tails_names[i].visible = false;
                } else {
                    this._max_tails = i + 1;
                    this.btn_tails[i].setEnabled(true);
                    this.tails_names[i].visible = true;
                }
            }

            // 更新消耗魂魄数
            if(this._max_tails < 9)
                this._txt_unLock.setString(LANSTR.TailsUpgrade_soul + gamePlayer.findSoulNum(this._hero.id) + "/" + this.unLock_soul[this._max_tails]);
            else
                this._txt_unLock.setString(LANSTR.TailsUpgrade_soul + gamePlayer.findSoulNum(this._hero.id) + "/-");

            if(this.scrollView) {
                this.scrollView.removeFromParent();
                this.scrollView = null;
            }
            this._txt_equip.visible = true;
            btn_equip_bg.setEnabled(true);

            if(this._max_tails == 0) {
                this._select_tails = null;
                this._beast_none.visible = true;
                this._beast_name.setString(LANSTR.TailsUpgrade_beastname);
                this._beast_property.setString("");
                this._beast_property2.setString("");
                for(var i = 0; i < Tails.MAX_LEVEL; i++) {
                    this.star_levels[i].visible = false;
                }
                this._last_lv = 0;
                if(this._expBottom) {
                    this._expBottom.visible = false;
                    this._expTop.visible = false;
                    this._txt_exp.setString("");
                }
                // 更新尾兽可解锁
                this.updateTailsWait();
                // 尾兽图
                this.addTailsEffect(1);
            } else {
                this._select_tails = this._hero.beasts[Tails.TAILS_ID_ONE + this._max_tails - 1];
                this._last_lv = this._select_tails.level;
                this._beast_none.visible = false;
                for(var i = 0; i < Tails.MAX_LEVEL; i++) {
                    this.star_levels[i].visible = true;
                }
                if(this._expBottom) {
                    this._expBottom.visible = true;
                    this._expTop.visible = true;
                } else {
                    this.addExpFloor();
                }
                this.updateProperty();
                this.updateExp();
                // 尾兽图
                this.addTailsEffect(this._max_tails);
            }
        }, this);
    },

    // 添加尾兽动画
    addTailsEffect:function(num) {
        for(var i in this._tails_effect) {
            if(this._tails_effect[i])
                this._tails_effect[i].visible = false;
        }

        if(num > 9)
            return ;
        if(this._tails_effect[num]) {
            this._tails_effect[num].visible = true;
        } else {
            this._tails_effect[num] = NumUnit.onEffectforever(this._tails_mask, 150, 8, "skeleton_tails_" + num, "texture_tails_" + num, "effect_tails_" + num);
            this._tails_effect[num].scale = 0.6;
        }
    },

    // 选择头像
    onSelectHero:function() {
        var selectHead = new SelectHeadTails();
        this.addChild(selectHead, 5);
    },

    // 解锁
    onUnLock:function() {
        if(this._max_tails == 0 || TailsUpgrade.max_level) {
            // 还在闪星过程中，不解锁
            if(!this.effect_wait || !this.effect_wait.visible) {
                return ;
            }
            if(gamePlayer.findSoulNum(this._hero.id) < this.unLock_soul[this._max_tails]) {
                NumUnit.prompts(LANSTR.TailsUpgrade_soulbuzu);
            } else {
                EventDispatcher.shared().addListener(SVRCMD.UnlockBreast, function (cmd, data) {
                    EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.UnlockBreast);
                    Loading.remove();
                    var errorcode = pkgReader.getPkgError(data);
                    if (errorcode) {
                        return;
                    }

                    // 英雄尾兽更新
                    this._hero.beasts = [];
                    var beasts = data.data["Beasts"][this._hero.id];
                    for(var i in beasts) {
                        var beast = beasts[i];
                        this._hero.beasts[beast["beast_id"]] = new Tails(Config.beast[beast["beast_id"]][beast["lv"]]);
                        this._hero.beasts[beast["beast_id"]].exp = beast["exp"];
                    }

                    this._max_tails += 1;
                    TailsUpgrade.max_level = false;
                    TailsUpgrade.use_equips = {};
                    TailsUpgrade.use_items = {};
                    this._select_tails = this._hero.beasts[Tails.TAILS_ID_ONE + this._max_tails - 1];

                    if(this.effect_open) {
                        this.effect_open.setPosition(this.btn_tails[this._max_tails-1].x, this.btn_tails[this._max_tails-1].y);
                        this.effect_open.visible = true;
                        this.effect_open.gotoAndPlay("effect");
                    } else {
                        this.effect_open = NumUnit.onEffectOnce(this._bg, this.btn_tails[this._max_tails-1].x, this.btn_tails[this._max_tails-1].y, "skeleton_tails_new_open", "texture_tails_new_open", "effect_tails_new_open");
                        this.effect_open.setLocalZOrder(4);
                    }
                    this.scheduleOnce(this.afterEffectUnLock, 0.5);
                }, this);

                Loading.add();
                Netty.shared().sendPackage(SVRCMD.UnlockBreast, [this._hero.id]);
            }
        } else if(!TailsUpgrade.max_level) {
            NumUnit.prompts(LANSTR.TailsUpgrade_shangyizhi);
        }
    },

    // 解锁特效完后更新
    afterEffectUnLock:function() {
        this.updateProperty();

        // 删除未解锁字（第一次解锁时用）
        if(this._beast_none) {
            this._beast_none.visible = false;
            for(var i = 0; i < Tails.MAX_LEVEL; i++) {
                this.star_levels[i].visible = true;
            }
            if(this._expBottom) {
                this._expBottom.visible = true;
                this._expTop.visible = true;
                this.updateExp();
            } else {
                this.addExpFloor();
            }
        } else {
            this.updateExp();
        }

        // 尾兽解锁圆图显示
        this.btn_tails[this._max_tails - 1].setEnabled(true);
        this.tails_names[this._max_tails - 1].visible = true;

        // 更新消耗魂魄数
        if(this._max_tails < 9)
            this._txt_unLock.setString(LANSTR.TailsUpgrade_soul + gamePlayer.findSoulNum(this._hero.id) + "/" + this.unLock_soul[this._max_tails]);
        else
            this._txt_unLock.setString(LANSTR.TailsUpgrade_soul + gamePlayer.findSoulNum(this._hero.id) + "/-");

        EventDispatcher.shared().dispatchEvent(EventConst.redMarkMission);
    },

    // 更新尾兽
    updateTails:function(data) {
        if(data.hero_id != this._hero.id) {
            NumUnit.prompts(LANSTR.TailsUpgrade_buqipei);
            return ;
        }
        var lv = this._select_tails.level;

        this._hero.beasts[data["beast_id"]].config = Config.beast[data["beast_id"]][data["lv"]];
        this._hero.beasts[data["beast_id"]].level = data["lv"];
        this._hero.beasts[data["beast_id"]].exp = data["exp"];

        this._select_tails = this._hero.beasts[data["beast_id"]];

        // 爆星储存
        while(this._select_tails.level - lv > 0) {
            this.star_show_nums.push(lv);
            lv++;
        }
    },

    // 选择尾兽
    onSelectTails:function(targe) {
        TailsUpgrade.use_equips = {};
        TailsUpgrade.use_items = {};
        this._select_tails = this._hero.beasts[targe.tag];
        this.updateProperty();
        this.updateExp();
        if(this.scrollView)
            this.clearAddEquip();
    },

    // 更新属性
    updateProperty:function() {
        this._beast_name.setString(this._select_tails.config.name);
        this.updatePro(this._select_tails.config);
        if(this._beast_intro) {
            this._beast_intro.removeFromParent();
            this._beast_intro = null;
        }
        this._beast_intro = NumUnit.initLabel(Cache.languageConfig.TailsUpgrade_introPosX, 350, this._bg, Cache.languageConfig.TailsUpgrade_introSize, this._select_tails.config.intro, null,null, 250, 0, 0,1);
        this.addTailsEffect(this._select_tails.id % 100);
    },

    // 属性文本设置
    updatePro:function(data) {
        var strArr = Tails.getProperty(data);
        var str = "";
        var str2 = "";
        for(var i in strArr) {
            if(i < 3) {
                str += strArr[i];
            } else {
                str2 += strArr[i];
            }
        }
        this._beast_property.setString(str);
        this._beast_property2.setString(str2);
    },

    // 添加经验条
    addExpFloor:function() {
        var expBottom = this._expBottom = NumUnit.initImage(595, 222, resPlist.tails_bar_panel, this._bg, 1);

        this._expTop = cc.ProgressTimer.create(cc.Sprite.create(resPlist.tails_bar));
        this._expTop.setType(cc.ProgressTimer.TYPE_BAR);
        this._expTop.x = expBottom.x;
        this._expTop.y = expBottom.y;
        this._expTop.midPoint = cc.p(0, 0.5);
        this._expTop.barChangeRate = cc.p(1, 0);
        this._expTop.setPercentage(0);
        this._bg.addChild(this._expTop, 2);

        this._txt_exp = NumUnit.initLabel(expBottom.x, expBottom.y, this._bg, 22, "0/0");
        this._txt_exp.setLocalZOrder(3);

        this.updateExp();
    },

    // 更新经验条
    updateExp:function() {
        if(this._select_tails.level >= Tails.MAX_LEVEL) {
            TailsUpgrade.max_level = true;
        } else {
            TailsUpgrade.max_level = false;
        }

        if(TailsUpgrade.max_level) {
            this._expTop.setPercentage(100);
            this._txt_exp.setString("-/-");
        } else {
            var percent = this._select_tails.exp / this._select_tails.config.upg_exp * 100;
            this._expTop.setPercentage(percent);
            this._txt_exp.setString(this._select_tails.exp + "/" + this._select_tails.config.upg_exp);
        }

        // 更新尾兽可解锁
        //this.updateTailsWait();

        this._txt_gold.setString("0");
        this.updatePro(this._select_tails.config);

        var time = 0.1;
        var isShow = false;
        for(var i = 0; i < Tails.MAX_LEVEL; i++) {
            if(this._select_tails.level > i) {
                for(var j in this.star_show_nums) {
                    if(this.star_show_nums[j] == i) {
                        this.addParticleStar(i, time);
                        isShow = true;
                        break ;
                    }
                }
                if(isShow)
                    time += 0.3;
                else
                    this.star_levels[i].setSpriteFrame("tails_star_light.png");
            }
            else
                this.star_levels[i].setSpriteFrame("tails_star_dark.png");
            if(this.star_effect[i])
                this.star_effect[i].visible = false;

            isShow = false;
        }

        // 更新尾兽可解锁
        this.scheduleOnce(this.updateTailsWait, time);

        this.star_show_nums = [];

        // 重新初始化 虚拟经验等级
        this._virtual_lv = this._move_lv = this._select_tails.level;
        this._virtual_exp = this._move_exp = this._select_tails.exp;
        this._virtual_exp_all = 0;
        this._virtual_exp_out = 0;
        this._last_lv = this._select_tails.level;
    },

    // 更新经验条 (虚拟)
    updateExpVirtual:function() {
        this.updateExpLine();

        this._txt_gold.setString((this._virtual_exp_all - this._virtual_exp_out) * ConfigGlobalVar.BEAST_EQUIP_PER_GOLD);
        this.updatePro(Config.beast[this._select_tails.id][this._virtual_lv]);

        for(var i = 0; i < Tails.MAX_LEVEL; i++) {
            if(this.star_effect[i])
                this.star_effect[i].visible = false;
            if(this._virtual_lv > this._select_tails.level && this._virtual_lv > i && this._select_tails.level < (i+1)) {
                this.addEffectStar(i);
            }
        }
    },

    // 动态更新经验条
    updateExpLine:function() {
        if(this._moving == this._now_move)
            return ;
        if(this._moving > 0)
            this.unschedule(this.upExp);
        else if(this._moving < 0)
            this.unschedule(this.downExp);

        this._moving = this._now_move;
        if(this._moving > 0) {
            this.schedule(this.upExp, 0.02);
        } else {
            if(this._virtual_exp_out > 0)   // 总经验超出最大
                this._moving = 0;
            else
                this.schedule(this.downExp, 0.02);
        }
    },

    // 加经验
    upExp:function() {
        var maxExp = Config.beast[this._select_tails.id][this._move_lv].upg_exp;    // 当前动态等级最大经验
        this._move_exp += maxExp/20;
        if(this._move_exp >= this._virtual_exp || this._virtual_exp_out > 0) {
            if(this._move_lv >= this._virtual_lv) {
                this.unschedule(this.upExp);
                this._moving = 0;
                this._move_exp = this._virtual_exp;
                this._move_lv = this._virtual_lv;
            } else if(this._move_exp >= maxExp) {
                this._move_exp = 0;
                this._move_lv++;
                if(this._move_lv == Tails.MAX_LEVEL) {
                    this.unschedule(this.upExp);
                    this._moving = 0;
                    this._move_exp = maxExp;
                    this._expTop.setPercentage(100);
                    this._txt_exp.setString("-/-");
                    return ;
                }
            }
        } else if(this._move_exp >= maxExp && this._move_lv < Tails.MAX_LEVEL) {
            this._move_exp = 0;
            this._move_lv++;
        }

        var per = this._move_exp / maxExp * 100;
        this._expTop.setPercentage(per);
        this._txt_exp.setString(parseInt(this._move_exp) + "/" + maxExp);
    },

    // 减经验
    downExp:function() {
        if(this._move_lv == Tails.MAX_LEVEL)
            this._move_lv--;
        var maxExp = Config.beast[this._select_tails.id][this._move_lv].upg_exp;    // 当前动态等级最大经验
        this._move_exp -= maxExp/20;
        if(this._move_exp <= this._virtual_exp) {
            if(this._move_lv <= this._virtual_lv) {
                this.unschedule(this.downExp);
                this._moving = 0;
                this._move_exp = this._virtual_exp;
                this._move_lv = this._virtual_lv;
            } else if(this._move_exp < 0) {
                this._move_lv--;
                this._move_exp = maxExp = Config.beast[this._select_tails.id][this._move_lv].upg_exp;
            }
        }

        var per = this._move_exp / maxExp * 100;
        this._expTop.setPercentage(per);
        this._txt_exp.setString(parseInt(this._move_exp) + "/" + maxExp);
    },

    // 更新尾兽可以解锁
    updateTailsWait:function() {
        var max_tails = this._hero.beasts[Tails.TAILS_ID_ONE + this._max_tails - 1];
        if(this._max_tails == 0 || this._max_tails < 9 && max_tails.level >= Tails.MAX_LEVEL) {
            if(this.effect_wait) {
                this.effect_wait.setPosition(this.btn_tails[this._max_tails].x, this.btn_tails[this._max_tails].y);
                this.effect_wait.visible = true;
            } else {
                this.effect_wait = NumUnit.onEffectforever(this._bg, this.btn_tails[this._max_tails].x, this.btn_tails[this._max_tails].y, "skeleton_tails_new_wait", "texture_tails_new_wait", "effect_tails_new_wait")
                this.effect_wait.setLocalZOrder(4);
            }
        } else {
            if(this.effect_wait) {
                this.effect_wait.visible = false;
            }
        }
    },

    // 添加星星特效  一闪一闪
    addEffectStar:function(index) {
        if(this.star_effect[index]) {
            this.star_effect[index].visible = true;
            return ;
        }
        this.star_effect[index] = DragonBonesNode.create("skeleton_tails_star", "texture_tails_star", "effect_tails_star");
        this.star_effect[index].setPosition(this.star_levels[index].x, this.star_levels[index].y);
        this._bg.addChild(this.star_effect[index], 2);
        this.star_effect[index].gotoAndPlay("effect");
        juggler.add(this.star_effect[index]);
    },

    // 添加星星特效2  炸开
    addParticleStar:function(index, time) {
        var _this = this;
        this.scheduleOnce(function() {
            if(this.star_effect[index])
                this.star_effect[index].visible = false;    // 关闭 一闪一闪特效

            if(_this.star_particle[index]) {
                _this.star_particle[index].resetSystem();
                _this.star_levels[index].setSpriteFrame("tails_star_light.png");
                return ;
            }
            _this.star_particle[index] = cc.ParticleSystem.create("res/weishou.plist");
            _this.star_particle[index].stopSystem();
            _this.star_particle[index].setPosition(_this.star_levels[index].x, _this.star_levels[index].y);
            _this.star_particle[index].scale = 0.5;
            _this._bg.addChild(this.star_particle[index], 2);
            _this.star_particle[index].resetSystem();

            _this.star_levels[index].setSpriteFrame("tails_star_light.png");
            _this.star_blur[index].setOpacity(180);
            var fade = cc.FadeTo.create(0.25, 40);
            var scale = cc.ScaleTo.create(0.25, 1);
            var spawn = cc.Spawn.create(fade, scale);
            var callback = cc.CallFunc.create(function() {
                _this.star_blur[index].setOpacity(0);
                _this.star_blur[index].scale = 0.66;
            });
            _this.star_blur[index].runAction(cc.Sequence.create(spawn, callback));
        }, time);
    },

    // 清空已添加装备数据
    clearAddEquip:function() {
        TailsUpgrade.use_equips = {};
        TailsUpgrade.use_items = {};
        EventDispatcher.shared().dispatchEvent(EventConst.clearTailsEquip);
    },

    // 添加装备
    addEquip:function(targe) {
        if(this._max_tails == 0) {
            NumUnit.prompts(LANSTR.TailsUpgrade_unlockfirst);
            return;
        }
        targe.setEnabled(false);
        this._txt_equip.visible = false;

        this.initScroll();
    },

    // 装备滚动条
    initScroll:function() {
        if(this.scrollView)
            this.scrollView.removeFromParent();

        var equipH = 96 * 0.8;
        var gap = 5;
        var scroll_W = 700;
        var scroll_H = 150;

        var items = [];
        for(var j in gamePlayer.items) {
            if(gamePlayer.items[j].bag_type == ITEMTYPE_ANIMAL) {
                items.push(gamePlayer.items[j]);
            }
        }

        var equips = items.concat(gamePlayer.equips);
        var len = equips.length;
        if(len <= 0)
            return ;
        var all_equipH = (equipH + gap) * Math.ceil(len/7);      // 全部 head 的总高度
        if(all_equipH < scroll_H)
            all_equipH = scroll_H;

        // 创建滚动条
        this.scrollView = ccui.ScrollView.create();

        for(var i in equips) {
            var item = new TailsEquipItemRender(equips[i], this);
            item.anchorX = item.anchorY = 0.5;
            item.scaleX = item.scaleY = 0.8;
            item.setPosition(scroll_W * (i%7*3 + 2) / 22, all_equipH - equipH/2 - (equipH + gap) * Math.floor(i/7));
            this.scrollView.addChild(item);
        }

        // 设置滑动方向
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        // 可视区域大小
        this.scrollView.setSize(cc.size(scroll_W, scroll_H));
        // 总区域大小
        this.scrollView.setInnerContainerSize(cc.size(scroll_W, all_equipH));
        this.scrollView.setPosition(33, 23);
        this._bg.addChild(this.scrollView, 4);
    },

    // 用装备升级
    onUpgradeEquip:function() {
        if(this._max_tails == 0) {
            NumUnit.prompts(LANSTR.TailsUpgrade_unlockfirst);
            return;
        }
        if(this._select_tails.level >= Tails.MAX_LEVEL) {
            NumUnit.prompts(LANSTR.TailsUpgrade_maxlv);
            return;
        }
        if(Object.keys(TailsUpgrade.use_equips).length <= 0 && Object.keys(TailsUpgrade.use_items).length <= 0) {
            NumUnit.prompts(LANSTR.TailsUpgrade_chooseequip);
            return ;
        }
        if(gamePlayer.gold < (this._virtual_exp_all - this._virtual_exp_out) * ConfigGlobalVar.BEAST_EQUIP_PER_GOLD) {
            NumUnit.prompts(LANSTR.TailsUpgrade_goldbuzu);
            return ;
        }
        EventDispatcher.shared().addListener(SVRCMD.UpgradeBeastByEquip, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.UpgradeBeastByEquip);
            Loading.remove();
            TailsUpgrade.use_equips = {};
            TailsUpgrade.use_items = {};
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            this.unschedule(this.upExp);
            this.unschedule(this.downExp);
            this._moving = 0;

            this.updateExp();
            this.initScroll();
            EventDispatcher.shared().dispatchEvent(EventConst.redMarkMission);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.UpgradeBeastByEquip, [this._hero.id, this._select_tails.id, TailsUpgrade.use_equips, TailsUpgrade.use_items]);
    },

    // 用钻石升级
    onUpgradeStone:function() {
        if(this._max_tails == 0) {
            NumUnit.prompts(LANSTR.TailsUpgrade_unlockfirst);
            return;
        }
        if(this._select_tails.level >= Tails.MAX_LEVEL) {
            NumUnit.prompts(LANSTR.TailsUpgrade_maxlv);
            return;
        }
        if(gamePlayer.vip_lv < 7) {
            NumUnit.prompts(LANSTR.TailsUpgrade_vip7kaiqi);
            return;
        }
        var upgradeGoods = Config.goods2[ConfigGoods2.ID_TAIL_UPGRADE];
        var upgradeMaxTimes;
        for(var i in upgradeGoods){
            if(upgradeGoods[i].need_vip_lv == gamePlayer.vip_lv){
                upgradeMaxTimes = upgradeGoods[i].value;
                break;
            }
        }
        if(upgradeMaxTimes && (upgradeMaxTimes <= this._stone_times)) {
            NumUnit.prompts(LANSTR.TailsUpgrade_countyiyongwan);
            return ;
        }
        if(gamePlayer.stone < ConfigGlobalVar.BEAST_PER_STONE) {
            NumUnit.prompts(LANSTR.TailsUpgrade_zuanshibuzu);
            return ;
        }
        EventDispatcher.shared().addListener(SVRCMD.UpgradeBeastByStone, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.UpgradeBeastByStone);
            Loading.remove();
            TailsUpgrade.use_equips = {};
            TailsUpgrade.use_items = {};
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            for(var i = 0; i < Tails.MAX_LEVEL; i++) {
                if(this.star_effect[i])
                    this.star_effect[i].visible = false;    // 关闭 一闪一闪特效
            }

            this.unschedule(this.upExp);
            this.unschedule(this.downExp);
            this._moving = 0;

            this.updateExp();
            if(this.scrollView)
                this.clearAddEquip();
            EventDispatcher.shared().dispatchEvent(EventConst.redMarkMission);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.UpgradeBeastByStone, [this._hero.id, this._select_tails.id]);
    },

    // 获取当前尾兽剩余总经验
    getRemainExp:function(expHas) {
        var id = this._select_tails.id;
        var lv = this._virtual_lv;
        var exp = this._virtual_exp;

        var expAll = expHas - this._virtual_exp_out;
        if(lv < 10)
            expAll += Config.beast[id][lv].upg_exp - exp;
        for(var i = lv + 1; i < 10; i++) {
            expAll += Config.beast[id][i].upg_exp;
        }

        if(expAll < 0)
            expAll = 0;

        return expAll;
    },

    onExit:function() {
        for(var i = 0; i < Tails.MAX_LEVEL; i++) {
            if(this.star_effect[i])
                juggler.remove(this.star_effect[i]);
        }
        if(this.effect_open) {
            juggler.remove(this.effect_open);
        }
        if(this.effect_wait) {
            juggler.remove(this.effect_wait);
        }

        for(var j in this._tails_effect) {
            if(this._tails_effect[j])
                juggler.remove(this._tails_effect[j]);
        }

        EventDispatcher.shared().removeListenerByDelgate(this);
        EventDispatcher.shared().dispatchEvent(EventConst.updateEquip); // 忍队界面 装备、魂魄刷新
        EventDispatcher.shared().dispatchEvent(EventConst.updateHero);  // 忍队界面 hero刷新
        TailsUpgrade.max_level = false;
        TailsUpgrade.use_equips = {};
        TailsUpgrade.use_items = {};
        this.btn_tails = null;
        this.star_levels = null;
        this.star_blur = null;
        this.star_effect = null;
        this.star_particle = null;
        this.star_show_nums = null;
        this.tails_names = null;
        this._super();
    }
});

TailsUpgrade.max_level = false; // 当前尾兽达到最大等级
TailsUpgrade.use_equips = {};   // 当前喂养所添加的所有装备
TailsUpgrade.use_items = {};    // 当前喂养所添加的所有道具