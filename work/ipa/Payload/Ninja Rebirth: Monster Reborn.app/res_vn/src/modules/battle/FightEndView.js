/**
 * Created by Administrator on 2014/6/16.
 *
 * "战斗结束"界面
 */

var FightEndView = BaseLayer.extend({

    _size : null,
    _isFirst3Star : false,
    _func : null,
    _shadowFightCount : null,       // 影之竞技场剩余战斗场次

    battlestar:1,
    gold:0,
    heroexp:0,
    bm:null,
    _setAttackGroup : null,
    costsp:0,
    drops:null,
    group:null,
    chapter_id:null,
    goldNum : 0,
    goldTxt : null,
    _index : null,
    _indexItem : null,

    _effect_light:null,
    _effect_star:null,

    ctor : function (first3star, func, shadowFightCount) {
        this._super();

        this._isFirst3Star = first3star; // false || undefine
        this._func = func;
        this._shadowFightCount = shadowFightCount;
        this._size = cc.director.getWinSize();
    },

    setStar:function(st){
        this.battlestar = st;
    },
    setGold:function(g){
        this.gold = g;
    },
    setHeroExp:function(exp){
        this.heroexp = exp;
    },
    setBm : function(bm) {
        this.bm = bm;
    },
    setAttackGroup:function(setAttackGroup){
        this._setAttackGroup = setAttackGroup;
    },
    setCostSp:function(sp){
        this.costsp = sp;
    },
    setDrop:function(drop){
        this.drops = drop;
    },

    setGroup:function(g){
        this.group = g;
    },
    setChapterId:function(chapter_id){
        this.chapter_id = chapter_id;
    },

    refreshView:function(result){
        // 记录此时关卡id
        mapMainChapterId = this.chapter_id;

        if(result == Cache.WIN_STAR || result == Cache.WIN_WORD){
            this.init_win(result);
        } else if(result == Cache.FAIl) {
            this.init_fail();
        }
    },

    // 挑战失败
    init_fail : function () {

        var title_fail = NumUnit.initImage(this._size.width/2 - 50, this._size.height - 130, FightEndRes.title_failed, this, 1);
        title_fail.scale = 0;

        var scaleto = cc.scaleTo(0.2, 1);
        scaleto.easing(cc.easeBackOut());
        var delay1 = cc.delayTime(0.2);
        var delay2 = cc.delayTime(0.4);
        var callfun1 = cc.callFunc(function() {
            this._effect_light = NumUnit.onEffectforever(this, this._size.width/2-50, this._size.height - 130, "skeleton_fight_end_light", "texture_fight_end_light", "effect_fight_end_light");
        }, this);
        var callfun2 = cc.callFunc(function() {
            var skill_up_img = NumUnit.initImage(title_fail.x - 200, this._size.height/2 - 100, FightEndRes.fight_failed_skilllevelup, this);
            var level_up_img = NumUnit.initImage(title_fail.x + 200, skill_up_img.y, FightEndRes.fight_failed_levelup, this);

            var data_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onDataView, this);
            data_btn.setPosition(title_fail.x + title_fail.width/2 + 100, title_fail.y - title_fail.height/2 + 50);
            NumUnit.initLabelYellow(data_btn.width/2, data_btn.height/2, data_btn, 30, LANSTR.FightEndView_shuju);

            var exit_btn = new cc.MenuItemImage(UiRes.button_arrow_right, UiRes.button_arrow_right, this.onClose, this);
            exit_btn.setPosition(this._size.width/2 + 410, 150);

            var menu = cc.Menu.create(data_btn, exit_btn);
            menu.setPosition(0, 0);
            this.addChild(menu);
        }, this);

        title_fail.runAction(cc.sequence(scaleto, delay1, callfun1, delay2, callfun2));
    },

    // 胜利
    init_win : function (result) {
        var callfun1 = cc.callFunc(function() {
            this._effect_light = NumUnit.onEffectforever(this, this._size.width/2-120, this._size.height - 120, "skeleton_fight_end_light", "texture_fight_end_light", "effect_fight_end_light");
        }, this);

        var callfun2 = cc.callFunc(function() {
            var barImg = NumUnit.initImage(this._size.width/2 - 120, this._size.height - 220, FightEndRes.fight_bar, this, 0);
            var levelImg = NumUnit.initImage(barImg.x - 250, barImg.y - 20, FightEndRes.lv, this, 1);
            var levelTxt = NumUnit.initLabel(barImg.x - 220, levelImg.y, null, 30, gamePlayer.team_lv, cc.color.YELLOW, null, 0, 0, 0);
            this.addChild(levelTxt, 1);
            var expImg = NumUnit.initImage(barImg.x - 100, levelImg.y , FightEndRes.EXP, this, 1);
            var expTxt = NumUnit.initLabel(expImg.x + 40, levelImg.y, null, 30, "+"+this.costsp, cc.color.YELLOW, null, 0, 0, 0);
            this.addChild(expTxt, 1);
            var goldImg = NumUnit.initImage(barImg.x + 50, levelImg.y , UiRes.icon_gold, this, 1);
            this.goldTxt = NumUnit.initLabel(goldImg.x + 40, levelImg.y, null, 30, "+0", cc.color.YELLOW, null, 0, 0, 0);
            this.addChild(this.goldTxt, 1);
            if(this._isFirst3Star && this.chapter_id < 55000) {
                NumUnit.initLabel(this.goldTxt.x + 85, this.goldTxt.y, this, 30, "×3", cc.color.YELLOW, null,0,0,0);
                NumUnit.initLabel(this._size.width/2-120, this._size.height-195, this, 30, LANSTR.FightEndView_first3star, cc.color.YELLOW);
            }

            var data_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onDataView, this);
            data_btn.setPosition(barImg.x + 295, levelImg.y);
            NumUnit.initLabelYellow(data_btn.width/2, data_btn.height/2, data_btn, 30, LANSTR.FightEndView_shuju);
            var data_menu = cc.Menu.create(data_btn);
            data_menu.setPosition(0, 0);
            this.addChild(data_menu, 1);

            // 玩家队伍列表
            this._index = 0;
            this.showHero();

            // 掉落物品列表
            if(this.drops != null) {
                var obj = {};
                for(var i = 0; i < this.drops.length; i++)
                {
                    if(obj[this.drops[i].item_id]){
                        obj[this.drops[i].item_id].amount += this.drops[i].amount;
                    } else {
                        obj[this.drops[i].item_id] = this.drops[i];
                    }
                }

                var arr = [];
                for(var k in obj) {
                    arr.push(k);
                }
                this._indexItem = 0;
                var _this = this;
                this.scheduleOnce(function() {
                    _this.showItem(obj, arr);
                }, 1.0);
            }

            if(result != Cache.WIN_WORD) {
                var again_btn = new cc.MenuItemImage(UiRes.button_replay_up, UiRes.button_replay_down, this.onAgain, this);
                again_btn.setPosition(this._size.width - 150, 420);
                var again_menu = cc.Menu.create(again_btn);
                again_menu.setPosition(0, 0);
                this.addChild(again_menu);

                // 更新关卡信息
                EventDispatcher.shared().dispatchEvent(EventConst.updateChapterInfor, [this.chapter_id, this.battlestar]);
            }

            var exit_btn = new cc.MenuItemImage(UiRes.button_arrow_right, UiRes.button_arrow_right, this.onClose, this);
            exit_btn.setPosition(this._size.width - 150, 150);
            var exit_menu = cc.Menu.create(exit_btn);
            exit_menu.setPosition(0, 0);
            this.addChild(exit_menu);

            // 定时器
            var time = 14 / this.gold;
            if(time <= 0.016)
                time = 0.016;
            this.schedule(this.onCountdown, time);

        }, this);


        if(result == Cache.WIN_WORD){
            var title_win = NumUnit.initImage(this._size.width/2 - 120, this._size.height - 120, FightEndRes.title_win, this, 1);
            title_win.scale = 0;

            var scaleto = cc.scaleTo(0.2, 1);
            scaleto.easing(cc.easeBackOut());
            var delay1 = cc.delayTime(0.2);
            var delay2 = cc.delayTime(0.4);
            title_win.runAction(cc.sequence(scaleto, delay1, callfun1, delay2, callfun2));

        } else {
            this._effect_star = DragonBonesNode.create("skeleton_fight_end_" + this.battlestar, "texture_fight_end_" + this.battlestar, "effect_fight_end_" + this.battlestar);
            if(this._effect_star) {
                this._effect_star.setPosition(this._size.width/2-120, this._size.height-120);
                this.addChild(this._effect_star, 1);

                this._effect_star.gotoAndPlay("effect", -1,-1,1);
                juggler.add(this._effect_star);
            }

            var delay3 = cc.delayTime(0.8);
            var delay4 = cc.delayTime(0.4);
            this.runAction(cc.sequence(delay3, callfun1, delay4, callfun2));
        }
    },

    onCountdown : function () {
        this.goldNum += 7;
        if(this.goldNum >= this.gold)
        {
            this.unschedule(this.onCountdown);
            this.goldNum = this.gold;
        }

        this.goldTxt.setString("+"+this.goldNum);
    },

    showHero : function () {
        var _this = this;
        var backFun = function(){
            if(this._index >= _this.group.length)
                return;
            _this.scheduleOnce(function() {
                _this.showHero();
            }, 0.2);
        };

        if(this._index < this.group.length && !this.group[this._index].calledUnit)
        {
            var heroItem = new FightEndHeroItem(this.group[this._index], this.heroexp, this.group);
            heroItem.x = this._size.width/2 - 120 - 240 + this._index*135;
            heroItem.y = this._size.height - 220 - 130;
            this.addChild(heroItem, 0);

            this._index += 1;
            backFun();
        }
    },

    showItem : function(obj, arr) {
        var _this = this;
        var backFun = function() {
            if(_this._indexItem >= arr.length)
                return;
            _this.scheduleOnce(function(){
                _this.showItem(obj, arr);
            }, 0.2);
        };

        if(this._indexItem < arr.length)
        {
            var index = arr[this._indexItem];
            var dropItem = new FightEndDropBoxItem(obj[index]);
            dropItem.x = this._size.width/2 - 120 - 250 + this._indexItem*105;
            dropItem.y = this._size.height - 220 - 330;
            this.addChild(dropItem, 1);

            this._indexItem += 1;
            backFun();
        }
    },

    // 输出数据界面
    onDataView : function() {
        var layer = new FightEndDataView(this.bm);
        this.addChild(layer, 10);
    },

    onAgain : function () {
        mapMainIsAgain = true;
        Loading.loadRes(res_main, function () {
            cc.director.runScene(new MainScene());
        });
    },

    onClose:function() {
        // 影之竞技场 若还有下一场战斗录像 则返回
        if(this._func && this._shadowFightCount > 0) {
            this._func();
            return;
        }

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
    },

    onExit : function () {
        // 设置引导步骤数
        if(this.chapter_id == 50011 && (GameGuideStep == 5 || GameGuideStep == 6)) {
            gameGuide.setGuideStep(7);
        } else if(this.chapter_id == 50013 && GameGuideStep == 8) {
            gameGuide.setGuideStep(9);
        } else if(this.chapter_id == 50022 && GameGuideStep == 10) {
            gameGuide.setGuideStep(11);
        }

        if(this._effect_light)
            juggler.remove(this._effect_light);
        if(this._effect_star)
            juggler.remove(this._effect_star);

        this.unschedule(this.onCountdown);
        this._super();
    }
});