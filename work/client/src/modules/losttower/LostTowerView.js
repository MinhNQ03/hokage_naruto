/**
 * Created by chen36 on 2015/4/29.
 *
 * "失落之塔——主界面"
 */
var LostTowerView = BaseLayer.extend({

    _data : null,
    _isshow : null,     // 是否显示守关英雄
    _bopen : null,      // 是否已开启过宝箱
    _layerData : null,
    _sprite : null,
    _bg : null,
    _challenge_btn : null,
    _upone_btn : null,
    _floor_title : null,
    _keeper_head : null,
    _keeper_lv : null,
    _keeper_name : null,
    _reset_txt : null,
    _max_txt : null,
    _animationHeroArr : null,       // 忍者待机动画
    _up_btn : null,
    _down_btn : null,
    _time : null,
    _def_arr : null,
    _showReward : null, // 显示宝箱界面

    ctor : function (data, isshow, bopen, layerData) {
        this._data = data;
        this._isshow = isshow;
        if(this._isshow)
            this._layerData = this._data.layer;
        else
            this._layerData = layerData;
        this._bopen = bopen;
        this._super();
    },

    addRes : function() {
        this._super(res_losttower);
    },

    initLayer : function () {
        this._super();
        MAINSCENE.currentViewStatus = MAINSCENE.LOSTTOWER_VIEW;

        this._animationHeroArr = [];

        this.init_bg();
        this.commitData();

        // 打开宝箱
        EventDispatcher.shared().addListener(EventConst.LostOpenBox, function() {
            this._bopen = true;
        }, this);
    },

    init_bg : function() {
        // 背景
        this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2 - 20, LostTowerRes.losttower_bg, this);
        // 标题图
        NumUnit.initImage(this._bg.x - this._bg.width/2 + 167, this._bg.y + 24, LostTowerRes.losttower_txt, this);

        // 回退键
        var back_btn = new cc.MenuItemImage(LostTowerRes.losttower_back_btn, LostTowerRes.losttower_back_btn, function () {
            SoundManager.playEffect(res.sndBtnBack);
            this.onClose();
        }, this);
        var menu_back = cc.Menu.create(back_btn);
        menu_back.setPosition(this._bg.x - this._bg.width/2 + 163, this._bg.y + this._bg.height/2 - 105);
        this.addChild(menu_back);

        // 规则按钮
        var rule_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toRule, this);
        rule_btn.setPosition(this._bg.x - 220, this._bg.y - 210);
        NumUnit.initLabelYellow(rule_btn.width/2, rule_btn.height/2, rule_btn, 26, LANSTR.LostTowerView_ruleTxt);

        // 挑战按钮
        this._challenge_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toChallenge, this);
        this._challenge_btn.setPosition(this._bg.x + 220, rule_btn.y);
        NumUnit.initLabelYellow(this._challenge_btn.width/2, this._challenge_btn.height/2, this._challenge_btn, 26, LANSTR.LostTowerView_challengeTxt);
        this._challenge_btn.setVisible(false);

        // 往上一层
        this._upone_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toUpOne, this);
        this._upone_btn.setPosition(this._challenge_btn.x, rule_btn.y);
        NumUnit.initLabelYellow(this._upone_btn.width/2, this._upone_btn.height/2, this._upone_btn, 26, LANSTR.LostTowerView_wangshangyiceng);
        this._upone_btn.setVisible(false);

        var menu_btn = cc.Menu.create(rule_btn, this._challenge_btn, this._upone_btn);
        menu_btn.setPosition(0, 0);
        this.addChild(menu_btn);

        // buff图标
        // 名誉buff
        var honorary_btn = new cc.MenuItemImage(LostTowerRes.losttower_honorary, LostTowerRes.losttower_honorary, function () {
            this.showBuffPrompt(1);
        }, this);
        honorary_btn.setPosition(this._bg.x + 168, this._bg.y + this._bg.height/2 - 67);

        // 信义buff
        var faith_btn = new cc.MenuItemImage(LostTowerRes.losttower_faith, LostTowerRes.losttower_faith, function () {
            this.showBuffPrompt(2);
        }, this);
        faith_btn.setPosition(honorary_btn.x + 66, honorary_btn.y);

        // 尚武buff
        var warrior_btn = new cc.MenuItemImage(LostTowerRes.losttower_warrior, LostTowerRes.losttower_warrior, function () {
            this.showBuffPrompt(3);
        }, this);
        warrior_btn.setPosition(honorary_btn.x + 132, honorary_btn.y);

        var menu_buff = cc.Menu.create(honorary_btn, faith_btn, warrior_btn);
        menu_buff.setPosition(0, 0);
        this.addChild(menu_buff);

        // 层数
        this._floor_title = NumUnit.initLabel(this._bg.x, this._bg.y + this._bg.height/2 - 70, this, 36, "", cc.color.YELLOW);
        // 守关信息
        var keep_bg = NumUnit.initScale9Sprite(this._bg.x, this._bg.y + 130, 710, 100, this, 16);
        NumUnit.initImage(this._bg.x - 300, keep_bg.y, LostTowerRes.losttower_keep_txt, this);
        var keeper_name_bg = NumUnit.initImage(this._bg.x - 70, keep_bg.y, UiRes.war_team_bg, this);
        this._keeper_name = NumUnit.initLabel(this._bg.x - 130, keep_bg.y, this, Cache.languageConfig.Lost_teamName, "", null, null, 0, 0, 0);
        var keep_lv_bg = NumUnit.initImage(this._bg.x - 150, keep_bg.y, LostTowerRes.losttower_lv_bg, this);
        this._keeper_lv = NumUnit.initLabel(keep_lv_bg.width/2, keep_lv_bg.height/2, keep_lv_bg, 24, "");

        this._sprite = cc.Sprite.create();
        this._sprite.setPosition(0, 0);
        this.addChild(this._sprite);

        // 重置倒计时
        var reset_bg = NumUnit.initScale9Sprite(this._bg.x, this._bg.y - 220, 200, 60, this, 9);
        this._reset_txt = NumUnit.initLabel(reset_bg.x, reset_bg.y + 12, this, Cache.languageConfig.Lost_ResetTxt, "");
        this._max_txt = NumUnit.initLabel(this._reset_txt.x, reset_bg.y - 12, this, Cache.languageConfig.Lost_ResetTxt, "");

        // 翻页向上
        this._up_btn = new cc.MenuItemImage(LostTowerRes.losttower_paging_btn, LostTowerRes.losttower_paging_btn, this.toUp, this);
        this._up_btn.setPosition(this._bg.x + this._bg.width/2 - 170, this._bg.y + 80);

        // 翻页向下
        this._down_btn = new cc.MenuItemImage(LostTowerRes.losttower_paging_btn, LostTowerRes.losttower_paging_btn, this.toDown, this);
        this._down_btn.setPosition(this._up_btn.x, this._bg.y - 30);
        this._down_btn.setScaleY(-1);

        var menu_page = cc.Menu.create(this._up_btn, this._down_btn);
        menu_page.setPosition(0, 0);
        this.addChild(menu_page);
    },

    commitData : function() {
        if(!this._data || !this._layerData)
            return;

        if(this._layerData.has_pass == 0 || this._layerData.layer == 35) {
            this._up_btn.setVisible(false);
        } else {
            this._up_btn.setVisible(true);
        }

        if(this._layerData.layer == 1) {
            this._down_btn.setVisible(false);
        } else {
            this._down_btn.setVisible(true);
        }

        if(this._sprite) {
            this._sprite.removeAllChildren();
        }

        var floorStr = cc.formatStr(LANSTR.LostTowerView_dijiceng, this._layerData.layer);
        this._floor_title.setString(floorStr);
        this._keeper_head = NumUnit.initImageTwo(this._bg.x - 210, this._bg.y + 130, gamePlayer.getIcon(this._layerData.player_icon), gamePlayer.getFrame(this._layerData.player_icon), this._sprite);
        this._keeper_head.setScale(0.56);
        this._keeper_lv.setString(this._layerData.player_lv);
        var name = this._layerData.player_name;
        if(name == "") {
            name = LANSTR.nonameteam;
        }
        this._keeper_name.setString(name);
        var maxStr = cc.formatStr(LANSTR.LostTowerView_jinrikaifangdao, this._data.max);
        this._max_txt.setString(maxStr);

        // 重置倒计时
        if(this._data.refreshTime >= (24*3600)) {
            this._reset_txt.setString(LANSTR.LostTowerView_sundayreset);
        } else {
            this._time = Cache.getServerTime()/1000 + this._data.refreshTime;
            this.onCountdown();
            this.schedule(this.onCountdown, 0.5);
        }

        // 防守阵容
        this._def_arr = JSON.parse(this._layerData.heros);
        this._def_arr.sort(function(a, b){
            if(Config.skill[a.hero_id].getValByKey("target_point") > Config.skill[b.hero_id].getValByKey("target_point")){
                return -1;
            }else if(Config.skill[a.hero_id].getValByKey("target_point") < Config.skill[b.hero_id].getValByKey("target_point")){
                return 1;
            }else{
                return b.hero_id - a.hero_id;
            }
        });
        for(var i = 0; i < this._def_arr.length; i++) {
            var icon_id = Hero.getIconByHeroIdNQuality(this._def_arr[i].hero_id, this._def_arr[i].quality);
            var headImg = NumUnit.initImageTwo(this._bg.x + 47 + 67*i, this._bg.y + 130, "#head_" + icon_id + ".jpg", "#head_quality_" + this._def_arr[i].quality + ".png", this._sprite);
            headImg.setScale(0.6);
            var level_floor = NumUnit.initImage(headImg.x - headImg.width/2 + 40, headImg.y - headImg.height/2 + 40, UiRes.team_level, this._sprite);
            level_floor.setScale(0.7);
            var level = NumUnit.initLabel(level_floor.width/2, level_floor.height/2, level_floor, 20, this._def_arr[i].lv);
        }

        // 删除动画
        for(var u = 0; u < this._animationHeroArr.length; u++) {
            juggler.remove(this._animationHeroArr[u]);
            this._animationHeroArr[u].removeFromParent();
        }
        this._animationHeroArr = [];

        // 删除宝箱界面
        if(this._showReward) {
            this._showReward.removeFromParent();
            this._showReward = null;
        }

        if(this._isshow) {    // 未挑战过：显示防守阵容全身像
            this._challenge_btn.setVisible(true);
            this._upone_btn.setVisible(false);
            for(var i = 0; i < this._def_arr.length; i++) {
                this.showHeroBody(i, this._def_arr[i]);
            }
        } else {                                // 已挑战过：显示奖励宝箱
            this._challenge_btn.setVisible(false);
            this._upone_btn.setVisible(true);
            this.showRewardBoxes();
        }
    },

    onCountdown : function () {
        var timeStr = null;
        if((this._time - Cache.getServerTime()/1000) < 0) {
            this.unschedule(this.onCountdown);
            timeStr = cc.formatStr(LANSTR.LostTowerView_timeafterreset, 0, 0);
            this._reset_txt.setString(timeStr);
            return;
        }

        var h = parseInt((this._time - Cache.getServerTime()/1000) / 3600);
        var m = parseInt(((this._time - Cache.getServerTime()/1000) - h*3600) / 60);
        timeStr = cc.formatStr(LANSTR.LostTowerView_timeafterreset, h, m);
        this._reset_txt.setString(timeStr);
    },

    // 显示buff内容
    showBuffPrompt : function (index) {
        var str = "";
        var xx = 0;
        if(index == 1) {
            str = LANSTR.LostTowerView_buffHonorary;
            xx = this._bg.x + 168;
        } else if(index == 2) {
            str = LANSTR.LostTowerView_buffFaith;
            xx = this._bg.x + 168 + 66;
        } else {
            str = LANSTR.LostTowerView_buffWarrior;
            xx = this._bg.x + 168 + 132;
        }

        var txt = NumUnit.initLabel(20, 0, null, 18, str, cc.color.WHITE, null, 0, 0, 0, 1);
        txt.setDimensions(cc.size(240, 0));
        var height_txt = txt.getContentSize().height;
        var buffPrompt = NumUnit.initScale9Sprite(0, 0, 280, height_txt + 40, null, 2);
        txt.y = buffPrompt.height - 20;
        buffPrompt.addChild(txt);

        if(buffPrompt){
            var touchBg = cc.LayerColor.create(cc.color(0,0,0), WINSIZE.width, WINSIZE.height);
            touchBg.setOpacity(0);
            var curScene = cc.director.getRunningScene();
            curScene.addChild(touchBg);
            curScene.addChild(buffPrompt);
            buffPrompt.setPosition(cc.pAdd(cc.p(xx, 0), cc.p(-buffPrompt.width/2 - 30, this._bg.y + this._bg.height/2 - 67)));
            cc.eventManager.addListener(cc.EventListener.create({
                event: cc.EventListener.TOUCH_ONE_BY_ONE,
                swallowTouches: true,
                onTouchBegan:function() {
                    return true;
                },
                onTouchEnded:function() {
                    cc.eventManager.removeListeners(touchBg);
                    touchBg.removeFromParent();
                    buffPrompt.removeFromParent();
                }
            }), touchBg);
        }
    },

    // 显示防守阵容全身像
    showHeroBody : function (i, hero) {
        var _this = this;
        var icon_id = Hero.getIconByHeroIdNQuality(_this._def_arr[i].hero_id, _this._def_arr[i].quality);
        cc.loader.load(["res/character/skeleton_" + icon_id + ".json", "res/character/texture_" + icon_id + ".json", "res/character/texture_" + icon_id + ".png"], function(){
            if(_this._def_arr[i].hero_id != hero.hero_id)
                return ;

            if(i >= 5)
                return;

            var armatureHero = DragonBonesNode.create("skeleton_" + icon_id, "texture_" + icon_id, "character_" + icon_id);
            if(!armatureHero)
                return ;

            // 已加载过的人物存起来
            //var isLoad = false;
            //for(var i in _this._herosId) {
            //    if(_this._herosId[i] == hero.config.icon) {
            //        isLoad = true;
            //        break;
            //    }
            //}
            //
            //if(!isLoad) {
            //    _this._herosId.push(hero.config.icon);
            //    _this._herosRes.push("res/character/texture_"+ hero.config.icon + ".png")
            //}

            armatureHero.setPosition(_this._bg.x - 260 + 130*i, _this._bg.y - 120);
            _this.addChild(armatureHero);
            armatureHero.gotoAndPlay("wait");
            juggler.add(armatureHero);

            _this._animationHeroArr.push(armatureHero);
        });

    },

    // 显示奖励宝箱
    showRewardBoxes : function () {
        this._showReward = new LostTowerShowReward(this._layerData);
        this._showReward.setPosition(this._bg.x, this._bg.y - 50);
        this.addChild(this._showReward, 1);
    },

    // 向上翻页
    toUp : function () {
        if(!this._bopen) {
            NumUnit.prompts(LANSTR.LostTowerView_weilingqujiangli);
            return;
        }
        if(this._layerData.layer >= this._data.max) {
            var str = cc.formatStr(LANSTR.LostTowerView_onlyopen, this._data.max);
            NumUnit.prompts(str);
            return;
        }

        this.updateLayer(this._layerData.layer + 1);
    },

    // 向下翻页
    toDown : function () {
        if(!this._bopen) {
            NumUnit.prompts(LANSTR.LostTowerView_weilingqujiangli);
            return;
        }

        this.updateLayer(this._layerData.layer - 1);
    },

    // 往上一层
    toUpOne : function () {
        if(!this._bopen) {
            NumUnit.prompts(LANSTR.LostTowerView_weilingqujiangli);
            return;
        }
        if(this._layerData.layer >= 35) {
            NumUnit.prompts(LANSTR.LostTowerView_zuihouyiceng);
            return;
        }
        if(this._layerData.layer >= this._data.max) {
            var str = cc.formatStr(LANSTR.LostTowerView_onlyopen, this._data.max);
            NumUnit.prompts(str);
            return;
        }

        this.updateLayer(this._layerData.layer + 1);
    },

    // 获取指定塔层数据
    updateLayer : function (layer) {
        EventDispatcher.shared().addListener(SVRCMD.GetTowerLayer, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetTowerLayer);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }

            this._isshow = false;
            if(data.data.layer.has_pass == 0) {
                this._isshow = true;
            }
            this._layerData = data.data.layer;
            this.commitData();

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GetTowerLayer, [layer]);
    },

    // 规则界面
    toRule : function () {
        var rule = new LostTowerRuleView();
        this.addChild(rule, 3);
    },

    // 挑战
    toChallenge : function () {
        if(this._def_arr.length > 5) {
            NumUnit.prompts(LANSTR.LostTowerView_fangshoushujuchucuo);
            return;
        }
        EventDispatcher.shared().addListener(SVRCMD.CheckTowerTime, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CheckTowerTime);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }

            var layer = new LostTowerEmbattleView(this._data.layer.heros, this._data.tower.heros);
            this.addChild(layer, 3);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.CheckTowerTime, []);
    },

    onExit : function () {
        this.unschedule(this.onCountdown);
        // 删除动画
        for(var u = 0; u < this._animationHeroArr.length; u++) {
            juggler.remove(this._animationHeroArr[u]);
            this._animationHeroArr[u].removeFromParent();
        }
        this._animationHeroArr = [];
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});