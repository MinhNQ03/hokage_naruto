/**
 * Created by Administrator on 2014/6/20.
 *
 * "玩家队伍列表"
 */
var FightEndHeroItem = ccui.Layout.extend({

    _obj: null,
    _addExp: null,
    _bm: null,
    _newHero: null,

    // 经验增加前
    _beforeExp: null,
    _beforeLevel: null,
    _beforeMaxExp: null,

    _expTop: null,
    _percent: null,
    _effect_lv: null,  // 升级效果

    ctor: function(obj, addExp, bm) {
        this._super();

        this._newHero = obj.hero.link ? obj.hero.link.getUnzipObj() : obj.hero.getUnzipObj();
        this._addExp = addExp;
        this._bm = bm;
        this.init_bg();
    },

    init_bg: function() {

        NumUnit.initImage(0, -50, UiRes.kuang_ninja, this);

        var icon_id = Hero.getHeroAwakenIconId(this._newHero);
        var headImg = NumUnit.initImageTwo(0, 0, "#head_" + icon_id + ".jpg", "#head_quality_" + this._newHero.quality.quality + ".png", this);

        var icon_lv = NumUnit.initImage(-headImg.width / 2 + 15, -headImg.height / 2 + 15, UiRes.team_level, this, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width / 2, icon_lv.height / 2, icon_lv, 26, this._newHero.level);
        icon_lv.scale = 0.8;

        // 经验条
        var expBottom = NumUnit.initImage(headImg.x, headImg.y - 80, FightEndRes.progressbar_board, this);

        var expTxt = NumUnit.initLabel(headImg.x, headImg.y - 110, this, 26, "EXP+" + this._addExp, cc.color.WHITE);

        this._expTop = cc.ProgressTimer.create(cc.Sprite.create(FightEndRes.progressbar_experience));
        this._expTop.setType(cc.ProgressTimer.TYPE_BAR);
        this._expTop.x = expBottom.x;
        this._expTop.y = expBottom.y;
        this._expTop.midPoint = cc.p(0, 0.5);
        this._expTop.barChangeRate = cc.p(1, 0);
        this._expTop.setPercentage(0);
        this.addNode(this._expTop, 1);

        for (var i in this._bm)
        {
            if (this._newHero.id == this._bm[i].hero.id)
            {
                this._beforeExp = this._bm[i].hero.exp;
                this._beforeLevel = this._bm[i].hero.level;
                this._beforeMaxExp = this._bm[i].hero.maxExp;

                if (this._bm[i].hero.maxExp == 0)    // 不加经验的（PK）
                {
                    for (var u in gamePlayer.getHeros)
                    {
                        if (this._bm[i].hero.id == gamePlayer.getHeros[u].id)
                        {
                            this._beforeExp = zip_inflate(gamePlayer.getHeros[u].exp);
                            this._beforeMaxExp = gamePlayer.getHeros[u].maxExp;
                            cc.log("this._beforeExp:" + this._beforeExp)
                            cc.log("this._beforeMaxExp:" + this._beforeMaxExp)
                            if (0 == this._beforeMaxExp)
                            {
                                this._percent = 0
                            } else
                            {
                                this._percent = this._beforeExp / this._beforeMaxExp * 100;
                            }
                            cc.log("this._percent:" + this._percent)
                            this._expTop.setPercentage(this._percent);
                        }
                    }

                }
            }
        }

        // 当为佣兵时
        if (this._newHero.id > Hero.Hire_ID_BASE)
        {
            NumUnit.initImage(25, headImg.height - 25, UiRes.icon_hire, headImg);
            expTxt.setString("EXP+0");

            if (this._beforeMaxExp == 0)
            {
                this._expTop.setPercentage(0);
            } else
            {
                this._expTop.setPercentage(this._beforeExp / this._beforeMaxExp * 100);
            }
            return;
        }

        if (MAINSCENE.currentViewStatus == MAINSCENE.PK_VIEW)
        {
            return;
        }

        // 经验已满
        if (this._newHero.level >= gamePlayer.team_lv && this._newHero.exp >= this._newHero.maxExp)
        {
            this.getExpFull();
        }

        // 升级飘字
        if (this._beforeLevel < this._newHero.level)
        {
            var txt = NumUnit.initLabel(headImg.x, headImg.y - 80, this, 22, LANSTR.FightEndHeroItem_shengji, cc.color.RED);
            var moveUp = cc.MoveBy.create(2.0, cc.p(0, 50));
            var fade = cc.FadeTo.create(2.0, 100);
            var seq = cc.Sequence.create(cc.CallFunc.create(function() {
                this.setOpacity(255);
            }, txt), cc.Spawn.create(moveUp, fade), cc.CallFunc.create(function() {
                this.setVisible(false);
            }, txt));
            txt.runAction(seq);

            this.onLevelEffect();
        }

        // 定时器
        var time = 0
        if (this._addExp == 0)
        {
            time = 0
        } else
        {
            time = 2 / this._addExp;
        }

        if (time <= 0.016)
            time = 0.016;
        this.onCountdown();
        this.schedule(this.onCountdown, time);
    },

    onCountdown: function() {

        // 判断是否升级
        if (this._beforeLevel < this._newHero.level)    // 升级
        {
            this._beforeExp++;
            if (this._beforeExp >= this._beforeMaxExp)   // 升级后
            {
                var new_exp = this._beforeExp - this._beforeMaxExp;

                // 经验已满
                if (new_exp >= this._newHero.maxExp)
                {
                    this.getExpFull();
                    this._beforeExp = this._newHero.maxExp;
                }

                if (new_exp >= this._newHero.exp)
                {
                    this.unschedule(this.onCountdown);
                    new_exp = this._newHero.exp;

                    this._beforeExp = this._newHero.exp;
                    this._beforeLevel = this._newHero.level;
                    this._beforeMaxExp = this._newHero.maxExp;
                }
                if (0 == this._newHero.maxExp)
                {
                    this._percent = 0
                } else
                {
                    this._percent = new_exp / this._newHero.maxExp * 100;
                }

                this._expTop.setPercentage(this._percent);
            }
            else    // 升级前
            {
                if (0 == this._beforeMaxExp)
                {
                    this._percent = 0
                } else
                {
                    this._percent = this._beforeExp / this._beforeMaxExp * 100;
                }
                this._expTop.setPercentage(this._percent);
            }
        }
        else    // 未升级
        {
            this._beforeExp++;
            // 经验已满
            if (this._beforeExp >= this._newHero.maxExp)
            {
                this.getExpFull();
                this._beforeExp = this._newHero.maxExp;
            }

            if (this._beforeExp >= this._newHero.exp)
            {
                this.unschedule(this.onCountdown);
                this._beforeExp = this._newHero.exp;

                this._beforeLevel = this._newHero.level;
                this._beforeMaxExp = this._newHero.maxExp;
            }

            if (this._newHero.maxExp == 0)
            {
                this._percent = 0
            } else
            {
                this._percent = this._beforeExp / this._newHero.maxExp * 100;
            }

            this._expTop.setPercentage(this._percent);
        }
    },

    // 升级特效
    onLevelEffect: function() {
        if (this._effect_lv)
        {
            this._effect_lv.visible = true;
            this._effect_lv.gotoAndPlay("effect");
        } else
        {
            this._effect_lv = NumUnit.onEffectOnce(this, 0, 0, "skeleton_hero_up_2", "texture_hero_up_2", "effect_hero_up_2");
            this._effect_lv.setLocalZOrder(2);
        }
    },

    // 经验已满
    getExpFull: function() {
        if ((gamePlayer.team_lv <= ConfigGlobalVar.HERO_UPGRADE_LIMIT && this._newHero.level >= ConfigGlobalVar.HERO_UPGRADE_LIMIT) ||
            (gamePlayer.team_lv > ConfigGlobalVar.HERO_UPGRADE_LIMIT && this._newHero.level >= gamePlayer.team_lv))    // 当大于10级时
        {
            NumUnit.initLabel(0, -80, this, 14, LANSTR.FightEndHeroItem_expfull, cc.color.BLUE);
            this._expTop.initWithSprite(cc.Sprite.create(FightEndRes.progressbar_experience_full));
            this._expTop.setPercentage(100);
        }
    },

    onExit: function() {
        this.unschedule(this.onCountdown);
        if (this._effect_lv)
        {
            juggler.remove(this._effect_lv);
        }
        this._super();
    }
});
